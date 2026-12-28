## Bifrost 0.56.1

A second, slower look at everything 0.56.0 added. What wasn't right is fixed:

- **Closing a tab that's still loading is instant.** It took almost a second.
- **Peek.** Shift+click on a file downloads it without leaving an empty window behind, and Esc closes a page that's still loading at once. Ctrl+D, Reader view and the like are for the page you see in it, not the one underneath. If you've written something in a peek, closing the tab under it asks first. A question its page asked (your location, say) goes away with it, and sound in it shows in the sidebar's player.
- **Zap** opens right away on a page that's still loading. "Bring back" has an Undo and leaves other sites' filters alone, and filters you wrote yourself for `::before` and `::after` work again.
- **The small window** takes over from a video in full screen too, and its button works on a paused one. Calls in a page no longer show up in the player, where Pause would have cut off the sound.
- **What pages said.** Clearing your history now removes the words from the file on disk, not only from the search. Leaving a site out removes what was kept of it. Search results aren't kept any more, so they don't crowd out the real pages. Pages open while another computer syncs its history are kept again.
- **Importing history** from another browser no longer ends in an error.
- **Private windows** leave no site icons or song covers in the cache on this computer. (Site icons did in earlier versions too.)
- A page closed while it's in full screen gives the window its bars back.
- Going to a page by its words doesn't leave `#:~:text=…` in the address bar, or a second entry in your history.

**Install:** Windows: `Bifrost-Setup-0.56.1-x64.exe` for most PCs, `Bifrost-Setup-0.56.1-arm64.exe` for ARM laptops (Snapdragon). It installs for you only, no administrator rights needed, and keeps your profile. **Portable:** `BifrostPortable-0.56.1.zip`: unzip it over your BifrostPortable folder (its Data folder stays). **Linux:** `Bifrost-0.56.1-x86_64.AppImage` (`chmod +x` it, then run it), or `Bifrost-0.56.1-linux-x64.tar.gz`; `aarch64`/`arm64` for ARM. Bifrost 0.24.0 and later update themselves.
