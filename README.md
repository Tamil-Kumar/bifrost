# Bifrost

A keyboard-first browser built on Electron: vertical or horizontal tabs, spaces, split view, a side panel
for bookmarks, history, websites and extensions (with a side bar, as in Firefox), a launcher
that searches bookmarks, tabs, history, tabs you closed, your other computers' tabs, downloads and the web (and
does sums and conversions), a built-in ad blocker (EasyList, EasyPrivacy, uBlock
Origin's lists and HaGeZi's DNS blocklists), dark mode for websites and userstyles (as Dark Reader and Stylus
do, styles written in LESS too; Catppuccin's styles in Bifrost's theme, and Catppuccin's colors on every site
that has no style of its own), warnings for dangerous sites, your choice of which Google account Google's sites open with, page translation, Chrome extensions (Manifest V2 and V3), sync between
your computers through a cloud folder, and a lot of settings — every animation can be turned off. For Windows
and Linux (x64 and ARM64 each), and Macs (Apple silicon and Intel, macOS 13 or newer).

## Layout

```
src/main        main process: windows, tabs (guests.js), settings, history/bookmarks (db.js), downloads, ad blocker
                (adblock.js; domain-list.js: HaGeZi's lists and what keeps them from breaking sites; domain-set.js:
                that list as Bifrost keeps it, a table of hashes read back in place; youtube-ads.js: YouTube's ads
                taken out of what it sends, a YouTube tab's answers held through its DevTools protocol session,
                tab-debugger.js; youtube-edit.js: what becomes of them, by rules that are data; youtube-ask.js: its
                videos asked for without ads, so they start at once; youtube-rules.js: those rules kept up to date
                from this repository), dangerous-site warnings (safety.js; its lists'
                engines kept between starts), extensions (extensions/), imports from other browsers (import/),
                sessions, sync (sync/: the folder engine, merging, position keys), the fingers on the touchpad
                (touchpad.js: when they lift, for swipes), a Mac's menu bar (menubar.js) and its updates' files
                (newer.js; see "On a Mac"), which Google account Google's sites open with
                (google-accounts.js), how websites look (web-styles.js: dark mode for websites, your userstyles,
                Catppuccin's in your theme, which pages get Catppuccin's colors and the other sites' stylesheets
                read for them; readings.js: what was read of big stylesheets, kept for the next page;
                less-builder.js: userstyles written in LESS, built in a worker, less-worker.js, and the files they import; web-theme.js: their color scheme, and Chromium's dark mode, per tab, and the
                sites whose own dark theme is partly white), pages you watch (watch.js: when each is looked at, what
                counts as a change, telling you; watch-look.js: loading a page out of sight and knowing when it's all
                there), timing.js (when each part of starting up happened,
                for tests/bench)
src/preload     tab.js (every web page: shortcuts, Vim keys, swipes, dialogs, pop-up blocker, site styles),
                sw.js (websites' service workers: their notifications), ui.js (the browser window),
                adblock.js (cosmetic filtering, scriptlets, YouTube's ads), recolor.js (Catppuccin for every
                site: a page's colors turned into Catppuccin's as it loads; see "Catppuccin for every site"),
                watch.js (what a page says, as lines, and finding a part of it again; see "Pages you watch")
src/ui          the browser window (bifrost://ui): browser.html, browser.css, js/ (typing.js: the bars fading while
                you type; loading.js: the lights round the address bar as a page loads)
src/pages       internal pages (bifrost://settings, history, watching, downloads, bookmarks, extensions, tasks,
                newtab, reader, about, welcome) and their shared files (common/; light.js: Glow, and how what opens
                or is gone to moves, for the window too)
src/shared      defaults.js (every setting and command), themes.js (the themes, and the sidebar's and
                toolbar's colors with "Match the page"), youtube-rules.json (how YouTube's ads are taken
                out, and its videos asked for: see "YouTube's ads" below), engine.js (launcher ranking),
                launcher-settings.js (the launcher's settings files, Waypoint's included, and its keys),
                google-accounts.js (which pages get which Google account, and Google's list of your accounts),
                usercss.js (userstyles: their header and variables, which pages each part is for, Stylus backups),
                less.js (Bifrost's LESS compiler, for userstyles written in LESS), watch-text.js (whether two looks at a
                page differ in a way you'd want to know of, and saying how), catppuccin.js (a theme as
                Catppuccin's colors, and the filters that turn icons those colors)
src/vendor      electron-chrome-extensions, electron-chrome-web-store, Ghostery's adblocker, Readability
assets          icons, bundled filter lists (adblock/: domains.txt.gz is HaGeZi's, domains-keep.txt Bifrost's
                exceptions to it), bin/ (the touchpad watcher for Windows, x64 and ARM64; the Mac's is built with
                the app), userstyles/catppuccin
                (Catppuccin's userstyle libraries, for building their styles offline)
tools           packaging: package.mjs, assemble.cjs, setup/ (the Windows setup), win/ (launcher and
                installer stubs, and the touchpad watcher, touchpad.c; built with llvm-mingw), linux/, mac/ (the
                icon, the installer window and its picture, the touchpad watcher, touchpad.m)
tests           e2e/ (Playwright + Electron under Xvfb, real pointer and keys through XTest, or on a Mac's own
                screen through Quartz events: tools/macinput.c), setup/,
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
ONLY='the window draws nothing|task manager' xvfb-run -a -s '-screen 0 1920x1080x24' node tests/e2e/core.mjs
```

`ONLY` runs just the steps with those words in their titles (several, between `|` marks). Steps that build on
what earlier ones left can't run alone.

Suites: `extras` (Peek, the media player, the small window, zapping, macros, finding a page by what it said, skipping
sponsors, with the real pointer and keyboard), `tools` (video speed: its keys, its box, sites that put their own back, frames, an extension that
sets speeds itself; screenshots of a part and of a whole page, marked up; tabs as they were, also after a crash; links copied without their
tracking), `desk` (servers that ask for a password themselves, "Cite page", a search made many times shown once, the
calculator's graph), `icons` (each site's own in its tab and the launcher, also when it's slow, gone on from, or only for
its own pages; extensions' in any format; none of it told to a page), `watch` (pages you watch: pointing at a price, right-clicking "Sold out", a whole page; what's told and, as much, what
isn't: ads, ages, counts, signed out, "are you human", down; the notification and a click on it; the page of them; started again), `core` (tab close buttons in every layout, Glass menus, palette, launcher, error pages, downloads, a
small window's toolbar keeping the window's buttons, the menu and the address bar in the window,
task manager, the window drawing nothing while nothing happens, the lights round the address bar (or the bar over the
page) moving only while a page loads, the launcher's glow moving only while it's
open and in use, and still or gone as Glow says), `light` (what Glow lights and what moves: the light on the tab in
front going along to the next one, a click in the other half of a split view making that the page you work in, the bars
fading while you write in a page and back as soon as you do anything else (also in a page that takes its keys in a blank
frame, as Google Docs does), menus, popovers and dialogs taking a click from the first frame they're on screen, a flyout's
gap, what you point at lighting up, its name and its icon, and going out again, names cut off keeping their dots, Glow
strength, the lights that run once (round a menu, across a tab opened behind, through the sidebar to another space, round the
address bar when a slow page is in, out of the launcher's mark) gone after, a playing tab's bars, the light on a card's edge
going along with the pointer, Settings' navigation unfolding and its changed settings' bars, the start page's dial, nothing cut
off at the edges, Glow off, animations off, no graphics card), `behavior` (settings that change behavior, the Launcher section's included, how long the downloads box stays (with the real pointer: what holds it open, and its close button), one press of the mouse's Back button one page back however many ways it arrives (and with the window busy in between), links opened in a new tab in front or behind; the settings page opening with what
you see and building the rest after; its side navigation scrolling on its own when it's taller than the window; a box of text too big to show, and My filters' Clear button; a web search's text in the launcher's box and the address
bar while you're on it, by the keys and by the pointer; "Match the page": a dark page's color taken as it is, the bars staying dark next to a bright one with the page in its frame, or going light, or taking it exactly, with text that reads on each; "Blur the page": the page's picture behind the bars, under dark glass next to a bright page), `everyday` (video, full screen and what shows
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
player data as the page streams in, cut in the middle of it, with Trusted Types on, the player's answers, a watch page asked for) with nothing else changed and its cookies set, the
videos asked for without ads by a stand-in that holds back those it chose ads for (opened by their address, from a place in them, clicked, in a tab
out of sight; refused, answered with ads all the same, never sent, not answered again; none, Shorts, previews, the setting off), the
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
a big stylesheet's work kept for the next load, a changed one read again, also when it comes too late for its page's timing
to say which it is, and over a new start, not a private window's, till cached files are cleared; a page with no background of its own dark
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
`sync` (two Bifrosts sharing a folder), `updates` (the updater against a local release feed: checks,
downloads, checksums, restarting into the update; on Linux, the folder's and the AppImage's updates swapped in by
the real script), `notifications` (tabs behind others hidden to their pages
and without the focus, as in Chrome: opened behind, after going to another page, with the window hidden, the
side panel's website; a page's own notifications, and the ones a site shows through its service worker, from
the page or the worker, really shown: Bifrost runs on a stand-in for libnotify, tests/fixtures/fake-libnotify.c,
built with gcc, that writes them down and clicks or closes them; clicks bringing the site's tab to the front
and reaching its worker, also after the worker has stopped or the tab has gone to sleep; tags,
getNotifications(), blocked sites, the permission as a page and a frame in it read it). The Windows setup, end to end with PowerShell and Wine:
`sh tests/setup/setup-test.sh`. On a Mac, on its own screen: `ELECTRON=<Electron.app>/Contents/MacOS/Electron
MACINPUT=<tests/e2e/tools/macinput.c, built> OUT=<folder> PROFILES=<folder> node tests/e2e/<suite>.mjs`. Unit tests: `node tests/unit/<name>.test.mjs` (`sync-merge` and
`sync-engine` cover sync's merging and its handling of broken files and missing folders, `google-accounts`
reading Google's list of your accounts (both its forms) and which pages get which account, `usercss` userstyles'
headers, variables and @-moz-document parts and the pages they match, Stylus backups and files for importing into
Stylus, `less` the LESS compiler against what less.js makes of the same LESS (and Catppuccin's library),
`youtube-edit` YouTube's answers without their ads (its player data, a watch page's, Shorts' reels, the
player's check), what a page's own tab changes in it, which answers those are, and which rules for it are taken (newer ones that follow what
YouTube changed) and which refused, `youtube-ask` which requests for a video ask for no ads and how, and what comes of it when YouTube
refuses, ignores it or sends nothing, `catppuccin` a theme as Catppuccin's colors, the filters for them (as close as Catppuccin's own) and
Catppuccin's library with them in it, `recolor` Catppuccin for every site's colors (every way CSS writes a color
read; what a background, text, a line and a shadow become in Mocha, in Latte and in Bifrost's themes, by lightness
and hue; text readable on them; values rewritten: gradients, shadows, variables pointed at their twins, the numbers
Bootstrap, shadcn and Tailwind keep in variables, url()s; icons in pictures and SVGs, logos kept, masks, the
filter for a page drawn on a canvas; what one page worked out taken in by the next), `readings` what's kept of big stylesheets
(found again, over a new start too, by the same version only; a private window's in no file; its limits; cleared), `domain-list` the ad
blocker's domain list made from HaGeZi's files, which sites are the same company's, and the bundled list with
Bifrost's exceptions (what it blocks and what it leaves alone), `domain-set` that list's table (whole domains,
exceptions, rules with a *; its file; for the bundled list, blocked or not as the filter engine it replaced has
it, for some 34,000 addresses), `file-guard`
what local pages may load, `blend` the colors of "Match the page" (on every page color with every theme: text
that reads on the bars, never a mid-tone the sites' icons can't be seen on, a dark page's color as it is, a deep
shade of one in the middle, the theme's own shade next
to a bright one, "Go light" and "Exactly the page's"), `settings-migrate` what settings saved by older versions
turn into, `ui-preload`
that browser.html, and each of Bifrost's own pages, preloads every script it imports, `extras` what goes in and out of My filters by zapping, a macro
among the launcher's results and the words a page is opened at, `ranking` the launcher's ranking (what you
use and open comes first; a sentence finds what has its words, not a long text with their letters in it; its sources beyond
Waypoint's and a sum's answer), `calc` the launcher's sums and
conversions (and what isn't one), `solve` its equations and exact numbers, by other means than they were worked out by
(solutions put back in, points on a curve measured from its foci, searches that must stay searches), `plot` its graphs, every point drawn measured against the equation it's of, `cite` the citations "Cite page" makes,
`launcher-settings` that every setting
of the Waypoint extension has a place in Settings → Launcher, that its settings files import whole, and
what Enter and the launcher's other keys do; `side-bar` the side bar's order, yours or the usual one;
`touchpad` the touchpad watcher, counting fingers in made-up touchpad reports and running the program
itself, both under Wine; it's skipped without llvm-mingw and Wine).

### The launcher

Ctrl+Space opens it (and, by default, Ctrl+T and the + button: what you pick then opens in a new tab). It
searches bookmarks, open tabs, history, commands and web suggestions, ranked by `shared/engine.js` (what you
use and open comes first, most of all for what you typed to find it), and also:

- tabs you closed (`<` for only those): one you pick comes back where it was, with its back and forward;
- tabs open on your other computers (`&`), while Sync shares tabs;
- downloads (`~`), by file name: a pick opens the file (asking first for one that runs programs, as the
  Downloads panel does); Ctrl+Shift+C copies where it is, and Shift+Delete takes it off the list;
- this window's other spaces, by name;
- pages you've read, by something they said (`"` for only those, with the words just as you type them): see "What pages
  said" below; a pick goes to those words in the page;
- your macros, by name (their whole name comes before anything else): see "Macros";
- a calculator (`shared/calc.js`; `=` for only the answer): sums and conversions ("15% of 240", "100 + 10%", "2^10",
  "5 km to mi", "72 f in c", "3 cups in ml", "1.5 GB in MB", "255 to hex"), worked out in decimals and, where it can be,
  exactly (`shared/exact.js`: 1/2 + 1/3 is 5/6, √72 + √2 is 7√2, sin 60° is √3/2). Settings → Launcher → Calculator says
  which of the two comes first; the other is in the line under it. The answer is the first row and Enter copies it (in the
  launcher: the address bar searches what you typed, "what is 2+2?" too). It's a parser of its own, so nothing typed is
  ever run as code, and a plain number, a date, a phone number, a version number or a search like "24/7" isn't taken for a sum;
- equations (`shared/solve.js`, read in when the first one's typed): one unknown (linear to any power up to 16 with every
  real solution and the others, fractions, roots, absolute values, powers, logarithms and angles, "for 0 <= x < 2pi"),
  inequalities, lines, circles, ellipses, parabolas and hyperbolas (turned ones too) with their centers, foci, asymptotes and
  the rest a line each, functions of x (where they cross the axes, turning points, asymptotes), several equations at once,
  a formula for one of its letters ("solve v = pi r^2 h for h"), and `factor`, `expand` and `simplify`. A solution is only
  shown when it fits what was typed when it's put back in; one that was looked for by trying says between which numbers.
  "e=mc^2", "x=5" and "2x4" are searches, and "y=sin(x)" is a function though there's no number in it;
  Under the answer there's a graph (`shared/plot.js` works out its lines, `ui/js/graph.js` draws them), with where the curves
  cross, turn and meet marked and, where you point, how high they are; Settings → Launcher → Calculator → Graphs turns it off;
- before you type, a web address you copied (unless it's the page you're on).

While you're on a web search in the results, by the arrow keys or by pointing at it, its text is in the box, as in
other browsers: type on to add to it. That goes for suggestions and for searches you've made before (a page of Google's
results, or your own search engine's, in history, bookmarks or a tab: `searchedFor` in shared/engine.js). Going on to anything else, or back up, brings back what you typed. A pointer
that's only resting where results come up changes nothing, nor does passing over them on the way to another (60 ms on
one), and while an input method is in the middle of a word the box is left alone. The results stay those for what you
typed until you type on, and the suggestions that still fit are there at once then. The address bar does the same;
Settings → Launcher → "Put the web search you're on in the box" turns it off.

Each source has its weight, how many of its results show and its prefix in Settings → Launcher → Sources.
Where Enter opens a result is Settings → Launcher → Opening results, for each set of keys held with it.
Opened with Ctrl+T, Enter on its own opens a new tab whatever it's set to, and a key set to "This tab"
(Shift+Enter, by default) opens in the tab you were on; before 0.51, Ctrl+T made every key's "this tab" the
new one.

### Glow

Settings → Look & feel → Glow is one light, in the theme's colors (its accent, its second accent and the third color of
the window's aurora), and it marks where you are:

- what you point at, or the keyboard is on: its name and its icon light up, in the window (buttons, tabs, menus' rows,
  bookmarks, the launcher's results) and in Bifrost's pages, in the accent or in a color of its own (a tab group's, a
  space's, a site's on the start page, a theme's; red for what deletes), and its icon moves the way it acts (reload turns, back
  steps back); the edge of the card you're in is lit round the pointer, and the light goes along with it;
- what you're on: the tab in front, the page you work in beside another, the field you type in, the setting you've
  changed, the section of Settings you're looking at;
- what you opened: a menu, a popover, suggestions, the find bar and a notification have a lit edge; what waits for you
  (the launcher, a dialog, Ctrl+Tab's list) has three lights circling its edge;
- what's going on: two lights run round the address bar while the page in front loads, once that has taken 0.3 seconds, and
  it flashes when the page is in (where there's no address bar on screen, a bar with a glow runs over the page instead); a
  notification's time runs out along its foot; a tab that plays has bars that move; a button flashes once when its download
  is done or its page is bookmarked;
- what just happened, once: two lights run round what opened, from where you opened it, one each way; one goes across a tab
  that opens in the background, and through the sidebar to the space you go to; the launcher's mark sends a ring out with
  each key.

Glow strength, under it, is how much of the color there is: Soft, Bright or Neon (`--glow-s` and `--glow-e` in
common/base.css; the few looks everything lit is made of are functions there: `--lit-text`, `--lit-icon`, `--lit-ink`, which keeps lit
letters at 4.5:1 or more on every theme, `--glow`, `--edge`). A name too long for its place still ends in dots, but isn't cut off where its
light is: its box clips 16 pixels out (`overflow-clip-margin`).

It goes to the next place from the last one (a tab's bar along the list, the edge of a split view from the side you came
from), and what opens unrolls from where you opened it. A click counts from the first frame: only a copy of the panel's
background unrolls, under what's in it (common/light.js `unroll`: what a clip hides can't be clicked).

Nothing moves while the window waits, but a playing tab's bars. The lights turn only while what they circle is open and in use: left alone for 15
seconds, or with the window in the background, they rest. The compositor turns them (a layer turning under a
ring-shaped mask), so nothing is painted again, and `tests/e2e/core.mjs` and `light.mjs` check what runs. (Lights
round the whole page as it loads were tried: all of it is drawn again for every frame then, and on a computer without a
graphics card pages came in 55 ms later.) Still keeps
the lights in place, as animations being off, the system asking for less motion, the launcher's own animations being off
and a computer drawing its windows without a graphics card do (src/main/perf.js; `BIFROST_NO_CARD=1` plays that); Off
takes it all away, as the "use as little memory as possible" profile does. "Turn glow on or off" (a command in the
launcher, and Glow in the menu) switches it, and back to how it was. Shortcuts show as keycaps, one per key, wherever
they're shown.

Look & feel → "Fade while you type": the sidebar and the toolbar fade back from the third letter you write in a page (in
its text boxes and editors, not in a search field), and are back at once when the pointer moves, when you stop for four
seconds and when you go anywhere else (src/ui/js/typing.js; the page's side of it is `setupTyping` in src/preload/tab.js).

The start page's clock can be a dial (Settings → Start page → Clock → Look, and in the page's own Customize): the time in a
ring of 60 ticks that light up with the seconds, one step a second, and not at all while the page is hidden.

### Peek

Shift+click a link (or "Peek at link" in its menu) and its page opens over the one you're on (`ui/js/peek.js`): Esc, Ctrl+W
or a click beside it closes it, Enter keeps it as a tab, and its split button puts it beside the page. Esc and Enter are the
page's first, and yours while you're writing in it. It's a tab that isn't in the list yet (`S.peek`), whose `<webview>` is in
the stage like any other, so keeping it doesn't load it again; it belongs to the tab it was opened from, and goes out of
sight with it. Back, reload, find, zoom, bookmarking and the like work on it while it's there. A link that turns out to be a file leaves no
window behind. What you've written in one isn't lost: closing the tab it's over asks first, and with another peek in another
tab it becomes a tab itself. Settings → Tabs → "Shift+click a link" has the new window it opened before.

### What's playing

The sound in a tab you're not looking at has a player at the foot of the sidebar (`ui/js/media.js`): pause, next and previous
(ten seconds on or back where a site has none), position, volume, mute, and its tab. In a narrow sidebar and with tabs across
the top it's a button that opens it. A page says what it plays (`preload/tab.js` setupMedia) from the moment something does;
nothing is watched before. A silent video, or a sound under 8 seconds, isn't "playing"; nor is a call, whose sound comes live
from the others in it. What a site plays in an element that isn't in its page, and the next and previous it gives the system's media keys, are only within reach of the page's own world,
so two functions there (`setActionHandler`, `play`) are wrapped to know of them. A private window's covers, and its tabs'
icons, come through that window's own session (`main/protocol.js`), so nothing of them is kept on this computer.

A site's icon is taken as it loads and kept (`main/icons.js`), shown from there, and asked for again if it didn't come. One the
window can't get, because the site gives it only to its own pages or to somebody signed in, comes through your session.
`bifrost://…/_/favicon`, `/_/icon` and `/_/ext-icon` answer Bifrost's windows and pages only: a web page's `<img>` would learn
where you've been from them.

A video you leave playing, in full screen too, goes on in a small window of its own (picture-in-picture) and back into its tab when you return;
closing that window stops it, and its "back to tab" brings its tab to the front. On a tiling desktop it's a window
like any other, tiled unless a rule floats it; its title is `Picture in picture`. On Hyprland 0.55 and later:
`hl.window_rule({ match = { title = "^Picture in picture$" }, float = true, pin = true })`.

Sponsors in YouTube's videos are skipped, and marked on the progress bar (`main/sponsors.js`), with a way back; one you go
into yourself plays. Where they are is what [SponsorBlock](https://sponsor.ajay.app)'s community has marked (its database is
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)). Its server isn't told which video it's about: it gets
the first four characters of the SHA-256 of its id, and answers for the hundred or so marked videos that share them. Settings → Tabs →
Sound and video has all three, and what else to skip (self-promotion, reminders to subscribe, intros, end cards, recaps, the
parts of music videos without music).

### Video speed

How fast videos and sounds play, on any site: the gauge in the address bar (it says the speed when it isn't the usual), in the
sidebar's player and in a video's right-click menu opens the box (`ui/js/speed.js`) with speeds to pick, small steps and a
number to type. A speed is kept for the site you're on, for this tab, or for every site; the narrowest one there is counts. On a
page with a video in sight: D and A faster and slower, S normal, G held three times as fast, Z and X five seconds back and on
(with Shift, a frame), Shift+W marks a spot, W goes back to it and R repeats from it, Shift+F full screen. The keys (all of them
can be changed in Settings → Tabs → Video speed) are never taken while you're typing, on sites with keys of their own
(`media.speed.skipSites`), or where Vim keys are on.

The page's part is `preload/tab.js` setupSpeed: it asks `main/speed.js` once something has a video or a sound, before it starts,
and nothing before that. A speed you pick in the site's own menu becomes yours; one the site puts back by itself is undone, and a
site that keeps at it is shown its own number while yours plays. YouTube's player is told, so its menu and captions go along.
Something live isn't played faster than it happens, only until it has caught up. Silent pictures that go round are left alone.
Extensions that set every video's speed themselves, again and again (Global Speed, Video Speed Controller), have it to themselves
while they're on: the box says so, and turns one off for you if you'd rather have Bifrost's.

### Screenshots

Ctrl+Shift+S puts a still of the page over it (`ui/js/shot.js`): drag over the part you want, move it or pull its edges, and draw on
it: arrows, boxes, a pen, words, and blurring. Enter takes all that's visible, and Enter again copies it and keeps it in
Pictures/Bifrost Screenshots; Ctrl+C only copies. What's blurred is replaced by a few big averages of what was there, in the
picture too: nothing of it can be worked out again. "Whole page" is taken a screenful at a time, each from its place on the page
without going there (`main/guests.js` fullPageCapture), and can be marked up the same way. Before that it's gone through once,
behind its still, so what a page leaves out till you're near it (pictures that load then, parts that fade in) is there; after,
it's where it was. A macro's screenshot step asks nothing.

### Your tabs as they were

History → Tabs shows what you had open, by day (`main/tab-history.js`, `pages/history/tabs.js`), and brings any of it back: what
isn't open any more to where it was, one space of it, or all of it as a window of its own with its groups and splits. It's noted
every ten minutes while it changes, just before three or more tabs go at once, and as Bifrost closes: all of the last day is kept, then
an hour's worth for a week and a day's for two months (Settings → Privacy & security). It's on this computer only, without private
windows, and part of your history: what you delete there leaves it too.

### Links without their tracking

An address you copy, from the address bar, a menu, the launcher or a site's own "Copy link" button, leaves out what's in it only to
follow you (`shared/links.js`): campaign tags, click ids, who shared it, and the hop through another site's counter. The rest stays as
it was, to the letter; an address signed as a whole isn't touched, nor is an affiliate's tag. A link that had some offers "Copy whole
link address" too. Text you select and copy yourself is copied as it is. Off in Settings → Privacy & security.

### Cite page

Right-click a page → Cite page (or "Cite this page" from the launcher; it has no key until you give it one) copies its MLA 9
citation, the way debate cards start:

    Doe 24 (Doe, Jane. “Why the Fed Raised Rates Again.” The Daily Ledger, 5 Mar. 2024, www.example.com/fed. Accessed 28 Dec. 2026.) [Professor of economics at Purdue University]

`shared/cite.js` reads what the page says of itself (its JSON-LD, its meta tags, a journal's `citation_` ones, and then what
it shows: the headline, the byline, the date near them), and makes the citation: names turned round, titles in capitals as MLA
has them, the publisher when it isn't the site itself, volume, pages and DOI for a journal, the channel for a YouTube video,
what a PDF says of itself. What the author is comes from the page, or from their own page on the same site when the article
doesn't say (`main/cite.js` reads it then, and only then). An organization is cited by its whole name, and what's written after
somebody's ("for CNN", "Senior Reporter", "in Washington") isn't taken for part of it. Reader view is cited as the article it
shows, and a translated page at its own address. The site's name is in italics where that can be pasted. What a page
doesn't say is left out, never guessed, and you're told; Edit puts it right before you paste it.

### Servers that ask for a password themselves

Routers, cameras, home servers and proxies that sign you in with the browser's own box (HTTP Basic, Digest, NTLM) get one
(`main/http-login.js`, `ui/js/prompts.js`): it says which server it is and nothing the server says of itself, waits for its tab
to be in front, says when a password was wrong, and warns when it would go over the network unencrypted. Pictures and scripts from
another site don't get to ask. The network keeps what you typed until Bifrost quits, or until you clear cookies; it isn't written
down.

### Pages you watch

Alt+Shift+W, or right-click something on a page and "Tell me when this changes…": a price, a grade, "Sold out", the newest of a list;
or all of the page. You're asked what to tell you of (anything in it, a price going below something, words turning up or going)
and how often to look, from every minute to once a day; while that's on screen, Bifrost has already had its first look, so what it
can't see by itself (the results of a search, a site that wants to know you're human) is said then, and watched in its own tab
instead. When something changes there's a notification, a bell on the toolbar until you've seen it, and a click on either opens the
page with what's new lit up. bifrost://watching has them all, with what changed and when. It works while Bifrost is open; what
changed while it was closed is told soon after it starts. Private windows have none of it. Settings → Tabs → Pages you watch.

Each look (`main/watch-look.js`) loads the page in a view that's in no window, with your sign-ins and your ad blocker, behind
everything else; it makes no sound, opens and saves nothing, answers no question and isn't in your history. It's read
(`preload/watch.js`) as you'd see it: its lines, without what's hidden or beside it ("Customers also bought"), once it has
stopped changing. A part is found again by several names for it, by what its row or card is called, by its label. Whether that's
news is for `shared/watch-text.js`: ages, counts, clocks and another order aren't, a price that moved is. Something different is
only told once a second look, seconds later, says so too; what came and went between the two is that page's own noise, and is
learned. A page that asks you to sign in, or is down, is never taken for a change: you're told if it stays that way. Nothing runs, and
none of it is read, while nothing's watched.

### Zap

Alt+Shift+Z, or "Zap this…" in a page's menu: point at anything, click, and it's gone from that site for good. ↑ and ↓ take
more or less of it, A all like it, the wheel scrolls the page, and Esc is done. The pointer, the keys and the light are the
window's (`ui/js/zap.js`, on `ui/js/point.js`, which watching a page uses too), over the page, which hears nothing of them; what's under a place, and a selector that finds it
again, comes from a script run in the page meanwhile (`preload/zap.js`): an id, a kind of element, a class the site named
itself rather than one its tools made up, else its place in the nearest thing that has a name. A box that covers the page and
stops it scrolling leaves it scrolling again.

Each is a line in Settings → Privacy & security → "My filters" (`example.com##.thing`), with Undo when it happens and "Bring
back" in the site's popover (which can be undone too, and takes only this site out of a line that's for others as well). Such
lines, a site and a plain selector, are part of what a page is styled with from its first paint (`main/zap.js`), whether ads
are blocked there or not; the ad blocker's engine only has the rest of My filters (and those for what's drawn `::before` or
`::after` something), so it isn't built again for them. A private window keeps nothing: what's zapped there is back when the page is loaded again.

### Macros

One key, or a word in the launcher, for several things (Settings → Macros, `ui/js/macros.js`): go to a space, open pages,
put them side by side, group them, and any of Bifrost's commands. "From what's open" makes one of the space you're in. A page
that's open already is used rather than opened twice, so running one again brings you back to it as it was.

### What pages said

The launcher also finds a page by something it said (`main/page-text.js`). A page you've had in front of you for six seconds
is read, while it's idle, by a walk through its text that lays nothing out; its words are kept in `pages.db` in the profile, on
this computer only (Sync doesn't have them), and both keeping and searching them is done on a thread of its own (SQLite's
FTS5; with 5,000 pages, 2 ms to keep one and 10 to 50 ms to search). At most 8,000 pages or 80 million characters, the oldest
going first. Never from a private window, a page that asks for a password or a card, a bank or a sign-in page, a search
engine's results, or a site under "Sites whose words aren't kept" (mail and messages, to begin with), nor what you've typed. It goes with your history when you
clear that or part of it, with a site when you leave that out, and altogether when it's turned off (Settings → Privacy &
security → "Remember what pages say"); what goes is written over in the file, not just marked as gone. How it gets to the
words in a page (`#:~:text=…`) stays out of the address bar and of your history.

### YouTube's ads

How YouTube's ads are taken out is in `src/shared/youtube-rules.json`: which of its answers are held
(`hold`), which kind each is (`answers`), what's done to each kind (`edits`: `rename` JSON keys, `prune` items
from lists, `replace` a pattern in the player's script, `inside` the object a script names), what's hidden
and pressed in its pages and which of YouTube's own switches they get another way (`page`), and how a video is asked for
without ads (`ask`). Bifrost looks at this file on `main` a minute after it starts and every six
hours (and with Settings → Privacy & security → Update filter lists now), and takes a copy with a higher
`version` at once, in tabs already open too. So when YouTube changes something (a key's name, an address, the
wording of its player's check, what a request has to say), change the file, raise `version` (the date and a count: 2026122701), run
`node tests/unit/youtube-edit.test.mjs` and `youtube-ask.test.mjs`, and push to `main`: no new version of Bifrost is needed, and none is
made (package.json hasn't changed). The rules are data, checked before they're used: a file with anything in
it that a version of Bifrost doesn't know is refused whole, and that version keeps the rules it has (`ask` and
`page.switches`, new in 0.55.0, are passed over by older ones). They only apply to YouTube's own sites.

A watch page you go to isn't held till all of it is there: YouTube sends its start at once and the rest, a megabyte with
the player's data in it, up to half a second later, and nothing showed till then. Its own tab changes the data as the page's
script hands it over, before anything of YouTube's has read it (`pageData` in src/preload/adblock.js, by the same `rename` rules:
in the page's own world, a property that's ours till the script gives it its value and then the one the script would have made;
youtube-edit.js `inPage` says whether the rules in use ask for no more than that, else pages are held as before). The script's text is
left alone: it can still be on its way when it's first seen, and a page whose policy is Trusted Types won't run one that was changed then.
A page asked for by the page you're on is still held. Measured on YouTube, in turn in one browser: a watch page's first paint
812 → 648 ms, its search box 1268 → 1038, its video's title 1927 → 1710.

Its videos are asked for without ads (`src/main/youtube-ask.js`; Settings → Privacy & security → Start YouTube videos
right away). YouTube chooses a video's ads as it answers for its data, and its servers then hold the video back for
about as long as they'd have played, whether anything plays them or not, so with the ads only taken out of the answer
a video starts seconds late. The request says none are wanted instead: a few bytes after its own `params`
(`ask.params`, in the order they're tried: the first is what ad blockers' lists use too, the second half of it). What
comes back is the same but for the ads and three things (compared field by field on YouTube), which are put right: it
says to start without sound, it doesn't say the small player is allowed, and the player would tell YouTube the video
had played by itself rather than that you opened it (your history, where you stopped); what it tells is what it told
before. A request is only changed once YouTube has put ads in an answer (never for Premium), and not for Shorts or
previews.

The answer is looked at before the page gets it: one that isn't OK is asked for again as the page made it, one with
ads all the same the next way (a redirect to the same address, held again as it goes out, so the page only sees the
last answer), and a way that fails for two videos in a row isn't used again till the next start. A video that then
gets nothing at all for 7 seconds is loaded again, asked for another way. A video opened by its address has its data
in its page, where nothing could be asked: its player loads it again as soon as it's ready, unless some of it has come
by then, and if YouTube won't answer for it a second time the player gets what the page had. With no way left, all is
as it was before: the ads taken out, the start late.

And they're asked for by themselves (`page.switches`: YouTube's own `web_streaming_watch`, off). It would otherwise
answer a click with the video's data and the rest of the page in one: the video's part there in under a tenth of a
second and the rest half a second later, and an answer can only be held whole.

Measured on YouTube, 0.54.0's way and this in turn in one browser, 19 times each, with the one video it gives a test
machine without signing in: from the click till it plays, 1.2 to 1.7 seconds in 0.54.0, or 5.2 to 14.8 when YouTube
held it back (7 of the 19), and 0.4 to 0.7 now, every time (0.4 to 0.8 with YouTube left as it is, when it had no ad
to show); opened by its address, 1.1 to 2.0, or 5.2 to 10.4 when held back (7 again), and 1.1 to 3.1 now, half of them
within 1.6.

How fast (medians over several runs; compare two versions one after the other on the same machine, the
numbers move with what else it's doing):

```
xvfb-run -a node tests/bench/startup.mjs [runs] [--fresh] [--history=<pages>] [--tabs=<n>] [--each] [--root=<another checkout>]
xvfb-run -a node tests/bench/pageload.mjs [runs] [--only=default,bare] [--no-ads] [--set=<setting>=<value>] [--root=<another checkout>]
```

`startup` starts Bifrost with a profile that's been used (its ad blocker's lists built and kept) and prints
when the window was shown, when its UI had loaded and when the first page was in (and when the window's own
scripts had run and it had first been drawn, as the window saw it: the main process's events about it wait while it's
busy starting the rest), then the marks Bifrost keeps itself (src/main/timing.js; `BIFROST_TIMING=1` prints them on any start). `pageload` loads a local page
of about 200 requests over five origins in a tab, as Bifrost comes, with the ad blocker off, and with nothing
of Bifrost's on the requests (the floor); `--set` tries a setting (`--set=appearance.glow=off`). `--root` measures another
checkout (an older version) the same way, and `BENCH_JSON=1` prints every run's numbers for a script to put together.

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
styles-missed.json), and its own pages are left to the style (Google's search pages, which it does well).

Reading a big stylesheet is most of the time this takes: YouTube's is 3.2 MB, 22,000 rules, a quarter of a second of its
page. So what its rules come to is kept (`src/main/readings.js`: per site, up to 400 stylesheets or 40 MB, in memory and in the
profile's Readings folder, which goes with cached files; a private window's in memory only), and the next page that uses
it doesn't read it again: a site's own file by its address, how many rules it has, what three of them say and its size, and
only when it came from the browser's cache (one downloaded fresh is read again and replaces it); a `<style>` or another
site's stylesheet by a hash of all of its text. A page can't always say at once whether it had the file (its timing is a moment
late, and has its first 250 files only): then what's kept is used, and it's read again if it turns out to have been
downloaded. What the site's values became in the palette is kept with it, and the icons an earlier page asked for come at once,
so a stylesheet is written once and not again with its icons in. Measured on YouTube, 0.54.0's way and this in turn in one
browser: its home page's first paint 528 → 388 ms, a watch page's 928 → 692, the search box there 1508 → 1143 (as a page
without all this: 404, 648 and 1038).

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

## On a Mac

Shortcuts are kept the same on every computer: in one ("Ctrl+Shift+T"), `Ctrl` is the Command key on a Mac and `Meta`
the Control key, so yours sync and work with the key that does there what Ctrl does elsewhere. Where Macs have their own
(⌘[ to go back, ⌥⌘I for developer tools, ⌃⌘F for full screen), those are the defaults (`MAC_KEYS` in
src/shared/defaults.js), and what Bifrost says of keys has their Mac names (`keyText`: "⌘T opens the launcher").

The menu bar (src/main/menubar.js) has Bifrost's commands with their shortcuts as you've set them. A key goes to the
page first, or the box you're typing in, and to the menu when that had no use for it, as in any browser there: so every
shortcut is in the menu, the ones with no place in it as items that don't show (full screen's item is macOS's own, at
the end of View). Tab, window and space shortcuts still go to Bifrost before the page, and ⌘Q always quits. Closing the
last window leaves Bifrost running; a click on its Dock icon, a link from another app or ⌘N brings your tabs back (when
it's set to start with them).

The window's own buttons are the system's, over the top left corner: what's there leaves them room (browser.css, "A
Mac's"), they sit in the middle of the toolbar whatever its height, and with an auto-hiding top bar they go and come
back with it.

Chromium doesn't say when fingers leave the touchpad; macOS does, with the scrolling, and a small program of Bifrost's
(tools/mac/touchpad.m) listens for it while Bifrost is in front, so swipes go back the moment you let go. Two fingers
moving apart or together make the page bigger or smaller, unless the page does something with them (a map). Downloads
are marked as from the web (`com.apple.quarantine`), which Electron doesn't do, so macOS checks a program before it
first runs. A site you let use the camera or microphone also needs macOS to let Bifrost: it asks once, and after a no
there Bifrost says so and opens System Settings. Screen sharing uses macOS's own picker (macOS 15 and newer).

Bifrost.app is signed without an Apple developer certificate ("ad hoc"), so macOS doesn't open it the first time: press
Done (not Move to Trash), then System Settings → Privacy & Security → Open Anyway. macOS ties what you've let an app use
(the camera) to its exact signature, which covers every file in it. So updates of Bifrost's own files don't go into
Bifrost.app: they go to `~/Library/Application Support/Bifrost/App/<version>`, and Bifrost.app starts the newest there
is (src/main/newer.js). A newer Electron replaces Bifrost.app whole, by a shell script once Bifrost has quit; macOS then
asks about the camera again. Where macOS doesn't let that happen (App Management), Bifrost says so and tries again only
when you ask.

## Releases

A new version in package.json reaching main (or a version tag, `v1.2.3`, matching package.json) runs
`.github/workflows/release.yml` on a Windows runner: `tools/release.mjs` builds both installers, the
portable zip and the update files on castlabs' Electron (with Widevine), signs them for Widevine with the
castlabs EVS account in the repository's secrets (`EVS_ACCOUNT_NAME`, `EVS_PASSWD`), `tools/drm-check.mjs`
checks that protected video plays (on the first start, which installs Widevine, and on the next, which doesn't
wait for it: it prints how long that start took), `tools/notify-check.mjs` that the portable build's notifications reach
Windows (it says what it found in the log; it doesn't hold up a release), `tools/open-check.mjs` that a PDF, a
page and a link opened with Bifrost open in it, running or not (Windows asked as Explorer asks it, for a path
with spaces), and the release is published with RELEASE_NOTES.md. Bifrost's updater
(src/main/updater.js) reads the newest release's latest.json: when only Bifrost's own files changed it
downloads just those, otherwise the installer or the portable builds, and the helpers in tools/win swap
them in when Bifrost restarts.

Its `linux` job, on an Ubuntu runner, builds Bifrost for Linux at the same time with `tools/release-linux.mjs`: castlabs' Linux runtimes (checked against their SHASUMS256.txt),
Bifrost put together on each (tools/assemble.cjs, layout `linux`: the profile in ~/.config/Bifrost, Electron's
fuses turned off as in the portable builds; Linux builds aren't signed for Widevine, castlabs signs only
Windows and macOS ones), and for each a `.tar.gz` (a Bifrost folder) and an AppImage (AppImage's static type2
runtime, release 20251108, checked; tools/linux/AppRun runs Bifrost without Chromium's sandbox where the
system turns off unprivileged user namespaces, as Ubuntu 24.04 does), plus `Bifrost-<v>-linux-app.zip` and
the Linux part of latest.json. `tools/linux/smoke.mjs` starts the .tar.gz's Bifrost and the AppImage under
Xvfb (their window, their app menu entry), and the `webstyles` and `light` suites, `behavior`'s launcher steps and `core`'s
auto-hiding bars run on the files the .tar.gz has, on
castlabs' Linux runtime as it comes (`BIFROST_APP`: the build's own runtime has `--inspect` switched off, which
the test driver needs; once more if a step fails; it doesn't hold up the Linux builds). The Windows job then publishes those with its own (`tools/release.mjs --linux=`); if the linux job fails, the
release goes out without them.

Its `mac` job, on a Mac (Apple silicon), builds Bifrost.app for both kinds of Mac with `tools/release-mac.mjs`: castlabs'
Mac runtimes (checked), Bifrost put into each with its name, icon and what its Info.plist tells macOS, signed for Widevine
and then for macOS (castlabs' signature has to be there first), a `.dmg` to install from (dmgbuild, tools/mac/dmg.py) and a
`.zip` for updates each, plus `Bifrost-<v>-mac-app.zip` and the Mac part of latest.json. `tools/mac/smoke.mjs` installs the
.dmg's Bifrost into Applications, starts it with a link and gives it another and a file, and `tools/drm-check.mjs` plays
protected video in it; `mac-intel` does the same with the Intel build on an Intel Mac. If either fails, the release goes out
without the Mac builds; when GitHub had no Mac free for them, it waits for "Re-run failed jobs" in Actions.

On Linux, Bifrost puts itself in your app menu as it starts (~/.local/share/applications/bifrost.desktop,
its icon in ~/.local/share/icons/hicolor; src/main/default-browser.js), pointing at the folder or AppImage
it runs from. Its window's class is `Bifrost` (and its Wayland app id `bifrost`: package.json's
desktopName). It runs natively on Wayland on a Wayland desktop, through XWayland with Settings → Advanced → "Run
natively on Wayland" off. Wayland says nothing of where the pointer is outside a window, so there the
auto-hiding bars follow the window's own pointer events, strips along its edges and what each page says as the
pointer leaves it (src/main/edges.js, src/ui/js/flyouts.js); on X11 and Windows Bifrost polls the pointer. On
Linux either way, the pointer going on out of the window past a bar's edge (into a tiling desktop's gap or panel)
brings the bar out and keeps it there till the pointer's back. It updates itself where it's yours to write in: the .tar.gz's folder takes Bifrost's own files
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
node tools/release-mac.mjs [--sign]       # dist/mac: the Mac builds (on a Mac, with Xcode's command line tools and
                                          # dmgbuild from pip; --no-dmg without it)
node tools/mac/make-picture.mjs           # the picture behind the .dmg's window
```

The zip holds `Install Bifrost.cmd`: on the user's PC it downloads the Electron runtime (castlabs' build,
with Widevine) for x64 and ARM64, checks the published checksums, and builds portable Bifrost (one folder,
both builds) and both installers. Those aren't signed for Widevine (Netflix won't play); release builds are.

## License

GPL-3.0-or-later. Bundled components keep their own licenses (see src/vendor), and so do the filter lists in
assets/adblock: EasyList and EasyPrivacy, uBlock Origin's and Peter Lowe's lists, and HaGeZi's DNS
blocklists (https://github.com/hagezi/dns-blocklists, GPL-3.0).
