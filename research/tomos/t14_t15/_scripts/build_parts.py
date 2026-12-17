"""Build parts.json from parts/_parsed_raw.json (OCR text layer of 5 obnovi.si catalogues) + 4L wiki transcription.
python3 -I _scripts/build_parts.py   (cwd research/tomos/t14_t15)"""
import json, re, collections, sys, os
sys.path.insert(0, '_scripts')
from catalogues import CATS

raw = json.load(open('parts/_parsed_raw.json'))
CLEAN = re.compile(r'^\d{3}\.\d{3}$')

# ---------- 4L (NL) rows from tomosforum wiki transcription ----------
w = open('raw/tomosforum/4L_exploded_technische_gegevens.wikitext', encoding='utf-8').read()
rows4l = []; sec = None; secno = 0; gif = None
for line in w.splitlines():
    m = re.match(r"^'''Exploded view (.+?) Tomos 4L\d?'''", line)
    if m: secno += 1; sec = m.group(1); gif = None; continue
    m = re.match(r'^\[\[Bestand:(.+?)\]\]', line)
    if m and sec: gif = m.group(1); continue
    if not sec: continue
    m = re.match(r'^\s*(-{2,3}|\d{1,3})\s*(\d{3}\.\d{3})\s+(.+?)\s*$', line)
    if m:
        ref = '—' if m.group(1).startswith('-') else m.group(1)
        rows4l.append(dict(catalogue='TF4L', section=secno, sectionTitle=sec, ref=ref, partNo=m.group(2), name_nl=m.group(3), diagram=gif))

# ---------- clean part-number universe ----------
universe = collections.Counter()
for c, rows in raw['rows'].items():
    for r in rows:
        if CLEAN.match(r['partNoNorm']): universe[r['partNoNorm']] += 1
for r in rows4l: universe[r['partNo']] += 1

def candidates(rawtok):
    a, b = re.split(r'[.,"\'\u2019:]', rawtok, maxsplit=1) if re.search(r'[.,"\'\u2019:]', rawtok) else (rawtok[:-3], rawtok[-3:])
    def cls(ch):
        if ch.isdigit(): return ch
        return {'u':'(?:0\\d|\\d)','U':'(?:0\\d|\\d)','M':'(?:0\\d|\\d)','m':'(?:0\\d|\\d)','@':'(?:0\\d|\\d)','W':'(?:0\\d|\\d)','w':'(?:0\\d|\\d)',
                'B':'[38]','O':'0','o':'0','Q':'0','D':'0','A':'0','a':'0','C':'0','c':'0','l':'1','I':'1','i':'1','t':'1','j':'1','J':'1',
                'g':'9','S':'5','s':'5','Z':'2','z':'2','G':'6','b':'6','?':'\\d','$':'\\d','v':'(?:0\\d|\\d)'}.get(ch, '\\d')
    pat = '^' + ''.join(cls(ch) for ch in a) + r'\.' + ''.join(cls(ch) for ch in b) + '$'
    rx = re.compile(pat)
    return sorted(p for p in universe if rx.match(p))

GLOSS = [(r'vijak', 'Screw'), (r'matica', 'Nut'), (r'podlo[zž]ka', 'Washer'), (r'tesnil', 'Gasket/seal'), (r'le[zž]aj', 'Bearing'),
         (r'vzmet', 'Spring'), (r'zati[cč]', 'Pin'), (r'pokrov', 'Cover'), (r'okrov', 'Housing/case'), (r'gred', 'Shaft'), (r'zobnik', 'Gear'),
         (r'bat', 'Piston'), (r'valj', 'Cylinder'), (r'glava', 'Head'), (r'plo[sš][cč]a', 'Plate'), (r'cev', 'Tube/pipe'), (r'tulec|tulka|tuljka|pu[sš]a', 'Bush/sleeve'),
         (r'svetilk|[zž]aromet', 'Lamp'), (r'[zž]arnic', 'Bulb'), (r'kolo', 'Wheel'), (r'pla[sš][cč]', 'Tyre'), (r'zra[cč]nic', 'Inner tube'), (r'[sš]pic', 'Spoke'),
         (r'plati[sš][cč]e', 'Rim'), (r'veriga', 'Chain'), (r'veri[zž]nik|veri[zž]no kolo', 'Sprocket'), (r'sedež|sedez', 'Seat'), (r'rezervoar', 'Fuel tank'),
         (r'blatnik', 'Mudguard'), (r'okvir', 'Frame'), (r'vilice', 'Fork'), (r'krmil', 'Handlebar'), (r'ro[cč]aj', 'Grip'), (r'ro[cč]ica', 'Lever'),
         (r'bovden', 'Cable'), (r'uplinja[cč]', 'Carburettor'), (r'[sš]oba', 'Jet'), (r'glu[sš]nik', 'Silencer'), (r'stojalo', 'Stand'), (r'blažilec|blazilec', 'Shock absorber'),
         (r'stikalo', 'Switch'), (r'sirena|trobl', 'Horn'), (r'sve[cč]ka', 'Spark plug'), (r'kabel|vodnik', 'Cable/lead'), (r'nalepka|znak', 'Decal/badge')]
def gloss(sl):
    if not sl: return None
    s = sl.lower()
    for rx, en in GLOSS:
        if re.search(rx, s): return en
    return None

def slug(s): return re.sub(r'[^a-z0-9]+', '_', s.lower().replace('č','c').replace('š','s').replace('ž','z')).strip('_')[:40]

# fiche files (diagram pages exported by export_fiche.py)
fiche_index = json.load(open('fiche/index.json')) if os.path.exists('fiche/index.json') else {}

assemblies = []; stats = collections.Counter(); pn_cats = collections.defaultdict(set)
for cid, meta in CATS.items():
    rows = raw['rows'][cid]
    for r in rows:
        pn = r['partNoNorm']
        if CLEAN.match(pn):
            r['_pn'] = pn; r['_pnHow'] = 'ocr-clean' if r['partNoRaw'] == pn else 'ocr-normalised'
        else:
            c = candidates(r['partNoRaw'])
            hx = re.match(r'^([uUMm@])(4|27|26|25)[.,](\d{3})$', r['partNoRaw']) or re.match(r'^([uUMm@]|0B|C8|81|B1|CB)(1)[.,](\d{3})$', r['partNoRaw'])
            if len(c) == 1: r['_pn'] = c[0]; r['_pnHow'] = 'ocr-resolved-unique-candidate'
            elif hx and len(c) == 0:
                pre = {'4': '044', '27': '027', '26': '026', '25': '025', '1': ('031' if hx.group(1) in 'uUMm@' else '081')}[hx.group(2)]
                r['_pn'] = pre + '.' + hx.group(3); r['_pnHow'] = 'ocr-heuristic (u/M/@ read as 0x; 044/027/026/025/031 standard-part prefixes)'
            else: r['_pn'] = None; r['_pnHow'] = 'unresolved (%d candidates: %s)' % (len(c), ','.join(c[:5]))
        if r['_pn']: pn_cats[r['_pn']].add(cid)
for r in rows4l: pn_cats[r['partNo']].add('TF4L')

for cid, meta in CATS.items():
    rows = raw['rows'][cid]
    bysec = collections.defaultdict(list)
    for r in rows: bysec[r['section']].append(r)
    for s, (sl, en, pages) in sorted(meta['sections'].items()):
        items = []; prev = 0; since = 0
        for r in bysec.get(s, []):
            # verify-t14_t15: refs are kept only when printed in the OCR text and in sequence; otherwise ref=None and
            # refGuess carries the old sequence guess (the old builder wrote the guess into ref, which shifted every
            # ref after a dropped row - e.g. PC14TL80 p.24 carb rows 10-30 were numbered 1-20).
            ref = r['ref']; refHow = 'ocr'; refGuess = None
            if ref not in (None, '—'):
                v = int(ref)
                if (prev < v <= prev + 12) or v == prev:
                    prev = v; since = 0
                else:
                    since += 1; refGuess = str(prev + since); ref = None
                    refHow = 'rejected (OCR ref %r out of sequence after %d)' % (r['refRaw'], prev)
            elif ref is None:
                if r['refRaw'] is None and r.get('name_sl') and re.search(r'kpl|cpl|garnitur|vgradni|ugradni', (r.get('name_sl') or '') + (r.get('name_en') or ''), re.I):
                    ref = '—'; refHow = 'assembly row (no ref printed)'
                else:
                    since += 1; refGuess = str(prev + since); refHow = 'not in OCR text layer (refGuess = sequence guess, unreliable when rows were dropped)'
            other = sorted(pn_cats.get(r['_pn'], set()) - {cid}) if r['_pn'] else []
            it = dict(ref=ref, refGuess=refGuess, partNo=r['_pn'], partNoRaw=r['partNoRaw'], name_sl=r.get('name_sl'), name_sr=r.get('name_sr'),
                      name_en=r.get('name_en') or gloss(r.get('name_sl')), name_en_source=('catalogue' if r.get('name_en') else ('derived-glossary' if gloss(r.get('name_sl')) else None)),
                      name_fr=r.get('name_fr'), qty=r['qty'], standardPart=bool(r['std']) or bool(r['_pn'] and r['_pn'][:3] in ('025','026','027','031','034','035','037','044','081')),
                      models=meta['models'], alsoInCatalogues=other, page=r['page'],
                      ocr=dict(partNo=r['_pnHow'], ref=refHow, qty=('ocr' if r['qty'] is not None else 'missing in OCR text layer - read the page image')),
                      verified=False)
            items.append(it)
            stats['rows'] += 1; stats['pn_' + r['_pnHow'].split(' ')[0]] += 1
            if r['qty'] is None: stats['qty_missing'] += 1
        diag = [f for f in fiche_index.get(cid, {}).get(str(s), [])]
        assemblies.append(dict(id='a_%s_%02d_%s' % (cid.lower(), s, slug(en)), catalogue=cid, section=s, title_sl=sl, title_en=en,
                               group=None, pdfPages=pages, diagrams=diag, models=meta['models'], items=items))
# 4L
bysec = collections.defaultdict(list)
for r in rows4l: bysec[(r['section'], r['sectionTitle'], r['diagram'])].append(r)
for (s, t, gif), rows in sorted(bysec.items()):
    assemblies.append(dict(id='a_tf4l_%02d_%s' % (s, slug(t)), catalogue='TF4L', section=s, title_nl=t, title_en=None, group=None,
        diagrams=['fiche/TF4L_' + gif] if gif else [], models=['nl_4l'],
        items=[dict(ref=r['ref'], partNo=r['partNo'], name_nl=r['name_nl'], qty=None, models=['nl_4l'],
                    alsoInCatalogues=sorted(pn_cats[r['partNo']] - {'TF4L'}), ocr=None, verified=False,
                    note='typed community transcription of the factory exploded-view list (tomosforum wiki); qty not transcribed') for r in rows]))
    stats['rows4l'] += len(rows)

# ---------- manual corrections (visual check) ----------
corr = json.load(open('parts/corrections.json'))
for a in assemblies:
    cid = a['catalogue']
    for fx in corr['fix']:
        for it in a['items']:
            if fx['catalogue'] == cid and it.get('page') == fx['page'] and it.get('partNoRaw') == fx['partNoRaw']:
                for k in ('partNo', 'qty', 'name_sl', 'name_en', 'ref', 'standardPart'):
                    if k in fx: it[k] = fx[k]
                it['correction'] = fx['why']
    for ad in corr['add']:
        if ad['catalogue'] != cid or ad['section'] != a['section']: continue
        if ad.get('replaceExisting'):
            a['items'] = [i for i in a['items'] if not (i.get('page') == ad['page'] and i.get('ref') == ad['ref'] and i.get('partNo') != ad['partNo'])]
        if any(i.get('partNo') == ad['partNo'] and i.get('page') == ad['page'] for i in a['items']): continue
        idx = next((k for k, i in enumerate(a['items']) if i.get('partNo') == ad['after']), len(a['items']) - 1)
        meta = CATS[cid]
        a['items'].insert(idx + 1, dict(ref=ad['ref'], refGuess=None, partNo=ad['partNo'], partNoRaw=None, name_sl=ad['name_sl'], name_sr=None, name_en=ad['name_en'],
             name_en_source='catalogue', name_fr=ad.get('name_fr'), qty=ad['qty'], standardPart=ad.get('standardPart', ad['partNo'][:3] in ('025','026','027','031','034','035','037','044')),
             models=meta['models'], alsoInCatalogues=sorted(pn_cats.get(ad['partNo'], set()) - {cid}), page=ad['page'],
             ocr=dict(partNo='added from page image (row missing in OCR text layer)', ref='image', qty='image'), verified=True))
    for key, q in corr['qtyByPage'].items():
        c, pg = key.split(':')
        if c != cid: continue
        for it in a['items']:
            if it.get('page') == int(pg): it['qty'] = q.get(it.get('partNo'), q['default']); it['ocr']['qty'] = 'image'
    for key, m in corr.get('refByPage', {}).items():
        c, pg = key.split(':')
        if c != cid: continue
        for it in a['items']:
            if it.get('page') == int(pg) and it.get('partNo') in m:
                it['ref'] = m[it['partNo']]; it['refGuess'] = None
                if it.get('ocr'): it['ocr']['ref'] = 'image'
    for it in a['items']:
        if it.get('page') in corr['pagesVerified'].get(cid, []):
            it['verified'] = True; it['verification'] = 'row checked against page image 2026-12-17'

GROUP = [('crankcase|blower|cylinder|piston|crankshaft|clutch|gearbox|gearshift|starter|carterdel|cilinder|versnelling|schakel', 'engine'),
         ('magneto|electrical|ontsteking|bekabeling|verlichting|headlamp|lamp', 'electrical'), ('carburet|carburateur', 'fuel'),
         ('exhaust|silencer|uitlaat', 'exhaust'), ('frame|mudguard|frame en', 'frame'), ('saddle|fuel tank|tank', 'bodywork'),
         ('swinging|absorber|achterbrug|shock', 'rear'), ('front fork|voorvork|handlebar|stuur|cables', 'front'),
         ('wheel|wiel', 'wheels'), ('tools', 'hardware'), ('leg shield|carrier|footrest|trappers', 'bodywork')]
for a in assemblies:
    t = (a.get('title_en') or a.get('title_nl') or '').lower()
    for rx, g in GROUP:
        if re.search(rx, t): a['group'] = g; break

out = dict(
  family='t14_t15', title='Tomos Colibri 14 / 15 new generation, Sprint, 90 Electronic, Dutch 4L - parts catalogue rows',
  generated_by='_scripts/parse_catalogues.py + _scripts/build_parts.py', date='2026-12-17',
  catalogueSources=[dict(id=k, title=v['title'], url=v['url'], file=v['file'], text=v['text'], language=v['lang'], edition_year=v['year'], models=v['models'],
                         pages=None, nature='oem parts catalogue (factory scan with an OCR text layer by the uploader; obnovi.si)') for k, v in CATS.items()] +
    [dict(id='TF4L', title='Tomos 4L exploded views + parts lists, typed on wiki.tomosforum.nl page "4L Exploded View en technische gegevens"',
          url='https://wiki.tomosforum.nl/index.php?title=4L_Exploded_View_en_technische_gegevens', file='raw/tomosforum/4L_exploded_technische_gegevens.wikitext',
          language='nl', models=['nl_4l'], nature='community transcription of factory exploded views (verified=false)')],
  partNumberConventions=dict(
    format='Tomos factory code NNN.NNN (6 digits, dot after 3rd). Standard (JUS/DIN) hardware carries an N mark in the catalogues and codes starting 025/026/027 (screws), 031 (nuts/washers), 034 (split pins), 035 (needle/roller bearings), 037 (pins), 044 (bought-in: bearings, tyres, seals, bulbs, plugs).',
    colour='No colour suffix exists in Tomos codes. Painted parts (frame, tank, mudguards) have one code per colour in later catalogues; in these 1970s catalogues painted parts usually appear with a single code, so colour alternatives are NOT encoded - see colours.json.',
    qty='"Kosov / Qty / Komada" column. The OCR text layer often drops the quantity digit; qty=null then, read the fiche page.',
    assemblyRows='Rows without a reference number (printed as an em dash) are complete assemblies (kpl./cpl.) or kits.'),
  ocrCaveat=('Rows are parsed from the OCR text layer embedded in the scanned PDFs (Canon SC1011 scan, iLovePDF OCR). A visual check of PC14TL80 p.44 (front wheel) found 2 of 33 rows dropped by the earlier parser, one clean-looking wrong number (205.763 read as 245.763) and qty missing for 30 of 33 rows. '
             'All rows are therefore verified=false. Cross-catalogue agreement (alsoInCatalogues) is the main confidence signal: a code found by OCR in 2+ independent catalogues is very likely correct. '
             'verify-t14_t15 (2026-12-17) re-checked 6 more pages (131 printed rows: PC14TL80 p.24, PCE90 p.26/p.56, PC15SLC80 p.46/p.48, PCC15 p.66) against the page images: the old parser had dropped 19 of 131 rows (14 %), mostly right-aligned single-digit refs 1-9 (parser fixed: 62 rows recovered catalogue-wide), '
             'and the old builder had written sequence guesses into ref, so on PC14TL80 p.24 every ref 10-30 was shifted to 1-20 and on PCC15 p.66 refs 2-6 were wrong. ref is now null unless the printed ref was read (refGuess holds the old guess). '
             'Of the 112 rows the old parser kept, 104 part numbers were right, 6 were unresolved OCR tokens and 2 were clean-looking but wrong (427.053 for 027.053, 213.118 for 213.548). See VERIFICATION.md.'),
  assemblies=assemblies,
  verifiedPages=corr['pagesVerified'],
  totals=dict(verified_rows=sum(1 for a in assemblies for i in a['items'] if i.get('verified')), assemblies=len(assemblies), rows=stats['rows'] + stats['rows4l'], rows_obnovi=stats['rows'], rows_4l=stats['rows4l'],
              partNo_clean=stats['pn_ocr-clean'], partNo_normalised=stats['pn_ocr-normalised'], partNo_resolved=stats['pn_ocr-resolved-unique-candidate'],
              partNo_unresolved=stats['pn_unresolved'], qty_missing=sum(1 for a in assemblies if a['catalogue'] != 'TF4L' for i in a['items'] if i.get('qty') is None), ref_null=sum(1 for a in assemblies if a['catalogue'] != 'TF4L' for i in a['items'] if i.get('ref') is None),
              distinct_partNos=len(pn_cats), partNos_in_2plus_catalogues=sum(1 for v in pn_cats.values() if len(v) >= 2)),
  crossIndex={pn: sorted(c) for pn, c in sorted(pn_cats.items()) if len(c) >= 2},
)
json.dump(out, open('parts.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(out['totals'], indent=1))
