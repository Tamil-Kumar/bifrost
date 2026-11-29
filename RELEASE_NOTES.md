## Bifrost 0.45.0

- **Bifrost for Linux.** Each release now has Linux builds for x64 and ARM64, each as an AppImage and as a `.tar.gz`. They run natively on Wayland (GNOME, KDE Plasma, Hyprland, Sway) and on X11.
- **The AppImage** is one file: make it executable and run it. Arch and CachyOS don't need `fuse2` for it. On systems that turn off Chromium's sandbox support (Ubuntu 24.04), it starts without the sandbox.
- **The `.tar.gz`** is a Bifrost folder: put it somewhere of yours (`~/Applications/Bifrost`, say) and run `./bifrost`.
- **It sets itself up.** The first time it runs, Bifrost adds itself to your app menu with its icon. Settings → Default browser & about → **Make default** makes it your default browser.
- **It updates itself,** like the Windows builds, as long as its file or folder is yours to write in. The folder usually takes only what changed (about 16 MB); the AppImage takes the whole new AppImage (about 120 MB).
- **The VPN works on Linux too:** Cloudflare WARP or your WireGuard files.
- Netflix and other services that need a Widevine-signed browser may play only in lower quality on Linux: castlabs signs only the Windows and Mac builds.

**Install:** Windows: `Bifrost-Setup-0.45.0-x64.exe` for most PCs, `Bifrost-Setup-0.45.0-arm64.exe` for ARM laptops (Snapdragon). It installs for you only, no administrator rights needed, and keeps your profile. **Portable:** `BifrostPortable-0.45.0.zip`: unzip it over your BifrostPortable folder (its Data folder stays). **Linux:** `Bifrost-0.45.0-x86_64.AppImage` (`chmod +x` it, then run it), or `Bifrost-0.45.0-linux-x64.tar.gz`; `aarch64`/`arm64` for ARM. Bifrost 0.24.0 and later update themselves.
