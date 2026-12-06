# Scratch (not for main): where Docs' "Open a file" picker comes from: the addresses Docs' scripts build for it.
set -u
mkdir -p ~/pk && cd ~/pk
curl -sSL -A 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36' -o edit.html 'https://docs.google.com/document/d/14YBYKgk-uSfjfwpKFlp_omgUq5hwMVazy_M965s_1KA/edit' || echo "failed edit"
ls -la edit.html
grep -o 'https://[^"'"'"' ]*\.js[^"'"'"' ]*' edit.html | sed 's/\\u003d/=/g; s/\\u0026/\&/g' | sort -u | head -20 > js.txt
cat js.txt | cut -c1-200
i=0; while read u; do i=$((i+1)); curl -sSL -o "s$i.js" "$u" || echo "failed $u"; done < js.txt
ls -la *.js | head
echo '--- picker addresses'
grep -ho '[a-zA-Z0-9./:_-]*picker[a-zA-Z0-9./?=_&-]*' *.js edit.html | sort | uniq -c | sort -rn | head -60
echo '--- picker hosts'
grep -ho '"[^"]*//[a-z.]*google[a-z.]*\.com/picker[^"]*"' *.js edit.html | sort -u | head
grep -ho "[a-z.]*\.google\.com/picker" *.js edit.html | sort | uniq -c
