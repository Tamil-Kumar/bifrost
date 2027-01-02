set -x
mkdir -p /tmp/out
python3 -m pip install --break-system-packages --quiet dmgbuild castlabs-evs 2>&1 | tail -2
node tools/release-mac.mjs --out=/tmp/mac ${EVS_ACCOUNT_NAME:+${EVS_PASSWD:+--sign}} 2>&1 | tail -40
ls -la /tmp/mac; cat /tmp/mac/mac.json
clang -O2 -framework ApplicationServices -o /tmp/macinput tests/e2e/tools/macinput.c; (echo mode 1920 1080; sleep 1) | /tmp/macinput
for look in Light Dark; do
  if [ $look = Dark ]; then defaults write -g AppleInterfaceStyle Dark; else defaults delete -g AppleInterfaceStyle 2>/dev/null; fi
  killall Finder; sleep 4
  open /tmp/mac/Bifrost-*-mac-arm64.dmg; sleep 9; screencapture -x /tmp/out/dmg-$look.png
  osascript -e 'tell application "Finder" to close every window'; hdiutil detach /Volumes/Bifrost* -force; sleep 2
done
defaults delete -g AppleInterfaceStyle
# installed from it, as you would, and protected video
hdiutil attach -nobrowse -readonly /tmp/mac/Bifrost-*-mac-arm64.dmg; ls -la /Volumes/Bifrost*; rm -rf /Applications/Bifrost.app; ditto /Volumes/Bifrost*/Bifrost.app /Applications/Bifrost.app; hdiutil detach /Volumes/Bifrost* -force
codesign --verify --deep --strict --verbose=2 /Applications/Bifrost.app; codesign -dvv /Applications/Bifrost.app 2>&1 | head; cat /Applications/Bifrost.app/Contents/Resources/build.json
find /Applications/Bifrost.app -name "*.sig"
node tools/drm-check.mjs /Applications/Bifrost.app --timeout=120 2>&1 | grep drm-check | tail -12
# what macOS says of one that came from the web
xattr -w com.apple.quarantine "0081;$(printf %x $(date +%s));Safari;$(uuidgen)" /Applications/Bifrost.app; open /Applications/Bifrost.app; sleep 8; screencapture -x /tmp/out/blocked.png
true
