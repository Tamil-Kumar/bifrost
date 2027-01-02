set -x
PACK=move MAC=none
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
npm install --no-save --no-package-lock --prefix /tmp/pw playwright-core@1.63.0 > /dev/null
export NODE_PATH=/tmp/pw/node_modules ELECTRON=/tmp/el/Electron.app/Contents/MacOS/Electron MACINPUT=/tmp/macinput OUT=/tmp/out PROFILES=/tmp/profiles
echo mode 1920 1080 | /tmp/macinput
clang -O2 -fobjc-arc -framework AppKit -o assets/bin/touchpad-mac tools/mac/touchpad.m
mkdir -p /tmp/keys && cp tests/e2e/scratch-keys.cjs /tmp/keys/main.js && echo '{"name":"keys","main":"main.js"}' > /tmp/keys/package.json && $ELECTRON /tmp/keys 2>&1 | grep keys
cd tests/e2e && MORE=1 node scratch-raw.mjs 2>&1 | tail -60; ELECTRON=/Applications/Bifrost.app/Contents/MacOS/Bifrost PARTS=$PACK node scratch-pack.mjs 2>&1 | grep -v SharedImage | tail -90; PARTS=$MAC node scratch-mac.mjs 2>&1 | grep -v SharedImage | tail -150
true
