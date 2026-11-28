## Bifrost 0.43.0

- **Locations where pages never loaded should now work:** on some servers, Proton's Japan and Netherlands ones among them, the VPN connected but nothing came back, so pages and the "where sites see you" check hung forever. Both likely causes are fixed:
  - **IPv6:** Proton's files now include IPv6, and on some servers IPv6 connects and then stalls. The VPN now tries a site's IPv4 address first, and IPv6 only if a site has no IPv4 address or IPv4 doesn't connect.
  - **Packet size:** files that don't set one now use 1280, which fits every network; the old 1420 drops big packets on some connections.
- **"Connected" means pages get through:** after connecting, Bifrost checks that pages actually load before it says connected. If they don't, the VPN shows what's wrong (the DNS server, packet size, or nothing getting through) and the buttons to switch location, reconnect, or copy the details for a report. It also fixes what it can by itself: other DNS servers through the VPN, smaller packets, one reconnect. Pages still wait rather than going around the VPN.
- **Where sites see you, with the city:** the popover now says "Sites see you in Tokyo, Japan", from Cloudflare and two IP-location services.
  - **When they disagree:** some sites use a database that places an address elsewhere, so the popover says that too. That's the likely reason a site said Manchester for a Canadian Proton server: some of Proton's Canadian servers are run by M247, a Manchester hosting company, and some databases put their addresses in Manchester. Another Canadian server may not have that problem.
- **A redesigned popover:** your current location at the top with its flag, then the connection time and data used. Below that, every location with its flag, speed and status, and a switch for the site you're on. Settings → Privacy & security → VPN matches it.
- **A new toolbar icon:** a globe with a padlock, open when the VPN is off.

**Install:** `Bifrost-Setup-0.43.0-x64.exe` for most PCs, `Bifrost-Setup-0.43.0-arm64.exe` for ARM laptops (Snapdragon). It installs for you only, no administrator rights needed, and keeps your profile. **Portable:** `BifrostPortable-0.43.0.zip`: unzip it over your BifrostPortable folder (its Data folder stays). Bifrost 0.24.0 and later update themselves.
