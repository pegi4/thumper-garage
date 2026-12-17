#!/usr/bin/env python3
"""Parse the born-digital Tomos factory parts catalogues (2010-2012, A24/A26/A34 types) into rows.

Run:  python3 -I _scripts/parse_catalogues.py <family_dir>
Reads  raw/**.pdf via `pdftotext -layout` (per page, form-feed split) - the PDFs are data only.
Writes _work/catalogue_rows.json  (one record per catalogue: models, sections, rows, unparsed lines).
"""
import json, os, re, subprocess, sys

FAM = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')

# catalogue id -> (pdf path relative to FAM, source id used in SOURCES.md)
CATS = {
    'streetmate45': ('raw/tomos-si-prenosi/236260-A26BBC-STREETMATE-45-Spare-parts-manuals.pdf', 'TSI-SM45'),
    'racing45_en': ('raw/tomos-si-prenosi/237320-A26BAF00-RACING-45.pdf', 'TSI-RAC45'),
    'racing_si': ('raw/tomos-si-prenosi/TOMOS-A26BAF00-RACING-SLO.pdf', 'TSI-RACSI'),
    'revival_ts45': ('raw/tomos-si-prenosi/TOMOS-236360-A26BBB-REVIVAL-TS-45-Spare-parts-manuals.pdf', 'TSI-REV'),
    'flexer25_si': ('raw/tomos-si-prenosi/TOMOS-236820-A24D-FLEXER-25-SI-Spare-parts-manual.pdf', 'TSI-FLX25'),
    'flexer25xl': ('raw/obnovi/Katalog_Flexer_25_XL.pdf', 'OBN-FLXXL'),
    'youngstr_xl': ('raw/tomos-si-prenosi/TOMOS-A26BAC-YOUNGSTR-XL-Spare-parts-manual.pdf', 'TSI-YXL'),
    'classic_xl': ('raw/tomos-si-prenosi/TOMOS-A34BAE-CLASSIC-XL-Spare-parts-manuals-NEW-LIGHT.pdf', 'TSI-CXL'),
    'standard25xl': ('raw/tomos-si-prenosi/TOMOS-A34DAA-STANDARD-25-XL-Spare-parts-catal.pdf', 'TSI-STD'),
    'quadro25ex': ('raw/tomos-si-prenosi/TOMOS-A34DAG-QUADRO-25-EX-Spare-parts-catalgue.pdf', 'TSI-QDR'),
}

PN = r'(?:\d{3}\.\d{3}|\d{5,6}[A-Z0-9]{0,4}|\d{6}\s?(?:LAK|S91|S92|C51|X91|M71|S01|GRU|KOM|Z51))'
ROW = re.compile(r'^\s{0,8}(?P<ref>\d{1,3}[a-z]?|-|\.)?\s+(?:(?P<flag>[0-9A-Za-z]{1,2}(?:[+/][0-9A-Za-z]{1,2})?)\s+)?'
                 r'(?P<pn>' + PN + r')\s+(?P<rest>\S.*?)\s*$')
QTOK = re.compile(r'^(?:\d{1,3}|\.|m|-|AR)$')
HDR = re.compile(r'(Part No\.|Šifra|Sifra)')


def pages(pdf):
    out = subprocess.run(['pdftotext', '-layout', pdf, '-'], capture_output=True, text=True, check=True).stdout
    return out.split('\f')


def toc_titles(pgs):
    titles = []
    for p in pgs[:3]:
        for ln in p.splitlines():
            m = re.match(r'^\s*([A-ZČŠŽ][A-ZČŠŽ ,.\-\'/]+?)\s*\.{5,}\s*(\d+)\s*$', ln)
            if m:
                titles.append((m.group(1).strip(), int(m.group(2))))
    return titles


def models(pgs):
    res = []
    for p in pgs[:4]:
        for ln in p.splitlines():
            m = re.match(r'^\s*(\d{6})\s+(A\d\d[A-Z0-9]{1,5})\s+(.+?)(?:\s{3,}([A-F]))?\s*$', ln)
            if m and 'Katalog' not in ln and 'manual' not in ln.lower():
                res.append({'typeCode': m.group(1), 'vinType': m.group(2), 'name': m.group(3).strip(), 'column': m.group(4)})
    seen, out = set(), []
    for r in res:
        k = (r['typeCode'], r['vinType'])
        if k not in seen:
            seen.add(k); out.append(r)
    return out


def parse(cid, rel, srcid):
    pdf = os.path.join(FAM, rel)
    pgs = pages(pdf)
    titles = toc_titles(pgs)
    title_set = {t for t, _ in titles}
    mods = models(pgs)
    rows, unparsed = [], []
    section, section_diag_page, cols = None, None, None
    for pi, p in enumerate(pgs, start=1):
        lines = p.splitlines()
        # section title page?
        for ln in lines[:6]:
            s = ln.strip()
            if s in title_set or (s and s.replace('  ', ' ') in title_set):
                if section != s:
                    section, section_diag_page = s, pi
        for ln in lines:
            if HDR.search(ln):
                # column letters at end of header
                m = re.search(r'((?:\s+[A-F])+)\s*$', ln)
                if m:
                    cols = []
                    base = m.start(1)
                    for mm in re.finditer(r'[A-F]', m.group(1)):
                        cols.append((mm.group(0), base + mm.start()))
                continue
            if not section or pi < 4:
                continue
            if ('reserves the right' in ln or 'Pridržujemo' in ln or 'Spare parts manual' in ln or 'Katalog rezervnih' in ln
                    or 'Spare parts catal' in ln or re.match(r'^\s*\d{1,2}\s*$', ln)):
                continue
            if not ln.strip():
                continue
            m = ROW.match(ln)
            if not m:
                st = ln.strip()
                # wrapped name continuation: text-only line, indented to the name column, directly after a row
                if rows and rows[-1]['page'] == pi and len(ln) - len(ln.lstrip()) >= 12 and not re.search(r'\d{6}', st) \
                        and st not in title_set and not re.match(r'^[A-F]$', st) and not st.startswith('TOMOS'):
                    prev = rows[-1]
                    parts = re.split(r'\s{4,}', st)
                    prev['name'] = (prev['name'] + ' ' + parts[0]).strip()
                    prev.setdefault('continued', []).append(ln.rstrip())
                    if len(parts) > 1 and 'nameEn' in prev:
                        prev['nameEn'] = (prev['nameEn'] + ' ' + parts[1]).strip()
                    continue
                if section and st and st not in title_set:
                    unparsed.append({'page': pi, 'line': ln.rstrip()})
                continue
            rest = m.group('rest')
            # split trailing qty tokens with positions
            toks = list(re.finditer(r'\S+', rest))
            qtoks = []
            while toks and QTOK.match(toks[-1].group(0)) and len(qtoks) < max(1, len(cols or [1])):
                qtoks.insert(0, toks.pop())
            name = rest[:toks[-1].end()].strip() if toks else rest.strip()
            if not toks:  # whole rest was qty-like: unlikely, keep as name
                name, qtoks = rest.strip(), []
            off = m.start('rest')
            qty = {}
            if cols:
                for qt in qtoks:
                    x = off + qt.start()
                    col = min(cols, key=lambda c: abs(c[1] - x))[0]
                    qty[col] = qt.group(0)
            else:
                if qtoks:
                    qty['A'] = qtoks[-1].group(0)
            ref = m.group('ref')
            if ref in ('-', '.'):
                ref = None
            nm_parts = re.split(r'\s{4,}', name)
            name_en = None
            if len(nm_parts) >= 2:
                name, name_en = nm_parts[0], ' '.join(nm_parts[1:])
            flag = (m.group('flag') or '').strip() or None
            rows.append({'section': section, 'diagramPage': section_diag_page, 'page': pi,
                         'ref': ref, 'flag': flag, 'partNo': re.sub(r'\s', '', m.group('pn')),
                         'name': name, **({'nameEn': name_en} if name_en else {}), 'qty': qty, 'raw': ln.rstrip()})
    return {'id': cid, 'pdf': rel, 'source': srcid, 'pages': len(pgs), 'toc': titles,
            'models': mods, 'columns': [c for c, _ in (cols or [])], 'rows': rows, 'unparsed': unparsed}


def main():
    os.makedirs(os.path.join(FAM, '_work'), exist_ok=True)
    out = {}
    for cid, (rel, srcid) in CATS.items():
        r = parse(cid, rel, srcid)
        out[cid] = r
        print(f"{cid:14s} pages={r['pages']:3d} toc={len(r['toc']):2d} models={len(r['models'])} cols={r['columns']} rows={len(r['rows'])} unparsed={len(r['unparsed'])}")
    json.dump(out, open(os.path.join(FAM, '_work', 'catalogue_rows.json'), 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
