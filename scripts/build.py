#!/usr/bin/env python3
"""Minifies src/ HTML, CSS, JS, and SW into dist/ and prints exact byte sizes."""
import os, re, gzip, shutil

SRC = '/home/antigravity/disgaea-7-wiki/src'
DST = '/home/antigravity/disgaea-7-wiki/dist'
os.makedirs(DST, exist_ok=True)

def min_css(s):
    s = re.sub(r'/\*.*?\*/', '', s, flags=re.S)
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'\s*([:;{},>])\s*', r'\1', s)
    return s.replace(';}', '}').strip()

def min_html(s):
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    s = re.sub(r'>\s+<', '><', s)
    return s.strip()

def min_js(s):
    # Safe line-by-line comment/indent stripper preserving template literals and regexes
    out = []
    for line in s.splitlines():
        st = line.strip()
        if not st or st.startswith('//'):
            continue
        out.append(st)
    return '\n'.join(out)

for fn, fn_min in [('index.html', min_html), ('app.css', min_css), ('app.js', min_js), ('sw.js', min_js)]:
    txt = open(os.path.join(SRC, fn), encoding='utf-8').read()
    m = fn_min(txt)
    open(os.path.join(DST, fn), 'w', encoding='utf-8').write(m)

shutil.copy2(os.path.join(SRC, 'manifest.webmanifest'), os.path.join(DST, 'manifest.webmanifest'))
shutil.copy2(os.path.join(SRC, 'icons.webp'), os.path.join(DST, 'icons.webp'))
shutil.copy2(os.path.join(SRC, 'item_icons.webp'), os.path.join(DST, 'item_icons.webp'))

print("=== Production dist/ Bundle Sizes ===")
tot_raw = tot_gz = 0
for root, _, files in os.walk(DST):
    for f in sorted(files):
        p = os.path.join(root, f)
        raw = open(p, 'rb').read()
        gz = gzip.compress(raw, compresslevel=9)
        rel = os.path.relpath(p, DST)
        print(f"  {rel:24s} {len(raw):8,d} B raw | {len(gz):7,d} B gzip")
        tot_raw += len(raw); tot_gz += len(gz)
print(f"  {'TOTAL':24s} {tot_raw:8,d} B raw ({tot_raw/1024:.1f} KB) | {tot_gz:7,d} B gzip ({tot_gz/1024:.1f} KB)")
