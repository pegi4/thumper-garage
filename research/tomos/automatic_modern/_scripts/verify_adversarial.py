#!/usr/bin/env python3
"""Adversarial re-check of automatic_modern JSON against the locally saved sources.

Run from anywhere:  python3 -I research/tomos/automatic_modern/_scripts/verify_adversarial.py
Reads data only (pdftotext output via subprocess on the saved PDFs, HTML as text); never executes
downloaded content. Writes a machine-readable result to _work/verify_adversarial.json.
"""
import json, os, re, random, subprocess, html, collections

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
TOMOS = os.path.abspath(os.path.join(ROOT, '..'))
J = lambda p: json.load(open(os.path.join(ROOT, p), encoding='utf-8'))


def norm(s):
    s = html.unescape(s or '')
    s = s.replace('\u2019', "'").replace('\u2018', "'").replace('\u201d', '"').replace('\u2033', '"')
    s = s.replace('\u2013', '-').replace('\xa0', ' ')
    return re.sub(r'\s+', ' ', s).strip().lower()


def html_text(path):
    t = open(path, encoding='utf-8', errors='replace').read()
    t = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', t)
    t = re.sub(r'(?s)<[^>]+>', ' ', t)
    return norm(t)


_cache = {}
def text_for(e):
    s = e['source']; sid = s['id']; loc = s.get('loc') or ''
    key = None
    if sid == 'TSI-WEB12':
        m = re.search(r'raw/wayback/models/(\S+\.txt)', loc)
        key = os.path.join(TOMOS, 'raw', 'wayback', 'models', m.group(1)) if m else None
    elif sid == 'TSI-WEB17':
        m = re.search(r'en_([\w-]+)\.html', loc)
        key = os.path.join(ROOT, 'text', f'si2017_{m.group(1)}.txt') if m else None
    elif sid == 'TNL-WEB':
        m = re.search(r'/web/(\d+)/http://www\.tomos\.nl/pages/model/(\w+)', loc)
        key = os.path.join(ROOT, 'raw', 'tomos-nl', f'{m.group(2)}_{m.group(1)}.html') if m else None
    elif sid in ('TUSA-04', 'TUSA-07'):
        m = re.search(r'model=([\w-]+)', loc) or re.search(r'pages/model/(\w+)', loc)
        if m:
            slug = m.group(1).replace('-', '').replace('tomosst', 'st')
            cands = [f for f in os.listdir(os.path.join(ROOT, 'text')) if f.startswith('usa_' + slug + '_')]
            if sid == 'TUSA-04':
                cands = [f for f in cands if 'techdata_2004' in f or 'colors_2004' in f]
            else:
                cands = [f for f in cands if f.endswith('_2007.txt')]
            key = [os.path.join(ROOT, 'text', f) for f in cands]
    elif sid == 'TSI-KAT16':
        key = os.path.join(ROOT, 'text', 'KATALOG-2016.txt')
    elif sid == 'NL-KAT11':
        key = os.path.join(ROOT, 'text', 'Katalog_NL_2011_LR.txt')
    elif sid == 'TF-SMTUNE':
        key = os.path.join(ROOT, 'text', 'Streetmate_A55_Info_Tuning.txt')
    if key is None:
        return None
    keys = key if isinstance(key, list) else [key]
    out = ''
    for k in keys:
        if k not in _cache:
            if not os.path.exists(k):
                _cache[k] = None
            elif k.endswith('.html'):
                _cache[k] = html_text(k)
            else:
                _cache[k] = norm(open(k, encoding='utf-8', errors='replace').read())
        out += ' ' + (_cache[k] or '')
    return out if out.strip() else None


def quote_parts(q):
    # split multi-cell quotes ("a | b", "a ... b", "a / b" kept) into fragments that must each occur
    q = norm(q)
    parts = re.split(r'\s*(?:\|\||\||\.\.\.)\s*', q)
    return [p for p in parts if p]


def check_dimensions():
    d = J('dimensions.json')
    res = collections.Counter(); fails = []
    for i, e in enumerate(d['entries']):
        if e['tag'] in ('derived', 'estimated'):
            res['skipped_derived_estimated'] += 1; continue
        t = text_for(e)
        if t is None:
            res['no_local_text'] += 1; continue
        frags = quote_parts(e['source'].get('quote') or '')
        ok = all(f in t or f.replace(' ', '') in t.replace(' ', '') for f in frags)
        res['quote_found' if ok else 'quote_NOT_found'] += 1
        if not ok:
            fails.append((i, e['key'], e['member'], e['source']['id'], e['source'].get('quote')))
    return res, fails


_pages = {}
def page_text(pdf, page):
    k = (pdf, page)
    if k not in _pages:
        p = subprocess.run(['pdftotext', '-layout', '-f', str(page), '-l', str(page), os.path.join(ROOT, pdf), '-'],
                           capture_output=True, text=True, errors='replace')
        _pages[k] = p.stdout
    return _pages[k]


def check_parts(n=40, seed=20261217):
    p = J('parts.json')
    rows = [(c, a, r) for c in p['catalogues'] for a in c['assemblies'] for r in a['parts']]
    random.Random(seed).shuffle(rows)
    out = []
    for c, a, r in rows[:n]:
        pt = page_text(c['pdf'], r['pdfPage'])
        raw_on_page = r['raw'] in pt
        pn_in_raw = (r['partNo'] or '') in r['raw']
        qtys = [v for v in r['qty'].values()]
        tail = r['raw'].split()
        qty_ok = all(q in tail for q in qtys) if qtys else None
        out.append(dict(cat=c['id'], page=r['pdfPage'], ref=r['ref'], partNo=r['partNo'], name=r['name'][:40],
                        qty=r['qty'], rawOnStatedPage=raw_on_page, partNoInRaw=pn_in_raw, qtyTokensInRaw=qty_ok))
    return out


if __name__ == '__main__':
    res, fails = check_dimensions()
    parts = check_parts()
    out = dict(dimensions=dict(counts=res, failures=fails), partsSample=parts)
    os.makedirs(os.path.join(ROOT, '_work'), exist_ok=True)
    json.dump(out, open(os.path.join(ROOT, '_work', 'verify_adversarial.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('dimensions:', dict(res))
    for f in fails[:60]:
        print('  NOT FOUND', f)
    bad = [x for x in parts if not (x['rawOnStatedPage'] and x['partNoInRaw'] and x['qtyTokensInRaw'] is not False)]
    print('parts sample:', len(parts), 'problems:', len(bad))
    for x in bad:
        print('  ', x)
