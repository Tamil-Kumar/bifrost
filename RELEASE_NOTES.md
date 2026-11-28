## Bifrost 0.44.0

- **Claude's extension works.** Clicking Claude in Chrome's toolbar button used to do nothing: its background script stopped as it started, because Bifrost had no `chrome.tabGroups`. Now the button opens Claude's side panel next to the tab, and the tab goes in Claude's orange "Claude" group in your tab list.
- **Extensions can group tabs.** `chrome.tabGroups`, `tabs.group` and `tabs.ungroup` work with Bifrost's own tab groups. Chrome's colors map onto Bifrost's: orange is peach, purple lavender, cyan teal.
- **Extensions can drive a tab** (`chrome.debugger`), which is how Claude clicks, types and reads pages. It only works on pages the extension has access to, never on Bifrost's own pages. The window tells you when an extension takes control of a tab, with a **Stop it** button.
- **Extensions' network rules apply** (`declarativeNetRequest`). Electron accepted them but never applied them. Claude's extension uses them to identify itself to Anthropic's API.
- An extension's side panel that it opens for one tab, as Claude's does, now shows for that tab.

**Install:** `Bifrost-Setup-0.44.0-x64.exe` for most PCs, `Bifrost-Setup-0.44.0-arm64.exe` for ARM laptops (Snapdragon). It installs for you only, no administrator rights needed, and keeps your profile. **Portable:** `BifrostPortable-0.44.0.zip`: unzip it over your BifrostPortable folder (its Data folder stays). Bifrost 0.24.0 and later update themselves.
