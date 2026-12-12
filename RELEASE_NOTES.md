## Bifrost 0.50.0

- **The VPN is gone.** Its toolbar button and popover, its section in Settings → Privacy & security, its command and its helper program are all taken out. On its first start, Bifrost deletes what the VPN kept in your profile (its Cloudflare WARP sign-up and the WireGuard files you added), and takes its button off a toolbar or sidebar of your own. Pages go straight to sites, or through the proxy in Settings → Advanced if you've set one.
- **Smaller downloads.** Without the VPN's helper, each Windows build is about 11 MB lighter, and the update Bifrost downloads for itself on Linux is half the size (9 MB instead of 17).
- **Linux: dark mode and Catppuccin are checked on the Linux build itself.** Before each release, the tests for dark mode and Catppuccin for every site now run on the files the Linux build has, on Linux, not only on Bifrost's source.

**Install:** Windows: `Bifrost-Setup-0.50.0-x64.exe` for most PCs, `Bifrost-Setup-0.50.0-arm64.exe` for ARM laptops (Snapdragon). It installs for you only, no administrator rights needed, and keeps your profile. **Portable:** `BifrostPortable-0.50.0.zip`: unzip it over your BifrostPortable folder (its Data folder stays). **Linux:** `Bifrost-0.50.0-x86_64.AppImage` (`chmod +x` it, then run it), or `Bifrost-0.50.0-linux-x64.tar.gz`; `aarch64`/`arm64` for ARM. Bifrost 0.24.0 and later update themselves.
