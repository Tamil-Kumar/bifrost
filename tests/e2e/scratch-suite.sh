mkdir -p /tmp/out /tmp/el
R=$(node -p "require('./package.json').engines.electron"); A=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64); Z=~/cache/electron-v$R-darwin-$A.zip
mkdir -p ~/cache; [ -f "$Z" ] || curl -sSfL --retry 3 -o "$Z" "https://github.com/castlabs/electron-releases/releases/download/v${R/+/%2B}/electron-v${R/+/%2B}-darwin-$A.zip"
unzip -q -o "$Z" -d /tmp/el
clang -O2 -framework ApplicationServices -o /tmp/macinput tests/e2e/tools/macinput.c
clang -O2 -fobjc-arc -framework AppKit -o assets/bin/touchpad-mac tools/mac/touchpad.m
echo mode 1920 1080 | /tmp/macinput; screencapture -x /tmp/out/screen-0.png; sips -g pixelWidth /tmp/out/screen-0.png | tail -1; osascript -l JavaScript -e 'ObjC.import("AppKit"); $.NSWorkspace.sharedWorkspace.frontmostApplication.localizedName.js'
npm install --no-save --no-package-lock --prefix /tmp/pw playwright-core@1.63.0 > /dev/null
export NODE_PATH=/tmp/pw/node_modules ELECTRON=/tmp/el/Electron.app/Contents/MacOS/Electron MACINPUT=/tmp/macinput OUT=/tmp/out PROFILES=/tmp/profiles
cd tests/e2e
(i=0; while sleep 15; do i=$((i+1)); [ $i -gt 24 ] && break; screencapture -x /tmp/out/screen-$i.png; done) &
for q in $1; do
  s=${q%%@*}; only=""; [ "$s" != "$q" ] && only=$(echo "${q#*@}" | tr '_' ' ')
  echo "== $s $only"; (ONLY="$only" node $s.mjs > /tmp/out/$s.log 2>&1 & p=$!; (sleep 1500; kill $p 2>/dev/null) & wait $p);
  grep -v "SharedImage\|MaxListeners\|TASK_CATEGORY\|TASK_SUPPRESSION" /tmp/out/$s.log | tail -150
done
if [ -n "$LLDB_TOO" ] || echo "$1" | grep -q rawfull; then LLDB=1 node scratch-rawfull.mjs 2>&1 | tail -20; cat /tmp/out/lldb-rawfull-Esc.log | tail -150; fi
sleep 8; ls -la ~/Library/Logs/DiagnosticReports /Library/Logs/DiagnosticReports 2>&1 | tail -20; cp -r ~/Library/Logs/DiagnosticReports /tmp/out/reports 2>/dev/null; cp -r /Library/Logs/DiagnosticReports /tmp/out/reports-all 2>/dev/null; true
