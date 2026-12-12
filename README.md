# Bifrost

A keyboard-first browser built on Electron: vertical or horizontal tabs, spaces, split view, a side panel
for bookmarks, history, websites and extensions (with a side bar, as in Firefox), a launcher
that searches bookmarks, tabs, history and the web, a built-in ad blocker (EasyList, EasyPrivacy, uBlock
Origin's lists and HaGeZi's DNS blocklists), dark mode for websites and userstyles (as Dark Reader and Stylus
do, styles written in LESS too; Catppuccin's styles in Bifrost's theme, and Catppuccin's colors on every site
that has no style of its own), a VPN (Cloudflare WARP, free, or a WireGuard file of yours), warnings for dangerous sites, your choice of which Google account Google's sites open with, page translation, Chrome extensions (Manifest V2 and V3), sync between
your computers through a cloud folder, and a lot of settings — every animation can be turned off. For Windows
and Linux (x64 and ARM64 each).

## Layout

```
src/main        main process: windows, tabs (guests.js), settings, history/bookmarks (db.js), downloads, ad blocker
                (adblock.js; domain-list.js: HaGeZi's lists and what keeps them from breaking sites; domain-set.js:
                that list as Bifrost keeps it, a table of hashes read back in place; youtube-ads.js: YouTube's ads
                taken out of what it sends, a YouTube tab's answers held through its DevTools protocol session,
                tab-debugger.js; youtube-edit.js: what becomes of them, by rules that are data; youtube-rules.js:
                those rules kept up to date from this repository), dangerous-site warnings (safety.js; its lists'
                engines kept between starts), extensions (extensions/), imports from other browsers (import/),
                sessions, sync (sync/: the folder engine, merging, position keys), the fingers on the touchpad
                (touchpad.js: when they lift, for swipes), which Google account Google's sites open with
                (google-accounts.js), how websites look (web-styles.js: dark mode for websites, your userstyles,
                Catppuccin's in your theme, which pages get Catppuccin's colors and the other sites' stylesheets
                read for them; less-builder.js: userstyles written in LESS, built in a worker, less-worker.js, and
                the files they import; web-theme.js: their color scheme, and Chromium's dark mode, per tab, and the
                sites whose own dark theme is partly white), the VPN (vpn.js: its helper, WARP's sign-up, your
                locations, every browsing session through it; vpn-conf.js: WireGuard files checked, their
                countries guessed, sites that skip it), timing.js (when each part of
                starting up happened, for tests/bench)
src/preload     tab.js (every web page: shortcuts, Vim keys, swipes, dialogs, pop-up blocker, site styles),
                sw.js (websites' service workers: their notifications), ui.js (the browser window),
                adblock.js (cosmetic filtering, scriptlets, YouTube's ads), recolor.js (Catppuccin for every
                site: a page's colors turned into Catppuccin's as it loads; see "Catppuccin for every site")
src/ui          the browser window (bifrost://ui): browser.html, browser.css, js/
src/pages       internal pages (bifrost://settings, history, downloads, bookmarks, extensions, tasks,
                newtab, reader, about, welcome) and their shared files (common/)
src/shared      defaults.js (every setting and command), themes.js (the themes, and the sidebar's and
                toolbar's colors with "Match the page"), youtube-rules.json (how YouTube's ads are taken
                out: see "YouTube's ads" below), engine.js (launcher ranking),
                launcher-settings.js (the launcher's settings files, Waypoint's included, and its keys),
                google-accounts.js (which pages get which Google account, and Google's list of your accounts),
                usercss.js (userstyles: their header and variables, which pages each part is for, Stylus backups),
                less.js (Bifrost's LESS compiler, for userstyles written in LESS), catppuccin.js (a theme as
                Catppuccin's colors, and the filters that turn icons those colors)
src/vendor      electron-chrome-extensions, electron-chrome-web-store, Ghostery's adblocker, Readability
assets          icons, bundled filter lists (adblock/: domains.txt.gz is HaGeZi's, domains-keep.txt Bifrost's
                exceptions to it), bin/ (the touchpad watcher for Windows, x64 and ARM64, and the VPN helper, built
                by the release workflow), userstyles/catppuccin
                (Catppuccin's userstyle libraries, for building their styles offline)
tools           packaging: package.mjs, assemble.cjs, setup/ (the Windows setup), win/ (launcher and
                installer stubs, and the touchpad watcher, touchpad.c; built with llvm-mingw), vpn/ (the VPN
                helper, in Go: see "The VPN")
tests           e2e/ (Playwright + Electron under Xvfb, real pointer and keys through XTest), setup/,
                unit/, site/ (local test pages), fixtures/, bench/ (how long starting up and loading a
                page take)
```

## Running

```
electron . [--profile=<folder>] [urls…]
```

`BIFROST_TEST=1` exposes the main process's state to the tests (`global.__bifrost`).

## Tests

End to end (as a normal user, under Xvfb):

```
xvfb-run -a -s '-screen 0 1920x1080x24' node tests/e2e/core.mjs
```

Suites: `core` (tab close buttons in every layout, Glass menus, palette, launcher, error pages, downloads, a
small window's toolbar keeping the window's buttons, the menu and the address bar in the window,
task manager), `behavior` (settings that change behavior, the Launcher section's included, how long the downloads box stays (with the real pointer: what holds it open, and its close button), one press of the mouse's Back button one page back however many ways it arrives (and with the window busy in between), links opened in a new tab in front or behind; the settings page opening with what
you see and building the rest after; its side navigation scrolling on its own when it's taller than the window; a box of text too big to show, and My filters' Clear button; "Match the page": a dark page's color taken as it is, the bars staying dark next to a bright one with the page in its frame, or going light, or taking it exactly, with text that reads on each; "Blur the page": the page's picture behind the bars, under dark glass next to a bright page), `everyday` (video, full screen and what shows
over it, a video that hides the pointer as it goes full screen (the pointer really gone, also when Chromium last saw the
mouse over Bifrost's own window), PDFs, pop-ups, Leave site?, permissions and the permissions shield (in the address bar and in the compact toolbar's title pill), notifications, the keyboard following the tab on screen,
Ctrl+Tab's list of tabs and Ctrl+Tab after Ctrl+W, the side panel and its side bar (websites there: cookies, staying loaded, links, permission
questions, notifications, dialogs; arranging it: its + off with its menu, its row in Settings → Toolbar & sidebar; its buttons and
the sidebar's bottom row evenly spaced, collapsed and open), find, zoom,
context menu, tab dragging in every tab layout and pinning, the tab group line, a screenshot copied to the clipboard as a
picture (this Electron's clipboard takes items, as the web's does, and refused it as it was written before) and saved,
private windows), `extensions` (MV3 service worker APIs,
onInstalled, storage and alarm events in the worker, context menus, popups and a popup in the side panel, Dark Reader, Stylus with a
usercss theme on a local YouTube stand-in, site styles; an extension shaped like Claude's, tests/fixtures/ext-agent: its side panel
for one tab, tab groups, chrome.debugger and the window's notice, its site messaging it from a tab and from its side panel
(which isn't a tab to it); network rules, tests/fixtures/ext-dnr), `daily` (the address bar, unsaved changes, downloads and
the side panel's (a bar and the percentage as one goes, Cancel, Restart, Remove), files opened with Bifrost (a later start handing over a PDF in a folder with spaces, as Windows does) and files dropped on a tab, the tab list, a page or the address bar, pages' dialogs, tabs back after a restart, and the window working while Bifrost is still starting: its own
pages at once, web pages once it has started), `gestures` (two-finger swipes: the arrow, on
either side, and turning back taking it out at once; going only once the fingers lift, said by the touchpad watcher, played here by
tests/fixtures/touchpad-standin.mjs, or else by the end of the scroll gesture; coasting; the swipes that
don't count; settings), `hidpi` (a 150% display:
menus open at the pointer, things are where they're drawn), `web` (translation, dangerous-site warnings, a
site's own user agent in what's sent and what its pages read),
`passwords` (Bitwarden against a local stand-in server; needs the extension in ~/cache/exts/bitwarden),
`youtube` (YouTube's ads against a local stand-in for youtube.com: only YouTube's tabs held (a tab sent on to
YouTube by another site too), taken out of what it sends (a watch page's
player data, the player's answers, a watch page asked for) with nothing else changed and its cookies set, the
player's check for a video without ads passing, nothing it asks for blocked (Google's ad status script) while
other sites still are, its "abnormality" callback and 17-second wait quiet and looking untouched, its service
worker gone past; video ads that get through covered and skipped, whatever kind; the ads in its pages hidden;
ads taken out of Shorts; Space playing and pausing a Short; embedded players; the settings that turn it off;
newer rules fetched and taken at once, in open tabs too, and rules that aren't right refused),
`blocking` (the ad blocker's domain list, HaGeZi's, here tests/fixtures/domains-test.txt, against local
stand-in sites: what pages load from listed domains blocked, never the site you're on nor a company's own
services on its own sites, its exceptions scoped to it, your own @@ rules and uBlock's stand-ins, the list off
or a site allowed, pop-up ads, updating from HaGeZi's files and keeping the old list when that goes wrong),
`accounts` (which Google account Google's sites open with, against local stand-ins for accounts.google.com's
list of your accounts (answering only Chrome's request, a POST from www.google.com, in Chrome's form) and for
Gmail, YouTube, Docs, Drive, Photos and Search: Settings → Accounts reading them
with your cookies and again when you sign in or out, the default account and particular sites, Gmail's
addresses with an account number in them (and gmail.com) opened yourself or from another site's link, what's
left alone (links inside Google in the tab or a new one, a reload, back and forward, pages that name an account
by email, sign-in, forms, private windows, accounts you're signed out of), Google taking authuser out again,
the email before the accounts are read, making an account Google's own default: signing out through Google,
its sign-in, the others signed in to again), `webstyles`
(dark mode for websites against local stand-in sites, read off the screen: turned on in Settings and in open
tabs at once, a site's own dark theme, per site with Alt+Shift+A and the info popover, Alt+Shift+D, a site
whose own dark theme is partly white darkened by Bifrost (remembered, listed in Settings, forgotten there), one
whose dark theme doesn't reach a light gradient (its light text on it) darkened too, one
reached through a redirect from another site and changing its own address as it loads (as Classroom: dark within
a moment, no reload), a picture in light grays on a white panel of a page with its own dark theme kept as it is, a
page that says it's "only light" (as Apple's) left as it asks, darkened once Bifrost's dark mode is chosen for its
site and as it was again when that's off, a site you choose Bifrost's
dark mode for, brightness and sepia on the top page only; a page built as Google
builds theirs in dark mode (a frame from another site, a page drawn on a canvas, a spreadsheet drawn on one a
piece at a time, icons drawn as masks, with a space in them too) and in Catppuccin for every site (icons in
pictures, masks, a logo and a photo kept, white on a one-color icon, a banner's letters, a card with an icon in
its corner, canvases, white on a strong blue, Latte); a page built as Classroom builds theirs in both (previews of
documents from another site turned as paper, a photo left, its rounded corner drawn in an SVG in the page's
white, a toolbar's icon shown late); your styles installed from a link, there from the first paint (one question to the main process a page, none for its frames), in a frame of another site's page, and through a
strict Content-Security-Policy, off and on, edited, deleted, in the info popover; a Stylus backup; a .user.css
link offering to install itself; a file for importing into Stylus, Catppuccin's: its LESS styles built, with
Bifrost's copy of Catppuccin's library and the CSS a style imports put in it, how far along, what couldn't be
built; Stylus 2's backup, its usercss styles saved without the CSS Stylus built (built here with the options
chosen in Stylus), one in Stylus's own language said plainly, one brought in empty by an older Bifrost built at
the start; a LESS style's options changed and it rebuilt; your theme on websites, Catppuccin's styles in Frost's
colors and in Catppuccin Macchiato, in open tabs at once, kept for the next start, off again; Catppuccin for every
site on a light page written as sites are now, at once and from its first paint, each color as recolor.js's color
work makes it (variables, Bootstrap's, shadcn's and Tailwind's numbers in them, style="", bgcolor, an SVG's fill,
another site's stylesheet through a redirect, a rule a script adds, a web component, a frame and a frame the page
writes itself), your style for the site over it, a page one of your styles is for left alone, off for a site in
its info popover, your theme's colors, Latte for light websites, nothing read from your own network, off again;
a page one of Catppuccin's styles is for told dark in dark mode even where Chromium's dark mode is chosen, one
whose style doesn't take there (as YouTube's) in Catppuccin for every site's colors too, at once and from then on,
and a style of a few lines for many sites (as Catppuccin's for Shinigami Eyes) leaving it on there; Google's
account menu (a frame from another of Google's sites, shown when it's opened) that Catppuccin's Google style
doesn't take on in Catppuccin's colors a moment after it's shown, and from the start after that, the site's own
pages left to the style; a page that changes as it's used (rows opened with white letters over a picture and an
icon in SVG) not one frame in its own colors, and a new canvas drawn a frame later (Sheets' grid for another
sheet) turned in the frame it's drawn in; what's copied from a page in Catppuccin's colors in the page's own colors,
the page not one frame out of Catppuccin's; text drawn on a sheet's canvas in a light color over a light cell
coming out light once it's turned around, in Catppuccin's colors and in dark mode (it came out dark on dark), black
on white light and white on a dark fill dark, as before, and all as the page draws it with both off; the switches
read off the pages, both ways, in a dark theme: dark mode (Settings' switch clicked, Alt+Shift+D, Alt+Shift+A, the
info popover's switch clicked) on a plain page, a site with a dark theme of its own and a frame of it in another
site's page, and a page one of Catppuccin's styles is for (light with dark mode off: they stayed dark), Catppuccin
for every site (Settings' switch, the command palette) Mocha with dark mode on and Latte with it off, for one site
too, and in your theme's colors (Frost) only with dark mode on; text over a photo laid under it (as Apple's tiles)
in the page's own colors in Catppuccin's; a grid drawn late on a canvas that was there blank turned by the second
frame after it's drawn; a Catppuccin style that leaves a page's text black (as on Google's "unusual traffic" page)
with Catppuccin for every site over it;
a big stylesheet's work kept for the next load, a changed one read again; a page with no background of its own dark
in dark mode, a new tab dark while its page loads, a side panel's website dark too; in dark mode, text Chromium
would turn light on a middle color (as Hacker News' bar and Purdue's square gold buttons), over a light photo under
a link laid over its tile and on a light background picture in the page's own colors and readable on the screen,
black on a strong blue and plain text left to Chromium, nothing kept with dark mode off nor on an "only light"
page, Amazon's yellow too, a switch's word on its own white over a photo in a web component left to Chromium;
logos bigger than an icon (Stack Overflow's SVG turned, its orange kept; Google Workspace's SVG picture with its
gray words light; white ones and white menu icons on bars dark by an element laid under them or a ::before, and
in a white button, left white; a black icon, a badge) and Notion's two-tone logo in its own colors; in
Catppuccin's colors, that tile's headline and the background picture's text in the page's own, the switch's word
turned, Notion's logo not blended into the page; a frame of the page's own site that the page reaches into before
it has loaded (Docs' picker) in Catppuccin's colors and dark in dark mode; `@property` colors turned),
`vpn` (the VPN with a stand-in helper: its button and popover, WARP's terms, pages through it and where sites see
you, nothing around it when its helper stops, off again, your WireGuard files as locations: their countries, tried
on their own, picked in the popover, one downloaded in Bifrost offered, ones in Downloads imported and binned; a
location whose pages don't get
through (stalled, said, pages held), big packets lost (smaller ones tried), a database that disagrees; a site that
skips it, private windows only, WARP's next port and starting on it next time, started with it on, Settings and
the command palette), `sync` (two Bifrosts sharing a folder), `updates` (the updater against a local release feed: checks,
downloads, checksums, restarting into the update; on Linux, the folder's and the AppImage's updates swapped in by
the real script), `notifications` (tabs behind others hidden to their pages
and without the focus, as in Chrome: opened behind, after going to another page, with the window hidden, the
side panel's website; a page's own notifications, and the ones a site shows through its service worker, from
the page or the worker, really shown: Bifrost runs on a stand-in for libnotify, tests/fixtures/fake-libnotify.c,
built with gcc, that writes them down and clicks or closes them; clicks bringing the site's tab to the front
and reaching its worker, also after the worker has stopped or the tab has gone to sleep; tags,
getNotifications(), blocked sites, the permission as a page and a frame in it read it). The Windows setup, end to end with PowerShell and Wine:
`sh tests/setup/setup-test.sh`. Unit tests: `node tests/unit/<name>.test.mjs` (`sync-merge` and
`sync-engine` cover sync's merging and its handling of broken files and missing folders, `google-accounts`
reading Google's list of your accounts (both its forms) and which pages get which account, `usercss` userstyles'
headers, variables and @-moz-document parts and the pages they match, Stylus backups and files for importing into
Stylus, `less` the LESS compiler against what less.js makes of the same LESS (and Catppuccin's library),
`youtube-edit` YouTube's answers without their ads (its player data, a watch page's, Shorts' reels, the
player's check), which answers those are, and which rules for it are taken (newer ones that follow what
YouTube changed) and which refused, `catppuccin` a theme as Catppuccin's colors, the filters for them (as close as Catppuccin's own) and
Catppuccin's library with them in it, `recolor` Catppuccin for every site's colors (every way CSS writes a color
read; what a background, text, a line and a shadow become in Mocha, in Latte and in Bifrost's themes, by lightness
and hue; text readable on them; values rewritten: gradients, shadows, variables pointed at their twins, the numbers
Bootstrap, shadcn and Tailwind keep in variables, url()s; icons in pictures and SVGs, logos kept, masks, the
filter for a page drawn on a canvas), `domain-list` the ad
blocker's domain list made from HaGeZi's files, which sites are the same company's, and the bundled list with
Bifrost's exceptions (what it blocks and what it leaves alone), `domain-set` that list's table (whole domains,
exceptions, rules with a *; its file; for the bundled list, blocked or not as the filter engine it replaced has
it, for some 34,000 addresses), `file-guard`
what local pages may load, `blend` the colors of "Match the page" (on every page color with every theme: text
that reads on the bars, never a mid-tone the sites' icons can't be seen on, a dark page's color as it is, a deep
shade of one in the middle, the theme's own shade next
to a bright one, "Go light" and "Exactly the page's"), `settings-migrate` what settings saved by older versions
turn into, `ui-preload`
that browser.html preloads every script the window's UI imports, `ranking` the launcher's ranking (what you
use and open comes first), `launcher-settings` that every setting
of the Waypoint extension has a place in Settings → Launcher, that its settings files import whole, and
what Enter and the launcher's other keys do; `side-bar` the side bar's order, yours or the usual one;
`touchpad` the touchpad watcher, counting fingers in made-up touchpad reports and running the program
itself, both under Wine; it's skipped without llvm-mingw and Wine).

### YouTube's ads

How YouTube's ads are taken out is in `src/shared/youtube-rules.json`: which of its answers are held
(`hold`), which kind each is (`answers`), what's done to each kind (`edits`: `rename` JSON keys, `prune` items
from lists, `replace` a pattern in the player's script, `inside` the object a script names), and what's hidden
and pressed in its pages (`page`). Bifrost looks at this file on `main` a minute after it starts and every six
hours (and with Settings → Privacy & security → Update filter lists now), and takes a copy with a higher
`version` at once, in tabs already open too. So when YouTube changes something (a key's name, an address, the
wording of its player's check), change the file, raise `version` (the date and a count: 2026111601), run
`node tests/unit/youtube-edit.test.mjs` and push to `main`: no new version of Bifrost is needed, and none is
made (package.json hasn't changed). The rules are data, checked before they're used: a file with anything in
it that a version of Bifrost doesn't know is refused whole, and that version keeps the rules it has. They
only apply to YouTube's own sites.

How fast (medians over several runs; compare two versions one after the other on the same machine, the
numbers move with what else it's doing):

```
xvfb-run -a node tests/bench/startup.mjs [runs] [--fresh] [--history=<pages>] [--tabs=<n>] [--each] [--root=<another checkout>]
xvfb-run -a node tests/bench/pageload.mjs [runs] [--only=default,bare] [--no-ads] [--root=<another checkout>]
```

`startup` starts Bifrost with a profile that's been used (its ad blocker's lists built and kept) and prints
when the window was shown, when its UI had loaded and when the first page was in, then the marks Bifrost
keeps itself (src/main/timing.js; `BIFROST_TIMING=1` prints them on any start). `pageload` loads a local page
of about 200 requests over five origins in a tab, as Bifrost comes, with the ad blocker off, and with nothing
of Bifrost's on the requests (the floor). `--root` measures another checkout (an older version) the same way.

### Extensions

Chrome extensions run on Electron's own support plus electron-chrome-extensions (src/vendor), and what neither
has is added in src/main/extensions: preload.js puts it in chrome.* in every extension page and worker, and the
api-*.js modules answer it. Among them, what Claude's extension (Claude in Chrome) needs, which did nothing in
Bifrost before 0.44: its worker read chrome.tabGroups as it started and stopped there.

- `chrome.tabGroups`, `tabs.group` and `tabs.ungroup` (api-tabgroups.js): Bifrost's own tab groups, which
  extensions know by number (each window's UI numbers its groups from its own thousand). Chrome's nine colors
  map onto Bifrost's (orange is peach, purple lavender, cyan teal, grey the accent). The window makes the changes
  (main.js: extension-group-op) and sends its tab snapshot before it answers; onCreated, onUpdated and
  onRemoved come from the snapshots.
- `chrome.debugger` (api-debugger.js): a tab's DevTools protocol session (webContents.debugger, shared with
  Bifrost's own uses through tab-debugger.js), for tabs whose page the extension may reach, not Bifrost's own
  pages or another extension's, and not the commands that reach past the tab (Browser.*, browser targets).
  The window says "… is controlling this tab", with Stop it (the extension hears onDetach,
  canceled_by_user), as Chrome's bar does.
- `chrome.declarativeNetRequest` session and dynamic rules (api-dnr.js): Chromium takes them in Electron but
  never applies them, since requests go through Electron's webRequest, which Bifrost uses (webrequest.js).
  Bifrost applies block, allow, redirect, upgradeScheme and request and response header changes, matched by
  urlFilter or regexFilter, resource types, methods, domains and tab ids. Claude's sets its client headers on
  its requests to Anthropic's API this way.
- A side panel that only some tabs have (sidePanel.setOptions with a tabId, as Claude's sets one for each tab
  it opens on) shows for those tabs.
- Who sent an extension a message (`sender.tab`, preload.js and apis.js): a tab, and the whole tab, as in Chrome;
  not a side panel or a page in one. Electron called the panel a tab (it's a webview, as tabs are), and Claude's
  worker tells claude.ai in its panel which account it's signed in to only when it isn't in a tab, so the panel
  said "Can't reach Claude in Chrome".
- Extension pages without context isolation (an offscreen document) get these APIs too.

Pages on the sites an extension names in externally_connectable already get chrome.runtime.sendMessage to it
from Chromium, and its worker hears onMessageExternal (claude.ai hands Claude's extension its sign-in this
way); the `extensions` suite checks that it still does.

### The VPN

Bifrost's browsing (tabs, private windows, the side panel's websites, the icons it fetches) through a
WireGuard tunnel, only Bifrost's, not the rest of the computer: Cloudflare WARP's (free, no account; Bifrost
signs this computer up with Cloudflare once you've agreed to its terms, by turning it on with WARP chosen),
which keeps you near where you are, or one of your locations, WireGuard files from a VPN, to appear somewhere
else. Proton VPN's free plan has servers in 10 countries and gives out a file for each (account.protonvpn.com →
Downloads → WireGuard configuration); its own free app picks the server for you, Bifrost lets you pick. Mullvad
and others' files work too. The toolbar's VPN button and its popover turn it on and off, show where sites see
you, and pick where you appear; Settings → Privacy & security → VPN too, and the command palette's "Turn the VPN
on or off".

Your locations: files added several at once (Import .conf files…), offered as they're downloaded in Bifrost (a
`.conf` that's a WireGuard file, not already one of them), or found in Downloads (Bifrost's folder and the
system's, for files downloaded in another browser): the popover and Settings show how many there are and Import
takes them, each once however many copies, and then offers to move them all to the Recycle Bin (they hold keys;
Bifrost keeps its own copy). Only files it found or offered are taken, never a path a window names. Each is named by its country, guessed from its
server's name (Proton's "JP-FREE#3", "US-NY#12", "CH-US#1" through Secure Core; Mullvad's "jp-tyo-wg-001"),
then as seen through it, with its flag (common/flags.js: simplified, Windows has no flag emoji). The same file
again (the same key, server and endpoint) replaces its copy rather than adding a second.

Connected means pages get through, not only that the server answered: a WireGuard handshake can succeed while
nothing comes back (a server's IPv6 that's broken, its DNS server down, big packets that don't fit the path, a
server that takes the connection and sends nothing: Proton's free plan when another device has its one
connection). After the handshake the helper checks for itself (tools/vpn/seen.go): a name looked up, then, all
at once, Cloudflare's trace page (`ip`, `loc`, `warp`; from 1.1.1.1 and from www.cloudflare.com), two
IP-location services, GeoJS (MaxMind's GeoLite2, which most sites use: the city) and ipinfo, and Google's empty
page, fetched through the tunnel. Any answer from any of them means pages get through, even one that isn't what
was asked for (a service that turns VPNs' addresses away, or has had too many requests from one, still
answered). Then it's connected, and the popover says where sites see you ("Sites see you in Tokyo, Japan", the
address), by the country most of them agree on, or only what it's connected to if none said; one that disagrees
is said too (ipinfo puts some Canadian servers of M247, a Manchester hosting company, in Manchester), since a
site that uses that database will too. Otherwise the state is `stalled`, with what's wrong (`dns`: Cloudflare's
and Quad9's DNS servers are asked through the tunnel instead first; `silent`: nothing at all comes back from the
server after its handshake; `connect`: nothing gets through; `mtu`: connections open but big packets don't come
back, and Bifrost starts it again with MTU 1280; `http`: encrypted connections fail), pages wait rather than
going around it, the helper checks again every 10 s, and after 30 s it's started again once. For a Proton file
the popover says what its free plan's one connection means (Proton VPN on somewhere else: its app, a phone,
Bifrost on another computer). "Copy details" copies how it is for a report, without keys. The tunnel's packet
size is 1280 unless a file says (wg-quick's 1420 needs a full 1500 on the way), and sites' IPv4 addresses are
tried first (IPv6 after 0.3 s): IPv6 inside VPNs is hit or miss.

Proton VPN's files (its addresses: 10.2.0.2 in the tunnel, DNS 10.2.0.1) share one key, as Proton VPN's own app
has one key for whichever server. Each file Proton's site makes has a key of its own, and to Proton each key is a
device: the free plan carries one at a time, and a key just let go of still counts for a few minutes, so going
from one file to another on their own keys got the new one nothing back until then. The key of the Proton file
that last got pages through (vpn.json's `protonKey`) is used with every Proton file's server; one whose server
doesn't answer it in 7 s, or sends nothing back on it, gets its own key, which is then the one they share. Forgetting the file a key is from
forgets the key too. A file just added isn't tried on its own (another connection): its country is its server's
name's until it's used; Settings' test button tries one (`bifrost-vpn probe`: its handshake's time, where it puts
you, what's wrong, or that it didn't answer), never while one of your files is in use.

Sites that skip it (`vpn.bypass`: a bank or a school's site that turns VPNs away) go straight, their subdomains
too, with WebRTC as usual on them: the popover's switch for the site you're on, or Settings. `vpn.scope`
`private` puts only private windows through it; the others go straight (each session's proxy, its WebRTC
policy by its session).

The tunnel is tools/vpn's helper, `bifrost-vpn` (Go: wireguard-go with gVisor's network stack, in user space,
so no driver and no administrator rights), which gives Bifrost a SOCKS5 proxy on 127.0.0.1; every browsing
session's proxy is pointed at it (src/main/vpn.js, sessions.js). Nothing goes around it while it's on: the
sessions point at the proxy's port from the moment it's on (Bifrost picks the port and the helper listens on it
before its tunnel is up, so connections wait for it); if the helper stops, connections are refused until it's
back, never sent straight; names are looked up inside the tunnel (SOCKS5: Chromium sends the name, the helper
asks the tunnel's DNS); WebRTC only uses the proxy (disable_non_proxied_udp); connections already open are
closed when it's turned on or off. This computer's own network (a router's page, a printer: private addresses,
`.local`, `.lan`, names with no dot) is reached directly.

WARP's sign-up is the one Cloudflare's Android app makes, as wgcf makes it (https://github.com/ViRb3/wgcf,
MIT): Cloudflare turns sign-ups away (429) whose TLS ClientHello isn't that app's, so the helper sends its
(uTLS). If WARP's port (2408) gets no answer in 7 s, the next of 500, 1701 and 4500 is tried, and the one that
answered is started on next time. The sign-up (its key) and your files are kept in the profile's vpn.json,
encrypted with Windows' DPAPI (safeStorage); the settings (`vpn.*`) stay on each computer, not synced.

The helper's network stack is wireguard-go's (tools/vpn/netstack, its tun/netstack copied, MIT), set up for speed
in tools/vpn/tuning.go: TCP's RACK loss detection off (gVisor's resends needlessly; uploads through WARP 3 to 14
times faster), receive buffers that grow to 8 MB (downloads 15-70% faster, for less processor time); a
name looked up once for all the connections a page opens to it and kept for its TTL (15 s to 5 min), the next DNS
server asked when one hasn't answered in half a second (not after 5 s), and a site's IPv4 address tried too when
IPv6 hasn't connected in 0.3 s. `node tools/vpn/bench.mjs <rounds> name=<helper>[:ENV=value] ...` measures builds
of it against each other and straight, through the real WARP: how soon sites answer, downloads near and far, one
connection and four, an upload, dropped UDP packets, the helper's processor time per GB. What made no difference
there isn't used: packets handed to WireGuard in batches, a batching Windows UDP bind, bigger copies, an MTU of
1420, the garbage collector run less.

The helper is built by the release workflow, for x64 and ARM64, from the exact libraries tools/vpn/go.sum
names (each build packages only its own); `tools/vpn/check.mjs` then signs up, connects and fetches
Cloudflare's trace page through it (warp=on), checks where the helper says sites see you against it, and tries
`probe`; `tools/vpn/bifrost-check.mjs` does the same in Bifrost itself, the popover's country against a tab's
trace page. `go test` in tools/vpn checks its WireGuard files, its proxy and its network stack (two of them wired to
each other: downloads, an echo, names kept, a DNS server that loses questions, IPv6 that doesn't get through;
`-bench .` for how fast, near and up to 50 ms away), the trace page and the location services read, and the
check's verdicts (pages through; the trace page or every site turning it away, still through; its DNS down,
Cloudflare's through it instead; no DNS at all; nothing through; nothing back from the server; big packets lost;
encrypted connections failing), and other DNS servers asked at once, not after the old ones' look-up.
tests/unit/vpn-view.test.mjs: which country the popover says, the one that disagrees, and what's wrong said
(Proton's one connection where it's probably that); tests/unit/vpn.test.mjs: Proton's files told apart and one
used with another's key. The e2e suite (tests/e2e/vpn.mjs) uses a stand-in helper, tests/e2e/tools/fake-vpn.mjs
(the same commands, a real SOCKS5 proxy, no tunnel; from its control file, where each endpoint "puts you", where
a database disagrees, which endpoints' pages don't get through: their connections held, which say nowhere, and
which only answer one key; it writes down the key each run used).
`BIFROST_VPN_DEBUG=1` makes the helper say everything WireGuard does.

### Dark mode for websites

Settings → Website styles → Dark mode for every website: Chromium's own dark mode for web pages, turned on tab
by tab through the DevTools protocol (`src/main/web-theme.js`), with the page told it's dark too, so a site with a
dark theme of its own uses that, and Chromium leaves it alone. What a tab is told is said again on each of its
pages and through a redirect (for where it ends up). A site that says it has a dark theme (`color-scheme: dark`)
but hasn't, or has only part of one (Google Classroom's pages stay white), is caught by the page itself
(`makeDarkWatch` in `src/preload/recolor.js`): it looks at its backgrounds as soon as it's drawn, and again as it
fills in, and when a quarter of them or more are light twice running it says so, and it's told light instead, which
Chromium darkens; its site is remembered for 30 days (Classroom is known already). This was done from the main
process 1.5, 4 and 9 seconds after a page was ready, and each move to another of a site's addresses started it
over, so Classroom stayed white until it was reloaded. A page that says it's "only light" (Apple's) is left as
it asks, as in Chrome: Apple's headings are over light photos, which Chromium's dark mode leaves light, and they
were white on them. Where you choose Bifrost's dark mode for its site, its meta tag says plain "light" while
that's on, and Chromium darkens it. What's in a page has the page's color-scheme, whichever that is
(`:where(:not(:root)) { color-scheme: inherit !important }`): CNN's sections say they're only light
(`color-scheme: light only`), which Chromium's dark mode leaves alone, so in the page it darkened their cards
stayed light gray and their headlines black; a page that says it's only light all of it is left light all of it
(a part of one that said plain light was darkened alone). A page one of Catppuccin's styles is for is told dark in dark mode, for the
style's dark flavor.

Where dark mode is off, websites are told they're light (Settings → Appearance → Websites where dark mode is off:
or as the computer is set, or dark): a site's own dark theme, Catppuccin's styles' dark flavor and Catppuccin for
every site's Mocha come with dark mode, and go with it. They were told Bifrost's theme's light or dark, so with a
dark theme, turning dark mode off (Alt+Shift+D, Alt+Shift+A, the info popover, Settings) changed nothing on those.
Frames from other sites (in processes of their own) are told what their page is whenever that isn't what
Chromium's own setting says (it follows Bifrost's theme, for its menus): an embedded player was dark on a light page.

Where Chromium's dark mode leaves something unreadable, the page puts it right (`makeInk` in
`src/preload/recolor.js`; measured: Chromium darkens a background brighter than 205 and turns text darker than 150
light, both as (299 r + 587 g + 114 b) / 1000, and recolors an SVG only when it's 64 px or smaller both ways). It
leaves a bright or middle-colored background as it is (Hacker News' orange bar, Purdue's gold buttons; a photo) and
still turns the dark text on it light (white on Purdue's gold, 1.9:1; only in a box with rounded corners does it
keep that text dark), so text it would turn so keeps the page's own colors there when they read better
(`color-scheme: only light` on its element, which Chromium's dark mode leaves alone; Chromium's brightness is a
whole number, so Amazon's yellow, 205.3, is one it leaves; a background drawn in layers is its top one that's
opaque: Drive's chat bubble draws its white over the colors its border is drawn with, all of them mixed were a
middle color, and its words were kept dark on the white Chromium darkened), and so does dark text over a big picture, its own
background or one laid under it in what has the background the text is on (Microsoft's welcome over its light
photo, inside web components' shadow roots, not its "Business" switch on its own white; under a link laid over a
whole tile, which draws nothing there); a menu's text that isn't shown yet is looked at again after a click or a
key. A bigger SVG keeps its colors, so a logo in dark grays was
lost on the page Chromium darkens (Stack Overflow's, near black on black): it's turned around (inverted, its hues
turned back, so its orange stays orange), unless its dark grays are all around its light ones (a badge's white
letters show; Khan Academy's white leaf on a black hexagon, its name in black beside it, is turned) or it's on a
background Chromium leaves; a stroke too thin to see isn't taken for a light part (npm's logo has a light one a
fraction of a pixel wide, from a rule for every path, and stayed black). An SVG picture as big with dark grays
(Google Workspace's words; Purdue's, which say no color, so black) is drawn from a copy with them light, as a
sheet of icons is (below), and so is a picture of words that isn't an SVG, as wide as twice its height (Drive's
"Google Drive", Gmail's name by its M: `core.rasterDark`), which the page reads itself where the main process
can't (WebP, which Google's image server gives Drive's whatever it's asked), if its server lets it (CORS). A
picture multiplied with what's behind it (`mix-blend-mode: multiply`, as Amazon's product photos are, their
white taken out over their tiles' light gray) went all dark on the tile Chromium darkened, a black product lost
in it: it's drawn as it is (`data-bifrost-blend`; in Catppuccin's colors too), unless it's over a picture or on
a color Chromium leaves. An icon's SVG in light grays is darkened only where what it's in
and what's drawn under it at its middle (an element laid under it, a ::before) were light, and not in a button or
a link (BBC's white menu icon, on a white button as BBC's page has it for a dark theme, was turned dark on the
dark bar); one in black and white both (Notion's logo, a black N on a white tile, which Chromium turned all white)
keeps its own colors.

### Catppuccin for every site

Settings → Website styles → Catppuccin for every site. Catppuccin's own styles (their import.json) cover the sites
they were written for; every other site gets Catppuccin's colors from `src/preload/recolor.js`, which turns the
colors a page's stylesheets say into Catppuccin's as the page loads (as Dark Reader's dynamic mode does, with
Catppuccin's palette): each of the page's stylesheets gets one of Bifrost's after it, adopted (so CSP can't stop
it), with the same selectors in the same @-rules saying its colors again: its colors only, a shorthand said as
its color longhands (`border: 1px solid #ddd` as its four border colors, a background as its color and its
pictures), so a later rule of the page that takes part of it away (`border: none`, `outline-style: none`, a
sprite's `background-position`) still does (said whole, Gmail's toolbar buttons got outlines in the text's color).
A rule whose color shorthand has a variable in it and a part of it after it (Wikipedia's fade under its menus:
`background: linear-gradient(…, var(--background-color-base, #fff)); background-repeat: no-repeat`) is one the
browser can't give back to scripts (its longhands come back empty, and the fade stayed white), so it's read from
the stylesheet's own text: a `<style>`'s, or the file's, which the main process reads as another site's. A color goes by what it colors (a
background to base and the surfaces, text to text and the subtexts, a line to the surfaces, a shadow to crust;
Latte the other way around), how light it is (a light page's white to base, a dark sidebar darker than that) and
its hue (to the Catppuccin color of the nearest hue: blue, red, peach, yellow, green, teal, sky, sapphire,
lavender, mauve, pink); text is held to 4.5:1 on base. CSS variables used for colors get twins
(`--bfb-name` for a background, `--bft-name` for text, `--bfbr-name` for a background's rgb numbers…) set beside
them, and the colors that use them use the twins (a color function's arguments are split at its own commas only:
Google's `rgba(var(--gm3-sys-color-on-surface-rgb,31,31,31),.38)`, split at every comma, wasn't seen as a variable
holding the numbers, and Sheets' grayed menu items stayed dark gray on Mocha's base). Also turned: `style=""`, `bgcolor` and `<font color>`, SVG
fill and stroke, stylesheets from other sites (read by the main process: CSS only, no cookies, nothing from your
own network for a page on the web), rules scripts add (their insertRule is watched from the page's world), open
shadow roots, frames and the frames a page writes into itself, and a frame of the page's own site that the page
reaches into before its page has loaded (Docs' "Open a file" picker: Chromium then gives that page the frame's first,
blank window and runs none of Bifrost's script in it, and the picker stayed white; the page's own engine turns it,
as it does a frame the page writes), and colors a page registers (`@property`) by the value they start with. An
SVG in black and white (Notion's logo) is two-tone as an icon in one color with white on it is: its white goes to
base and its black to text (both went to text's color, and it was then taken for one drawn in the page's white and
blended in). The palette is Mocha where dark mode is on for the site
(Latte where it's off), or your theme's while websites match it, where the theme is dark or light as the page is; a page one of your styles is for is left to that style (not
one whose part for it is a few lines for many sites at once: Catppuccin's style for the Shinigami Eyes extension
names nearly every big site, and those were left as they were), and sites can be turned off in their info popover.
One of Catppuccin's styles that doesn't take on its page (YouTube's sets the variables YouTube used before, and
YouTube stayed in its own black) gets Catppuccin for every site too: the page looks at its backgrounds a second
or two after it's parsed (`makeStyleWatch`), and when fewer than two in five of them are Catppuccin's, or most of
its text in view reads at less than 2:1 on them (a style that sets a page's backgrounds and not its text:
Catppuccin's Google style on Google's "unusual traffic" page, black on Mocha's base), twice, it says so (past the
end of a short page is the body's background, as CSS draws it: those points were nothing, too few to tell); its site is then turned too, the style still over it, at once and for a week (styles-missed.json, while
its styles are as they were). A frame from another site looks too, once it's shown (a menu has no size until
then): Google's account menu is one, in every Google page, and Catppuccin's Google style is for it, written for
the menu Google had before, so it stayed white. Then that site's frames are turned too ("frame:" and the site in
styles-missed.json), and its own pages are left to the style (Google's search pages, which it does well). What a
big stylesheet's rules come to is kept in the main process
(per site, up to 400 stylesheets or 40 MB), so the next page that uses it doesn't read it again: a site's own file
by its address and size, and only when it came from the browser's cache (one downloaded fresh is read again and
replaces it); a `<style>` or another site's stylesheet by a hash of all of its text.

Behind every website (tabs and the side panel's) is the color it would have: Chromium's dark gray in dark mode,
Catppuccin's base in Catppuccin for every site, white otherwise. A page with no background of its own showed the
window's white there behind its light letters, and a new tab flashed white while its page loaded.

Pictures stay as they are, photos and logos, except icons: Google draws most of theirs as black glyphs on
nothing (a sprite as a background, an `<img>`, an SVG), which don't show on a dark base, so the main process
reads such a picture (no cookies, as stylesheets) and gives it back in text's colors when it's see-through and
drawn in one gray (an `<img>` up to 256 pixels each way, or a picture of words as wide as twice its height:
Drive's "Google Drive", Gmail's name; not a JPEG, a photo, which is never see-through: a page of products had all
of its photos downloaded again by the main process; one the main process can't read, WebP, the page reads itself
where its server lets it). Shadows on a dark palette are twice as dark as they were: a menu with nothing but a
shadow around it (DuckDuckGo's "More") was lost on the page, base on base. An icon drawn as a mask over its background-color takes text's color (looked at once it's shown: asking for the
styles of an element that isn't has Chromium work them out afresh each time, over every stylesheet, and Docs'
hidden menus' thousands of icons took two seconds of each load); an SVG in three colors
or more (a logo) keeps them; white on a one-color icon (Drive's files) is base. A sheet of icons is the exception
to that (Google's for Docs' and Sheets' toolbars: an 800 KB SVG, a thousand glyphs in one dark gray and a few
icons in colors, Google's products', and some white; it was kept as a logo is, its glyphs dark gray on the dark
toolbar): where its dark grays are used as often as its colors and as its light grays and white, on a dark
palette its dark grays take text's colors and the rest are kept, and the same for a sheet in PNG (see-through,
two in five of what's drawn gray, nearly all of that dark). Docs draws each icon as an element that is the whole
sheet (`content: url()`, 10000x338, in a 20x20 box), and a picture as what's drawn is turned as a background's
is. A big one is given once, as a variable on the root (`--bifrost-icon-1`), not in each of the fifty-odd rules
that use it. A text caret a page draws itself, a
bar with a class that is or ends in "cursor" or "caret" (Docs' `.kix-cursor-caret`, a border whose color is in
style="", CodeMirror's, Ace's, Monaco's), has its border and background in text's colors, not a line's: Docs'
black caret was a line's dark gray on base. Text right over a picture (a
course banner: a picture that covers half the element or more, not an icon in its corner) keeps the page's own
color, and so does text with a big picture laid under it that isn't its background (Apple's tiles: the photo an
`<img>` in another part of the tile, the headline over it, found by what's under the text's middle, past a link
laid over the whole tile that draws nothing there and into a web component's shadow root that has the photo, a
photo in what has the background the text is on; text the pointer goes through, as Apple's headlines are, isn't
among what's at its point, and what's under it there is looked at as it is; turned as text on the page's
background, Apple's went light on its light photos), and anything still too close to what's behind
it gets base's or text's; an SVG that blended into the page
(Classroom's rounded corner, drawn in its white) blends in still. Both are read with Bifrost's stylesheets out of
the way for a moment (no frame is drawn in between), from a copy of the page's list of them: the list is the
page's own, the same one each time it's read, so what was read of it was what it was set to next, Bifrost's
stylesheets didn't come back, and the page showed its own colors until they were put in again, up to ten seconds
later, each time rows opened (openCaselist) or Sheets' toolbar changed. What's copied (Ctrl+C, Cut) is in the
page's own colors too: Chromium writes the colors the selection is shown in into what's copied, and Catppuccin's
light text pasted into Google Sheets became the cells' own color (white on Sheets' white, dark on dark in dark
mode), so Bifrost's stylesheets (Catppuccin for every site's, and your styles for the site) are out of the way
while it's written, and back before the next frame is drawn. A page drawn on a canvas (Google
Docs: white paper, or black ink on nothing; Sheets' grid, its pale fills too, looked at again till it's all
drawn; a canvas the page puts in, as Sheets does for each sheet you switch to, looked at just before each of the
next frames is drawn, so it's turned in the frame it's drawn in, not shown white for a quarter of a second first;
and one that's there blank from the start and drawn on later, as Sheets' grid is once the spreadsheet is in: the
page's own drawing says so, at most twice a second, and it's looked at just before the next frames are drawn too,
where it was shown white for half a second and more, till a look a second and a half later)
has its lightness turned around by an SVG filter, white to base and black to text, and so has a preview
of a document on Google's apps (Docs' and Drive's, Classroom's attachments: from another site, so the main process
looks at it on the screen and says only whether it's paper); dark mode for websites does the same (to Chromium's
dark gray), turns icons drawn as masks over a dark color light (Docs' and Sheets' toolbars, once they're shown),
gives icons drawn from a sheet of icons in SVG the sheet with its dark grays light (Chromium's dark mode turns
an icon's SVG it draws whole and leaves one it draws a part of, a sprite, or one as big as Docs' whole sheet, as
it is: Docs' and Sheets' toolbars were dark gray on dark; the main process makes it, `recolor:dark-icon`, for
what draws it, as a background or as what's drawn, the element or its ::before or ::after),
turns a text caret the page draws around after Chromium has drawn it (Chromium draws a line of any color dim,
black and white both #575757), darkens an icon's SVG drawn in the page's white where that's what's under it
(Chromium's dark mode leaves those), keeps text on what Chromium leaves bright in the page's colors, turns big
SVG logos in dark grays light (see "Dark mode for websites"), and
darkens frames from other sites too, which
the tab's own session didn't reach (Google's account card). Text a page draws on a canvas in a light color over a
light part of it (Sheets' cells in a light lavender, on white or a pale fill) came out dark on dark once turned
around; while canvases are turned, it's drawn in the color that comes out as its own once turned around
(CANVAS_TEXT, in the page's own world, on Google's apps for documents from the start and elsewhere once a canvas
is turned: the filter run backwards), and light text over a dark fill (the last rectangle filled under it) is left
as it is. Your styles that say where they come from are
updated once a day (Settings → Your styles → Keep your styles up to date).

## Releases

A new version in package.json reaching main (or a version tag, `v1.2.3`, matching package.json) runs
`.github/workflows/release.yml` on a Windows runner: `tools/release.mjs` builds both installers, the
portable zip and the update files on castlabs' Electron (with Widevine), signs them for Widevine with the
castlabs EVS account in the repository's secrets (`EVS_ACCOUNT_NAME`, `EVS_PASSWD`), `tools/drm-check.mjs`
checks that protected video plays (on the first start, which installs Widevine, and on the next, which doesn't
wait for it: it prints how long that start took), `tools/notify-check.mjs` that the portable build's notifications reach
Windows (it says what it found in the log; it doesn't hold up a release), `tools/open-check.mjs` that a PDF, a
page and a link opened with Bifrost open in it, running or not (Windows asked as Explorer asks it, for a path
with spaces), the VPN helper (built there: see "The VPN") against Cloudflare WARP, on its own and in Bifrost
(neither holds up a release: Cloudflare may turn GitHub's machines away now and then), and the release is
published with RELEASE_NOTES.md. Bifrost's updater
(src/main/updater.js) reads the newest release's latest.json: when only Bifrost's own files changed it
downloads just those, otherwise the installer or the portable builds, and the helpers in tools/win swap
them in when Bifrost restarts.

Its `linux` job, on an Ubuntu runner, builds Bifrost for Linux at the same time: the VPN helper for Linux
(x64, ARM64), then `tools/release-linux.mjs`: castlabs' Linux runtimes (checked against their SHASUMS256.txt),
Bifrost put together on each (tools/assemble.cjs, layout `linux`: the profile in ~/.config/Bifrost, Electron's
fuses turned off as in the portable builds; Linux builds aren't signed for Widevine, castlabs signs only
Windows and macOS ones), and for each a `.tar.gz` (a Bifrost folder) and an AppImage (AppImage's static type2
runtime, release 20251108, checked; tools/linux/AppRun runs Bifrost without Chromium's sandbox where the
system turns off unprivileged user namespaces, as Ubuntu 24.04 does), plus `Bifrost-<v>-linux-app.zip` and
the Linux part of latest.json. `tools/linux/smoke.mjs` starts the .tar.gz's Bifrost and the AppImage under
Xvfb (their window, their app menu entry), and the Linux VPN helper goes through Cloudflare WARP. The
Windows job then publishes those with its own (`tools/release.mjs --linux=`); if the linux job fails, the
release goes out without them.

On Linux, Bifrost puts itself in your app menu as it starts (~/.local/share/applications/bifrost.desktop,
its icon in ~/.local/share/icons/hicolor; src/main/default-browser.js), pointing at the folder or AppImage
it runs from. Its window's class is `Bifrost` (and its Wayland app id `bifrost`: package.json's
desktopName). It updates itself where it's yours to write in: the .tar.gz's folder takes Bifrost's own files
into resources/app.next, or the new .tar.gz's folder as `<folder>.next` for a newer Electron; an AppImage the
new AppImage next to it, hidden. A shell script swaps them in once Bifrost has quit and starts it again.

Release builds keep Electron's own fuses: castlabs' signing service refuses a binary whose fuses were
changed (local and Linux builds still turn RunAsNode, NODE_OPTIONS, --inspect and the file:// privileges
off). So src/main/file-guard.js holds pages opened from local files to what Chrome allows; Electron's
GrantFileProtocolExtraPrivileges would otherwise let such a page read any file on the computer. The other
three need someone who can already start programs as you.

## Packaging

```
node tools/make-icons.mjs                 # assets/icons from the logo (assets/icons/source/bifrost-logo.png)
sh tools/win/build.sh                     # the Windows stubs and assets/bin/touchpad-*.exe, after changing
                                          # the version, the icon or their C sources
node tools/package.mjs win-setup          # dist/Bifrost-<version>-Windows.zip (builds Bifrost on the PC)
node tools/release.mjs [--sign]           # dist/release: what the release workflow publishes
node tools/release-linux.mjs              # dist/linux: the Linux builds (needs unzip, tar, and mksquashfs
                                          # for the AppImages; --no-appimage without it, --arch=x64)
```

The zip holds `Install Bifrost.cmd`: on the user's PC it downloads the Electron runtime (castlabs' build,
with Widevine) for x64 and ARM64, checks the published checksums, and builds portable Bifrost (one folder,
both builds) and both installers. Those aren't signed for Widevine (Netflix won't play); release builds are.

## License

GPL-3.0-or-later. Bundled components keep their own licenses (see src/vendor), and so do the filter lists in
assets/adblock: EasyList and EasyPrivacy, uBlock Origin's and Peter Lowe's lists, and HaGeZi's DNS
blocklists (https://github.com/hagezi/dns-blocklists, GPL-3.0).
