# Scratch (not for main): rules in Docs' and Sheets' stylesheets for buttons that are on (checked, selected,
# active) and their icons: which sheet of icons, or what color.
import re, sys
text = open(sys.argv[1], encoding='utf-8', errors='replace').read()
for block in text.split('}'):
    i = block.find('{')
    if i < 0: continue
    sel, body = block[:i].strip(), block[i + 1:]
    if re.search(r'checked|selected|-active|-on\b', sel) and re.search(r'docs-icon|toolbar', sel) and re.search(r'url\(|content|background|color|filter', body):
        m = re.search(r'url\(\s*["\']?([^"\')]+)', body)
        print('RULE', sel[-150:].replace('\n', ' '), '=>', (m.group(1).split('/')[-1][:70] if m else body.strip()[:140].replace('\n', ' ')))
