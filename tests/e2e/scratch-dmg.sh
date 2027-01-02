set -x
mkdir -p /tmp/out
python3 -m pip install --break-system-packages --quiet dmgbuild castlabs-evs 2>&1 | tail -2
node tools/release-mac.mjs --out=/tmp/mac ${EVS_ACCOUNT_NAME:+${EVS_PASSWD:+--sign}} 2>&1 | tail -40
ls -la /tmp/mac; cat /tmp/mac/mac.json
clang -O2 -framework ApplicationServices -o /tmp/macinput tests/e2e/tools/macinput.c; echo mode 1920 1080 | /tmp/macinput
cat > /tmp/dark.c <<'C'
#include <stdlib.h>
extern void SLSSetAppearanceThemeLegacy(int);
int main(int c, char **v) { SLSSetAppearanceThemeLegacy(atoi(v[1])); return 0; }
C
clang -o /tmp/dark /tmp/dark.c -F/System/Library/PrivateFrameworks -framework SkyLight
for look in Light Dark; do
  /tmp/dark $([ $look = Dark ] && echo 1 || echo 0); sleep 3
  open /tmp/mac/Bifrost-*-mac-arm64.dmg; sleep 9; screencapture -x /tmp/out/dmg-$look.png
  hdiutil detach /Volumes/Bifrost -force; sleep 2
done
/tmp/dark 0
# installed from it, as you would
node tools/mac/smoke.mjs /tmp/mac/Bifrost-*-mac-arm64.dmg --shot=/tmp/out/smoke.png
security find-generic-password -s "Bifrost Safe Storage" 2>&1 | head -3; security dump-keychain 2>/dev/null | grep -i "bifrost" | head
codesign -dvv /Applications/Bifrost.app 2>&1 | head -12; cat /Applications/Bifrost.app/Contents/Resources/build.json
find /Applications/Bifrost.app -name "*.sig"
node tools/drm-check.mjs /Applications/Bifrost.app --timeout=120 2>&1 | grep drm-check | tail -12
# what macOS says of one that came from the web
xattr -w com.apple.quarantine "0081;$(printf %x $(date +%s));Safari;$(uuidgen)" /Applications/Bifrost.app; open /Applications/Bifrost.app & sleep 9; screencapture -x /tmp/out/blocked.png
true
