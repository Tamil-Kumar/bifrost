package main

import (
	"time"

	"bifrost/vpn/netstack"
)

// How the tunnel's network stack is set up (netstack.Options; the zero value is wireguard-go's own). Measured on
// GitHub's Windows machines through Cloudflare WARP with tools/vpn/bench.mjs, each setting on and off, against
// wireguard-go's: what's here made it faster there; what didn't (packets handed to WireGuard in batches, a
// batching Windows UDP bind, bigger copies, an MTU of 1420, the garbage collector run less) isn't.
var stackOptions = netstack.Options{
	// Uploads 3 to 14 times faster (27-63 → 190-380 Mbit/s): gVisor's RACK loss detection resends and slows down
	// when it needn't (Tailscale's netstack has it off too: tailscale/tailscale#21946).
	NoRACK: true,
	// Downloads 15-70% faster, for a fifth less processor time or more: a connection's receive buffer can grow to
	// 8 MB (gVisor: 4 MB; Tailscale's grows to 8 too), so a fast server, or a faraway one, can get further ahead.
	RecvMax: 8 << 20,
	// A name looked up once for all the connections a page opens to it, and kept for its TTL (15 s to 5 min):
	// a connection to a site already open, a lookup's round trip sooner.
	DNSCache: true,
	// IPv4 addresses first, IPv6 if a site has no IPv4 or it hasn't connected in 0.3 s (wireguard-go: IPv6 first
	// when the tunnel has it). IPv6 inside VPNs is hit or miss: on some of Proton VPN's servers it connects and
	// then nothing comes back, so pages never load.
	V4First: true,
	// The next DNS server asked too when one hasn't answered in half a second (wireguard-go waits 5 s).
	DNSStagger: 500 * time.Millisecond,
	// The other kind of address (IPv6, IPv4 first) tried as well when the first hasn't connected in 0.3 s
	// (wireguard-go waits for it to time out).
	HappyAfter: 300 * time.Millisecond,
}
