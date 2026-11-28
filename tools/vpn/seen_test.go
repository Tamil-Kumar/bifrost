package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const sampleTrace = `fl=12f34
h=www.cloudflare.com
ip=156.146.62.5
ts=1764300000.123
visit_scheme=https
uag=bifrost-vpn/dev
colo=NRT
sliver=none
http=http/1.1
loc=jp
tls=TLSv1.3
sni=plaintext
warp=off
gateway=off
rbi=off
kex=X25519MLKEM768
`

func TestParseTrace(t *testing.T) {
	s, err := parseTrace(sampleTrace)
	if err != nil {
		t.Fatal(err)
	}
	if s.IP != "156.146.62.5" || s.Loc != "JP" || s.Colo != "NRT" || s.Warp != "off" {
		t.Fatalf("%+v", s)
	}
	for _, bad := range []string{"", "<html>blocked</html>", "ip=1.2.3.4\nloc=XYZ\n"} {
		if _, err := parseTrace(bad); err == nil {
			t.Fatalf("%q: no error", bad)
		}
	}
}

// (the dialer the tunnel's would be: here, straight to the test server whatever name it's asked for)
type toServer struct{ addr string }

func (d toServer) DialContext(ctx context.Context, network, _ string) (net.Conn, error) {
	var nd net.Dialer
	return nd.DialContext(ctx, network, d.addr)
}

func TestTraceThroughDialer(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/cdn-cgi/trace" {
			http.NotFound(w, r)
			return
		}
		fmt.Fprint(w, sampleTrace)
	}))
	defer srv.Close()
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())
	roots := &tls.Config{RootCAs: pool, ServerName: "example.com"}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	s, err := trace(ctx, toServer{srv.Listener.Addr().String()}, "https://www.cloudflare.com/cdn-cgi/trace", roots)
	if err != nil {
		t.Fatal(err)
	}
	if s.Loc != "JP" || s.IP != "156.146.62.5" {
		t.Fatalf("%+v", s)
	}
	// (a page that isn't the trace page: an error, not a country)
	if _, err := trace(ctx, toServer{srv.Listener.Addr().String()}, "https://www.cloudflare.com/elsewhere", roots); err == nil {
		t.Fatal("a 404 taken for a trace")
	}
}

const sampleGeoJS = `{"organization_name":"M247 Europe SRL","region":"Quebec","accuracy":20,"asn":9009,"organization":"AS9009 M247 Europe SRL","timezone":"America\/Toronto","longitude":"-73.5878","country_code3":"CAN","area_code":"0","ip":"149.88.20.10","city":"Montreal","country":"Canada","continent_code":"NA","country_code":"CA","latitude":"45.5063"}`
const sampleIPInfo = `{"ip":"149.88.20.10","city":"Manchester","region":"England","country":"GB","loc":"53.4809,-2.2374","org":"AS9009 M247 Europe SRL","postal":"M1","timezone":"Europe/London","readme":"https://ipinfo.io/missingauth"}`

func TestParseGeo(t *testing.T) {
	g, err := parseGeo("GeoJS", []byte(sampleGeoJS))
	if err != nil || g.Country != "CA" || g.City != "Montreal" || g.Region != "Quebec" || g.org != "M247 Europe SRL" || g.ip != "149.88.20.10" {
		t.Fatalf("GeoJS: %+v %v", g, err)
	}
	i, err := parseGeo("ipinfo", []byte(sampleIPInfo))
	if err != nil || i.Country != "GB" || i.City != "Manchester" || i.org != "M247 Europe SRL" {
		t.Fatalf("ipinfo: %+v %v", i, err)
	}
	if _, err := parseGeo("GeoJS", []byte(`{"error":"rate limited"}`)); err == nil {
		t.Fatal("no country taken for one")
	}
}

// A tunnel for check: every connection to one address; names answered only by the servers dnsOK likes.
type fakeTunnel struct {
	addr    string
	noDial  bool
	dnsOK   func([]netip.Addr) bool
	servers []netip.Addr
}

func (f *fakeTunnel) DialContext(ctx context.Context, network, _ string) (net.Conn, error) {
	if f.noDial {
		<-ctx.Done()
		return nil, errors.New("i/o timeout")
	}
	var d net.Dialer
	return d.DialContext(ctx, network, f.addr)
}
func (f *fakeTunnel) LookupContextHost(ctx context.Context, host string) ([]string, error) {
	if f.dnsOK(f.servers) {
		return []string{"127.0.0.1"}, nil
	}
	return nil, errors.New("no answer from DNS server")
}
func (f *fakeTunnel) DNS() []netip.Addr     { return f.servers }
func (f *fakeTunnel) SetDNS(s []netip.Addr) { f.servers = s }

func TestCheck(t *testing.T) {
	checkWait, testWait, reachName = 2*time.Second, time.Second, "example.com"
	defer func() { checkWait, testWait, reachName = 12*time.Second, 6*time.Second, "one.one.one.one" }()
	var down, traceDown atomic.Bool
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case down.Load():
			http.Error(w, "VPNs not welcome", http.StatusForbidden)
		case r.URL.Path == "/cdn-cgi/trace" && !traceDown.Load():
			fmt.Fprint(w, strings.Replace(strings.Replace(sampleTrace, "loc=jp", "loc=ca", 1), "colo=NRT", "colo=YUL", 1))
		case r.URL.Path == "/v1/ip/geo.json":
			fmt.Fprint(w, sampleGeoJS)
		case r.URL.Path == "/json":
			fmt.Fprint(w, sampleIPInfo)
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())
	roots := &tls.Config{RootCAs: pool, ServerName: "example.com"}
	own := []netip.Addr{netip.MustParseAddr("10.2.0.1")}
	always := func([]netip.Addr) bool { return true }
	never := func([]netip.Addr) bool { return false }
	notOwn := func(s []netip.Addr) bool { return s[0] != own[0] }
	noted := func(m *[]map[string]any) func(map[string]any) {
		return func(x map[string]any) { *m = append(*m, x) }
	}
	// (what's come back from the server: growing, or only the handshake's)
	var got atomic.Int64
	back := func() int64 { return got.Add(1000) }
	none := func() int64 { return 92 }
	at := srv.Listener.Addr().String()

	// pages through it: the trace page's country, both services' places, the network's owner
	var notes []map[string]any
	s, tr := check(&fakeTunnel{addr: at, dnsOK: always, servers: own}, roots, back, noted(&notes))
	if tr != nil || s.Loc != "CA" || s.Colo != "YUL" || len(s.Places) != 2 || s.Places[0].City != "Montreal" || s.Places[1].City != "Manchester" || s.Org != "M247 Europe SRL" || len(notes) != 0 {
		t.Fatalf("through it: %+v %+v %v", s, tr, notes)
	}
	// the trace page turns it away: the location services' country
	traceDown.Store(true)
	s, tr = check(&fakeTunnel{addr: at, dnsOK: always, servers: own}, roots, back, noted(&notes))
	traceDown.Store(false)
	if tr != nil || s.Loc != "CA" || s.IP != "149.88.20.10" || len(s.Places) != 2 {
		t.Fatalf("no trace: %+v %+v", s, tr)
	}
	// every site turns VPNs away: still through (they answered), nowhere said
	down.Store(true)
	s, tr = check(&fakeTunnel{addr: at, dnsOK: always, servers: own}, roots, back, noted(&notes))
	down.Store(false)
	if tr != nil || s.Loc != "" || s.IP != "" || len(s.Places) != 0 {
		t.Fatalf("turned away: %+v %+v", s, tr)
	}
	// its own DNS server doesn't answer, Cloudflare's through it does: said, and pages still get through
	ft := &fakeTunnel{addr: at, dnsOK: notOwn, servers: own}
	s, tr = check(ft, roots, back, noted(&notes))
	if tr != nil || s.Loc != "CA" || len(notes) != 1 || !strings.Contains(fmt.Sprint(notes[0]["dns"]), "1.1.1.1") || ft.servers[0].String() != "1.1.1.1" {
		t.Fatalf("its DNS: %+v %+v %v", s, tr, notes)
	}
	// no DNS server answers at all (connections do)
	if _, tr = check(&fakeTunnel{addr: at, dnsOK: never, servers: own}, roots, back, noted(&notes)); tr == nil || tr.Kind != "dns" || !strings.Contains(tr.Detail, "10.2.0.1") {
		t.Fatalf("no DNS: %+v", tr)
	}
	// nothing gets through, something comes back
	if _, tr = check(&fakeTunnel{noDial: true, dnsOK: always, servers: own}, roots, back, noted(&notes)); tr == nil || tr.Kind != "connect" {
		t.Fatalf("nothing through: %+v", tr)
	}
	// nothing comes back at all after the handshake (names neither): the server's silent
	if _, tr = check(&fakeTunnel{noDial: true, dnsOK: never, servers: own}, roots, none, noted(&notes)); tr == nil || tr.Kind != "silent" {
		t.Fatalf("silent: %+v", tr)
	}
	// connections open, nothing comes back on them (big packets lost)
	silent, _ := net.Listen("tcp", "127.0.0.1:0")
	defer silent.Close()
	go func() {
		for {
			c, err := silent.Accept()
			if err != nil {
				return
			}
			defer c.Close()
		}
	}()
	if _, tr = check(&fakeTunnel{addr: silent.Addr().String(), dnsOK: always, servers: own}, roots, back, noted(&notes)); tr == nil || tr.Kind != "mtu" {
		t.Fatalf("big packets: %+v", tr)
	}
	// encrypted connections fail (a certificate that isn't trusted on the way: httptest's servers all have the
	// same one, so here none's trusted)
	untrusted := &tls.Config{RootCAs: x509.NewCertPool(), ServerName: "example.com"}
	if _, tr = check(&fakeTunnel{addr: at, dnsOK: always, servers: own}, untrusted, back, noted(&notes)); tr == nil || tr.Kind != "http" {
		t.Fatalf("encrypted ones: %+v", tr)
	}
}

func TestAnswered(t *testing.T) {
	if !answered(nil) || !answered(badAnswer{errors.New("403")}) || !answered(fmt.Errorf("x: %w", badAnswer{errors.New("y")})) || answered(errors.New("i/o timeout")) {
		t.Fatal("answered")
	}
}
