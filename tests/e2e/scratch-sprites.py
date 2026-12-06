# Scratch (not for main): what's in Google's icon sprites. python3 scratch-sprites.py <files...>
# An SVG: its root, its tags, its colors (how often each), and its top-level pieces (each an icon?) by their
# colors: grays only (dark, light), colored, both; a few of each. A PNG or GIF: SHOT lines, to look at.
import sys, re, collections, base64, os
import xml.etree.ElementTree as ET

ATTR = re.compile(r'\b(fill|stroke|stop-color|flood-color|color)\s*=\s*([\'"])([^\'"]*)\2', re.I)
PROP = re.compile(r'\b(fill|stroke|stop-color|flood-color)\s*:\s*([^;\'"}<>]+)', re.I)

def parse(c):
    c = c.strip().lower()
    m = re.fullmatch(r'#([0-9a-f]{3,8})', c)
    if m:
        h = m.group(1)
        if len(h) in (3, 4): h = ''.join(x * 2 for x in h)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    m = re.fullmatch(r'rgba?\(([^)]*)\)', c)
    if m:
        p = [x for x in re.split(r'[\s,/]+', m.group(1)) if x]
        try: return tuple(int(float(x)) for x in p[:3])
        except Exception: return None
    return {'black': (0, 0, 0), 'white': (255, 255, 255)}.get(c)

def kind(rgb):
    r, g, b = rgb
    if max(r, g, b) - min(r, g, b) < 24:
        return 'dark' if (r + g + b) / 3 < 140 else 'light'
    return 'color'

def colors(s):
    return [m.group(3) for m in ATTR.finditer(s)] + [m.group(2) for m in PROP.finditer(s)]

for f in sys.argv[1:]:
    name = os.path.basename(f)
    data = open(f, 'rb').read()
    print(f'=== {name} {len(data)}B')
    if data[:5] == b'<?xml' or b'<svg' in data[:400]:
        s = data.decode('utf8', 'replace')
        root = re.search(r'<svg\b[^>]*>', s)
        print('root', root.group(0)[:400] if root else None)
        tags = collections.Counter(m.group(1) for m in re.finditer(r'<([a-zA-Z][\w:-]*)', s))
        print('tags', tags.most_common(14))
        cs = collections.Counter(c.strip().lower() for c in colors(s))
        print('colors', len(cs), cs.most_common(30))
        st = re.search(r'<style[^>]*>([\s\S]{0,400})', s)
        if st: print('style', st.group(1)[:400].replace('\n', ' '))
        print('class= used', len(re.findall(r'\bclass\s*=', s)), 'use', len(re.findall(r'<use\b', s)), 'symbol', len(re.findall(r'<symbol\b', s)))
        try:
            t = ET.fromstring(data)
        except Exception as e:
            print('XML error', e); continue
        kids = list(t)
        print('top-level pieces', len(kids), collections.Counter(k.tag.split('}')[-1] for k in kids).most_common(5))
        by = collections.defaultdict(list)
        for k in kids:
            text = ET.tostring(k, encoding='unicode')
            ks = set()
            for c in colors(text):
                rgb = parse(c)
                if rgb is not None and c.strip().lower() not in ('none', 'transparent'): ks.add(kind(rgb))
            key = '+'.join(sorted(ks)) or 'none'
            by[key].append((k, text))
        for key, items in sorted(by.items(), key=lambda kv: -len(kv[1])):
            print(f'-- pieces {key}: {len(items)}')
            for k, text in items[:3]:
                a = {x: k.attrib.get(x) for x in ('id', 'x', 'y', 'width', 'height', 'viewBox', 'fill') if k.attrib.get(x) is not None}
                cc = collections.Counter(c.strip().lower() for c in colors(text))
                print('   ', k.tag.split('}')[-1], a, 'colors', dict(cc.most_common(6)), 'len', len(text), '|', re.sub(r'\s+', ' ', text[:260]))
        # how the pieces sit (sizes, steps)
        ys = [(k.attrib.get('x'), k.attrib.get('y'), k.attrib.get('width'), k.attrib.get('height')) for k in kids[:12]]
        print('first pieces at', ys)
    else:
        b64 = base64.b64encode(data).decode()
        print('SHOTSTART sprite ' + name)
        for i in range(0, len(b64), 4000): print('SHOT ' + b64[i:i + 4000])
        print('SHOTEND')
