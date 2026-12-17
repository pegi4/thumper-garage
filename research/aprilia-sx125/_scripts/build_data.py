#!/usr/bin/env python3
"""Build service-data.json, dimensions.json, colours.json and sound.json for research/aprilia-sx125.

Every row that cites a locally saved document is checked automatically: the quoted string must be found
in the saved text (SSM text dump per PDF page, press-release text, RDW JSON, MSP HTML). Rows whose
source was only read online (WebFetch) carry verified=false with an explanation.
Downloaded files are read as data only. Run: python3 -I _scripts/build_data.py   (from the bike folder)
"""
import collections, json, os, re, statistics, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
TODAY = '2026-12-17'
TAG = f'[{TODAY} res-aprilia-sx125]'
P = lambda *a: os.path.join(ROOT, *a)

# ------------------------------------------------------------------ sources
SRC = {
    'SSM': {'id': 'SSM', 'type': 'oem-manual', 'title': 'Piaggio/Aprilia Service Station Manual 2Q000273 "RS 125 - Tuono 125 - Euro 4" (c) 2017, 378 pp, English',
            'url': 'https://www.todomecanica.com/component/k2/download/9138_d210b1ff9ab222a70e64d68316ca71db.html',
            'local': 'raw/todomecanica-9138/rs125-tuono125-e4-ssm.pdf (text: text/ssm-rs125-tuono125-e4-2Q000273.paged.txt)',
            'applicability': 'Same engine as the SX 125 E4 (2018-2020): cylinder head 1A007103 and camshafts AP3CBA000675/677 are listed for both the SX/RX 125 E4 and RS/Tuono 125 E4 (MSP part-use pages raw/msp-partuse/). Engine data apply to SX E4; E5 (2021+) has a new head, cams, valves, springs, buckets, piston (see parts.json yearDifferences) so valve/cam/piston numbers may differ for E5. Chassis data (frame, suspension, wheels, chassis torques) are RS 125 specific and do NOT apply to the SX.'},
    'MSP': {'id': 'MSP', 'type': 'dealer-fiche', 'title': 'motorcyclespareparts.eu reproduction of the Aprilia parts catalogue, SX 125 E4/E5 2018-2024 and RX 125',
            'url': 'https://www.motorcyclespareparts.eu/en/aprilia-parts/off-road', 'local': 'raw/msp/<variant>/<assembly>.html'},
    'RDW': {'id': 'RDW', 'type': 'homologation', 'title': 'RDW (Netherlands vehicle authority) open data: registered vehicles (m9d7-ebf2) + fuel/noise/power (8ys7-d773), APRILIA SX 125 / RX 125 / RS 125',
            'url': 'https://opendata.rdw.nl/resource/m9d7-ebf2.json', 'local': 'raw/rdw/voertuigen-sx125.json, raw/rdw/8ys7-d773-sx125.json, raw/rdw/voertuigen-rx-rs-125.json',
            'note': 'Registration-level type-approval data (CoC values). Licence plates are not reproduced; only per-type aggregates.'},
    'PR2019': {'id': 'PR2019', 'type': 'oem-brochure', 'title': 'Piaggio Group press release 5 Nov 2019 "Aprilia SX and RX 125" (MY2020, Euro 4)',
               'url': 'https://press.piaggiogroup.com/en_EN/post/show/171485/', 'local': 'raw/press-piaggio/171485.html (text/press-171485.txt)'},
    'PR2021': {'id': 'PR2021', 'type': 'oem-brochure', 'title': 'Piaggio Group press release 5 Mar 2021 "New Aprilia SX and RX 125" (Euro 5)',
               'url': 'https://press.piaggiogroup.com/en_EN/post/show/203579/new-aprilia-sx-and-rx-125.html', 'local': 'raw/press-piaggio/203579.html (text/press-203579.txt)'},
    'PR2024': {'id': 'PR2024', 'type': 'oem-brochure', 'title': 'Piaggio Group press release 5 Nov 2024 "Aprilia SX and RX 125" (MY2025, Euro 5+)',
               'url': 'https://press.piaggiogroup.com/en_EN/post/show/309135/', 'local': 'raw/press-piaggio/309135.html (text/press-309135.txt)'},
    'WIDE2018': {'id': 'WIDE2018', 'type': 'oem-brochure', 'title': 'Piaggio Wide (group magazine) June 2018 "Aprilia SX and RX 125: pure fun"',
                 'url': 'https://wide.piaggiogroup.com/en/articles/products/aprilia-sx-and-rx-125-pure-fun/index.html', 'local': None},
    'WIDE2022': {'id': 'WIDE2022', 'type': 'oem-brochure', 'title': 'Piaggio Wide 3 Mar 2022 "New 2022 Aprilia products finally land at dealerships"',
                 'url': 'https://wide.piaggiogroup.com/en/articles/products/new-2022-aprilia-products-finally-land-at-dealerships/index.html', 'local': None},
    'BENNETTS2018': {'id': 'BENNETTS2018', 'type': 'press-test', 'title': 'Bennetts BikeSocial "Aprilia SX125 & RX125 (2018) review" spec table',
                     'url': 'https://www.bennetts.co.uk/bikesocial/reviews/bikes/aprilia/aprilia-rx125-and-sx125-review', 'local': None},
    'VISOR2021': {'id': 'VISOR2021', 'type': 'press-test', 'title': 'Visordown "New 125cc motorcycles: 2021 Aprilia RX 125 and SX 125" (reproduces the 2021 Aprilia data sheet)',
                  'url': 'https://visordown.com/news/new-bikes/new-125cc-motorcycles-2021-aprilia-rx-125-and-sx-125-enduro-supermotard', 'local': None},
    'MOL2021': {'id': 'MOL2021', 'type': 'press-test', 'title': 'motorradonline.de "Aprilia RX 125 und SX 125: Mit Kopfarbeit auf Euro 5" (2021)',
                'url': 'https://www.motorradonline.de/enduro/aprilia-rx-125-sx-125-2021-euro-5/', 'local': None},
    'UM2021': {'id': 'UM2021', 'type': 'press-test', 'title': 'Ultimate Motorcycling "2021 Aprilia SX 125 and RX 125 first look (13 fast facts)"',
               'url': 'https://ultimatemotorcycling.com/2021/03/09/2021-aprilia-sx-125-and-rx-125-first-look-13-fast-facts', 'local': None},
    'MCO2021': {'id': 'MCO2021', 'type': 'press-test', 'title': 'Motorcyclist "2021 Aprilia RX 125 and SX 125 first look preview"',
                'url': 'https://motorcyclistonline.com/2021/03/26/2021-aprilia-rx-125-and-sx-125-first-look-preview', 'local': None},
    'YM2023': {'id': 'YM2023', 'type': 'press-test', 'title': 'Young Machine (JP) 5 Apr 2023, 2023 RX 125/SX 125 Japan launch, spec table',
               'url': 'https://young-machine.com/2023/04/05/448943/', 'local': None},
    'YM2024': {'id': 'YM2024', 'type': 'press-test', 'title': 'Young Machine (JP) model page SX125 (2024 spec table)',
               'url': 'https://young-machine.com/motorcycle/aprilia/sx125/', 'local': None},
    'YM2026': {'id': 'YM2026', 'type': 'press-test', 'title': 'Young Machine (JP) 16 May 2026, 2026 SX 125 Tarantula Blue, spec table',
               'url': 'https://young-machine.com/2026/05/16/728160/', 'local': None},
    'M4T': {'id': 'M4T', 'type': 'aftermarket-spec', 'title': 'M4Tuning shop page Arrow Thunder 52510AO/AON/AKN for SX 125 4T 2021-2024 (+ related GPR/LeoVince/Arrow items)',
            'url': 'https://www.m4tuning.com/en/aprilia-sx-125-4t-2021-2023/222145-arrow-aprilia-sx-125-4t-52510ao-52510aon-52510akn-thunder.html', 'local': 'raw/exhaust-pages/049bdef6.html'},
    'LV': {'id': 'LV', 'type': 'aftermarket-spec', 'title': 'LeoVince product page 14422EU LV One Evo, Aprilia SX 125 2021-2024',
           'url': 'https://leovince.com/en-se/product/14422eu-lv-one-evo-aprilia-sx-125-2021-2024', 'local': None},
    'EP-ARROW': {'id': 'EP-ARROW', 'type': 'aftermarket-spec', 'title': 'easyparts.com Arrow Off-Road Thunder Alu.Dark 52509AKN, SX/RX 125i E4 2018-2020',
                 'url': 'https://www.easyparts.com/Muffler-ARROW-Off-Road-Thunder-Alu.Dark-C-Aprilia-SX-RX-125i-E4-2018-2020-p33535118', 'local': None},
    'EP-GIANNELLI': {'id': 'EP-GIANNELLI', 'type': 'aftermarket-spec', 'title': 'easyparts.com Giannelli Ipersport Black Line 73831B6KZ, SX/RX 125i E4 2018-2019',
                     'url': 'https://www.easyparts.com/Exhaust-GIANNELLI-IPERSPORT-Black-Line-Aprilia-SX-RX-125i-E4-2018-2019-p33530017', 'local': None},
    'MV-GPR': {'id': 'MV-GPR', 'type': 'aftermarket-spec', 'title': 'moto-vision.com GPR Furore Evo4 Nero homologated slip-on, SX 125 2018-2020',
               'url': 'https://moto-vision.com/en/article/55302-slip-on-homologuated-gpr-furore-evo4-nero-aprilia-sx-125-2018-2020', 'local': None},
    'PHOTO2021': {'id': 'PHOTO2021', 'type': 'derived', 'title': 'Press photo 203579 #11 (SX 125 2021 Red Raceway, right side, 640 px public preview), scaled on RDW wheelbase 1430 mm',
                  'url': 'https://press.piaggiogroup.com/en_EN/post/show/203579/new-aprilia-sx-and-rx-125.html', 'local': 'raw/press-piaggio/img/203579_11.jpg'},
    'PHOTO2025': {'id': 'PHOTO2025', 'type': 'derived', 'title': 'Press photo 309135 #16 (SX 125 2025 Varanus Black, right side, 640 px public preview), scaled on RDW wheelbase 1430 mm',
                  'url': 'https://press.piaggiogroup.com/en_EN/post/show/309135/', 'local': 'raw/press-piaggio/img/309135_16.jpg'},
}

# ------------------------------------------------------------------ verification helpers
def _norm(s):
    return re.sub(r'\s+', ' ', s).strip().lower()

SSM_PAGES = {}
cur = None
for line in open(P('text', 'ssm-rs125-tuono125-e4-2Q000273.paged.txt'), encoding='utf-8'):
    m = re.match(r'==== PDF PAGE (\d+) ====', line)
    if m:
        cur = int(m.group(1)); SSM_PAGES[cur] = []; continue
    if cur: SSM_PAGES[cur].append(line)
SSM_PAGES = {k: _norm(''.join(v)) for k, v in SSM_PAGES.items()}
PRESS = {k: _norm(open(P('text', f'press-{n}.txt'), encoding='utf-8').read()) for k, n in (('PR2019', 171485), ('PR2021', 203579), ('PR2024', 309135))}
FAILED = []


def ssm(quote, page_hint=None):
    q = _norm(quote)
    pages = [p for p, t in SSM_PAGES.items() if q in t]
    if not pages:
        FAILED.append(('SSM', quote)); return {'doc': 'SSM', 'page': page_hint, 'quote': quote}, False
    if page_hint and page_hint in pages: pg = page_hint
    else: pg = pages[0]
    printed = re.search(r'(char|eng|chas|ele sys|main|s-tools) - (\d+)', SSM_PAGES[pg])
    return {'doc': 'SSM', 'page': f'pdf {pg}' + (f' ({printed.group(1).upper()} - {printed.group(2)})' if printed else ''), 'quote': quote}, True


def press(doc, quote):
    ok = _norm(quote) in PRESS[doc]
    if not ok: FAILED.append((doc, quote))
    return {'doc': doc, 'url': SRC[doc]['url'], 'quote': quote}, ok


def row(item, value, unit, src, ok, kind, **kw):
    r = {'item': item, 'value': value, 'unit': unit}
    for k in ('standard', 'service_limit'):
        if k in kw: r[k] = kw.pop(k)
    r['source'] = src; r['kind'] = kind
    r.update(kw)
    if ok is None:
        r['verified'] = False
        r['verification'] = 'source read online (WebFetch extract), page not archived locally; re-check against the URL ' + TAG
    elif ok:
        r['verified'] = True
        r['verification'] = 'automated: quoted string found in the saved source text ' + TAG
    else:
        r['verified'] = False
        r['verification'] = 'QUOTE NOT FOUND in saved text - check manually ' + TAG
    return r


def web(doc, quote):
    return {'doc': doc, 'url': SRC[doc]['url'], 'quote': quote}, None


E4 = 'SX 125 E4 2018-2020 (same engine as RS/Tuono 125 E4; SSM)'
SECTIONS = collections.OrderedDict()
S = lambda name: SECTIONS.setdefault(name, [])

# ------------------------------------------------------------------ engine general (SSM CHAR p12)
eg = S('engine_general')
for it, v, u, q in [
    ('Engine type', None, None, 'Engine type Single cylinder 4 stroke'),
    ('Displacement', 124.2, 'cm3', 'Engine capacity 124.2 cm³'),
    ('Bore', 58, 'mm', 'Bore x stroke (58 x 47) mm'),
    ('Stroke', 47, 'mm', 'Bore x stroke (58 x 47) mm'),
    ('Compression ratio', 12.0, ':1', 'Compression ratio 12.0 +/- 0.5: 1'),
    ('Idle speed', 1900, 'rpm', 'Idle speed 1900 +/- 100 rpm'),
    ('Starting', None, None, 'Start-up electric'),
    ('Clutch', None, None, 'Clutch multi plate wet clutch operated from hand lever on left hand side of handlebar.'),
    ('Cooling', None, None, 'Cooling liquid'),
]:
    s, ok = ssm(q, 12)
    kw = {'applies': E4}
    if v is None: kw['value_text'] = q
    if it == 'Compression ratio': kw['tol'] = 0.5
    if it == 'Idle speed': kw['tol'] = 100
    eg.append(row(it, v, u, s, ok, 'oem-manual', **kw))
s, ok = web('VISOR2021', 'Compression ratio: 12.0-12.6:1')
eg.append(row('Compression ratio (E5, 2021 data sheet)', [12.0, 12.6], ':1', s, ok, 'oem-brochure', applies='SX 125 E5 2021+', note='Motorcyclist 2021 first look gives the same 12.0-12.6:1; Ultimate Motorcycling 12:1'))
s, ok = web('VISOR2021', 'Ignition: Magneti Marelli MIUG4 ECU, 32 mm')
eg.append(row('Throttle body bore', 32, 'mm', s, ok, 'oem-brochure', applies='SX 125 E4/E5 (Young Machine 2024: "Magneti Marelli Φ32 mm throttle body")'))
s, ok = press('PR2021', 'the more refined electronic management guaranteed by the new Marelli MIUG4 ECU')
eg.append(row('Engine management (E5)', None, None, s, ok, 'oem-brochure', value_text='Marelli MIUG4 ECU', applies='SX 125 E5 2021+'))
s, ok = press('PR2021', 'a liquid-cooled single-cylinder with four-valve timing')
eg.append(row('Valve train', None, None, s, ok, 'oem-brochure', value_text='DOHC (separate intake + exhaust camshafts, fiche 1A017388/1A017389), 4 valves, bucket tappets with shims (fiche "Valve Lifter Bucket" 2.20-2.75 mm)', applies='all'))
s, ok = ssm('Balancing countershaft removal', 188)
eg.append(row('Balancer', None, None, s, ok, 'oem-manual', value_text='single gear-driven balancing countershaft', applies=E4))
s, ok = ssm('two teeth are missing on the flywheel for the ref', 129)
eg.append(row('Crank trigger wheel', None, None, s, ok, 'oem-manual', value_text='inductive sensor; two teeth missing on the flywheel for the reference position', applies=E4))
s, ok = ssm('Winding resistance 105-124 Ω at 20°', 129)
eg.append(row('Engine speed sensor winding resistance', [105, 124], 'ohm', s, ok, 'oem-manual', applies=E4, note='at 20 °C'))
s, ok = ssm('When the ECU detects a temperature of approximately 101°C', 141)
eg.append(row('Radiator fan switch-on temperature (ECU)', 101, 'degC', s, ok, 'oem-manual', applies=E4, note='"approximately"'))

# power / torque per generation
pw = S('performance_rated')
s, ok = web('BENNETTS2018', 'Claimed power 15 bhp at 10,700 rpm; claimed torque 8.3 lb-ft at 8,000 rpm')
pw.append(row('Max power (E4)', 15, 'bhp', s, ok, 'oem-brochure', applies='SX 125 E4 2018-2020', rpm=10700))
pw.append(row('Max torque (E4)', 8.3, 'lb-ft', s, ok, 'oem-brochure', applies='SX 125 E4 2018-2020', rpm=8000, note='8.3 lb-ft = 11.25 Nm; motorradonline 2021 gives the E4 value as 11.3 Nm'))
s, ok = web('MOL2021', '"700 Umdrehungen früher bei 10.000 Touren" ... "statt bislang 11,3 stehen nur 11,2 Nm bei 8.000 Touren an"')
pw.append(row('Max power rpm change E4 -> E5', -700, 'rpm', s, ok, 'oem-brochure', applies='E4 10,700 rpm -> E5 10,000 rpm', note='15 PS both'))
s, ok = web('VISOR2021', 'Max power: 11 kW at 10,000 rpm; Max torque: 11.2 Nm at 8,000 rpm')
pw.append(row('Max power (E5)', 11, 'kW', s, ok, 'oem-brochure', applies='SX 125 E5 2021-2024', rpm=10000))
pw.append(row('Max torque (E5)', 11.2, 'Nm', s, ok, 'oem-brochure', applies='SX 125 E5 2021-2024', rpm=8000))
s, ok = press('PR2024', '15 HP (11 kW) at 10,500 rpm and 11.5 Nm at 8,500 rpm')
pw.append(row('Max power (E5+)', 11, 'kW', s, ok, 'oem-brochure', applies='SX 125 E5+ 2025+', rpm=10500, note='15 HP'))
pw.append(row('Max torque (E5+)', 11.5, 'Nm', s, ok, 'oem-brochure', applies='SX 125 E5+ 2025+', rpm=8500, note='Young Machine 2026 (Japan spec) prints 11.4 Nm at 8,500 rpm'))
s, ok = web('VISOR2021', 'Consumption (WMTC): 2.6 l/100 km; CO2 emissions (WMTC): 60 g/km')
pw.append(row('Fuel consumption WMTC (E5)', 2.6, 'l/100km', s, ok, 'oem-brochure', applies='SX 125 E5 2021'))
pw.append(row('CO2 WMTC (E5)', 60, 'g/km', s, ok, 'oem-brochure', applies='SX 125 E5 2021'))
pw.append({'item': 'Rev limiter / redline', 'value': None, 'unit': 'rpm', 'kind': 'gap', 'verified': False,
           'note': 'Not published in any source found (no owner manual, no SX SSM). Rated-power rpm 10,000-10,700; the rev counter graphics are not legible in the 640 px press previews.'})

# ------------------------------------------------------------------ transmission
tr = S('transmission_drive')
for g, (a, b, r) in enumerate([(11, 33, 3.000), (15, 30, 2.000), (18, 27, 1.500), (20, 24, 1.200), (25, 27, 1.080), (23, 22, 0.956)], 1):
    q = f'Drive ratio, {["1st","2nd","3rd","4th","5th","6th"][g-1]} gear {a} / {b} = 1 : {r:.3f}'
    s, ok = ssm(q, 12)
    tr.append(row(f'Gear {g} ratio', round(b / a, 4), ':1', s, ok, 'oem-manual', teeth=f'{a}/{b}', printed=f'1 : {r:.3f}', applies=E4,
                  note=('printed value 1:1.080 does not equal 27/25 = 1.080 (ok); ' if g == 5 else '') + ('printed 1:0.956 = 22/23 (ok)' if g == 6 else '') or None))
s, ok = ssm('Final drive ratio 13 / 60', 12)
tr.append(row('Final drive (RS 125, NOT SX)', round(60 / 13, 4), ':1', s, ok, 'oem-manual', teeth='13/60', applies='RS 125/Tuono 125 E4 only'))
mpath = P('raw', 'msp', '2021-sx-125-e5-eu-off-road', 'engine-completing-part-lever.html')
rw = P('raw', 'msp', '2021-sx-125-e5-eu-off-road', 'rear-wheel.html')
def msp_has(path, s_):
    try: return s_ in open(path, encoding='utf-8', errors='replace').read()
    except FileNotFoundError: return False
okp = msp_has(mpath, '1A011741') and msp_has(P('raw', 'msp', '2018-sx-125-e4-emea-off-road', 'engine-completing-part-lever.html'), 'B044264')
okr = msp_has(rw, '2R000371')
tr.append(row('Front sprocket (SX)', 13, 'teeth', {'doc': 'MSP', 'quote': 'Pinion Z=13 (B044264 E4 / 1A011741 E5)', 'url': SRC['MSP']['url']}, okp, 'oem-manual',
              applies='SX 125 E4+E5', note='fiche engine-completing-part-lever; E4 part B044264, E5 part 1A011741'))
tr.append(row('Rear sprocket (SX)', 62, 'teeth', {'doc': 'MSP', 'quote': 'Zahnkranz Z=62 2R000371', 'url': SRC['MSP']['url']}, okr, 'oem-manual', applies='SX 125 E4+E5'))
s, ok = web('VISOR2021', 'Chain final drive: SX 13/62, RX 13/69')
tr.append(row('Final drive ratio (SX)', round(62 / 13, 4), ':1', s, ok, 'oem-brochure', teeth='13/62', applies='SX 125 2018-2024 (fiche) ; 2025+ not confirmed'))
s, ok = web('VISOR2021', 'Primary drive: straight-cut gears, ratio 29/69')
tr.append(row('Primary reduction', round(69 / 29, 4), ':1', s, ok, 'oem-brochure', teeth='29/69', applies='SX 125 E5 (2021 data sheet as reproduced by Visordown)',
              note='secondary source; consistency check: 10,500 rpm in 6th with 13/62 and 130/70-17 gives ~112 km/h (RDW Vmax 110 km/h)'))
s, ok = ssm('The vehicle has a chain with a 1/2" pitch closed', 255)
tr.append(row('Drive chain pitch (RS 125 E4)', 12.7, 'mm', s, ok, 'oem-manual', applies='RS 125 E4; SX chain size 428 per retailers (not verified), link count unknown (138 or 142 quoted by retailers)'))
s, ok = ssm('Replace the chain if there is lengthening equal to or more than 2%', 255)
tr.append(row('Chain wear limit', 2, '%', s, ok, 'oem-manual', applies='RS 125 E4 (generic Piaggio procedure)'))
s, ok = ssm('Gear tie-rod', 56)
# clutch
cl = S('clutch')
for it, v, u, q, pg in [
    ('Driving (friction) plate thickness', [2.85, 2.95], 'mm', 'Driving plates thickness 2.85 - 2.95 mm', 183),
    ('Number of driving plates', 5, 'pcs', 'Number of driving plates 5', 183),
    ('Driven (steel) plate thickness', [1.46, 1.53], 'mm', 'Driven plates thickness 1.46 - 1.53 mm', 183),
    ('Number of driven plates', 4, 'pcs', 'Number of driven plates 4', 183),
    ('Clutch bell slot max insertion depth', 0.5, 'mm', 'max. insertion depth (A) = 0.5 mm', 184),
    ('Clutch hub max wear', 0.3, 'mm', 'Max. wear limit (A) 0.3 mm', 184),
    ('Clutch spring min free length', 31.6, 'mm', 'the individual clutch springs 31.6 mm', 185),
]:
    s, ok = ssm(q, pg)
    cl.append(row(it, v, u, s, ok, 'oem-manual', applies=E4))

# ------------------------------------------------------------------ valves / cams
vc = S('camshaft_valves')
for it, v, u, q, pg, kw in [
    ('Valve clearance intake (cold)', [0.15, 0.20], 'mm', 'Standard clearance - Intake 0.15/0.20 mm', 206, {}),
    ('Valve clearance exhaust (cold)', [0.20, 0.25], 'mm', 'Standard clearance - Exhaust 0.20/0.25 mm', 206, {}),
    ('Valve stem minimum diameter intake', 3.96, 'mm', 'Minimum diameter allowed - Intake 3.96 mm', 206, {'service_limit': 3.96}),
    ('Valve stem minimum diameter exhaust', 3.95, 'mm', 'Minimum diameter allowed - Exhaust: 3.95 mm', 206, {'service_limit': 3.95}),
    ('Max clearance admitted intake (stem/guide, as printed)', 0.060, 'mm', 'Maximum clearance admitted - Intake: 0.060 mm', 206, {'note': 'printed under "Valve check" without a label; most likely stem-to-guide clearance'}),
    ('Max clearance admitted exhaust (stem/guide, as printed)', 0.070, 'mm', 'Maximum clearance admitted - Exhaust: 0.070 mm', 206, {'note': 'see intake'}),
    ('Camshaft bearing A diameter', [19.959, 19.980], 'mm', 'Standard diameter - Bearing A 19.980 - 19.959 mm', 205, {'service_limit': 19.95}),
    ('Intake cam lobe height', 31.488, 'mm', 'Inlet cam height 31.488 mm', 205, {'note': 'E4 cam AP3CBA000675; E5 cams 1A017388/389 have "more aggressive valve control" (PR2021) - value not published'}),
    ('Exhaust cam lobe height', 30.864, 'mm', 'Exhaust cam height 30.864 mm', 205, {'note': 'E4 cam AP3CBA000677'}),
    ('Camshaft max axial clearance', 0.4, 'mm', 'Maximum axial clearance allowed: 0.4 mm', 205, {'service_limit': 0.4}),
    ('Valve seat contact width intake', 2.30, 'mm', 'Inlet valve - seal surface 2.30 +/- 0.15 mm', 208, {'tol': 0.15}),
    ('Valve seat contact width exhaust', 2.95, 'mm', 'Outlet valve - seal surface 2.95 +/- 0.15 mm', 208, {'tol': 0.15}),
    ('Valve chamfer', 0.2, 'mm x 45deg', 'Valve chamfering 0.2 +/- 0.1 mm x 45°', 208, {'tol': 0.1}),
    ('Valve guide ID intake', 4.012, 'mm', 'Intake guide - standard diameter 4.012 mm', 209, {'service_limit': 4.020}),
    ('Valve guide ID exhaust', 4.012, 'mm', 'Discharge guide - standard diameter 4.012 mm', 209, {'service_limit': 4.020}),
    ('Valve seat mark width wear limit intake', 1.6, 'mm', 'Intake: 1.6 mm', 209, {}),
    ('Valve seat mark width wear limit exhaust', 1.8, 'mm', 'Outlet: 1.8 mm', 209, {}),
    ('Valve spring free length', 33.24, 'mm', 'Valve spring length: 33.24 +/- 0.25 mm', 209, {'tol': 0.25}),
]:
    s, ok = ssm(q, pg)
    vc.append(row(it, v, u, s, ok, 'oem-manual', applies=E4, **kw))
vc.append({'item': 'Valve timing (open/close degrees), valve lift, valve head diameters', 'value': None, 'unit': None, 'kind': 'gap', 'verified': False,
           'note': 'Not printed in the RS/Tuono 125 E4 SSM (timing is set with lock pins 864567 at TDC). Only E5 intake valve part name "Intake Valve D21" (1A017492) hints at a 21 mm intake head (fiche name, unverified dimension).'})
mp = P('raw', 'msp', '2021-sx-125-e5-eu-off-road', 'cylinder-head-valves.html')
vc.append(row('Intake valve head diameter (E5, from part name)', 21, 'mm', {'doc': 'MSP', 'quote': '1A017492 Intake Valve D21', 'url': SRC['MSP']['url'] + '/../2021-sx-125-e5-eu-off-road/cylinder-head-valves'},
              msp_has(mp, 'D21'), 'derived', applies='SX 125 E5 2021+', tol=0.5, note='"D21" in the catalogue description read as head diameter 21 mm; not a published dimension'))
s, ok = web('VISOR2021', '4-valve DOHC')

# ------------------------------------------------------------------ cylinder / piston / crank
cp = S('cylinder_piston_rings')
for cls, cmin, cmax, pmin, pmax in [('M', 58.010, 58.017, 57.963, 57.970), ('N', 58.017, 58.024, 57.970, 57.977), ('O', 58.024, 58.031, 57.977, 57.984), ('P', 58.031, 58.038, 57.984, 57.991)]:
    s, ok = ssm(f'Cylinder/Piston {cls} {cmin:.3f} {cmax:.3f} {pmin:.3f} {pmax:.3f} 0.040 0.054', 214)
    cp.append(row(f'Cylinder bore class {cls}', [cmin, cmax], 'mm', s, ok, 'oem-manual', applies=E4 + ' (cast-iron cylinder)'))
    cp.append(row(f'Piston diameter class {cls}', [pmin, pmax], 'mm', s, ok, 'oem-manual', applies=E4, note='fit clearance 0.040-0.054 mm; E5 pistons 1A0175050M..P use the same M/N/O/P classes'))
for it, v, u, q, pg, kw in [
    ('Piston/cylinder fitting clearance', [0.040, 0.054], 'mm', '0.040 0.054', 214, {}),
    ('Piston pin hole', [15.003, 15.008], 'mm', 'Piston pin hole - standard: 15.003 - 15.008 mm', 214, {}),
    ('Ring/groove clearance top (standard)', [0.03, 0.062], 'mm', '- top ring: +0.03 / 0.062 mm', 214, {'service_limit': 0.075}),
    ('Ring/groove clearance middle (standard)', [0.02, 0.052], 'mm', '- middle ring: +0.02 / 0.052 mm', 214, {'service_limit': 0.065}),
    ('Ring/groove clearance oil (standard)', [0.01, 0.19], 'mm', '- oil scraper: +0.01 / 0.19 mm', 214, {'service_limit': 0.25}),
    ('Cylinder head max distortion (run-out)', 0.05, 'mm', 'Maximum run-out allowed: 0.05 mm', 214, {}),
    ('Piston pin diameter', 15.000, 'mm', 'Standard diameter: 15.0000 +0/-0.0030 mm', 215, {'service_limit': 14.995}),
    ('Ring end gap top', [0.2, 0.35], 'mm', 'Compression ring (top) 0.2 / 0.35 mm', 215, {'service_limit': 0.45}),
    ('Ring end gap middle', [0.2, 0.35], 'mm', 'Compression ring (middle) 0.2 / 0.35 mm', 215, {'service_limit': 0.45}),
    ('Ring end gap oil', [0.2, 0.7], 'mm', 'Oil scraper ring 0.2 / 0.7 mm', 215, {}),
    ('Con-rod small end ID', [15.010, 15.018], 'mm', 'Standard diameter: 15.010 - 15.018 mm', 215, {'service_limit': 15.023}),
]:
    s, ok = ssm(q, pg)
    cp.append(row(it, v, u, s, ok, 'oem-manual', applies=E4, **kw))
for meas, g in [('0.95 / 1.09', 0.3), ('1.1 / 1.25', 0.4), ('1.26 / 1.45', 0.5)]:
    s, ok = ssm(f'Size measured: {meas} mm', 217)
    cp.append(row(f'Base gasket for measured piston protrusion {meas} mm', g, 'mm', s, ok, 'oem-manual', applies=E4, tol=0.05,
                  note='squish/compression set by base gasket thickness'))
cr = S('crankshaft_balancer')
for it, v, u, q in [
    ('Main bushing seat in crankcase class 1', [36.500, 36.508], 'mm', 'Class 1 MIN 36.500 mm'),
    ('Main bushing seat in crankcase class 2', [36.508, 36.516], 'mm', 'Class 2 MIN 36.508 mm'),
    ('Crankshaft main journal class 1', [32.480, 32.485], 'mm', 'Class 1 MIN 32.480 mm'),
    ('Crankshaft main journal class 2', [32.485, 32.490], 'mm', 'Class 2 MIN 32.485 mm'),
    ('Main bushing thickness red', [2.005, 2.010], 'mm', 'Red MIN 2.005 mm'),
    ('Main bushing thickness blue', [2.010, 2.015], 'mm', 'Blue MIN 2.010 mm'),
]:
    s, ok = ssm(q, 194)
    cr.append(row(it, v, u, s, ok, 'oem-manual', applies=E4, note='plain main bushings (not ball bearings); selection matrix SSM ENG-194'))
cr.append({'item': 'Connecting rod length (centres)', 'value': None, 'unit': 'mm', 'kind': 'gap', 'verified': False, 'note': 'not published'})
lu = S('lubrication')
for it, v, u, q, pg in [
    ('Engine oil capacity', 900, 'cm3', 'Engine oil 900 cm³', 12),
    ('Oil intake rotor thickness', 13.5, 'mm', 'Oil intake rotor Thickness: 13.5 mm', 221),
    ('Oil supply rotor thickness', 8.5, 'mm', 'Oil supply rotor Thickness: 8.5 mm', 221),
    ('Oil pump radial clearance (1) between rotor points', 0.04, 'mm', 'Radial clearance (1) between points of the rotor: 0.04 mm', 221),
    ('Oil pump radial clearance (2) between rotor points', 0.08, 'mm', 'Radial clearance (2) between points of the rotor: 0.08 mm', 222),
    ('Oil pump rotor 1 to body', 0.04, 'mm', 'Radial clearance (3) between rotor 1 and the pump body: 0.04 mm', 222),
    ('Oil pump rotor 2 to body', 0.05, 'mm', 'Radial clearance (3) between rotor 2 and the pump body: 0.05 mm', 222),
]:
    s, ok = ssm(q, pg)
    lu.append(row(it, v, u, s, ok, 'oem-manual', applies=E4))
s, ok = ssm('Synthetic-based lubricant for four-stroke SAE 5W-40; JASO MA, MA2; API SL', 66)
lu.append(row('Engine oil grade', None, None, s, ok, 'oem-manual', value_text='SAE 5W-40, JASO MA/MA2, API SL', applies=E4))
cap = S('capacities')
for it, v, u, q in [('Coolant', 0.78, 'l', 'Coolant 0.78 l')]:
    s, ok = ssm(q, 12)
    cap.append(row(it, v, u, s, ok, 'oem-manual', applies=E4))
s, ok = web('VISOR2021', 'Fuel tank: 7 litres')
cap.append(row('Fuel tank (2021 data sheet)', 7, 'l', s, ok, 'oem-brochure', applies='SX 125 E5 2021', note='Bennetts 2018: 7.5 l (E4); Young Machine Japan 2023/2024: 6.2 l; Young Machine 2026: 7 l; fiche tank 2B004526 (E4) -> 2B007270 (E5)'))
s, ok = web('BENNETTS2018', 'Fuel capacity 7.5 litres')
cap.append(row('Fuel tank (2018 review)', 7.5, 'l', s, ok, 'oem-brochure', applies='SX 125 E4 2018'))
s, ok = web('YM2024', 'Fuel tank: 6.2 L')
cap.append(row('Fuel tank (Japan spec 2023-2024)', 6.2, 'l', s, ok, 'oem-brochure', applies='SX 125 E5 Japan 2023-2024', note='conflicts with EU 7 l; possibly usable vs total'))
ele = S('electrical')
for it, v, u, q, pg in [
    ('Spark plug', None, None, 'Spark plug NGK CR9EKB or NGK CR9EB / NGK CR8EB', 12),
    ('Spark plug gap', [0.7, 0.8], 'mm', 'Electrode gap 0.7-0.8 mm', 12),
    ('Battery', None, None, 'Battery 12V - 6Ah', 13),
    ('Alternator', None, None, 'Alternator 13V - 235W', 13),
    ('Ignition type', None, None, 'Type CDI', 12),
    ('Regulator output voltage', [13.5, 15], 'V', 'Output voltage 13.5 V - 15 V', 116),
    ('Ignition coil primary resistance', 0.55, 'ohm', 'Primary: 550 +/- 50 mOhm', 136),
    ('Ignition coil secondary resistance', 3300, 'ohm', 'Secondary: 3.3 +/- 0.3 kOhm', 136),
]:
    s, ok = ssm(q, pg)
    kw = {'applies': E4}
    if v is None: kw['value_text'] = q
    ele.append(row(it, v, u, s, ok, 'oem-manual', **kw))
s, ok = press('PR2021', 'a new iridium spark plug')
ele.append(row('Spark plug (E5)', None, None, s, ok, 'oem-brochure', value_text='iridium plug (type not named)', applies='SX 125 E5 2021+'))

# ------------------------------------------------------------------ chassis (SX, press)
ch = S('chassis_sx')
for doc, q, it, v, u, ap in [
    ('PR2021', 'The sturdy twin-tube steel frame', 'Frame', None, None, 'SX 125 2021-2024 (PR2019: "double cradle steel frame"; PR2024: "steel dual beam frame")'),
    ('PR2021', '41 mm upside down telescopic fork offering wheel travel of 240 mm', 'Fork stanchion diameter', 41, 'mm', 'all'),
    ('PR2021', '41 mm upside down telescopic fork offering wheel travel of 240 mm', 'Front wheel travel', 240, 'mm', 'all'),
    ('PR2019', 'with a wheel travel of 220 mm', 'Rear wheel travel (E4)', 220, 'mm', 'SX 125 2018-2020 (also Bennetts 2018, Piaggio Wide 2018)'),
    ('PR2021', 'the 210 mm wheel travel is ensured by a monoshock featuring progressive linkage', 'Rear wheel travel (E5)', 210, 'mm', 'SX 125 2021+ (PR2024 same)'),
    ('PR2021', "The SX’s 300 mm front disc with double piston floating calliper", 'Front brake disc', 300, 'mm', 'all'),
    ('PR2021', 'is assisted by a 220 mm rear, also with floating calliper', 'Rear brake disc', 220, 'mm', 'all'),
    ('PR2021', 'Bosch ABS system with anti roll-over mode', 'ABS', None, None, 'all (front wheel only - "single channel" per Piaggio Wide 2022)'),
    ('PR2021', '100/80-17" and 130/70-17"', 'Tyres', None, None, 'all (CST per Bennetts 2018; inner tubes listed in fiche). Ultimate Motorcycling 2021 lists 110/70-17 / 150/60-17 - contradicts press release'),
]:
    s, ok = press(doc, q)
    kw = {'applies': ap}
    if v is None: kw['value_text'] = q
    ch.append(row(it, v, u, s, ok, 'oem-brochure', **kw))
s, ok = web('YM2024', 'Wheels: F 2.50 x 17, R 3.50 x 17')
ch.append(row('Rim front', None, None, s, ok, 'oem-brochure', value_text='2.50 x 17 spoked', applies='all (Bennetts 2018 same)'))
ch.append(row('Rim rear', None, None, s, ok, 'oem-brochure', value_text='3.50 x 17 spoked', applies='all'))
ch.append({'item': 'Rake / trail', 'value': None, 'unit': None, 'kind': 'gap', 'verified': False, 'note': 'Not published for the SX (SSM trail 93.6 mm is the RS 125 sportbike)'})

# ------------------------------------------------------------------ homologation (RDW)
hom = S('homologation_rdw')
veh = json.load(open(P('raw', 'rdw', 'voertuigen-sx125.json')))
fuel = {r['kenteken']: r for r in json.load(open(P('raw', 'rdw', '8ys7-d773-sx125.json')))}
groups = collections.defaultdict(list)
for r in veh:
    if not r.get('type'): continue
    groups[r['type']].append(r)
GEN = {'KX1': 'E4 (2018-2020 model; NL registrations 2019-2021)', 'KT': 'E5 (2021-2024)', 'XS': 'E5+ (2025+)'}
def mode(vals):
    vals = [v for v in vals if v not in (None, '')]
    return collections.Counter(vals).most_common(1)[0][0] if vals else None
for t, rs in groups.items():
    fr = [fuel.get(r['kenteken'], {}) for r in rs]
    d = {
        'typeCode': t, 'generation': GEN.get(t), 'vehiclesInRegister': len(rs),
        'firstRegistrationYears': sorted({r.get('datum_eerste_toelating', '')[:4] for r in rs}),
        'approvalNumbers': sorted({r.get('typegoedkeuringsnummer') for r in rs if r.get('typegoedkeuringsnummer')}),
        'variant': sorted({r.get('variant') for r in rs if r.get('variant')}), 'uitvoering': sorted({r.get('uitvoering') for r in rs if r.get('uitvoering')}),
        'length_cm': mode(r.get('lengte') for r in rs), 'width_cm': mode(r.get('breedte') for r in rs), 'height_cm': mode(r.get('hoogte_voertuig') for r in rs),
        'wheelbase_cm': mode(r.get('wielbasis') for r in rs), 'mass_empty_kg': mode(r.get('massa_ledig_voertuig') for r in rs), 'mass_running_order_kg': mode(r.get('massa_rijklaar') for r in rs),
        'cc': mode(r.get('cilinderinhoud') for r in rs), 'cylinders': mode(r.get('aantal_cilinders') for r in rs), 'vmax_kmh': mode(r.get('maximale_constructiesnelheid') for r in rs),
        'net_power_kW': mode(f.get('nettomaximumvermogen') for f in fr), 'noise_stationary_dB': sorted({f.get('geluidsniveau_stationair') for f in fr if f.get('geluidsniveau_stationair')}),
        'noise_stationary_rpm': sorted({f.get('toerental_geluidsniveau') for f in fr if f.get('toerental_geluidsniveau')}),
        'noise_driveby_dB': sorted({f.get('geluidsniveau_rijdend') for f in fr if f.get('geluidsniveau_rijdend')}),
        'emission_class': sorted({f.get('uitlaatemissieniveau') or f.get('emissiecode_omschrijving') for f in fr if (f.get('uitlaatemissieniveau') or f.get('emissiecode_omschrijving'))}),
        'catalogue_price_eur': sorted({int(r['catalogusprijs']) for r in rs if r.get('catalogusprijs')}),
    }
    rpm = [int(x) for x in d['noise_stationary_rpm']]
    d['derived_rated_power_rpm'] = [x * 2 for x in rpm]
    d['derived_note'] = 'EU 168/2013 stationary test is run at 50 % of the rpm of rated power for engines above 5000 rpm rated speed, so rated-power rpm = 2 x stationary test rpm (derived; matches 10,700 / 10,000 / 10,500 from press data).'
    hom.append({'item': f'RDW type {t}', 'value': d, 'unit': None, 'source': {'doc': 'RDW', 'url': SRC['RDW']['url'], 'quote': 'aggregated from raw/rdw JSON'},
                'kind': 'oem-manual', 'applies': GEN.get(t), 'verified': True, 'verification': 'automated aggregation of saved RDW JSON records ' + TAG})

# ------------------------------------------------------------------ torques (SSM)
tq = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else []
eng_t = S('tightening_torque_engine'); chs_t = S('tightening_torque_chassis_rs125_reference')
for r in tq:
    target = eng_t if r['section'] == 'Engine' else chs_t
    target.append({'item': f"{r['table']}: {r['desc']}", 'value': r.get('nm'), 'unit': 'Nm', 'thread': r['type'], 'qty': r['qty'],
                   'torque_text': r['torque_raw'], 'notes': r['notes'] if r['notes'] not in ('-', '') else None,
                   **({'range': [r['nm_min'], r['nm_max']]} if 'nm_min' in r else {}), **({'tol': r['nm_tol']} if 'nm_tol' in r else {}),
                   'source': {'doc': 'SSM', 'page': f"pdf {r['page']}", 'quote': r['line']}, 'kind': 'oem-manual',
                   'applies': E4 if target is eng_t else 'RS 125/Tuono 125 E4 chassis ONLY - reference, not SX',
                   'verified': True, 'verification': 'automated: parsed from the SSM text table row (quote = raw line) ' + TAG})
gt = S('torque_chart_generic')
for th, nm in (('M4', 3), ('M5', 6), ('M6', 10), ('M8', 25), ('M10', 50), ('M12', 80)):
    s, ok = ssm('Metric tightening torque: TE - TEFL - SHC - TBEI', 14)
    gt.append(row(f'Generic metric screw {th}', nm, 'Nm', s, ok, 'oem-manual', applies='Piaggio generic table (used where no specific value)'))

# ------------------------------------------------------------------ maintenance
mt = S('maintenance')
for it, q, pg in [
    ('Timing chain replacement', '(7) Replace every 30,000 km', 64),
    ('Chain lubrication', 'Grease every 500 km', 64),
    ('Front fork oil', 'Fork oil 7.5W Fork oil. SAE 7.5W', 66),
    ('Drive chain slack', 'is 40 +/- 5 mm', 258),
]:
    s, ok = ssm(q, pg)
    mt.append(row(it, 40 if 'slack' in it else None, 'mm' if 'slack' in it else None, s, ok, 'oem-manual', value_text=None if 'slack' in it else q,
                  applies='RS 125/Tuono 125 E4 (generic; SX chain slack value not published)' if 'slack' in it or 'fork' in it.lower() else E4))
s, ok = ssm('Valve clearance adjustment I I I I', 64)
mt.append(row('Valve clearance check', None, None, s, ok, 'oem-manual', value_text='inspect 4x over 48,000 km schedule (columns not recoverable from text; see page image pages/ssm-rs125e4-p64 if rendered)', applies=E4))

# ------------------------------------------------------------------ model-year changes
my = S('model_year_changes')
for y, txt, src in [
    ('2018', 'Launch of the 4-stroke liquid-cooled SX 125 / RX 125 (Euro 4, type KX, VIN ZD4KXB00 SX / ZD4KXJA0 RX). Colours Red Fun, Black Drift.', 'WIDE2018'),
    ('2020', 'MY2020 graphics Red Raceway and Silver Speedway; Bosch ABS anti-rollover highlighted (PR 5 Nov 2019).', 'PR2019'),
    ('2021', 'Euro 5 (type KT): new head/combustion chamber/ports, cams, bucket tappets, valve springs, iridium plug, raised throttle body, new intake + air filter, new exhaust with new catalyst and steel silencer, Marelli MIUG4 ECU; power at 10,000 rpm (was 10,700); rear travel 210 mm; glossy black frame/engine/swingarm/wheels; USB accessory under seat; new Rally Tribute scheme.', 'PR2021'),
    ('2022', 'New graphics Red Flash, Silver Alien, Yellow Stark.', 'WIDE2022'),
    ('2023-2024', 'Japan: Yellow Stark added 2023; White Wonder (late 2023) and Black Spider (2024). EU fiche 2022-2024 identical apart from decals.', 'YM2024'),
    ('2025', 'Euro 5+ (type XS, VIN XSB00): body panels redesigned, shorter exhaust with matte black cover, full LED, colour TFT; 15 HP at 10,500 rpm, 11.5 Nm at 8,500; colours Cubozoa White, Varanus Black; RDW length 205 cm, mass 129/136 kg.', 'PR2024'),
    ('2026', 'Japan: Tarantula Blue added (on sale 13 May 2026).', 'YM2026'),
]:
    my.append({'item': y, 'value': None, 'value_text': txt, 'unit': None, 'source': {'doc': src, 'url': SRC[src]['url']}, 'kind': 'oem-brochure',
               'verified': src in PRESS, 'verification': ('press release saved locally ' if src in PRESS else 'read online ') + TAG})

# parts-catalogue dimensions (from parts.json stdSpec)
pc = S('parts_catalogue_dimensions')
try:
    parts = json.load(open(P('parts.json')))
    for a in parts['assemblies']:
        for r in a['parts']:
            if r.get('stdSpec') and 'SX 125' in r['models']:
                pc.append({'item': f"{a['title']} ref {r['ref']} {r['partNo']} {r['name']}", 'value': r['stdSpec'], 'unit': 'mm',
                           'source': {'doc': 'MSP', 'url': r['src']['urls'][0] if r['src']['urls'] else SRC['MSP']['url']}, 'kind': 'oem-manual',
                           'applies': '/'.join(r['gens']), 'verified': True, 'verification': 'automated: parsed from catalogue description ' + TAG})
except FileNotFoundError:
    pass

service = {
    'bike': 'Aprilia SX 125 (4T, 2018-on)',
    'generated_by': '_scripts/build_data.py (+ _scripts/parse_ssm_torques.py)',
    'conventions': "All values in mm unless unit says otherwise; value may be [min,max]; tol = +/- tolerance; service_limit = wear limit. kind: oem-manual | oem-brochure | aftermarket-spec | derived | estimated | gap. source.page = PDF page of the SSM file (+ printed section page). IMPORTANT: no SX-specific workshop manual is public; engine data come from the RS 125/Tuono 125 Euro 4 SSM (same engine, verified through shared part numbers) and apply to SX E4 2018-2020; for E5/E5+ treat valve-train, piston and fuel-system values as 'probably similar, unverified'. Chassis torques from that manual are RS-specific and are kept only as reference.",
    'sources': list(SRC.values()),
    'sections': SECTIONS,
    'totals': {k: len(v) for k, v in SECTIONS.items()},
}
service['totals']['all'] = sum(service['totals'].values())
service['totals']['verified'] = sum(1 for v in SECTIONS.values() for r in v if r.get('verified'))
json.dump(service, open(P('service-data.json'), 'w'), indent=1, ensure_ascii=False)
print('service rows', service['totals'])
if FAILED: print('QUOTES NOT FOUND:', FAILED)

# ================================================================== dimensions.json
D = []
def dim(key, comp, value, unit, stype, url, note, verified, verification, tol=None, applies=None):
    e = {'key': key, 'component': comp, 'value': value, 'unit': unit, 'source': {'type': stype, 'url': url, 'note': note}}
    if tol is not None: e['tol'] = tol
    if applies: e['applies'] = applies
    e['verified'] = verified; e['verification'] = verification
    D.append(e)

rdwv = {h['value']['typeCode']: h['value'] for h in hom}
for t, lab in (('KX1', 'e4'), ('KT', 'e5'), ('XS', 'e5plus')):
    v = rdwv.get(t)
    if not v: continue
    for k, comp, f, mul in (('overall_length', 'overall length', 'length_cm', 10), ('overall_width', 'overall width', 'width_cm', 10), ('overall_height', 'overall height', 'height_cm', 10),
                           ('wheelbase', 'wheelbase', 'wheelbase_cm', 10), ('mass_empty', 'mass empty (ledig)', 'mass_empty_kg', 1), ('mass_running_order', 'mass in running order (rijklaar, incl. 75 kg? no: RDW rijklaar = empty + fuel + 75 kg driver allowance is NOT included for L-category; see note)', 'mass_running_order_kg', 1)):
        val = v.get(f)
        if val is None: continue
        dim(f'vehicle.{k}.{lab}', comp if k != 'mass_running_order' else 'mass in running order (RDW massa_rijklaar)', int(val) * mul, 'mm' if mul == 10 else 'kg', 'homologation', SRC['RDW']['url'],
            f'RDW type {t} ({v["generation"]}), approval {", ".join(v["approvalNumbers"])}; RDW stores cm, x10 here (resolution 10 mm)' if mul == 10 else f'RDW type {t}; RDW massa_rijklaar for this type = press "kerb weight with full tank" (134 kg E4/E5, 136 kg E5+)',
            True, 'automated aggregation of saved RDW JSON ' + TAG, tol=5 if mul == 10 else None, applies=v['generation'])
for key, comp, val, unit, src, note, applies in [
    ('vehicle.overall_length.e5.press', 'overall length', 2075, 'mm', 'VISOR2021', '2021 data sheet; Young Machine 2023/2024 same', 'E5'),
    ('vehicle.overall_width.e5.press', 'overall width', 820, 'mm', 'VISOR2021', '', 'E5'),
    ('vehicle.overall_height.e5.press', 'overall height', 1140, 'mm', 'VISOR2021', '', 'E5'),
    ('vehicle.wheelbase.e5.press', 'wheelbase', 1425, 'mm', 'VISOR2021', 'RDW KT gives 143 cm', 'E5'),
    ('vehicle.seat_height.e5', 'seat height', 880, 'mm', 'VISOR2021', 'Young Machine 2023/2024/2026 same', 'E5/E5+'),
    ('vehicle.seat_height.e4', 'seat height', 870, 'mm', 'BENNETTS2018', '', 'E4'),
    ('vehicle.kerb_mass.e5', 'kerb weight, full tank', 134, 'kg', 'VISOR2021', '', 'E5'),
    ('vehicle.wet_mass.e4', 'wet weight (claimed)', 135, 'kg', 'BENNETTS2018', 'RDW KX1 rijklaar 134', 'E4'),
    ('vehicle.overall_length.e5plus.press', 'overall length', 2050, 'mm', 'YM2026', 'RDW XS 205 cm', 'E5+'),
    ('vehicle.wheelbase.e5plus.press', 'wheelbase', 1430, 'mm', 'YM2026', '', 'E5+'),
    ('vehicle.kerb_mass.e5plus', 'kerb weight', 136, 'kg', 'YM2026', 'RDW XS rijklaar 136', 'E5+'),
    ('wheel.front.rim', 'front rim 2.50 x 17 in (width)', 63.5, 'mm', 'YM2024', '2.50 in', 'all'),
    ('wheel.rear.rim', 'rear rim 3.50 x 17 in (width)', 88.9, 'mm', 'YM2024', '3.50 in', 'all'),
]:
    dim(key, comp, val, unit, 'press', SRC[src]['url'], (SRC[src]['title'] + '; ' + note).strip('; '), False, 'read online (WebFetch), not archived ' + TAG, applies=applies)
for key, comp, val, unit, src, q in [
    ('brake.front.disc_d', 'front disc diameter', 300, 'mm', 'PR2021', "The SX’s 300 mm front disc"),
    ('brake.rear.disc_d', 'rear disc diameter', 220, 'mm', 'PR2021', 'is assisted by a 220 mm rear'),
    ('fork.stanchion_d', 'fork stanchion diameter', 41, 'mm', 'PR2021', 'the powerful 41 mm upside down telescopic fork'),
    ('fork.travel', 'front wheel travel', 240, 'mm', 'PR2021', 'wheel travel of 240 mm'),
    ('rear.travel.e5', 'rear wheel travel E5/E5+', 210, 'mm', 'PR2021', 'the 210 mm wheel travel'),
    ('rear.travel.e4', 'rear wheel travel E4', 220, 'mm', 'PR2019', 'with a wheel travel of 220 mm'),
]:
    s, ok = press(src, q)
    dim(key, comp, val, unit, 'oem-brochure', SRC[src]['url'], SRC[src]['title'] + ' - "' + q + '"', ok, ('automated: quote found in saved press text ' if ok else 'quote not found ') + TAG)
# tyres -> geometry (derived)
for key, comp, w, ar in (('tyre.front', 'front tyre 100/80-17 nominal outer diameter', 100, 80), ('tyre.rear', 'rear tyre 130/70-17 nominal outer diameter', 130, 70)):
    od = round(17 * 25.4 + 2 * w * ar / 100, 1)
    dim(key + '.od', comp, od, 'mm', 'derived', SRC['PR2021']['url'], f'17 in rim 431.8 mm + 2 x {w} x {ar}% sidewall; real tyre (CST) may differ +/- 1-2 %', True, 'arithmetic ' + TAG, tol=8)
    dim(key + '.width', comp.replace('nominal outer diameter', 'nominal section width'), w, 'mm', 'derived', SRC['PR2021']['url'], 'ISO size designation', True, 'arithmetic ' + TAG, tol=5)
# fasteners/engine from SSM
for key, comp, val, q, pg in [
    ('engine.bore', 'bore', 58, 'Bore x stroke (58 x 47) mm', 12), ('engine.stroke', 'stroke', 47, 'Bore x stroke (58 x 47) mm', 12),
    ('engine.piston_pin_d', 'piston pin diameter', 15.0, 'Standard diameter: 15.0000 +0/-0.0030 mm', 215),
    ('engine.valve_stem_d', 'valve stem diameter (nominal, guide 4.012)', 4.0, 'Intake guide - standard diameter 4.012 mm', 209),
    ('engine.head_bolt', 'cylinder head bolts M8 x 166 (4)', 166, 'Head fastener screw M8x166 4 27 Nm', 54),
    ('engine.main_journal_d', 'crankshaft main journal diameter', 32.48, 'Class 1 MIN 32.480 mm', 194),
    ('engine.cam_bearing_d', 'camshaft bearing A diameter', 19.97, 'Standard diameter - Bearing A 19.980 - 19.959 mm', 205),
]:
    s, ok = ssm(q, pg)
    dim(key, comp, val, 'mm', 'oem-manual', SRC['SSM']['url'], f"{SRC['SSM']['title']}, {s['page']} - \"{q}\"", ok, ('automated: quote found in SSM text ' if ok else 'quote not found ') + TAG, applies='E4 engine (RS/Tuono/SX)')
# photo-derived (estimated) - see MODELING-SHEET.md section 4
for key, comp, val, tol, src, note in [
    ('photo2021.seat_top_lowest', 'seat top at its lowest point (rider position), height above ground', 892, 30, 'PHOTO2021', 'y=160 px at x=320 px; press 880 mm'),
    ('photo2021.handlebar_clamp_h', 'handlebar clamp height above ground', 1136, 35, 'PHOTO2021', 'clamp at (395,95) px'),
    ('photo2021.mirror_top_h', 'mirror top above ground', 1395, 40, 'PHOTO2021', 'y=26 px'),
    ('photo2021.tail_top_h', 'tail top above ground', 986, 35, 'PHOTO2021', 'y=135 px'),
    ('photo2021.overall_length', 'overall length check', 2093, 40, 'PHOTO2021', 'press 2075, RDW 2080'),
    ('photo2021.silencer_outlet_x', 'silencer outlet centre X (from rear axle, +forward)', -172, 40, 'PHOTO2021', 'outlet ~ (85,180) px'),
    ('photo2021.silencer_outlet_y', 'silencer outlet centre Y (above ground)', 818, 40, 'PHOTO2021', ''),
    ('photo2021.silencer_length', 'silencer can length (E5 steel silencer 2B007007)', 615, 40, 'PHOTO2021', 'upswept ~35 deg, right side'),
    ('photo2021.swingarm_pivot_x', 'swingarm pivot X from rear axle', 428, 40, 'PHOTO2021', '(245,285) px'),
    ('photo2021.swingarm_pivot_y', 'swingarm pivot Y above ground', 424, 40, 'PHOTO2021', ''),
    ('photo2025.silencer_outlet_x', 'silencer outlet centre X (E5+ short exhaust)', -53, 40, 'PHOTO2025', 'outlet ~ (118,180) px'),
    ('photo2025.silencer_outlet_y', 'silencer outlet centre Y (E5+)', 804, 40, 'PHOTO2025', ''),
    ('photo2025.silencer_length', 'silencer length incl. matte black cover (E5+)', 461, 40, 'PHOTO2025', ''),
    ('photo2025.overall_length', 'overall length check', 2073, 40, 'PHOTO2025', 'RDW 2050'),
]:
    gen = 'E5 2021-2024' if src == 'PHOTO2021' else 'E5+ 2025+'
    dim(key, comp, val, 'mm', 'estimated', SRC[src]['url'], SRC[src]['title'] + '; ' + note + '; scale 3.75 mm/px (2021) / 3.81 mm/px (2025); slight 3/4 perspective', False,
        'photo measurement, tag estimated; tol is the 1-sigma guess ' + TAG, tol=tol, applies=gen)
# catalogue-derived
dim('sprocket.front.teeth', 'front sprocket teeth', 13, 'teeth', 'oem-manual', SRC['MSP']['url'], 'fiche "Pinion Z=13" B044264 (E4) / 1A011741 (E5)', okp, 'automated: part no. found in saved MSP page ' + TAG)
dim('sprocket.rear.teeth', 'rear sprocket teeth', 62, 'teeth', 'oem-manual', SRC['MSP']['url'], 'fiche "Zahnkranz Z=62" 2R000371', okr, 'automated: part no. found in saved MSP page ' + TAG)
dims = {'bike': 'Aprilia SX 125 (4T, 2018-on)', 'notes': [
    'value may be a number or [min,max]; tol = +/- (required for estimated)',
    'coordinate convention for photo values: metres in DATA-MODEL, here mm; +X forward from rear axle centre, +Y up from ground, right side = exhaust side',
    'RDW values are per type code (KX1 = E4, KT = E5, XS = E5+); press values are per data sheet year',
    'parts-catalogue thread/size dimensions are in service-data.json section parts_catalogue_dimensions and parts.json stdSpec'],
    'entries': D, 'totals': {'entries': len(D), 'verified': sum(1 for e in D if e['verified']), 'estimated': sum(1 for e in D if e['source']['type'] == 'estimated')}}
json.dump(dims, open(P('dimensions.json'), 'w'), indent=1, ensure_ascii=False)
print('dimensions', dims['totals'])

# ================================================================== colours.json
try:
    from PIL import Image
except ImportError:
    Image = None
def sample(img, box, pred):
    if Image is None: return None
    im = Image.open(P('raw', 'press-piaggio', 'img', img)).convert('RGB')
    px = [p for p in list(im.crop(box).getdata()) if pred(*p)]
    if len(px) < 30: return None
    med = [int(statistics.median(c[i] for c in px)) for i in range(3)]
    return {'hex': '#%02X%02X%02X' % tuple(med), 'pixels': len(px), 'image': 'raw/press-piaggio/img/' + img, 'box': box}
red = lambda r, g, b: r > 150 and g < 70 and b < 80
blk = lambda r, g, b: max(r, g, b) < 45
prp = lambda r, g, b: b > 120 and r > 80 and g < 90 and r < b + 40
blu = lambda r, g, b: b > 100 and r < 70 and g < 90
whi = lambda r, g, b: min(r, g, b) > 215
gry = lambda r, g, b: 90 < r < 190 and abs(r - g) < 12 and abs(g - b) < 14
BODY = (60, 60, 560, 250)
samples = {
    'red_raceway_red': sample('203579_11.jpg', BODY, red),
    'red_raceway_black': sample('203579_11.jpg', BODY, blk),
    'rally_tribute_red': sample('203579_5.jpg', BODY, red),
    'rally_tribute_blue': sample('203579_5.jpg', BODY, blu),
    'rally_tribute_white_rear_panel': sample('203579_5.jpg', (90, 120, 200, 175), whi),
    'silver_speedway_grey_2020': sample('171485_7.jpg', (380, 100, 560, 200), gry),
    'varanus_black_black': sample('309135_16.jpg', BODY, blk),
    'varanus_black_red': sample('309135_16.jpg', BODY, red),
    'cubozoa_white_purple': sample('309135_12.jpg', BODY, prp),
    'cubozoa_white_red': sample('309135_12.jpg', BODY, red),
    'cubozoa_white_white_tail': sample('309135_12.jpg', (60, 120, 180, 160), whi),
}
def est(k):
    s_ = samples.get(k)
    if not s_: return None
    return {'hex': s_['hex'], 'tag': 'estimated', 'tol': 'about +/- 15 per channel (studio light, JPEG, decal vs paint unknown)', 'method': f"median of {s_['pixels']} masked pixels in {s_['image']} box {s_['box']}"}
YEARS = [
    {'year': 2018, 'gen': 'E4', 'schemes': ['Red Fun', 'Black Drift'], 'source': 'WIDE2018', 'note': 'fiche 2018 decal set names include "BLACK DRIFT"'},
    {'year': 2019, 'gen': 'E4', 'schemes': ['(carry-over 2018 / not documented)'], 'source': None, 'note': 'no 2019 colour announcement found; Japan launch 2019 (Young Machine)'},
    {'year': 2020, 'gen': 'E4', 'schemes': ['Red Raceway', 'Silver Speedway'], 'source': 'PR2019'},
    {'year': 2021, 'gen': 'E5', 'schemes': ['Red Raceway', 'Silver Speedway', 'Rally Tribute'], 'source': 'PR2021'},
    {'year': 2022, 'gen': 'E5', 'schemes': ['Red Flash', 'Silver Alien', 'Yellow Stark'], 'source': 'WIDE2022'},
    {'year': 2023, 'gen': 'E5', 'schemes': ['Yellow Stark (JP: black x red x yellow)', 'black x silver', 'black x red', 'White Wonder (JP, late 2023)'], 'source': 'YM2023', 'note': 'Japanese market naming'},
    {'year': 2024, 'gen': 'E5', 'schemes': ['White Wonder', 'Black Spider'], 'source': 'YM2024', 'note': 'Japanese market (katakana names transliterated)'},
    {'year': 2025, 'gen': 'E5+', 'schemes': ['Cubozoa White', 'Varanus Black'], 'source': 'PR2024'},
    {'year': 2026, 'gen': 'E5+', 'schemes': ['Cubozoa White', 'Varanus Black', 'Tarantula Blue (JP)'], 'source': 'YM2026'},
]
for y in YEARS:
    if y['source']:
        y['url'] = SRC[y['source']]['url']
        if y['source'] in PRESS:
            y['verified'] = all(_norm(n.split(' (')[0]) in PRESS[y['source']] for n in y['schemes'])
            y['verification'] = 'automated: scheme names found in saved press text ' + TAG
        else:
            y['verified'] = False; y['verification'] = 'read online ' + TAG
    else:
        y['verified'] = False
SCHEMES = [
    {'id': 'red_raceway', 'name': 'Red Raceway', 'years': [2020, 2021], 'description': 'black base, red seat cover and red shroud/side graphics, Italian tricolour on shroud, brushed steel silencer',
     'reference': 'raw/press-piaggio/img/203579_11.jpg', 'estimatedHex': {'red': est('red_raceway_red'), 'black': est('red_raceway_black')}},
    {'id': 'rally_tribute', 'name': 'Rally Tribute', 'years': [2021], 'description': 'white panels with red/blue Aprilia off-road heritage graphics, red seat', 'reference': 'raw/press-piaggio/img/203579_5.jpg',
     'estimatedHex': {'red': est('rally_tribute_red'), 'blue': est('rally_tribute_blue'), 'white': est('rally_tribute_white_rear_panel')}},
    {'id': 'silver_speedway', 'name': 'Silver Speedway', 'years': [2020, 2021], 'description': 'black base with silver/grey shroud and tank cover graphics', 'reference': 'raw/press-piaggio/img/171485_7.jpg (assumed Silver Speedway: grey shroud)',
     'estimatedHex': {'grey': est('silver_speedway_grey_2020')}},
    {'id': 'varanus_black', 'name': 'Varanus Black', 'years': [2025, 2026], 'description': 'black body with large red "aprilia" lettering, black silencer cover', 'reference': 'raw/press-piaggio/img/309135_16.jpg',
     'estimatedHex': {'black': est('varanus_black_black'), 'red': est('varanus_black_red')}},
    {'id': 'cubozoa_white', 'name': 'Cubozoa White', 'years': [2025, 2026], 'description': 'white body with purple graphics and red details (PR2024: "white body with purple graphics and red details")', 'reference': 'raw/press-piaggio/img/309135_12.jpg',
     'estimatedHex': {'purple': est('cubozoa_white_purple'), 'red': est('cubozoa_white_red'), 'white': est('cubozoa_white_white_tail')}},
    {'id': 'red_fun', 'name': 'Red Fun', 'years': [2018], 'description': 'no public image saved', 'estimatedHex': None},
    {'id': 'black_drift', 'name': 'Black Drift', 'years': [2018], 'description': 'no public image saved; fiche decal kit naming', 'estimatedHex': None},
    {'id': 'red_flash', 'name': 'Red Flash', 'years': [2022, 2023, 2024], 'description': '"bright red dominates" (Piaggio Wide 2022)', 'estimatedHex': None},
    {'id': 'silver_alien', 'name': 'Silver Alien', 'years': [2022, 2023, 2024], 'description': 'silver highlighted by glossy black (Piaggio Wide 2022)', 'estimatedHex': None},
    {'id': 'yellow_stark', 'name': 'Yellow Stark', 'years': [2022, 2023, 2024], 'description': '"the most striking and sporty" (Piaggio Wide 2022); JP: black x red x yellow', 'estimatedHex': None},
    {'id': 'white_wonder', 'name': 'White Wonder', 'years': [2023, 2024], 'description': 'Japanese-market name (ホワイトワンダー)', 'estimatedHex': None},
    {'id': 'black_spider', 'name': 'Black Spider', 'years': [2024], 'description': 'Japanese-market name (ブラックスパイダー)', 'estimatedHex': None},
    {'id': 'tarantula_blue', 'name': 'Tarantula Blue', 'years': [2026], 'description': 'Japanese-market name (タランチュラブルー), English rendering not official', 'estimatedHex': None},
]
# decal part numbers per year (from parts.json)
decals = []
try:
    for a in parts['assemblies']:
        if a['id'] == 'a_decals':
            for r in a['parts']:
                if 'SX 125' in r['models']:
                    decals.append({'ref': r['ref'], 'partNo': r['partNo'], 'name': r['name'], 'years': r['years'], 'gens': r['gens']})
except NameError:
    pass
suffix = []
try:
    for a in parts['assemblies']:
        for r in a['parts']:
            if r.get('colourSuffix'):
                suffix.append({'assembly': a['title'], 'partNo': r['partNo'], 'suffix': r['colourSuffix'], 'name': r['name'], 'years': r['years'], 'models': r['models']})
except NameError:
    pass
colours = {
    'bike': 'Aprilia SX 125 (4T, 2018-on)',
    'colourCodeSystem': 'No official paint codes found. Piaggio catalogue part numbers of painted/moulded parts do not carry the colour; ex-Derbi parts use a suffix W0N (black), W0B (white, "Blnc"), W5R (red), WNA (unknown, footrests). Graphics are decal kits (2H00xxxx) per colour scheme and year. Hex values below are photo estimates only.',
    'sources': [SRC[k] for k in ('PR2019', 'PR2021', 'PR2024', 'WIDE2018', 'WIDE2022', 'YM2023', 'YM2024', 'YM2026', 'MSP')],
    'modelYearColours': YEARS,
    'schemes': SCHEMES,
    'colourSuffixParts': suffix,
    'decalsAndEmblems': decals,
    'nonBodyFinishes': [
        {'part': 'frame, engine, swingarm, wheels (rims/hubs), handlebar', 'finish': 'glossy black (from 2021)', 'source': 'PR2021', 'quote': 'The frame, as well as the engine, the swingarm, the wheels and the double-section aluminium handlebar are painted an attractive glossy black'},
        {'part': 'silencer E5 2021-2024', 'finish': 'brushed stainless steel with Aprilia logo', 'source': 'PR2021', 'quote': 'a new steel silencer, refined by the Aprilia logo'},
        {'part': 'silencer E5+ 2025+', 'finish': 'matte black cover', 'source': 'PR2024', 'quote': 'a new exhaust that is shorter and comes with a matte black cover'},
        {'part': 'engine covers E4 2018-2020', 'finish': 'silver/natural engine (press photo 171485_7 shows silver cylinder and covers)', 'source': 'PR2019', 'quote': None},
    ],
    'notes': ['Colour names are marketing names; no RAL/maker codes published.', 'Japanese names: マットブラック etc. not used; Japanese 2023 article lists combos only.'],
    'totals': {'schemes': len(SCHEMES), 'modelYears': len(YEARS), 'decalRows': len(decals), 'suffixParts': len(suffix), 'hexEstimates': sum(1 for s_ in samples.values() if s_)},
}
for nf in colours['nonBodyFinishes']:
    if nf['quote']:
        nf['verified'] = _norm(nf['quote']) in PRESS[nf['source']]
json.dump(colours, open(P('colours.json'), 'w'), indent=1, ensure_ascii=False)
print('colours', colours['totals'])

# ================================================================== sound.json
circ_m = (17 * 25.4 + 2 * 130 * 0.70) * 3.14159 / 1000 * 0.97
gears = [33 / 11, 30 / 15, 27 / 18, 24 / 20, 27 / 25, 22 / 23]
prim, fin = 69 / 29, 62 / 13
kmh1000 = [round(1000 / (prim * g * fin) * circ_m * 60 / 1000, 2) for g in gears]
REC = []
for fid, slug, bike, rel, cc, eng, exh, scen, lic, licurl, title, q in [
    (156465, 'fs-156465-yamaha-ybr125', 'Yamaha YBR125 - proxy (125 cc 4T single, air-cooled SOHC 2V)', 'C', 124, '4-stroke single, air-cooled, SOHC 2-valve', 'stock (presumed)', 'idle/revs, stationary', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', 'Yamaha_YBR125_sound.wav', 'short; commuter engine, softer than SX'),
    (574325, 'fs-574325-honda-125-follow-rideoff', 'Honda 125 cc motorcycle (model not stated) - proxy', 'C', 125, '4-stroke single (presumed), air-cooled', 'not stated', 'slow follow then ride-off', 'CC0 1.0', 'http://creativecommons.org/publicdomain/zero/1.0/', 'Honda 125 slow follow & ride off', 'moving source'),
    (575651, 'fs-575651-honda-xr125-no-muffler', 'Honda XR125 without muffler - proxy (open pipe)', 'C', 124, '4-stroke single, air-cooled SOHC 2V', 'NO muffler (open header)', 'idle/revs, windy', 'CC0 1.0', 'http://creativecommons.org/publicdomain/zero/1.0/', 'motorcycle-xr-125-without-muffler', 'wind noise; useful only as "decat/open" extreme'),
    (331895, 'fs-331895-rieju-mrt125', 'Rieju MRT 125 (per description) - proxy', '?', 125, '125 cc, engine type not stated in recording (MRT 125 exists as 2T and 4T)', 'not stated', 'ride / pass', 'CC0 1.0', 'http://creativecommons.org/publicdomain/zero/1.0/', 'Motorcycle (Rieju MRT 125 AC)', 'engine type unverified'),
    (760506, 'fs-760506-ktm-duke200-custom', 'KTM Duke 200 with custom exhaust - proxy (liquid-cooled DOHC 4V single, closest engine type)', 'C', 199, '4-stroke single, liquid-cooled DOHC 4-valve', 'custom (aftermarket)', 'start, idle, revs', 'CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/', 'KTM Duke 200cc with custom exhaust.', 'NC licence: not shippable in a commercial app'),
    (517605, 'fs-517605-honda-crf250m-contact', 'Honda CRF250M (supermoto) exhaust contact mics - proxy', 'B', 249, '4-stroke single, liquid-cooled DOHC 4V', 'stock (presumed)', 'start, revs, stop - contact mics on pipe', 'CC0 1.0', 'http://creativecommons.org/publicdomain/zero/1.0/', 'Single cylinder motorcycle exhaust through contact mics', 'structure-borne, not airborne; good for pulse shape'),
    (361407, 'fs-361407-honda-crf250-leovince-onboard', 'Honda CRF250 with LeoVince exhaust, onboard - proxy', 'B', 249, '4-stroke single, liquid-cooled', 'LeoVince aftermarket', 'start up and ride off, onboard (backpack mics)', 'CC0 1.0', 'http://creativecommons.org/publicdomain/zero/1.0/', 'Single Cylinder Motorcycle', 'longest clip (76 s), riding through gears'),
    (815156, 'fs-815156-supermoto-championship-mixed', 'Polish Supermoto Championship field recording (mixed bikes, classes unknown)', 'X', None, 'mixed', 'mixed race exhausts', 'race ambience', 'CC0 1.0', 'http://creativecommons.org/publicdomain/zero/1.0/', 'Supermoto Polish Championship - May 2025 - vol.12', 'ambience only; bigger bikes'),
]:
    f = P('raw', 'freesound', f'{fid}-hq.mp3')
    REC.append({'file': f'raw/freesound/{fid}-hq.mp3' if os.path.exists(f) else None, 'slug': slug, 'source': 'freesound.org', 'bike': bike, 'relation': rel, 'engineCc': cc, 'engine': eng,
                'exhaust': exh, 'scenario': scen, 'licence': lic, 'licenceUrls': [licurl], 'author': None,
                'attribution': f'"{title}" - freesound.org/s/{fid}/ ({lic}); uploader handle is shown on the sound page (not copied here by the no-personal-names rule)',
                'url': f'https://freesound.org/s/{fid}/', 'downloadedVariant': 'Freesound public HQ MP3 preview (no login); lossless original needs login',
                'qualityNotes': q, 'shippableInApp': 'NC' not in lic and rel != 'X', 'analysis': None})
dur = {156465: (10.89, 48000), 331895: (21.83, 44100), 361407: (76.02, 48000), 517605: (19.44, 48000), 574325: (20.34, 48000), 575651: (13.56, 44100), 760506: (12.75, 48000), 815156: (37.36, 48000)}
for r in REC:
    fid = int(r['url'].rstrip('/').rsplit('/', 1)[1])
    r['durationS'], r['sampleRate'] = dur[fid]; r['channels'] = 2; r['codec'] = 'mp3'
sound = {
    'bike': 'Aprilia SX 125 (4T, 2018-on)',
    'notFound': 'No freely licensed recording of an Aprilia SX 125 / RX 125 4T (or the shared RS/Tuono 125 / Derbi 125 4T engine) on Freesound (searched aprilia, aprilia rs/rx/sx, rs4, derbi, derbi senda, supermoto 125, motard, 125cc 4 stroke ...). Wikimedia Commons: none found. YouTube: walk-around / exhaust comparison videos exist (links only, not downloaded).',
    'engineForSound': {
        'cylinders': 1, 'cycle': '4-stroke', 'firingIntervalDeg': 720, 'crank': 'single-throw, plain main bushings, gear-driven single balancer countershaft (SSM ENG-188)',
        'boreMm': 58, 'strokeMm': 47, 'displacementCc': 124.2, 'compression': {'E4': '12.0 +/- 0.5 (SSM)', 'E5': '12.0-12.6 (2021 data sheet)'},
        'valves': 'DOHC 4V, bucket tappets; E4 cam lobe height IN 31.488 / EX 30.864 mm; timing degrees and lift not published',
        'idleRpm': {'v': 1900, 'tol': 100, 'src': 'SSM CHAR-12', 'appliesTo': 'E4'},
        'ratedPowerRpm': {'E4': 10700, 'E5': 10000, 'E5+': 10500},
        'peakTorqueRpm': {'E4': 8000, 'E5': 8000, 'E5+': 8500},
        'redlineRpm': None, 'redlineNote': 'not published; RDW Vmax 110 km/h and gearing imply ~10,300-10,600 rpm at Vmax in 6th',
        'firingFrequencyHz': {'idle_1900': round(1900 / 120, 2), 'torque_8000': round(8000 / 120, 2), 'power_10000': round(10000 / 120, 2), 'power_10700': round(10700 / 120, 2)},
        'primaryRatio': {'v': round(prim, 4), 'teeth': '29/69', 'src': 'Visordown 2021 (secondary)', 'tag': 'oem-brochure', 'verified': False},
        'gearRatios': [round(g, 4) for g in gears], 'finalRatio': {'v': round(fin, 4), 'teeth': '13/62', 'src': 'MSP fiche + Visordown'},
        'kmhPer1000rpm': dict(zip(['1', '2', '3', '4', '5', '6'], kmh1000)),
        'kmhPer1000rpmNote': f'derived: rear tyre 130/70-17 nominal circumference x 0.97 rolling = {circ_m:.3f} m; primary unverified',
        'intake': 'single 32 mm Marelli throttle body, airbox behind steering head under seat/tank (fiche 2B004169 E4 / 2B007500 E5); E5 throttle body raised for a straighter tract (PR2021)',
        'ignitionTrigger': 'flywheel tooth wheel with 2 missing teeth (SSM ELE SYS-129)',
        'homologationNoise': {k: {'stationary_dB': v['noise_stationary_dB'], 'at_rpm': v['noise_stationary_rpm'], 'driveby_dB': v['noise_driveby_dB']} for k, v in rdwv.items()},
    },
    'exhaust': {
        'stock': [
            {'id': 'stock_e4', 'appliesTo': 'SX 125 E4 2018-2020', 'layout': '1-into-1: header from front exhaust port, down and back under engine right side into a catalytic collector, then up to a high right-side upswept silencer under the side panel',
             'parts': {'collector': '2B004713 (exhaust collector, catalyst)', 'silencer': '2B004244', 'lambda': 'B044699', 'heatShield': '2B004444'}, 'ports': 1,
             'geometry': {'header_od_mm': None, 'header_len_mm': None, 'canister_len_mm': None, 'canister_od_mm': None, 'outlet_mm': None, 'muffler_volume_l': None},
             'geometry_notes': {'all': {'pm': None, 'basis': 'not published; E4 silencer visually similar to E5 steel can in 2020 press photos (171485_7)', 'source': 'PR2019 photos'}},
             'dB': {'value': 85, 'method': 'RDW stationary at 5350 rpm (type KX1); drive-by 77 dB', 'source': 'RDW'}, 'weightKg': None},
            {'id': 'stock_e5', 'appliesTo': 'SX 125 E5 2021-2024', 'layout': 'same routing; new pipe with new catalysis system, new steel silencer with Aprilia logo',
             'parts': {'completePipe': '2B007781', 'silencer': '2B007007', 'silencerProtection': '2B008359', 'gasket': '2B007065', 'clamp': '2B007855'}, 'ports': 1,
             'geometry': {'canister_len_mm': 615, 'outlet_x_mm': -172, 'outlet_y_mm': 818, 'upsweep_deg': 35},
             'geometry_notes': {'canister_len_mm': {'pm': 40, 'basis': 'press photo 203579_11 scaled on wheelbase 1430 mm', 'source': 'PHOTO2021'},
                                'outlet': {'pm': 40, 'basis': 'same photo; X from rear axle, Y above ground', 'source': 'PHOTO2021'}},
             'materials': 'stainless steel silencer (PR2021 "new steel silencer"; motorradonline "Edelstahl")', 'weightKg': {'v': 5.58, 'tag': 'derived', 'basis': 'LeoVince 14422EU 2.55 kg "-3.03 kg vs the OEM" (slip-on vs OEM silencer)'},
             'dB': {'value': 88, 'method': 'RDW stationary at 5000 rpm (type KT); drive-by 77 dB (76 dB from approval extension 02)', 'source': 'RDW'}},
            {'id': 'stock_e5plus', 'appliesTo': 'SX 125 E5+ 2025+', 'layout': 'shorter exhaust with matte black cover, integrated into the new side panels',
             'geometry': {'canister_len_mm': 461, 'outlet_x_mm': -53, 'outlet_y_mm': 804},
             'geometry_notes': {'canister_len_mm': {'pm': 40, 'basis': 'press photo 309135_16 scaled on wheelbase', 'source': 'PHOTO2025'}},
             'dB': {'value': 86, 'method': 'RDW stationary at 5250 rpm (type XS); drive-by 76 dB', 'source': 'RDW'}, 'parts': None, 'weightKg': None},
        ],
        'options': [
            {'id': 'arrow_thunder_e4', 'brand': 'Arrow', 'model': 'Off-Road Thunder (alu / alu dark, carbon or inox end cap)', 'codes': ['52509AO', '52509AKN'], 'type': 'slip-on', 'fits': 'SX/RX 125 E4 2018-2020',
             'status': 'sold out at easyparts (2026-12)', 'collectors': {'racing': '52001PD', 'catalytic': '52001PZ'}, 'geometry': None, 'dB': None, 'urls': [SRC['EP-ARROW']['url']], 'confidence': 'catalogue listing only'},
            {'id': 'arrow_thunder_e5', 'brand': 'Arrow', 'model': 'Thunder aluminium / aluminium dark, end cap inox or carbon', 'codes': ['52510AO', '52510AON', '52510AKN'], 'type': 'slip-on', 'fits': 'SX 125 4T 2021-2024',
             'homologation': 'European and Swiss approval EURO 5; removable dB killer', 'collectors': {'racing': '52002PD (EUR 195.08)'}, 'priceEUR': [346.14, 422.12], 'urls': [SRC['M4T']['url']], 'geometry': None, 'dB': None, 'confidence': 'shop listing'},
            {'id': 'gpr_furore_evo4_nero_e4', 'brand': 'GPR', 'model': 'Furore Evo4 Nero (homologated slip-on)', 'codes': ['E4.A.70.FNE4', 'E4.A.70.CAT.FNE4'], 'type': 'slip-on (CAT version incl. catalysed link)', 'fits': 'SX 125 2018-2020', 'urls': [SRC['MV-GPR']['url']], 'confidence': 'listing'},
            {'id': 'gpr_furore_racing_e4', 'brand': 'GPR', 'model': 'Furore Nero racing', 'codes': ['A.70.RACEDB.FUNE'], 'type': 'slip-on, not homologated', 'fits': 'SX 125 2018-2020', 'confidence': 'listing'},
            {'id': 'gpr_furore_evo4_nero_e5', 'brand': 'GPR', 'model': 'Furore Evo4 Nero', 'codes': ['E5.A.76.CAT.FNE4', 'A.76.DBHOM.FNE4'], 'type': 'homologated (with cat)', 'fits': 'SX 125 2021-2024', 'priceEUR': 524.11, 'urls': [SRC['M4T']['url']], 'confidence': 'shop listing'},
            {'id': 'gpr_furore_evo4_poppy_e5', 'brand': 'GPR', 'model': 'Furore Evo4 Poppy', 'codes': ['E5.A.76.CAT.FP4'], 'type': 'homologated', 'fits': 'SX 125 2021-2024', 'priceEUR': 524.11, 'urls': [SRC['M4T']['url']]},
            {'id': 'gpr_albus_evo4_e5', 'brand': 'GPR', 'model': 'Albus Evo4 (ceramic white)', 'codes': ['E5.A.76.CAT.ALBE4'], 'type': 'homologated', 'fits': 'SX 125 2021-2024', 'priceEUR': 548.51, 'urls': [SRC['M4T']['url']]},
            {'id': 'gpr_albus_racing_e5', 'brand': 'GPR', 'model': 'Albus Ceramic racing', 'codes': ['A.76.RACEDB.ALB'], 'type': 'slip-on racing', 'fits': 'SX 125 2021-2024', 'priceEUR': 391.38, 'urls': [SRC['M4T']['url']]},
            {'id': 'gpr_furore_racing_e5', 'brand': 'GPR', 'model': 'Furore Nero racing', 'codes': ['A.76.RACEDB.FUNE'], 'type': 'slip-on racing', 'fits': 'SX 125 2021-2024', 'priceEUR': 366.98, 'urls': [SRC['M4T']['url']]},
            {'id': 'gpr_penta_ti_e5', 'brand': 'GPR', 'model': 'Penta Adventure Full Titanium', 'codes': ['A.76.PNFT'], 'type': 'road-legal (per shop text)', 'fits': 'SX 125 2021-2024', 'priceEUR': 438.22, 'materials': 'titanium', 'urls': [SRC['M4T']['url']]},
            {'id': 'gpr_decat_e5', 'brand': 'GPR', 'model': 'decat pipe', 'codes': ['A.76.DECAT'], 'type': 'cat-delete link pipe, racing only', 'fits': 'SX 125 2021-2024', 'sim': {'note': 'removes catalyst - louder, more bark'}},
            {'id': 'leovince_lv_one_evo_e5', 'brand': 'LeoVince', 'model': 'LV One Evo', 'codes': ['14422EU', '14422EBU'], 'type': 'slip-on, not homologated', 'fits': 'SX 125 2021-2024', 'status': 'discontinued',
             'materials': 'AISI 304 sleeve, full carbon end cap and strap, packing rated 1650 F', 'weightKg': 2.55, 'weightNote': '"-3.03 kg vs the OEM"', 'priceEUR': 418.70, 'urls': [SRC['LV']['url'], SRC['M4T']['url']], 'geometry': None},
            {'id': 'giannelli_ipersport_e4', 'brand': 'Giannelli', 'model': 'Ipersport Black Line full system', 'codes': ['73831B6KZ'], 'type': 'full system with EU certificate, removable dB killer', 'fits': 'SX/RX 125 E4 2018-2020 (VIN ZD4KXB00 / ZD4KXJA0)',
             'materials': 'black anodised aluminium can, stainless headers', 'priceEUR': 532.32, 'urls': [SRC['EP-GIANNELLI']['url']]},
        ],
        'not_found': 'No Akrapovic, Yoshimura, SC-Project or HGS product for the SX 125 4T found. No maker publishes geometry (length/diameter) or dB for any option; GPR/Arrow technical drawings are not public.',
    },
    'recordings': REC,
    'totals': {'recordings': len(REC), 'shippable': sum(1 for r in REC if r['shippableInApp']), 'exhaustOptions': 13, 'stockVariants': 3},
}
json.dump(sound, open(P('sound.json'), 'w'), indent=1, ensure_ascii=False)
print('sound', sound['totals'], 'kmh/1000', kmh1000)
