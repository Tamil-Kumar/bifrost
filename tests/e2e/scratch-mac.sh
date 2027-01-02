set -x
mkdir -p /tmp/out
sw_vers; uname -m; csrutil status; system_profiler SPDisplaysDataType | head -30
python3 --version; which dmgbuild hdiutil iconutil
A=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64)
clang -O2 -framework ApplicationServices -o /tmp/macinput tests/e2e/tools/macinput.c && echo allowed | /tmp/macinput
node tools/release-mac.mjs --arch=$A --no-dmg --keep --out=/tmp/mac 2>&1 | tail -30
ls -la /tmp/mac
mkdir -p /tmp/el && unzip -q -o ~/cache/electron-v*-darwin-$A.zip -d /tmp/el
mkdir -p /Applications && ditto -x -k /tmp/mac/Bifrost-*-mac-$A.zip /Applications && ls /Applications | grep -i bifrost
codesign -dvvv /Applications/Bifrost.app 2>&1 | head -30
spctl -a -vv /Applications/Bifrost.app; echo "spctl $?"
iconutil -c iconset -o /tmp/out/icon.iconset tools/mac/Bifrost.icns && ls -la /tmp/out/icon.iconset
npm install --no-save --no-package-lock --prefix /tmp/pw playwright-core@1.63.0 > /dev/null
export NODE_PATH=/tmp/pw/node_modules ELECTRON=/tmp/el/Electron.app/Contents/MacOS/Electron MACINPUT=/tmp/macinput OUT=/tmp/out PROFILES=/tmp/profiles
cd tests/e2e && for s in scratch-mac.mjs; do node $s 2>&1 | tail -150; done
true
