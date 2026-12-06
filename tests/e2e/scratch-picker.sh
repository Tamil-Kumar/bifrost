# Scratch (not for main): Docs' "Open a file" picker (docs.google.com/picker) as it's served without signing in: where
# it goes, its HTML, its stylesheets, and what's in them that Bifrost may not read (light-dark(), color-mix(),
# relative colors, shadow roots).
set -u
mkdir -p ~/pk2 && cd ~/pk2
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36'
for u in 'https://docs.google.com/picker?protocol=gadgets&origin=https%3A%2F%2Fdocs.google.com&title=Open%20a%20file&hl=en' 'https://docs.google.com/picker/v2/home?protocol=gadgets&origin=https%3A%2F%2Fdocs.google.com&hl=en'; do
  echo "=== $u"
  curl -sS -A "$UA" -o p.html -w 'status %{http_code} final %{url_effective} redirects %{num_redirects}\n' -L "$u"
  ls -la p.html; head -c 1500 p.html | tr '\n' ' ' | cut -c1-1500; echo
  echo '--- stylesheets'; grep -o '<link[^>]*stylesheet[^>]*>' p.html | head; grep -o 'https://[^"'"'"' ]*\.css[^"'"'"' ]*' p.html | sort -u | head
  echo '--- style blocks'; grep -c '<style' p.html
  echo '--- colors functions'; grep -o 'light-dark([^)]*)\|color-mix([^;]*\|rgb(from[^;]*\|attachShadow[^;]\{0,60\}\|prefers-color-scheme[^{]\{0,40\}' p.html | sort | uniq -c | sort -rn | head -20
  echo '--- bodies'; grep -o '<body[^>]*>' p.html | head -2; grep -o 'class="[^"]*picker[^"]*"' p.html | sort -u | head -20
  cp p.html "page-$(echo $u | md5sum | cut -c1-6).html"
done
