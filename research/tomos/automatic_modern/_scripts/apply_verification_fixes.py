#!/usr/bin/env python3
"""Apply the corrections found by the adversarial verification pass (2026-12-17) to the family JSON.

Idempotent: run after build_outputs.py (which would otherwise undo these fixes):
    python3 -I _scripts/build_outputs.py && python3 -I _scripts/apply_verification_fixes.py
Every change is listed in VERIFICATION.md section "Adversarial pass". Reads/writes JSON only.
"""
import json, os, re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
VDATE = '2026-12-17'
WB = 'https://web.archive.org/web/'
URL_SM45 = WB + '20180820134151/http://www.tomos.si:80/wp-content/uploads/2016/12/236260-A26BBC-STREETMATE-45-Spare-parts-manuals.pdf?x80001'
URL_CXL = WB + '20180820133920/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34BAE-CLASSIC-XL-Spare-parts-manuals-NEW-LIGHT.pdf?x80001'
URL_YXL = WB + '20180820133915/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A26BAC-YOUNGSTR-XL-Spare-parts-manual.pdf?x80001'
URL_STD = WB + '20180820134054/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34DAA-STANDARD-25-XL-Spare-parts-catal.pdf?x80001'
URL_QDR = WB + '20180820134308/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34DAG-QUADRO-25-EX-Spare-parts-catalgue.pdf?x80001'
URL_RACSI = WB + '20180820134208/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A26BAF00-RACING-SLO.pdf?x80001'


def load(p):
    return json.load(open(os.path.join(ROOT, p), encoding='utf-8'))


def save(p, obj):
    with open(os.path.join(ROOT, p), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    print('wrote', p)


def vmark(e, status, note):
    """status: verified | corrected | unverifiable"""
    e['verification'] = {'status': status, 'by': 'adversarial verifier', 'date': VDATE, 'note': note}


# ------------------------------------------------------------------ parts.json
def fix_parts():
    p = load('parts.json')
    cats = {c['id']: c for c in p['catalogues']}
    log = []

    def rows(cid, partNo=None, page=None):
        for a in cats[cid]['assemblies']:
            for i, r in enumerate(a['parts']):
                if (partNo is None or r['partNo'] == partNo) and (page is None or r['pdfPage'] == page):
                    yield a, i, r

    def appl(c, qty):
        m = {x['column']: x['typeCode'] for x in c['models']}
        return [m[k] for k, v in qty.items() if k in m and v not in ('.', '-', '', None)]

    # 1) multi-line names: the continuation line printed ABOVE a part-number line belongs to that NEXT row
    #    (cells are bottom-aligned in these Excel-made PDFs; checked on the rendered page TSI-SM45 p.33).
    moves = [('streetmate45', 5, '237073'), ('streetmate45', 17, '243149'), ('streetmate45', 19, '031933'),
             ('revival_ts45', 5, '237073'), ('revival_ts45', 17, '243149'), ('racing_si', 8, '223421'),
             ('racing_si', 18, '243122'), ('flexer25_si', 7, '223435'), ('flexer25_si', 19, '234.658'),
             ('flexer25_si', 23, '236839'), ('flexer25xl', 11, '200175')]
    for cid, pg, pn in moves:
        for a, i, r in rows(cid, page=pg):
            if r['partNo'] != pn or not r.get('rawContinued') or i + 1 >= len(a['parts']):
                continue
            nxt = a['parts'][i + 1]
            cont = ' '.join(x.strip() for x in r['rawContinued'])
            base = re.sub(r'\s+', ' ', r['raw'])
            # previous row name = its own raw denomination only
            own = r['name'][: max(0, len(r['name']) - len(cont))].strip() if r['name'].endswith(cont) else r['name']
            r['name'] = own
            r['rawContinuedMovedToNext'] = r.pop('rawContinued')
            if not nxt['name'].startswith(cont):
                nxt['name'] = (cont + ' ' + nxt['name']).strip()
            nxt['rawPrecedingLine'] = cont
            nxt['nameFix'] = 'continuation line printed above this row moved here (verifier %s)' % VDATE
            log.append((cid, pg, pn, '->', nxt['partNo'], nxt['name'][:60]))
            _ = base

    # 2) the row whose first name line was left in unparsedLines
    for cid in ('streetmate45', 'revival_ts45'):
        for a, i, r in rows(cid, '236395', 33):
            r['name'] = 'REAR WHEEL Z31 WITH PARTS 2-26 WITHOUT PNEUM.'
            r['nameFix'] = 'first line "REAR WHEEL Z31 WITH PARTS 2-26 WITHOUT" was in unparsedLines (verifier %s; rendered page checked)' % VDATE
            log.append((cid, 33, '236395', 'name'))

    for a, i, r in rows('flexer25_si', '236839', 23):
        if r['name'] == '21,27)':
            r['name'] = 'PREDNJE VILICE-BRIGHT S.grund (z deli 1 do 21,27)'
            r['nameFix'] = 'first line was in unparsedLines (verifier %s)' % VDATE
            log.append(('flexer25_si', 23, '236839', 'name'))

    # 3) quantities lost by the parser (non-numeric or decimal qty tokens) - values read from the rendered pages
    qfix = [('streetmate45', '229740', 33, {'A': 'pair'}), ('streetmate45', '230952', 33, {'A': 'pair'}),
            ('revival_ts45', '229740', 33, {'A': 'par'}), ('revival_ts45', '230952', 33, {'A': 'par'}),
            ('flexer25_si', '230952', 29, {'A': 'par'}), ('flexer25_si', '230952', 31, {'A': 'par'}),
            ('classic_xl', '229740', 32, {'B': 'pair', 'C': 'pair', 'E': 'pair'}),
            ('classic_xl', '229740', 34, {'B': 'pair', 'C': 'pair', 'E': 'pair'}),
            ('classic_xl', '232733', 32, {'B': '36', 'C': '36', 'E': '36'}),
            ('classic_xl', '232733', 34, {'B': '36', 'C': '36', 'E': '36'}),
            ('streetmate45', '236373', 19, {'A': 'PAIR'})]
    for cid, pn, pg, q in qfix:
        for a, i, r in rows(cid, pn, pg):
            r['qty'] = dict(q)
            r['applicability'] = appl(cats[cid], r['qty'])
            r.pop('note', None)
            r['qtyFix'] = 'qty read from raw line / rendered page (verifier %s)' % VDATE
            log.append((cid, pg, pn, 'qty', q))
    for cid in ('streetmate45', 'revival_ts45'):
        for a, i, r in rows(cid, '236936', 33):
            if '104' in r['name']:
                r['qty'] = {'A': '1,309'}
                r['applicability'] = appl(cats[cid], {'A': '1'})
                r['qtyFix'] = ('qty printed "1,309": 236936 is bulk chain sold per metre ("VERIGA na meter", TSI-FLX25 p.31), '
                               'so 1.309 m = 103 pitches x 12.7 mm (+ master link) = the 104-roller chain (verifier %s)' % VDATE)
                log.append((cid, 33, '236936', 'qty 1,309 m'))
        for a, i, r in rows(cid, '232996', 33):
            r['name'] = ''
            r['qty'] = {'A': '1'}
            r['applicability'] = appl(cats[cid], r['qty'])
            r.pop('note', None)
            r['nameFix'] = ('denomination is blank in the catalogue (rendered page checked); the same number is "CHAIN WASHER LINK" '
                            'in TSI-YXL p.37 ref 41 (verifier %s)' % VDATE)
            log.append((cid, 33, '232996', 'blank name, qty 1'))
    for cid, col in (('flexer25xl', 'E'), ('standard25xl', 'D'), ('quadro25ex', 'C')):
        for a, i, r in rows(cid, '243247'):
            if r['name'].strip() in ('2', ''):
                r['name'] = ''
                r['qty'] = {col: '2'}
                r['applicability'] = appl(cats[cid], r['qty'])
                r.pop('note', None)
                r['nameFix'] = 'denomination blank in this catalogue; same number = "CLMP" (TSI-CXL p.28) / "OBJEMKA" (TSI-FLX25 p.25) (verifier %s)' % VDATE
                log.append((cid, r['pdfPage'], '243247', 'blank name, qty 2'))
    for a, i, r in rows('standard25xl', '233107', 34):
        r['nameInterpreted'] = 'TYRE 2 1/2-16*42J*MC2.S-TL'
        r['nameFix'] = ('printed truncated in the PDF itself ("\'TYRE\' 1/2-16", rendered page checked); part 233107 = '
                        '"PNEVMATIKA 2.50 - 16 (42J- SAVA MC2.S)" in TSI-FLX25 p.29/31 and "TYRE 2 1/2-16*42J*MC2.S-TL" in OBN-FLXXL p.34 (verifier %s)' % VDATE)
    for a, i, r in rows('flexer25xl', '233107', 36):
        r['nameInterpreted'] = 'TYRE 2 1/2-16*42J*MC2.S-TL'

    # 4) engineTopEnds: add the second-source note for the stud thread
    te = p['engineTopEnds']['A56_A55']['parts']
    if 'stud_M7/M6x115' in te:
        te['stud_M7/M6x115'] = ('233716 (EN catalogues TSI-SM45/TSI-REV print "M7/M8X115"; TSI-RACSI/TSI-RAC45 "STOJNI VIJAK M7/M6x115", '
                                'MYR-A55V "M7/6 x 115" and TF-SMTUNE p.16 agree on M7/M6)')

    v = p.setdefault('verification', {})
    ki = v.get('knownIssues', [])
    ki = [k for k in ki if not k.startswith(('Racing SI rear wheel lists', 'RESOLVED (verifier', 'FIXED (verifier', 'OPEN: racing45_en'))]
    prev = v.get('adversarialPass', {}).get('rowsFixed', 0)
    nfix = max(prev, len(log))
    ki.append('RESOLVED (verifier %s): Racing 45 rear sprocket Z26 (209078) is consistent with its 98-roller chain vs 101 rollers '
              'for the Z31 Racing 25 (5 teeth = 2.5 pitches); the same sprocket numbers serve as engine or wheel sprockets '
              '(236345 Z20 = Classic XL 20 P engine sprocket and Youngst\'R 45 rear sprocket).' % VDATE)
    ki.append('FIXED (verifier %s): %d rows - multi-line names re-attached to the row below, blank denominations, '
              'non-numeric quantities (pair/par/PAIR, 1,309 m) and one missed qty column (Classic XL spokes, column E).' % (VDATE, nfix))
    ki.append('OPEN: racing45_en bilingual rows still carry merged name fragments (prefer racing_si names).')
    v['knownIssues'] = ki
    v['adversarialPass'] = {'date': VDATE, 'rowsFixed': nfix,
                            'sample': '40 random rows re-found on their stated PDF page with part number and qty tokens; '
                                      '4 pages rendered and compared row by row (TSI-SM45 p.33, TSI-STD p.34, TSI-CXL p.34, TSI-YXL p.37)'}
    save('parts.json', p)
    return log


# ------------------------------------------------------------------ dimensions.json
def fix_dimensions():
    d = load('dimensions.json')
    E = d['entries']
    n = 0

    def find(pred):
        return [e for e in E if pred(e)]

    # A. applicability: A35-era Revival owner's manual data -> revival_a35 (automatic_a3 family)
    for e in find(lambda e: e['source']['id'] == 'OM-REV' and e['tag'] != 'estimated'):
        if e['member'] != 'revival_a35':
            e['member'] = 'revival_a35'
            e['crossFamily'] = 'automatic_a3'
            vmark(e, 'corrected', 'value read correctly, but the manual is the A35-engine "REVIVAL Standard, Full optional" (1.5 kW, Bosna F75, '
                                  'rear 2 3/4-16), i.e. lineup id revival_a35, not the A55 Revival TS. Chassis/wheelbase 1195 shared.')
            n += 1
    for e in find(lambda e: e['source']['id'] == 'OM-REV' and e['tag'] == 'estimated'):
        if 'VERIFIER' not in (e.get('note') or ''):
            e['note'] = (e.get('note') or '') + ' | VERIFIER: the drawing is of the A35 Revival (same 1195 mm frame family as Revival TS/Streetmate); keep as estimated.'
    # B. ST 2004 is A35 era -> st_lx_a35
    for e in find(lambda e: e['source']['id'] == 'TUSA-04' and e['member'] == 'st_lx_a55' and 'A35' in (e.get('variant') or '')):
        e['member'] = 'st_lx_a35'
        e['crossFamily'] = 'automatic_a3'
        vmark(e, 'corrected', 'tomosusa 2004 "Tomos ST" techdata has no A55 designation and 1.8 kW / 3.5 Nm (A35 figures); lineup id st_lx_a35.')
        n += 1
    # C. tomos.si 2012-16 Classic XL / Standard pages copy the Flexer block: tank, tyres, oil tank are part of the copy too
    for slug in ('classic-xl-25', 'standard-25'):
        for e in find(lambda e: e.get('variant') == slug and e['key'] in ('wheel.front.tyre', 'wheel.rear.tyre', 'fuel.tank_capacity', 'oil.tank_capacity')):
            if e['verified']:
                e['verified'] = False
                e['note'] = ('VERIFIER: part of the Flexer spec block copied onto this page (Flexer: 3,5 l, oil "/", 2.5-16); '
                             'KATALOG-2016/NL-KAT11 give 4,0 l tank and 1,0 l oil (XL) for the 1080 mm frame; Standard 25-XL catalogue: '
                             'front 2 1/4-16 (227771), rear 2 1/2-16 (233107).')
                vmark(e, 'corrected', 'quote present on the page but not independent evidence (template copy); verified -> false')
                n += 1
    for e in find(lambda e: e.get('variant') == 'revival-ts-45' and e['key'] == 'vehicle.top_speed'):
        e['note'] = 'VERIFIER: despite the URL slug "revival-ts-45", this capture lists the 25 km/h version (8,0:1, 10 mm PHVA).'
    # D. tomos.si 2017 Flexer page tyres contradict the Flexer parts catalogues
    for e in find(lambda e: e.get('variant') == 'flexer (2017)' and e['key'] in ('wheel.front.tyre', 'wheel.rear.tyre')):
        if e['verified']:
            e['verified'] = False
            e['note'] = ('VERIFIER: the 2017 pages print the same "2.25-16" for every 16-inch model; the Flexer parts catalogues fit '
                         '233107 2.50-16 front and rear (TSI-FLX25 p.29/31, OBN-FLXXL p.34/36), as do NL-KAT11 and KATALOG-2016.')
            vmark(e, 'corrected', 'quote present but contradicted by 4 factory sources; verified -> false')
            n += 1
    # E. truncated catalogue tyre names
    for e in find(lambda e: e['key'] == 'wheel.tyre_catalogue' and str(e['value']).startswith('1/2-16')):
        e['valueInterpreted'] = '2 1/2-16 (2.50-16)'
        e['note'] = 'VERIFIER: PDF itself prints "\'TYRE\' 1/2-16" (truncated cell); part 233107 = 2.50-16 per TSI-FLX25 and OBN-FLXXL front row.'
        vmark(e, 'verified', 'verbatim value correct; interpretation added')
        n += 1
    # F. conflict entry for the 1080 frame tyres
    for e in find(lambda e: e['key'] == 'wheel.front.tyre' and e.get('variant') == 'conflict' and e['member'] == 'standard'):
        e['note'] = ('KATALOG-2016 prints 2,5-16 for Standard/Standard XL/Classic XL. Parts catalogues: Standard 25-XL front 2 1/4-16 (227771) '
                     'and REAR 2 1/2-16 (233107); Quadro 25-EX 2 1/4-16 both; Classic XL 2 1/4-16 both (white wall). NL-KAT11/TSI-WEB17 2.25-16. '
                     'Primary: 2.25-16 front; rear 2.25-16 except Standard 25-XL 2.50-16 (catalogue).')
        vmark(e, 'corrected', 'conflict refined with the Standard 25-XL catalogue rear tyre')
    # G. NL-KAT11 cell quotes made verbatim (read on the page image rendered at 220 dpi)
    nl = {
        ('FLEXER XL', 'engine.carburettor'): "12mm Dell'Orto SHA 14-12 (45 km/h) 9 mm Dell'Orto SHA 14-9 (25 km/h)",
        ('FLEXER XL', 'engine.compression_ratio'): '10.0 : 1 (45 km/h) 6.0 : 1 (25 km/h)',
        ('FLEXER EX 25', 'engine.compression_ratio'): '6.0 : 1 (25 km/h)',
        ('STANDARD', 'engine.carburettor'): "12mm Dell'Orto SHA 14-12 (45 km/h) 9 mm Dell'Orto SHA 14-9 (25 km/h)",
        ('STANDARD', 'engine.compression_ratio'): '10.0 : 1 (45 km/h) 6.0 : 1 (25 km/h)',
        ('STANDARD XL', 'engine.carburettor'): "12mm Dell'Orto SHA 14-12 (45 km/h) 9 mm Dell'Orto SHA 14-9 (25 km/h)",
        ('STANDARD XL', 'engine.compression_ratio'): '10.0 : 1 (45 km/h) 6.0 : 1 (25 km/h)',
        ('QUADRO', 'engine.carburettor'): "12mm Dell'Orto SHA (45 km/h) 9 mm Dell'Orto SHA (25 km/h)",
        ('QUADRO', 'engine.compression_ratio'): '10.0 : 1 (45 km/h) 6.0 : 1 (25 km/h)',
        ('QUADRO EX', 'engine.carburettor'): "12mm Dell'Orto SHA (45 km/h) 9 mm Dell'Orto SHA (25 km/h)",
        ('QUADRO EX', 'engine.compression_ratio'): '10.0 : 1 (45 km/h) 6.0 : 1 (25 km/h)',
        ('REVIVAL TS', 'engine.carburettor'): "14mm Dell'Orto PHVA 14-12 (45 km/h) 10 mm Dell'Orto PHVA (25 km/h)",
        ('REVIVAL TS', 'engine.compression_ratio'): '10.0 : 1 (45 km/h) 8.0 : 1 (25 km/h)',
    }
    for e in find(lambda e: e['source']['id'] == 'NL-KAT11' and (e.get('variant'), e['key']) in nl):
        q = nl[(e['variant'], e['key'])]
        if e['source']['quote'] != q:
            e['source']['quote'] = q
            e['value'] = q
            e['source']['loc'] += ' (cell read on page image, 220 dpi render)'
            note = 'quote was condensed; replaced by the verbatim cell text'
            if e['variant'] == 'REVIVAL TS' and e['key'] == 'engine.carburettor':
                note += ' (the cell really prints "PHVA 14-12", an editing slip in the brochure)'
            vmark(e, 'corrected', note)
            n += 1
    for e in find(lambda e: e['key'] == 'vehicle.top_speed' and e['member'] == 'all' and e['source']['id'] == 'TSI-KAT16'):
        e['source']['quote'] = 'Maksimalna hitrost 25 km/h in 45 km/h'
        e['tag'] = 'derived'
        e['note'] = 'summary: 25/45 from KATALOG-2016 model pages; 20 km/h from TSI-YXL/TSI-CXL model names; 30 mph from TUSA-04/OM-REV'
        vmark(e, 'corrected', 'quote was a paraphrase; now verbatim + composite note')
    # H. final-drive ratios: inputs are factory catalogue rows
    for e in find(lambda e: e['key'] == 'drive.final_ratio' and e['member'] == 'streetmate' and e.get('variant') == '45 km/h'):
        e['verified'] = True
        e['source'] = {'id': 'TSI-SM45', 'type': 'oem-manual', 'url': URL_SM45, 'loc': 'p.33 [REAR WHEEL] ref 1 + p.9 ref 17',
                       'quote': 'REAR WHEEL Z31 WITH PARTS 2-26 WITHOUT PNEUM. / 209078 FRONT SPROCKET Z=26'}
        vmark(e, 'corrected', 'rear Z31 is in the factory catalogue (was cited from MD-A55/TF-SMTUNE only); rendered page checked')
        n += 1
    for e in find(lambda e: e['key'] == 'drive.final_ratio' and e['member'] in ('racing', 'flexer')):
        e['verified'] = True
        vmark(e, 'verified', 'sprocket rows re-read; Racing 45 Z26 consistent with chain 98 vs 101 rollers for Z31')
    add = [
        ('classic_xl', 'CLASSIC-XL 45 K (237340)', 22, 26, 'TSI-CXL', URL_CXL, 'p.34 [REAR WHEEL] ref 18/1 + p.9 ref 17', 'SPOCKET T22 ... FRONT SPROCKET Z=26'),
        ('classic_xl', 'CLASSIC-XL 25 P (237355)', 33, 26, 'TSI-CXL', URL_CXL, 'p.34 [REAR WHEEL] ref 18/2 + p.9 ref 17', 'SPOCKET T33 ... FRONT SPROCKET Z=26'),
        ('classic_xl', 'CLASSIC-XL 20 P (237360)', 33, 20, 'TSI-CXL', URL_CXL, 'p.34 [REAR WHEEL] ref 18/2 + p.9 ref 17 (236345 col E)', 'SPOCKET T33 ... FRONT SPROCKET Z=20'),
        ('youngst_r', "YOUNGST'R 45-XL (237385)", 20, 26, 'TSI-YXL', URL_YXL, 'p.37 [REAR WHEEL] ref 17 + p.9 ref 17', 'SPOCKET Z20-Gd25 ... FRONT SPROCKET Z=26'),
        ('youngst_r', "YOUNGST'R 25-XL (237390)", 31, 26, 'TSI-YXL', URL_YXL, 'p.37 [REAR WHEEL] ref 17 + p.9 ref 17', 'SPOCKET Z31-Gd25 ... FRONT SPROCKET Z=26'),
        ('youngst_r', "YOUNGST'R 20-XL PEDAL (237395)", 37, 26, 'TSI-YXL', URL_YXL, 'p.37 [REAR WHEEL] ref 17 + p.9 ref 17', 'SPOCKET Z37-Gd25 ... FRONT SPROCKET Z=26'),
        ('standard', 'STANDARD 25-XL (237270)', 33, 26, 'TSI-STD', URL_STD, 'p.34 [REAR WHEEL] ref 21 + p.9 ref 17', 'REAR SPROCKET Z=33 ... FRONT SPROCKET Z=26'),
        ('quadro', 'QUADRO 25-EX (237285)', 33, 26, 'TSI-QDR', URL_QDR, 'p.34 [REAR WHEEL] ref 21 + p.9 ref 17', 'REAR SPROCKET Z=33 ... FRONT SPROCKET Z=26'),
    ]
    have = {(e['member'], e.get('variant')) for e in E if e['key'] == 'drive.final_ratio'}
    for mem, var, zr, zf, sid, url, loc, q in add:
        if (mem, var) in have:
            continue
        E.append({'key': 'drive.final_ratio', 'member': mem, 'variant': var, 'value': round(zr / zf, 3), 'unit': 'ratio',
                  'source': {'id': sid, 'type': 'oem-manual', 'url': url, 'loc': loc, 'quote': q}, 'tag': 'derived', 'verified': True,
                  'note': '%d/%d chain sprocket ratio only; primary and 2-speed internal ratios NOT published. A5-type ("A52") 45 km/h '
                          'versions use ~0.77x the rear sprocket of the A56 ("A55") 45 km/h versions on the same wheel size although the '
                          'gearbox parts are identical in both catalogues - open question for the drivetrain sim.' % (zr, zf),
                  'verification': {'status': 'verified', 'by': 'adversarial verifier', 'date': VDATE, 'note': 'added by verifier from catalogue rows'}})
        n += 1
    for e in find(lambda e: e['key'] == 'engine.cylinder_stud'):
        e['note'] = ('EN catalogues (TSI-SM45, TSI-REV) print M7/M8X115; TSI-RACSI p.5 "STOJNI VIJAK M7/M6x115", TSI-RAC45, '
                     'MYR-A55V "M7/6 x 115" and TF-SMTUNE p.16 all say M7 (crankcase) / M6 (head): M8 is a typo in the EN books')
        vmark(e, 'verified', 'three independent sources agree on M7/M6')
    # totals
    import collections
    d['totals'] = {'entries': len(E), 'byTag': dict(collections.Counter(e['tag'] for e in E)),
                   'byMember': dict(collections.Counter(e['member'] for e in E)), 'verified': sum(1 for e in E if e['verified'])}
    save('dimensions.json', d)
    return n


# ------------------------------------------------------------------ service-data.json
def fix_service():
    s = load('service-data.json')
    rows = [r for sec in s['sections'].values() for r in sec]
    by = {r['item']: r for r in rows}
    n = 0
    r = by.get('chain slack')
    if r and r['value'] != '10 mm (0.39 in) up or down':
        r['value'] = r['standard'] = '10 mm (0.39 in) up or down'
        r['source']['page'] = 'Tomos_streetmate_workshop_manual_16.jpg (manual p.19), Fig. 18'
        r['source']['quote'] = 'the chain yields 0.39 inches (10 mm) up or down under pressure (Fig. 18)'
        r['verified'] = True
        r['note'] = 'OM-REV p.19 schedule: "Chain tension (10 mm up - 10 mm down)". The 10-15 mm figure on the same page is Fig. 17 (brake lever).'
        vmark(r, 'corrected', 'was 10-15 mm (that is the lever figure); page image re-read')
        n += 1
    r = by.get('brake lever free play')
    if r:
        r['note'] = ('Fig. 17 (Streetmate OM p.19, _16.jpg) dimensions the lever with "10-15 mm" (lever-end travel) and "3 mm" (gap at the '
                     'pivot); the text naming which is free play is not on the scanned page - unverifiable as "free play"')
        vmark(r, 'unverifiable', 'figure has two dimensions without a caption')
    r = by.get('service intervals US')
    if r:
        r['verified'] = True
        r['note'] = ('verified on Tomosrevivalom019.jpg: 300/1000/2000/3000 mi = 2/3/6/12 months. Streetmate OM p.20 (_17.jpg): '
                     '250 / 1.100 / 2.200 / 4.500 mi = 2/3/6/12 months (verified).')
        vmark(r, 'verified', 'both schedules read on the page images')
        n += 1
    r = by.get('rear sprocket Streetmate 45')
    if r:
        r['source'] = {'doc': 'TSI-SM45', 'url': URL_SM45, 'page': 'p.33 [REAR WHEEL] ref 1',
                       'quote': 'REAR WHEEL Z31 WITH PARTS 2-26 WITHOUT PNEUM.'}
        r['kind'] = 'oem'
        r['verified'] = True
        r['note'] = 'also MD-A55 / TF-SMTUNE 31T. MD\'s "larger 27T rear sprocket" remark is unsourced (probably a typo or a US variant).'
        vmark(r, 'corrected', 'upgraded from aftermarket to factory catalogue source; rendered page checked')
        n += 1
    r = by.get('rear sprocket Racing')
    if r:
        r['note'] = 'Z26 rear is real: chain 98 rollers (45, Z26) vs 101 (25, Z31) = +2.5 pitches for +5 teeth'
        vmark(r, 'verified', 'cross-checked with chain lengths')
    r = by.get('oil tank')
    if r and 'Funtastic' in r['value']:
        r['value'] = r['standard'] = ("0.8 l (Flexer XL/EX, Pack'R EX, Revival TS per NL-KAT11; Racing/Racing TT per TSI-WEB12) / "
                                     '1.0 l (Standard XL, Luxe EX, Quadro EX, Classic XL per NL-KAT11); none on premix models '
                                     '(Standard, Luxe 25, Quadro, Flexer SM, Funtastic: "Mešanica", oil tank "/")')
        r['note'] = 'Funtastic removed: TSI-WEB12 funtastic-25 "Mazanje z oljem Mešanica" and KATALOG-2016 oil tank "/"'
        vmark(r, 'corrected', 'Funtastic is premix in both factory sources; Racing value is from TSI-WEB12, not NL-KAT11')
        n += 1
    for item in ('power/torque A35-era Revival (US 30 mph)', 'ignition timing Revival (A35-era OM)', 'premix ratio (OM Revival)',
                 'fork travel Revival', 'tyre pressure Revival'):
        r = by.get(item)
        if r:
            r['appliesLineupId'] = 'revival_a35'
            vmark(r, 'verified', 'read on page image; applies to the A35 Revival (lineup revival_a35), not the A55 Revival TS')
    r = by.get('power/torque ST 2004 (US, A35)')
    if r:
        r['appliesLineupId'] = 'st_lx_a35'
    for item, st in (('main jet PHVA14 45', 'verified'), ('main jet PHVA10 25', 'verified'), ('idle (pilot) jet PHVA', 'verified'),
                     ('starter (choke) jet PHVA', 'verified'), ('atomiser PHVA14', 'verified'), ('main jet SHA 14-12 (45)', 'verified'),
                     ('main jet SHA 14-9 (25)', 'verified'), ('spark plug A56 45', 'verified'), ('spark plug gap', 'verified'),
                     ('gearbox oil type', 'verified'), ('gearbox oil quantity', 'verified'), ('starter (pedal) chain', 'verified'),
                     ('fuel tank', 'verified')):
        r = by.get(item)
        if r and 'verification' not in r:
            vmark(r, st, 're-read in the cited source (catalogue text line / page image)')
    if not any(x.get('item') == 'rear sprockets A5-type ("A52") models' for x in s['sections']['drive']):
        s['sections']['drive'].append({
            'item': 'rear sprockets A5-type ("A52") models', 'applies': "Classic XL, Youngst'R XL, Standard 25-XL, Quadro 25-EX, Flexer 25",
            'value': "Classic XL 45 K T22 / 25 P T33 / 20 P T33 (+ engine Z20); Youngst'R XL 45 Z20 / 25 Z31 / 20 Z37; Standard 25-XL, Quadro 25-EX, Flexer 25 Z33 (Z22 listed as alternative)",
            'unit': 'teeth', 'standard': None, 'service_limit': None,
            'source': {'doc': 'TSI-CXL / TSI-YXL / TSI-STD / TSI-QDR / TSI-FLX25', 'url': URL_CXL, 'page': 'REAR WHEEL pages (CXL p.34, YXL p.37, STD p.34, QDR p.34)',
                       'quote': 'SPOCKET T22 / SPOCKET T33 / SPOCKET Z20-Gd25 / SPOCKET Z31-Gd25 / SPOCKET Z37-Gd25 / REAR SPROCKET Z=33'},
            'kind': 'oem', 'verified': True,
            'note': 'chains: Classic XL 90/95/92 rollers, Youngst\'R 95/100/100, Standard 25-XL & Flexer 25-XL 93, Quadro 25-EX 90 (207083; the SI Flexer 25 book names 207083 "VERIGA 96 VALJČKOV" - catalogue conflict)',
            'verification': {'status': 'verified', 'by': 'adversarial verifier', 'date': VDATE, 'note': 'added; CXL and YXL pages rendered and compared'}})
        n += 1
    rows = [r for sec in s['sections'].values() for r in sec]
    s['totals'] = {'rows': len(rows), 'verified': sum(1 for r in rows if r.get('verified'))}
    save('service-data.json', s)
    return n


# ------------------------------------------------------------------ colours.json
def fix_colours():
    c = load('colours.json')
    n = 0
    for cc in c['colourCodes']:
        if cc['code'] == 'S01' and cc.get('material') and cc['material'].get('baseColor') != cc.get('approxHex'):
            cc['material']['baseColor'] = cc['approxHex']
            cc['verificationFix'] = 'material.baseColor was #1e1e1e (black) for white S01; set to approxHex (verifier %s)' % VDATE
            n += 1
        if cc['code'] in ('M71', 'S91', 'S92', 'S01'):
            cc['ralVerified'] = 'TSI-CXL / TSI-SM45 colour table "RAL similar" column re-read (verifier %s)' % VDATE
    for e in c['modelYearColours']:
        if e['member'] == 'st_lx_a55' and 'A35' in (e.get('years') or ''):
            e['member'] = 'st_lx_a35'
            e['crossFamily'] = 'automatic_a3'
            vmark(e, 'corrected', '2004 Tomos ST is A35-era; lineup st_lx_a35')
            n += 1
    ch = c['colourCharts']
    if 'nl2011_swatches' not in ch:
        ch['nl2011_swatches'] = {
            'source': {'id': 'NL-KAT11', 'loc': 'Katalog_NL_2011_LR p.17 "KLEURENOVERZICHT"', 'method':
                       'mean of a 11x11 grid inside each printed swatch, page rendered at 120 dpi (pdftoppm), sRGB as rendered; printed CMYK, approximate'},
            'tag': 'estimated',
            'swatches': {'Copper': '#ca6b4d', 'Baby blue': '#66c4dd', 'Polar blue': '#8bafe3', 'Blue': '#1b4b97',
                         'Blue metallic': '#264a96', 'Magic blue': '#314e9e', 'Magic silver': '#c3c4c6', 'Graphito': '#595d64',
                         'Black': '#171516', 'Zwart': '#171516'},
            'note': 'Printed factory swatches (2011/12 NL range). Prefer these over the 2017 web swatch for "baby blue": the tomos.si '
                    'Tomos_Colors25 swatch (#3f71c5) is much darker than the paint seen on quadro_00.jpg.'}
        n += 1
    sw = ch.get('si2017_swatches', {}).get('Tomos_Colors25')
    if sw:
        sw['verifierNote'] = 'web swatch darker than the paint; printed NL-KAT11 "Baby blue" swatch ~#66c4dd'
    save('colours.json', c)
    return n


if __name__ == '__main__':
    log = fix_parts()
    for x in log:
        print('  parts', x)
    print('dimensions changes', fix_dimensions())
    print('service changes', fix_service())
    print('colour changes', fix_colours())
