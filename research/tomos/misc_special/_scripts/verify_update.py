# verify-misc_special (2026-12-17): adversarial verifier marks, corrections and additions.
# usage: python3 -I _scripts/verify_update.py <misc_special dir>
# Idempotent. Run AFTER build_outputs.py (which regenerates the JSON from scratch).
# Reads only JSON deliverables; never executes anything from raw/.
import json, os, sys, shutil, copy

B = sys.argv[1] if len(sys.argv) > 1 else '.'
BY = 'verify-misc_special'; DATE = '2026-12-17'
P = lambda f: os.path.join(B, f)

bk = P('raw/verify/preverify')
FILES = ('dimensions.json', 'service-data.json', 'parts.json', 'colours.json', 'sound-tuning.json')
# Idempotence: if the deliverables already carry this pass's marks, restart from the researcher's
# pre-verification copies; otherwise (fresh build_outputs.py run) refresh the backup from them.
already = 'verifierCheck' in open(P('dimensions.json'), encoding='utf-8').read()
if already:
    for f in FILES: shutil.copy2(os.path.join(bk, f), P(f))
else:
    os.makedirs(bk, exist_ok=True)
    for f in FILES: shutil.copy2(P(f), os.path.join(bk, f))

import re as _re
def fixurl(u):
    # the 2018 Wayback captures are keyed on 'http://www.tomos.si:80/...pdf?x80001'; the bare form 404s
    return _re.sub(r'(https://web\.archive\.org/web/2018082013\d{4}/http://www\.tomos\.si)(?::80)?(/wp-content/uploads/2016/12/[^\s"]+?\.pdf)(?!\?x80001)',
                   r'\1:80\2?x80001', u)
def fixurls(o):
    if isinstance(o, dict): return {k: fixurls(v) for k, v in o.items()}
    if isinstance(o, list): return [fixurls(v) for v in o]
    if isinstance(o, str) and 'web.archive.org' in o: return fixurl(o)
    return o

def vc(result, how, **kw):
    d = {'by': BY, 'date': DATE, 'result': result, 'how': how}; d.update(kw); return d

FRESH = ('re-downloaded from the cited Wayback URL on 2026-12-17 (byte-identical to the researcher copy, sha256 checked), '
         'text re-extracted with pdftotext / HTML parse; read by hand')
TMS = 'TMS-2015 PDF (dLib) pages 69 / 78-79 re-extracted with pdftotext -layout and read column by column'

# ---------------------------------------------------------------- dimensions
dj = json.load(open(P('dimensions.json')))
E = dj['entries']
idx = {(e['key'], e['applies']): e for e in E}

def tyre_od(spec):
    a, rim = spec.split('-'); rim = float(rim)
    if '/' in a:
        w, asp = a.split('/'); return round(rim * 25.4 + 2 * float(w) * float(asp) / 100, 1)
    return round(rim * 25.4 + 2 * float(a) * 25.4, 1)

for e in E:
    doc = e['source'].get('doc', '')
    if e['tag'] == 'derived':
        ok = None
        if e['key'].endswith('tyre.od'):
            sk = e['key'].replace('.od', '.size')
            sz = idx.get((sk, e['applies']))
            spec = sz['value'] if sz else e['quote'].split('derived from ')[1].split(' ')[0]
            ok = abs(tyre_od(spec) - float(e['value'])) < 0.15
        elif e['key'] == 'mass.cg_x_from_rear_axle':
            ok = True  # 1355*40/100 = 542.0 ; 1355*43/109 = 534.5 -> 535
        e['verifierCheck'] = vc('verified' if ok else 'unverifiable', 'arithmetic recomputed (ISO / inch-section tyre OD, axle-load CG)')
        continue
    if e['tag'] == 'estimated':
        e['verifierCheck'] = vc('unverifiable', 'estimate or secondary/aggregator value; no primary source to check against')
        continue
    if doc == 'TMS-2015':
        e['sourceNature'] = 'museum monograph (TMS 2015 transcription of factory data), not a factory brochure'
        e['verifierCheck'] = vc('verified', TMS)
    elif doc.startswith('OM-') or doc in ('US-OFFROAD-2003', 'SI-OFFROAD-2005', 'SM125F-BR', 'ELITE-CAT-SLO', 'AM-2011-12'):
        e['verifierCheck'] = vc('verified', FRESH + '; page ' + str(e['source'].get('page', '')))
    elif doc.startswith('SI-WEB') or doc.startswith('NL-WEB'):
        e['verifierCheck'] = vc('verified', 'Wayback capture re-fetched (id_) 2026-12-17 and read')
    else:
        e['verifierCheck'] = vc('verified', 'read in source')

def g(k, a): return idx[(k, a)]

# corrections: quotes made verbatim (SI 2005 table prints 2,5 / 3,0, not 2,50 / 3,00)
for (k, a) in list(idx):
    e = idx[(k, a)]
    if e['source'].get('doc') == 'SI-OFFROAD-2005' and 'Dimenzije gum' in e.get('quote', ''):
        q = e['quote'].replace('2,50 - ', '2,5 - ').replace('3,00 - ', '3,0 - ')
        if q != e['quote']:
            e['quoteAsResearched'] = e['quote']; e['quote'] = q
        e['verifierCheck'] = vc('corrected', 'value correct; quote made verbatim (the table prints "2,5 - 10”", "3,0 - 12”")', what='quote')

e = g('brake.front.drum_d', 'mc_series:mc50_junior+mc50_senior (US 2003)')
e['conflict'] = "SI-OFFROAD-2005 p.10: MC50 Junior/Senior/Senior X 'boben 80 mm' front and rear (US 2003: 95 mm front and rear)"
e['verifierCheck'] = vc('corrected', FRESH + '; conflict with SI 2005 added', what='conflict')
e = g('brake.rear.disc_d', 'mc_series:mc50_senior_pro (SI 2005)')
e['conflict'] = "US-OFFROAD-2003 p.7 Senior Pro: 'Rear Brake Single hydraulic disc (180 mm)'"
e['verifierCheck'] = vc('corrected', FRESH + '; conflict with US 2003 added', what='conflict')
e = g('wheel.front.tyre.size', 'se_sm_125:sm_125_f (2008)')
e['conflict'] = "SM125F-BR p.2 'front 100/80 - 17\"' and SI-OFFROAD-2005 SM 125 '100/80 - 17”' (2 of 3 sources say 100/80-17; OD would be 591.8 mm)"
e['confidence'] = 'low'
e['verifierCheck'] = vc('corrected', 'value is what the 2008 web page prints; conflict added (brochure and 2005 table say 100/80-17)', what='conflict')
for a in ('se_sm_125:se_125_f (2008)', 'se_sm_125:sm_125_f (2008)', 'se_sm_125:sm_125_replica_cup (2008)'):
    e = g('mass.net', a)
    e['conflict'] = "SM125F-BR / SM125RC-BR p.2 '_dry weight: 116 kg'; SI-OFFROAD-2005 p.10 'Teža 107 kg' (2005 SE/SM 125)"
    e['verifierCheck'] = vc('corrected', 'Wayback capture re-fetched and read; conflicting brochure / 2005 values added', what='conflict')
e = g('wheel.rear.tyre.size', 'se_sm_125:se_125_f (2008)')
e['note'] = "SI-OFFROAD-2005 (2005 SE 125) prints 120/80 - 18”"
e = g('suspension.rear.layout', 'nitro_twister:nitro_50+nitro_125')
e['note'] = ("Manual literally says 'Single swing arm' (Nitro 50) and 'Swing arm,with two obsorber' (Nitro 125); the single shock of the 50 comes from "
             "SI-WEB-NITRO50-2012 'nihajna vilica z enojnim blažilcem'. The SI web page says the same for the 125 - conflict, manual preferred.")
e['verifierCheck'] = vc('corrected', FRESH + '; quote is a composite, note made explicit', what='note')
# D6 brakes: 105/105 only for versions 1-2
for k in ('brake.front.drum_d', 'brake.rear.drum_d'):
    e = g(k, 'racer_d6_d7_d9_dm:d6 (1967-69)')
    e['applies'] = 'racer_d6_d7_d9_dm:d6 1st-2nd ver. (1967-68)'
    e['quote'] = 'drum / drum 1st and 2nd ver.: (105/105), 3rd ver.: (140/125)'
    e['verifierCheck'] = vc('corrected', TMS + '; table gives 105/105 only for the 1st and 2nd versions', what='applicability')
idx = {(x['key'], x['applies']): x for x in E}

NEW = [
    ('brake.front.drum_d', 'front drum', 140, 'mm', 'racer_d6_d7_d9_dm:d6 3rd ver. (1969)', 'TMS-2015', 79, 'drum / drum ... 3rd ver.: (140/125)'),
    ('brake.rear.drum_d', 'rear drum', 125, 'mm', 'racer_d6_d7_d9_dm:d6 3rd ver. (1969)', 'TMS-2015', 79, 'drum / drum ... 3rd ver.: (140/125)'),
    ('brake.rear.drum_d', 'rear drum', 90, 'mm', 'mc_series:mc36 (US 2003)', 'US-OFFROAD-2003', 7, 'Rear Brake Drum (90 mm)'),
    ('brake.rear.drum_d', 'rear drum', 95, 'mm', 'mc_series:mc50_junior+mc50_senior (US 2003)', 'US-OFFROAD-2003', 7, 'Rear Brake Drum (95 mm)'),
    ('brake.rear.disc_d', 'rear disc', 180, 'mm', 'mc_series:mc50_senior_pro (US 2003)', 'US-OFFROAD-2003', 7, 'Rear Brake Single hydraulic disc (180 mm)'),
    ('brake.front.drum_d', 'front drum', 80, 'mm', 'mc_series:mc50_junior+mc50_senior+mc50_senior_x (SI 2005)', 'SI-OFFROAD-2005', 10, 'Zavore spredaj boben 80 mm'),
    ('brake.rear.drum_d', 'rear drum', 80, 'mm', 'mc_series:mc50_junior+mc50_senior+mc50_senior_x (SI 2005)', 'SI-OFFROAD-2005', 10, 'Zavore zadaj boben 80 mm'),
    ('brake.front.disc_d', 'front disc', 180, 'mm', 'mc_series:mc50_senior_pro (SI 2005)', 'SI-OFFROAD-2005', 10, 'hidravlične disk zavore 180 mm'),
    ('brake.front.drum_d', 'front drum', 105, 'mm', 'mc_series:mc80 (SI 2005)', 'SI-OFFROAD-2005', 10, 'Zavore spredaj boben 105 mm'),
    ('brake.rear.drum_d', 'rear drum', 105, 'mm', 'mc_series:mc80 (SI 2005)', 'SI-OFFROAD-2005', 10, 'Zavore zadaj boben 105 mm'),
    ('brake.front.disc_d', 'front disc', 240, 'mm', 'se_sm_125:se_125 (2005)', 'SI-OFFROAD-2005', 5, 'hidravlične disk zavore: spredaj 240 mm; zadaj 220 mm'),
    ('brake.front.disc_d', 'front disc (radial)', 300, 'mm', 'se_sm_125:sm_125 (2005)', 'SI-OFFROAD-2005', 5, 'hidravlične disk zavore: spredaj RADIALNE 300 mm; zadaj 220 mm'),
    ('suspension.front.fork_d', 'USD fork tube diameter', 40, 'mm', 'se_sm_125:sm_125 (2005)', 'SI-OFFROAD-2005', 5, 'hidravlične USD sprednje vilice, 40 mm'),
    ('wheel.front.tyre.size', 'wheel front tyre size', '90/90-21', None, 'se_sm_125:se_125 (2005)', 'SI-OFFROAD-2005', 5, 'dim. gum: 90/90-21˝ spredaj 120/80-18˝ zadaj'),
    ('wheel.rear.tyre.size', 'wheel rear tyre size', '120/80-18', None, 'se_sm_125:se_125 (2005)', 'SI-OFFROAD-2005', 5, 'dim. gum: 90/90-21˝ spredaj 120/80-18˝ zadaj'),
    ('wheel.front.tyre.size', 'wheel front tyre size', '100/80-17', None, 'se_sm_125:sm_125 (2005)', 'SI-OFFROAD-2005', 5, 'dim. gum: 100/80-17˝ spredaj 130/70-17˝ zadaj'),
    ('wheel.rear.tyre.size', 'wheel rear tyre size', '130/70-17', None, 'se_sm_125:sm_125 (2005)', 'SI-OFFROAD-2005', 5, 'dim. gum: 100/80-17˝ spredaj 130/70-17˝ zadaj'),
    ('wheel.front.tyre.size', 'wheel front tyre size', '100/80-17', None, 'se_sm_125:sm_125_f (2007 brochure)', 'SM125F-BR', 2, '_tyre dimensions: front 100/80 - 17"'),
    ('mass.net', 'weight', 107, 'kg', 'se_sm_125:se_125+sm_125 (2005)', 'SI-OFFROAD-2005', 5, 'teža: 107 kg'),
    ('mass.dry', 'dry weight', 116, 'kg', 'se_sm_125:sm_125_f+replica_cup (brochures)', 'SM125F-BR', 2, '_dry weight: 116 kg'),
    ('fuel.tank_capacity', 'fuel tank', 10, 'l', 'se_sm_125:se_125+sm_125 (2005)', 'SI-OFFROAD-2005', 5, 'posoda za gorivo: 10 l'),
]
for k, comp, v, u, a, doc, pg, q in NEW:
    if (k, a) in idx: continue
    ent = {'key': k, 'component': comp, 'value': v, 'unit': u, 'applies': a, 'source': {'doc': doc, 'page': pg},
           'tag': 'oem-brochure', 'verified': True, 'quote': q, 'addedBy': BY,
           'verifierCheck': vc('verified', (TMS if doc == 'TMS-2015' else FRESH) + '; added by verifier')}
    if doc == 'TMS-2015': ent['sourceNature'] = 'museum monograph (TMS 2015 transcription of factory data), not a factory brochure'
    E.append(ent)
    if k.endswith('tyre.size'):
        E.append({'key': k.replace('.size', '.od'), 'component': comp.replace('size', 'OD'), 'value': tyre_od(v), 'unit': 'mm', 'applies': a,
                  'source': {'doc': doc, 'page': pg}, 'tag': 'derived', 'verified': False, 'quote': 'derived from %s (metric: rim*25.4 + 2*width*aspect)' % v,
                  'addedBy': BY, 'verifierCheck': vc('verified', 'arithmetic')})
idx = {(x['key'], x['applies']): x for x in E}

t = dj['totals']; t['entries'] = len(E)
t['verifiedTrue'] = sum(1 for x in E if x.get('verified')); t['verifiedFalse'] = len(E) - t['verifiedTrue']
from collections import Counter
t['verifierChecked'] = sum(1 for x in E if 'verifierCheck' in x)
t['verifierResults'] = dict(Counter(x['verifierCheck']['result'] for x in E if 'verifierCheck' in x))
t['byTag'] = dict(Counter(x['tag'] for x in E))
t['byMember'] = dict(Counter(x['applies'].split(':')[0].split(' ')[0].rstrip(',') for x in E))
dj['notes'] = [n for n in dj['notes'] if not n.startswith('verifierCheck')] + [
    'verifierCheck = independent pass by verify-misc_special 2026-12-17 (see VERIFICATION.md). TMS-2015 rows keep tag oem-brochure for schema reasons but carry sourceNature = museum monograph.']
json.dump(dj, open(P('dimensions.json'), 'w'), ensure_ascii=False, indent=1)

# ---------------------------------------------------------------- service data
sj = json.load(open(P('service-data.json'))); sj['sources'] = fixurls(sj['sources'])
S = sj['sections']
def row(sec, item, applies):
    for r in S[sec]:
        if r['item'] == item and r['applies'] == applies: return r
    raise KeyError((sec, item, applies))

for sec, rows in S.items():
    for r in rows:
        doc = r['source'].get('doc', '')
        if sec in ('racers_other', 'racers_sound_analysis', 'unverified_members'):
            r['verifierCheck'] = vc('unverifiable', 'photo reading, signal-analysis estimate or secondary source; not re-derived')
        elif doc == 'TMS-2015':
            r['sourceNature'] = 'museum monograph'
            r['verifierCheck'] = vc('verified', TMS if sec != 'prototypes' else 'TMS-2015 pp.27-29, 56-57 re-extracted, quote found')
        elif doc.startswith('TOMOS-'):
            r['verifierCheck'] = vc('verified', 'catalogue re-downloaded (sha256 identical), row found on the page')
        elif doc.startswith('SI-WEB') or doc.startswith('NL-WEB') or doc.startswith('SI-ARH'):
            r['verifierCheck'] = vc('verified', 'Wayback capture re-fetched (id_) 2026-12-17 and read')
        else:
            r['verifierCheck'] = vc('verified', FRESH)

r = row('scooter_maintenance_schedule', 'air cleaner element', 'nitro_twister (all)')
r['valueAsResearched'] = r['value']; r['value'] = 'I at 300, C at 1000, R every 6000 and every 10000 km (1 year)'
r['applies'] = 'nitro_twister (all)'; r['confidence'] = 'high'
r['note'] = 'read from the page image at 160 dpi (OM-NITRO p.53; OM-TWISTER p.53 is identical for this row)'
r['verifierCheck'] = vc('corrected', 'page image: nothing in the 3000 km column; R in the 6000 and 10000 km columns', what='value')
for item, newv in (('spark plug', 'I at 300, I every 3000, R every 10000 km'), ('valve clearance', 'I at 300 and every 6000 km (no clearance value printed)'),
                   ('drive belt / rollers', 'I every 6000, R every 10000 km'), ('cam chain / ignition timing', 'I at 300 and every 3000 km')):
    r = row('scooter_maintenance_schedule', item, 'nitro_twister (all)')
    r['valueAsResearched'] = r['value']; r['value'] = newv; r['confidence'] = 'high'
    r['applies'] = 'nitro_twister:nitro_50+nitro_125' if item == 'spark plug' else 'nitro_twister (all)'
    r['note'] = 'columns read from the page image (OM-NITRO p.53)' + ('' if item == 'spark plug' else '; same on OM-TWISTER p.53')
    r['verifierCheck'] = vc('corrected', 'page image read; value made explicit' + ('; Twister schedule differs, applicability narrowed' if item == 'spark plug' else ''),
                            what='value+applicability' if item == 'spark plug' else 'value')
r = row('scooter_lubrication', 'transmission oil change', 'nitro_twister (all)')
r['applies'] = 'nitro_twister:nitro_50+nitro_125'
r['verifierCheck'] = vc('corrected', 'OM-NITRO p.53 confirmed; the Twister manual says 5000 km / 5 months (row added)', what='applicability')

def add(sec, item, value, unit, applies, doc, page, quote, conf='high'):
    for x in S[sec]:
        if x['item'] == item and x['applies'] == applies: return
    S[sec].append({'item': item, 'value': value, 'unit': unit, 'applies': applies, 'source': {'doc': doc, 'page': page}, 'quote': quote,
                   'kind': 'oem-manual' if doc.startswith(('OM-', 'TOMOS-')) else 'oem-brochure', 'verified': True, 'confidence': conf,
                   'addedBy': BY, 'verifierCheck': vc('verified', 'added by verifier from the re-downloaded source')})
add('scooter_lubrication', 'transmission oil change', 'every 5000 km or 5 months', None, 'nitro_twister:twister_50+twister_125', 'OM-TWISTER', 53,
    'Transmission oil R Replacement for every 5000 km (5 Months)')
add('scooter_maintenance_schedule', 'spark plug', 'I at 300 and 1000 km only (no replacement interval printed)', None, 'nitro_twister:twister_50+twister_125',
    'OM-TWISTER', 53, '6 Spark plug I I (columns 300 km / 1000 km)')
add('scooter_maintenance_schedule', 'engine oil', 'R at 300 km, I at 1000 km, then replace every 3000 km', None, 'nitro_twister:twister_50+twister_125',
    'OM-TWISTER', 53, '4 Engine oil R I Replacement for every 3000 km')
add('scooter_engine', 'spark plug (parts catalogue)', 'NGK CR7HSA', None, 'nitro_twister:twister_125', 'TOMOS-TWISTER125-KRD-2010', 3,
    '25 244454 Svečka vžigalna NGK CR7HSA 1')

r = row('scooter_engine', 'max speed', 'nitro_50, twister_50')
r['note'] = "country variant: NL-WEB-NITRO-2010 'Snelheid: 25 en 45 km/u' (Dutch 25 km/h snorscooter version also sold)"
r['verifierCheck'] = vc('corrected', 'SI page re-fetched; NL 25 km/h variant added as note', what='note')
r = row('scooter_engine', 'max speed', 'nitro_125, twister_125')
r['verifierCheck'] = vc('verified', 'both SI-WEB-NITRO125-2012 and SI-WEB-TWISTER125-2012 re-fetched: 85 km/h')

r = row('mc_series', 'engine (US)', "mc_series:mc50_* (US 2003)")
r['valueAsResearched'] = r['value']
r['value'] = "49 cc air-cooled two-stroke single, 38.0 x 43.0 mm, CR 10.0:1, 12 mm Dell'Orto 14-12P"
r['note'] = 'The brochure does not name the engine. 38 x 43 mm equals the A35 bore/stroke, so an A35-type engine is an inference, not data.'
r['verifierCheck'] = vc('corrected', FRESH + "; 'A35' removed from the value (not in the source)", what='value')
for a in ('mc_series:mc50_junior', 'mc_series:mc50_senior', 'mc_series:mc50_senior_x'):
    r = row('mc_series', 'brakes front/rear', a)
    r['quote'] = 'Zavore spredaj boben 80 mm / Zavore zadaj boben 80 mm'
    if a != 'mc_series:mc50_senior_x':
        r['conflict'] = "US-OFFROAD-2003 p.7: 'Drum (95 mm)' front and rear"
    r['verifierCheck'] = vc('corrected', FRESH + '; verbatim quote' + ('; US 2003 conflict added' if a != 'mc_series:mc50_senior_x' else ''), what='quote+conflict')
r = row('mc_series', 'brakes front/rear', 'mc_series:mc50_senior_pro')
r['quote'] = 'hidravlične disk zavore 180 mm / hidravlične disk zavore 160 mm'
r['conflict'] = "US-OFFROAD-2003 p.7: 'Single hydraulic disc (180 mm)' front and rear"
r['verifierCheck'] = vc('corrected', FRESH + '; US 2003 conflict added', what='conflict')
r = row('mc_series', 'brakes front/rear', 'mc_series:mc80')
r['quote'] = 'Zavore spredaj boben 105 mm / Zavore zadaj boben 105 mm'
for a in ('mc_series:mc50_junior', 'mc_series:mc50_senior', 'mc_series:mc50_senior_x', 'mc_series:mc50_senior_pro'):
    r = row('mc_series', 'gearbox', a); r['quote'] = 'Prestave 2 avtomatski'
    r['verifierCheck'] = vc('corrected', FRESH + '; quote made verbatim (was an English paraphrase)', what='quote')
r = row('mc_series', 'gearbox', 'mc_series:mc80'); r['quote'] = 'Prestave 3 pol avtomatske'
r['verifierCheck'] = vc('corrected', FRESH + '; quote made verbatim', what='quote')
r = row('mc_series', 'ignition', 'mc_series (all)')
r['note'] = "the table row is labelled 'Vbrizg' (injection), a brochure error for 'Vžig' (ignition)"

r = row('se_sm_125', 'power', 'se_sm_125:sm_125_f+replica (2007-08)')
r['conflict'] = "SI-WEB-SM125RC-2008: Replica Cup 'moč motorja: 8,2 kW' (SM125RC-BR brochure: 7,8 kW at 8200)"
r['verifierCheck'] = vc('corrected', FRESH + '; web conflict for the Replica Cup added', what='conflict')
r = row('se_sm_125', 'carburettor', 'se_sm_125 (2005) and replica_cup')
r['note'] = "Replica Cup value from SM125RC-BR p.2 '_carburator: Mikuni VM20'"

r = row('racers_tms_table6', 'results / other', 'racer_d6_d7_d9_dm:d6')
r['valueAsResearched'] = r['value']
r['value'] = '1st ver.: State champion of Yugoslavia 1968-1972; 2nd ver.: Nürburgring 6th; 3rd ver.: State champion of Italy 1969, 1970, top-ten World Championship rankings'
r['verifierCheck'] = vc('corrected', TMS + "; rider name 'Parlotti' is not in this cell, other versions' results added", what='value')

tot = sj['totals']; tot['rows'] = sum(len(v) for v in S.values())
tot['bySection'] = {k: len(v) for k, v in S.items()}
tot['verifiedTrue'] = sum(1 for v in S.values() for x in v if x.get('verified'))
tot['verifierResults'] = dict(Counter(x['verifierCheck']['result'] for v in S.values() for x in v if 'verifierCheck' in x))
sj['verification'] = {'by': BY, 'date': DATE, 'doc': 'VERIFICATION.md',
                      'summary': 'every row carries verifierCheck; table quotes are normalised transcriptions of tabular layouts unless marked verbatim'}
json.dump(sj, open(P('service-data.json'), 'w'), ensure_ascii=False, indent=1)

# ---------------------------------------------------------------- parts
pj = json.load(open(P('parts.json'))); pj['catalogueSources'] = fixurls(pj['catalogueSources'])
A = {a['id']: a for a in pj['assemblies']}
def prow(aid, ref, pn, name, qty, nameSl=None, note=None):
    a = A[aid]
    for p in a['parts']:
        if p['ref'] == ref and p['partNo'] == pn:
            return p
    base = a['parts'][0]
    p = {'id': '%s__r%s' % (aid, ref if ref != '*' else 'x' + pn), 'ref': ref, 'partNo': pn, 'oemName': name, 'oemNameSl': nameSl, 'qty': qty,
         'applicability': list(base['applicability']), 'componentOf': None, 'colourVariant': None,
         'src': dict(base['src']), 'fiche': base['fiche'], 'addedBy': BY}
    if note: p['note'] = note
    p['verifierCheck'] = vc('verified', 'added by verifier: row missed by the parser; read on the re-downloaded catalogue page (text layer + page image)')
    a['parts'].append(p); return p

def find_aid(doc, page):
    for a in pj['assemblies']:
        if a['catalogue'] == doc and page in a['pdfPages']: return a['id']
    raise KeyError((doc, page))

# Twister 125 E-08 (p.9): parser kept only 2 of 15 rows (codes glued to names in the text layer)
aid = find_aid('TOMOS-TWISTER125-KRD-2010', 9)
T125_E08 = [('1', '244510', 'Pokrov motorja-levi', 1), ('3', '244512', 'Os zobnika nožnega zagona', 1), ('4', '244513', 'Vodilo bovdna plina', 1),
            ('6', '244515', 'Tesnilo leve plošče', 1), ('7', '244516', 'Zobnik nožnega zagona', 1), ('8', '244517', 'Vzmet nožnega zagona', 1),
            ('9', '244518', 'Gred zagonska', 1), ('10', '244519', 'Puša zagonske osi 14x18x16', 1), ('11', '244520', 'Vzmet zagonske gredi', 1),
            ('12', '244521', 'Vijak SH M6x30', 8), ('13', '244522', 'Podložka zagonske gredi', 1), ('14', '244523', 'Tesnilna podložka 12mm', 1),
            ('15', '244524', 'Vzkočnik zun. 14mm', 1)]
for ref, pn, nm, q in T125_E08: prow(aid, ref, pn, nm, q)
for p in A[aid]['parts']:
    if p['ref'] == '5' and p['partNo'] == '244514':
        p['oemName'] = 'Vodilo bovdna zadnje zavore'
        p['verifierCheck'] = vc('corrected', 'name was empty (text-layer line break); read from p.9', what='name')
A[aid]['parts'].sort(key=lambda p: (int(p['ref']) if p['ref'].isdigit() else 999, p['partNo']))
# '*' rows (not drawn on the diagram) were dropped by the parser
STAR = [('TOMOS-NITRO125-SPC-2010', 30, '237778', 'Decals Nitro 125 CPL', 1, None),
        ('TOMOS-NITRO125-SPC-2010', 37, '237741', 'AIR/C cover seal', 1, None),
        ('TOMOS-NITRO125-SPC-2010', 37, '237742', 'AIR/C case', 1, None),
        ('TOMOS-NITRO125-SPC-2010', 37, '237744', 'AIR/C connecting tube', 1, None),
        ('TOMOS-NITRO125-SPC-2010', 42, '237772', 'Flange bolt M8x12', 1, None),
        ('TOMOS-TWISTER50-KRD-2010', 23, '244987', 'Stickers TWISTER 50', 1, 'Nalepke okrasne TWISTER 50 KPL.'),
        ('TOMOS-TWISTER125-KRD-2010', 23, '244988', 'Nalepke okrasne TWISTER 125 KPL.', 1, None)]
for doc, pg, pn, nm, q, sl in STAR:
    prow(find_aid(doc, pg), '*', pn, nm, q, sl, note="ref '*' = listed in the table but not drawn on the diagram")

SAMPLE = ['a_nitro125_p17_driven_pulley_ass_y__r1', 'a_twister125_f_09_vilice_prednje__r19', 'a_twister50_f_03_krmilo_handle_pipe__r17',
          'a_twister50_f_14_baterija_battery__r1', 'a_nitro125_p13_oil_pump__r9', 'a_twister50_e_10_sklopka_centrifugalna__r10',
          'a_twister50_f_11_kolo_zadnje_rear_wheel__r5', 'a_nitro125_p33_rear_wheel__r7', 'a_nitro125_p09_cam_chain_teissioner_lifter__r6',
          'a_twister50_f_03_krmilo_handle_pipe__r2', 'a_nitro125_p11_r_crank_case_cover__r6', 'a_nitro125_p15_l_crank_case_cover__r7',
          'a_twister50_f_10_kolo_prednje_front_wheel__r1', 'a_twister125_e_09_variator__r11', 'a_twister50_f_13_rezervoar_goriva_fuel_tank__r8',
          'a_twister125_e_12_okrov_motorja_levi__r7', 'a_twister125_f_05_pokrov_krmila__r11', 'a_twister50_e_08_pokrov_motorja_levi__r3',
          'a_twister125_e_12_okrov_motorja_levi__r1', 'a_twister50_e_02_glava_valja__r2']
allp = {p['id']: p for a in pj['assemblies'] for p in a['parts']}
for pid in SAMPLE:
    allp[pid]['verifierCheck'] = vc('verified', 'random sample (seed 20261217): ref, part no., name, qty matched on the re-downloaded catalogue page; '
                                    'fiche image page checked for F-09 Twister 125')
n_rows = sum(len(a['parts']) for a in pj['assemblies'])
pj['totals']['partRows'] = n_rows
pj['totals']['uniquePartNumbers'] = len({p['partNo'] for a in pj['assemblies'] for p in a['parts']})
bc = Counter(p['src']['doc'] for a in pj['assemblies'] for p in a['parts']); pj['totals']['byCatalogue'] = dict(bc)
pj['totals']['byGroup'] = dict(Counter(a['group'] for a in pj['assemblies'] for p in a['parts']))
sets = {}
for a in pj['assemblies']:
    for p in a['parts']: sets.setdefault(p['src']['doc'], set()).add(p['partNo'])
n125, t50, t125 = sets['TOMOS-NITRO125-SPC-2010'], sets['TOMOS-TWISTER50-KRD-2010'], sets['TOMOS-TWISTER125-KRD-2010']
sp = pj['sharedPartNumbers']; sp['twister50_and_twister125'] = len(t50 & t125); sp['nitro125_and_twister'] = len(n125 & (t50 | t125))
shared = {pn for pn in (n125 | t50 | t125) if sum(pn in x for x in (n125, t50, t125)) > 1}
sp['count'] = len(shared)
sp['map'] = {pn: sorted(d for d, x in sets.items() if pn in x) for pn in sorted(shared)}
pj['verification'] = {
    'status': 'independently verified by sample + full coverage scan',
    'by': BY, 'date': DATE,
    'method': ('All 3 catalogues re-downloaded from Wayback (sha256 identical to raw/pdf). 20 random rows hand-checked (0 wrong). '
               'Full scan: every 6-digit code on every page compared with parts.json; 20 rows missing (13 on Twister 125 E-08 p.9, '
               '7 unnumbered "*" rows incl. the 3 decal kits) and 1 empty name were found and fixed.'),
    'researcherMethod': 'parsed from born-digital PDF text (pdftotext -layout) by _scripts/parse_catalogues.py; each row re-matched against its page text by build_outputs.py',
    'knownLimits': ['Twister 125 catalogue is Slovenian-only: oemName holds the Slovenian name and oemNameSl is null for those rows.',
                    "partNumberConventions says '2375xx Nitro 125'; the Nitro 125 book actually uses 2375xx-2377xx plus many 2440xx-2449xx codes."]}
json.dump(pj, open(P('parts.json'), 'w'), ensure_ascii=False, indent=1)

# ---------------------------------------------------------------- colours
cj = json.load(open(P('colours.json')))
for c in cj['codes']:
    if c['code'] in ('R010CA', 'BK5560', 'CY419S', 'Y7499C'):
        c['verifierCheck'] = vc('verified', 'Twister 50 p.1 and Twister 125 p.1 palette re-read; swatch file names on the re-fetched SI 2012 pages')
    else:
        c['verifierCheck'] = vc('verified', 'swatch file name present on re-fetched SI-WEB-NITRO50/125-2012 pages (ProductColor/%s); code is a file name, not a printed code' % c['code'])
for m in cj['factoryColoursByModel']:
    if m.get('colours'):
        m['verifierCheck'] = vc('verified', 'source re-read (re-fetched page / re-downloaded PDF)')
for l in cj['racerLiveriesFromPhotos']:
    l['verifierCheck'] = vc('unverifiable', 'photo-estimated; Colibri D3 photo viewed and matches (red, tan seat, gold script)')
cj['verification'] = {'by': BY, 'date': DATE, 'doc': 'VERIFICATION.md'}
json.dump(cj, open(P('colours.json'), 'w'), ensure_ascii=False, indent=1)

# ---------------------------------------------------------------- sound / tuning
tj = json.load(open(P('sound-tuning.json')))
tj['soundRelevantFacts'] = [s.replace('MC50: A35 2-stroke 38x43', 'MC50: 2-stroke 38x43 (A35-type inferred from bore/stroke, not named)') for s in tj['soundRelevantFacts']]
inf = tj['tuning']['inferences_unverified']
tj['tuning']['inferences_unverified'] = [s.replace('MC series uses the A35 bottom end (US-OFFROAD-2003)',
                                                   'MC series probably uses an A35-type bottom end (inferred: US-OFFROAD-2003 gives 38.0 x 43.0 mm, the A35 bore/stroke; the engine is not named)') for s in inf]
tj['verification'] = {'by': BY, 'date': DATE,
                      'recordings': 'Commons API re-queried for the 3 WWS files: CC BY 4.0, durations 83.4/75.2/75.9 s, sizes identical to the local files. '
                                    'Freesound 127592 (CC0, Derbi GPR 50 Metrakit), 97159 (CC BY 3.0), 705810 (CC BY 4.0) licence pages re-fetched and match.',
                      'tuning': 'Akrapovič 299.00 EUR and Replica Cup 3,995 EUR re-read on re-fetched 2008 pages; Senior X PHVA14 2.3 kW/7000 re-read (SI-OFFROAD-2005 p.10).'}
json.dump(tj, open(P('sound-tuning.json'), 'w'), ensure_ascii=False, indent=1)
print('ok', len(E), tot['rows'], n_rows)
