package main

// Whether pages get through the tunnel, and where sites see you through it. A handshake only says the server
// answers: a tunnel can have one and still carry nothing back (its DNS server not answering, IPv6 that's broken
// on that server, big packets that don't fit the path). So once there's been one, run checks for itself (watch):
// a name looked up, then Cloudflare's trace page (the address sites get, its country; whether it's WARP) and two
// IP-location services (GeoJS, from MaxMind's GeoLite2, the database most sites use: city and region; ipinfo's own,
// a second opinion: they don't always agree, and a site that uses another may place you elsewhere). It says
// {"seen": ...}, or {"trouble": {kind, detail}} and tries again every 10 s:
//   dns      the tunnel's DNS servers don't answer (and Cloudflare's and Quad9's, asked through it instead, don't)
//   connect  nothing gets through: connections time out
//   mtu      connections open but big packets don't come back (Bifrost tries a smaller packet size)
//   http     sites answer, but not with pages
// probe does the same for a configuration on its own, no proxy (a file just added).

import (
	"bufio"
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"time"

	"golang.zx2c4.com/wireguard/conn"
	"golang.zx2c4.com/wireguard/device"

	"bifrost/vpn/netstack"
)

var (
	// (tests: their own, and shorter waits)
	checkWait = 12 * time.Second
	testWait  = 6 * time.Second
	traceURL  = "https://www.cloudflare.com/cdn-cgi/trace"
	geoURL    = "https://get.geojs.io/v1/ip/geo.json"
	infoURL   = "https://ipinfo.io/json"
	// (asked through the tunnel when its own DNS servers don't answer)
	fallbackDNS = []netip.Addr{netip.MustParseAddr("1.1.1.1"), netip.MustParseAddr("9.9.9.9")}
)

// What one IP-location database says.
type place struct {
	By      string `json:"by"`
	Country string `json:"country"`
	Region  string `json:"region,omitempty"`
	City    string `json:"city,omitempty"`
}

type seenAt struct {
	IP     string  `json:"ip"`
	Loc    string  `json:"loc"`  // the address's country (ISO 3166 code), as Cloudflare has it
	Colo   string  `json:"colo"` // Cloudflare's data center that answered (an airport's code)
	Warp   string  `json:"warp"` // on: through Cloudflare WARP
	Org    string  `json:"org,omitempty"`
	Places []place `json:"places,omitempty"` // GeoJS's (MaxMind's), ipinfo's
}

type trouble struct {
	Kind   string `json:"kind"`
	Detail string `json:"detail"`
}

// The trace page's "name=value" lines.
func parseTrace(body string) (seenAt, error) {
	var s seenAt
	sc := bufio.NewScanner(strings.NewReader(body))
	for sc.Scan() {
		k, v, ok := strings.Cut(strings.TrimSpace(sc.Text()), "=")
		if !ok {
			continue
		}
		switch k {
		case "ip":
			s.IP = v
		case "loc":
			s.Loc = strings.ToUpper(v)
		case "colo":
			s.Colo = v
		case "warp":
			s.Warp = v
		}
	}
	if s.IP == "" || len(s.Loc) != 2 {
		return s, fmt.Errorf("not a trace page")
	}
	return s, nil
}

func client(d dialer, roots *tls.Config) (*http.Client, func()) {
	tr := &http.Transport{
		DialContext:         d.DialContext,
		TLSClientConfig:     roots,
		TLSHandshakeTimeout: 8 * time.Second,
		DisableKeepAlives:   true,
	}
	return &http.Client{Transport: tr}, tr.CloseIdleConnections
}

func get(ctx context.Context, c *http.Client, url string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "bifrost-vpn/"+version)
	req.Header.Set("Accept", "application/json, text/plain")
	res, err := c.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("%s answered %s", req.URL.Host, res.Status)
	}
	return io.ReadAll(io.LimitReader(res.Body, 64<<10))
}

// The trace page, fetched with d (the tunnel's dialer; roots: the system's).
func trace(ctx context.Context, d dialer, url string, roots *tls.Config) (seenAt, error) {
	c, done := client(d, roots)
	defer done()
	b, err := get(ctx, c, url)
	if err != nil {
		return seenAt{}, err
	}
	return parseTrace(string(b))
}

// What an IP-location service said: its place, the address's owner (its network), the address.
type geoAnswer struct {
	place
	org, ip string
}

// GeoJS's answer (MaxMind's GeoLite2), or ipinfo's.
func parseGeo(by string, b []byte) (geoAnswer, error) {
	var g struct {
		IP          string `json:"ip"`
		CountryCode string `json:"country_code"` // GeoJS
		Country     string `json:"country"`      // GeoJS: its name; ipinfo: its code
		Region      string `json:"region"`
		City        string `json:"city"`
		Org         string `json:"organization_name"` // GeoJS
		Org2        string `json:"org"`               // ipinfo: "AS9009 M247 Europe SRL"
	}
	if err := json.Unmarshal(b, &g); err != nil {
		return geoAnswer{}, err
	}
	code := g.CountryCode
	if code == "" && len(g.Country) == 2 {
		code = g.Country
	}
	if len(code) != 2 {
		return geoAnswer{}, fmt.Errorf("%s gave no country", by)
	}
	org := g.Org
	if org == "" {
		if _, rest, ok := strings.Cut(g.Org2, " "); ok && strings.HasPrefix(g.Org2, "AS") {
			org = rest
		} else {
			org = g.Org2
		}
	}
	return geoAnswer{place{By: by, Country: strings.ToUpper(code), Region: g.Region, City: g.City}, org, g.IP}, nil
}

func geo(ctx context.Context, d dialer, by, url string, roots *tls.Config) (geoAnswer, error) {
	c, done := client(d, roots)
	defer done()
	b, err := get(ctx, c, url)
	if err != nil {
		return geoAnswer{}, err
	}
	return parseGeo(by, b)
}

// The tunnel: names looked up through it, its dialer, its DNS servers swapped (netstack.Net; tests: others).
type tunnel interface {
	dialer
	LookupContextHost(ctx context.Context, host string) ([]string, error)
	DNS() []netip.Addr
	SetDNS([]netip.Addr)
}

var _ tunnel = (*netstack.Net)(nil)

// Whether pages get through the tunnel, and where sites see you through it; or what's wrong. note: the tunnel's
// DNS servers didn't answer and others are asked through it instead (said, not trouble).
func check(t tunnel, roots *tls.Config, note func(map[string]any)) (seenAt, *trouble) {
	// A name looked up: the tunnel's DNS servers; Cloudflare's and Quad9's through it if they don't answer.
	lookup := func() error {
		ctx, cancel := context.WithTimeout(context.Background(), testWait)
		defer cancel()
		_, err := t.LookupContextHost(ctx, "www.cloudflare.com")
		return err
	}
	if err := lookup(); err != nil {
		own := t.DNS()
		t.SetDNS(fallbackDNS)
		if err2 := lookup(); err2 != nil {
			t.SetDNS(own)
			return seenAt{}, &trouble{"dns", "names can’t be looked up through it: its DNS server (" + addrs(own) + ") doesn’t answer, nor do Cloudflare’s or Quad9’s through it"}
		}
		note(map[string]any{"dns": addrs(fallbackDNS), "detail": "its own DNS server (" + addrs(own) + ") doesn’t answer: Cloudflare’s and Quad9’s are asked through it instead"})
	}
	// Cloudflare's trace page and the two IP-location services, at once.
	ctx, cancel := context.WithTimeout(context.Background(), checkWait)
	defer cancel()
	var (
		wg              sync.WaitGroup
		s               seenAt
		errTrace        error
		g, info         geoAnswer
		errGeo, errInfo error
	)
	wg.Add(3)
	go func() { defer wg.Done(); s, errTrace = trace(ctx, t, traceURL, roots) }()
	go func() { defer wg.Done(); g, errGeo = geo(ctx, t, "GeoJS", geoURL, roots) }()
	go func() { defer wg.Done(); info, errInfo = geo(ctx, t, "ipinfo", infoURL, roots) }()
	wg.Wait()
	if errTrace == nil || errGeo == nil || errInfo == nil {
		if errTrace != nil {
			// (the trace page didn't answer, a location service did: its country)
			first := g
			if errGeo != nil {
				first = info
			}
			s = seenAt{IP: first.ip, Loc: first.Country}
		}
		for _, a := range []struct {
			g   geoAnswer
			err error
		}{{g, errGeo}, {info, errInfo}} {
			if a.err == nil {
				s.Places = append(s.Places, a.g.place)
				if s.Org == "" {
					s.Org = a.g.org
				}
			}
		}
		return s, nil
	}
	// Nothing answered: what's wrong. A connection to 1.1.1.1 (no name needed), then TLS on it (big packets back).
	dctx, dcancel := context.WithTimeout(context.Background(), testWait)
	defer dcancel()
	c, err := t.DialContext(dctx, "tcp", "1.1.1.1:443")
	if err != nil {
		return seenAt{}, &trouble{"connect", "nothing gets through it: connections to sites time out"}
	}
	defer c.Close()
	cfg := &tls.Config{ServerName: "one.one.one.one"}
	if roots != nil {
		cfg.RootCAs = roots.RootCAs
	}
	tc := tls.Client(c, cfg)
	if err := tc.HandshakeContext(dctx); err != nil {
		if errors.Is(err, context.DeadlineExceeded) || strings.Contains(err.Error(), "timeout") {
			return seenAt{}, &trouble{"mtu", "connections open, but big packets don’t come back through it"}
		}
		return seenAt{}, &trouble{"http", "connections open, but encrypted ones fail: " + err.Error()}
	}
	return seenAt{}, &trouble{"http", "sites answer, but not with pages: " + errTrace.Error()}
}

func addrs(a []netip.Addr) string {
	s := make([]string, len(a))
	for i, x := range a {
		s[i] = x.String()
	}
	return strings.Join(s, ", ")
}

// Once there's been a handshake: whether pages get through, and where sites see you; said, and tried again every
// 10 s until they do (a tunnel that stops carrying anything later shows as handshakes stopping).
func watch(t tunnel, dev *device.Device) {
	for !waitHandshake(dev, time.Minute, 100*time.Millisecond) {
	}
	last := ""
	for {
		s, tr := check(t, nil, func(m map[string]any) { say(m) })
		if tr == nil {
			say(map[string]any{"seen": s})
			return
		}
		if tr.Kind+tr.Detail != last {
			say(map[string]any{"trouble": tr})
			last = tr.Kind + tr.Detail
		}
		time.Sleep(10 * time.Second)
	}
}

// Whether the tunnel's had a handshake within that long (looked at every so often).
func waitHandshake(dev *device.Device, within, every time.Duration) bool {
	end := time.Now().Add(within)
	for time.Now().Before(end) {
		if hs, _, _ := stats(dev); hs > 0 {
			return true
		}
		time.Sleep(every)
	}
	return false
}

// probe: a configuration tried on its own, no proxy: its endpoint, how long its handshake took (ms), and where
// sites see you through it, or what's wrong ({"trouble"}); or that it doesn't answer at all ({"error"}).
func probe(text string, mtu int) {
	c, err := parseConf(text)
	if err != nil {
		fail(err)
	}
	if mtu > 0 {
		c.mtu = mtu
	}
	resolved := make([]string, len(c.peers))
	for i, p := range c.peers {
		if resolved[i], err = resolve(p.endpoint); err != nil {
			fail(err)
		}
	}
	tdev, tnet, err := createTUN(c.localAddrs(), c.dns, c.mtu)
	if err != nil {
		fail(fmt.Errorf("the tunnel: %w", err))
	}
	logger := &device.Logger{Verbosef: func(string, ...any) {}, Errorf: func(string, ...any) {}}
	dev := device.NewDevice(tdev, conn.NewDefaultBind(), logger)
	defer dev.Close()
	if err := dev.IpcSet(c.uapi(resolved)); err != nil {
		fail(fmt.Errorf("the tunnel's settings: %w", err))
	}
	t0 := time.Now()
	if err := dev.Up(); err != nil {
		fail(fmt.Errorf("starting the tunnel: %w", err))
	}
	// (a handshake's asked for by sending something: a look-up does)
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		tnet.LookupContextHost(ctx, "www.cloudflare.com")
	}()
	if !waitHandshake(dev, 8*time.Second, 10*time.Millisecond) {
		fail(fmt.Errorf("no answer from %s", resolved[0]))
	}
	ms := time.Since(t0).Milliseconds()
	out := map[string]any{"ms": ms, "endpoint": resolved[0]}
	s, tr := check(tnet, nil, func(m map[string]any) { out["dns"] = m["dns"] })
	if tr != nil {
		out["trouble"] = tr
	} else {
		out["seen"] = s
	}
	say(out)
}
