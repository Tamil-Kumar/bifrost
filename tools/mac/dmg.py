# The installer's window: Bifrost, and your Applications folder to drag it to (the picture behind them: make-picture.mjs).
# For dmgbuild; tools/release-mac.mjs runs it:
#   python3 -m dmgbuild -s tools/mac/dmg.py -D app=<Bifrost.app> -D pictures=tools/mac Bifrost <file.dmg>
import os.path

app = defines['app']  # noqa: F821 (dmgbuild's -D)
pictures = defines['pictures']  # noqa: F821

format = 'ULMO'  # (the smallest; macOS 10.15 and newer open it)
filesystem = 'HFS+'
files = [app]
symlinks = {'Applications': '/Applications'}
icon = os.path.join(pictures, 'Bifrost.icns')
background = os.path.join(pictures, 'dmg.png')  # (and dmg@2x.png)
window_rect = ((220, 160), (660, 462))  # (its title bar counts)
default_view = 'icon-view'
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
arrange_by = None
icon_size = 112
text_size = 13
icon_locations = {os.path.basename(app): (160, 184), 'Applications': (500, 184)}
