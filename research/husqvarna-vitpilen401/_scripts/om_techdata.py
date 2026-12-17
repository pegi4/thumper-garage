#!/usr/bin/env python3
"""Cut the technical-data chapter (engine, capacities, chassis, electrical, tyres, fork, shock;
not the torque tables) out of each owner's-manual text layer and write a compact key/value dump.
Run: python3 -I _scripts/om_techdata.py   (reads text/*_OM.txt / *_BA.txt made by pdftotext -layout)
Writes text/om-techdata/<doc>.txt and text/om-techdata.json (raw key -> value strings per doc)."""
import json, os, re, glob
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
T = os.path.join(ROOT, 'text')
os.makedirs(os.path.join(T, 'om-techdata'), exist_ok=True)
out = {}
for f in sorted(glob.glob(os.path.join(T, '*_en_*.txt'))):
    doc = os.path.basename(f)[:-4]
    lines = open(f, encoding='utf-8', errors='replace').read().split('\n')
    # page numbers from form feeds
    page = 1; pl = []
    for ln in lines:
        pl.append(page); page += ln.count('\f')
    start = next((i for i, l in enumerate(lines) if re.search(r'Design\s+1-cylinder 4-stroke', l)), None)
    if start is None:
        print('no techdata', doc); continue
    end = next((i for i in range(start, len(lines)) if re.search(r'^\s*\d+(\.\d+)?\s+(CLEANING|SUBSTANCES|SUBSTANCE|STANDARDS|AUXILIARY)', lines[i])), min(len(lines), start + 900))
    seg = []
    for i in range(start - 2, end):
        l = lines[i].replace('\f', '')
        if not l.strip() or 'motorcycle-manual.com' in l:
            continue
        seg.append('p%03d| %s' % (pl[i], l.rstrip()))
    open(os.path.join(T, 'om-techdata', doc + '.txt'), 'w').write('\n'.join(seg) + '\n')
    kv = {}
    for s in seg:
        m = re.match(r'p(\d+)\|\s{0,12}(\S.*?\S)\s{2,}(\S.*)$', s)
        if m:
            kv.setdefault(m.group(2), {'v': m.group(3).strip(), 'pdfPage': int(m.group(1))})
    out[doc] = kv
    print(doc, 'lines', len(seg), 'kv', len(kv))
json.dump(out, open(os.path.join(T, 'om-techdata.json'), 'w'), indent=1, ensure_ascii=False)
