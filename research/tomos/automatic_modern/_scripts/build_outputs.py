#!/usr/bin/env python3
"""Build parts.json, dimensions.json, service-data.json, colours.json for the Tomos
automatic_modern family from the parsed/curated work files.

Run from the family folder:  python3 -I _scripts/build_outputs.py
Reads only data (json/txt) - never executes downloaded content.
"""
import json, re, os, glob, collections, math, datetime

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
TOMOS = os.path.abspath(os.path.join(ROOT, '..'))
HUBMODELS = os.path.join(TOMOS, 'raw', 'wayback', 'models')
TODAY = '2026-12-17'
J = lambda p: json.load(open(os.path.join(ROOT, p), encoding='utf-8'))
def W(p, obj):
    with open(os.path.join(ROOT, p), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    print('wrote', p, os.path.getsize(os.path.join(ROOT, p)))

FAMILY = {"id": "automatic_modern", "name": "Tomos late automatic mopeds A52 / A55 (1998-2018)",
          "members": ["flexer", "standard", "luxe", "quadro", "classic_xl", "pack_r", "sport_r", "youngst_r",
                      "funtastic", "revival_ts", "streetmate", "arrow", "racing", "sprint_a55", "st_lx_a55",
                      "roadie", "street_soul", "xl45_taxxity"]}

# ----------------------------------------------------------------------------------------------
# SOURCE REGISTRY (ids used everywhere)
WB = 'https://web.archive.org/web/'
SRC = {
 'TSI-SM45': dict(type='oem-manual', title='Tomos spare parts catalogue STREETMATE 45 (236260 A26BBC), EN', url=WB+'20180820134151/http://www.tomos.si:80/wp-content/uploads/2016/12/236260-A26BBC-STREETMATE-45-Spare-parts-manuals.pdf?x80001', local='raw/tomos-si-prenosi/236260-A26BBC-STREETMATE-45-Spare-parts-manuals.pdf'),
 'TSI-RAC45': dict(type='oem-manual', title='Tomos spare parts catalogue RACING AT 45 (237320 A26BAF00), SI/EN', url=WB+'20180820134020/http://www.tomos.si:80/wp-content/uploads/2016/12/237320-A26BAF00-RACING-45.pdf?x80001', local='raw/tomos-si-prenosi/237320-A26BAF00-RACING-45.pdf'),
 'TSI-RACSI': dict(type='oem-manual', title='Tomos katalog rezervnih delov RACING 45 / RACING 25 (236810/236815 A26BAF), SI', url=WB+'20180820134208/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A26BAF00-RACING-SLO.pdf?x80001', local='raw/tomos-si-prenosi/TOMOS-A26BAF00-RACING-SLO.pdf'),
 'TSI-REV': dict(type='oem-manual', title='Tomos spare parts catalogue REVIVAL TS 45 (236360 A26BBB), EN', url=WB+'20180820134502/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-236360-A26BBB-REVIVAL-TS-45-Spare-parts-manuals.pdf?x80001', local='raw/tomos-si-prenosi/TOMOS-236360-A26BBB-REVIVAL-TS-45-Spare-parts-manuals.pdf'),
 'TSI-FLX25': dict(type='oem-manual', title='Tomos katalog rezervnih delov FLEXER 25 (236820 A24D), SI, (c)2012', url=WB+'20180820134048/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-236820-A24D-FLEXER-25-SI-Spare-parts-manual.pdf?x80001', local='raw/tomos-si-prenosi/TOMOS-236820-A24D-FLEXER-25-SI-Spare-parts-manual.pdf'),
 'OBN-FLXXL': dict(type='oem-manual', title='Tomos spare parts catalogue FLEXER 25-XL (237210 A24D), EN (obnovi.si mirror)', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Flexer%2025%20XL.pdf', local='raw/obnovi/Katalog_Flexer_25_XL.pdf'),
 'TSI-YXL': dict(type='oem-manual', title="Tomos spare parts catalogue YOUNGST'R 45-XL / 25-XL / 20-XL PEDAL (237385/237390/237395 A26BAC/A26DAC), EN", url=WB+'20180820133915/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A26BAC-YOUNGSTR-XL-Spare-parts-manual.pdf?x80001', local='raw/tomos-si-prenosi/TOMOS-A26BAC-YOUNGSTR-XL-Spare-parts-manual.pdf'),
 'TSI-CXL': dict(type='oem-manual', title='Tomos spare parts catalogue CLASSIC-XL 45 K / 25 P / 20 P (237340/237355/237360 A34BAE/A34DAE) "NEW LIGHT", EN', url=WB+'20180820133920/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34BAE-CLASSIC-XL-Spare-parts-manuals-NEW-LIGHT.pdf?x80001', local='raw/tomos-si-prenosi/TOMOS-A34BAE-CLASSIC-XL-Spare-parts-manuals-NEW-LIGHT.pdf'),
 'TSI-STD': dict(type='oem-manual', title='Tomos spare parts catalogue STANDARD 25-XL (237270 A34DAA), EN', url=WB+'20180820134054/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34DAA-STANDARD-25-XL-Spare-parts-catal.pdf?x80001', local='raw/tomos-si-prenosi/TOMOS-A34DAA-STANDARD-25-XL-Spare-parts-catal.pdf'),
 'TSI-QDR': dict(type='oem-manual', title='Tomos spare parts catalogue QUADRO 25-EX (237285 A34DAG), EN', url=WB+'20180820134308/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34DAG-QUADRO-25-EX-Spare-parts-catalgue.pdf?x80001', local='raw/tomos-si-prenosi/TOMOS-A34DAG-QUADRO-25-EX-Spare-parts-catalgue.pdf'),
 'OBN-RAC': dict(type='oem-manual', title='obnovi.si mirror "Katalog rezervnih delov Tomos Racing" (text-identical to TSI-RACSI)', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Racing.pdf', local='raw/obnovi/Katalog_Racing.pdf'),
 'OBN-YNG': dict(type='oem-manual', title='obnovi.si mirror "Katalog rezervnih delov Tomos Youngster" (text-identical to TSI-YXL)', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Youngster.pdf', local='raw/obnovi/Katalog_Youngster.pdf'),
 'OBN-SPT': dict(type='oem-manual', title='Tomos spare parts catalogue Sprint / Targa / Targa LX (2001, A35 era; OCR scan) - frame ancestor of US ST/LX/Sprint A55', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Sprint%20Targa%20Targa.pdf', local='raw/obnovi/Katalog_Sprint_Targa_Targa.pdf'),
 'TF-FLXEXP': dict(type='oem-manual', title='Flexer exploded views (31 image pages, no text), tomosforum wiki', url='https://wiki.tomosforum.nl/images/f/f0/Flexer_Exploded_V.pdf', local='raw/tomosforum/Flexer_Exploded_V.pdf'),
 'TSI-KAT16': dict(type='oem-brochure', title='TOMOS product catalogue 2016 (KATALOG-2016.pdf), SI, spec table p.18-19 + colour list', url=WB+'20180820134026/http://www.tomos.si:80/wp-content/uploads/2016/12/KATALOG-2016.pdf?x80001', local='raw/tomos-si-prenosi/KATALOG-2016.pdf'),
 'NL-KAT11': dict(type='oem-brochure', title='Tomos Nederland product catalogue 2011/2012 (Katalog_NL_2011_LR.pdf), NL, 19 pp, spec table p.16 + colour overview p.17', url=WB+'2014/http://admin.tomos.si/static//Content/DownloadItem/Katalog_NL_2011_LR.pdf', local='raw/nl-katalog/Katalog_NL_2011_LR.pdf'),
 'TSI-WEB12': dict(type='oem-brochure', title='tomos.si model pages 2012-2016 (old CMS, "modeli/moped/<slug>"), via Wayback; hub copies', url=WB+'2014*/http://www.tomos.si/modeli/moped/*', local='../raw/wayback/models/'),
 'TSI-WEB17': dict(type='oem-brochure', title='tomos.si model pages 2017-2018 (WordPress, "/en/moped/<slug>/"), via Wayback', url=WB+'20170105005102/http://www.tomos.si/en/moped/roadie/ (and sibling slugs)', local='raw/tomos-si-2017/'),
 'TNL-WEB': dict(type='oem-brochure', title='tomos.nl model pages 2005-2012 ("/pages/model/<slug>"), via Wayback', url=WB+'*/http://www.tomos.nl/pages/model/*', local='raw/tomos-nl/'),
 'TUSA-04': dict(type='oem-brochure', title='tomosusa.com 2004 Street Line pages (techdata / colors / features), via Wayback', url=WB+'20041113094156/http://www.tomosusa.com:80/models/street/index.php?area=techdata&model=streetmate', local='raw/tomosusa/'),
 'TUSA-07': dict(type='oem-brochure', title='tomosusa.com 2007 model pages ("/pages/model/<slug>"), via Wayback', url=WB+'2007*/http://www.tomosusa.com/pages/model/*', local='raw/tomosusa/'),
 'TUSA-BRO04': dict(type='oem-brochure', title='Tomos USA Street Line brochure 2004-05 (10 pp)', url=WB+'20050224040708/http://www.tomosusa.com:80/models/street/streetline_brochure.pdf', local='raw/tomosusa/streetline_brochure_2004.pdf'),
 'OM-SM': dict(type='oem-manual', title="Tomos Streetmate User's manual (US, A55; filed on the wiki as 'workshop manual' but is the owner's manual), scans p.1-25", url='https://wiki.tomosforum.nl/index.php?title=Speciaal:Bestanden (prefix Tomos_streetmate_workshop_manual)', local='pages/streetmate_workshop_manual/'),
 'OM-REV': dict(type='oem-manual', title="Tomos Revival User's manual (US, 'REVIVAL Standard, Full optional', A35-era Revival, multilingual), scans", url='https://wiki.tomosforum.nl/index.php?title=Speciaal:Bestanden (prefix Tomosrevivalom)', local='pages/revival_owners_manual/'),
 'TF-SMTUNE': dict(type='owner-measured', title="Tomos Streetmate A52/A55 Information & Tuning Manual v1.3.1 (Marctraider, tomosforum.nl; community, 29 pp)", url='https://www.tomosforum.nl/uploads/Pim/Tomos_Streetmate_A55_-_Information_and_Tuning_Manual.pdf', local='raw/tomosforum/Streetmate_A55_Info_Tuning.pdf'),
 'MYR-VIN': dict(type='aftermarket-spec', title="Myron's Mopeds: Tomos vehicle identification numbers / US models & colours by VIN code", url='https://www.myronsmopeds.com/2018/01/tomos-vehicle-identification-numbers/', local='raw/web/myron_usa_models_vin.html'),
 'MYR-A55V': dict(type='aftermarket-spec', title="Myron's Mopeds: Tomos parts (A55 16 engine versions, priced A55 parts list)", url='https://www.myronsmopeds.com/2020/11/tomos-parts/', local='raw/web/myron_a55_16versions.html'),
 'MYR-BASICS': dict(type='aftermarket-spec', title="Myron's Mopeds: owner's manual supplement (A55 2007-on basics)", url='https://www.myronsmopeds.com/2010/01/owners-manual-supplement/', local='raw/web/myron_basics_a55_2007on.html'),
 'MD-A55': dict(type='aftermarket-spec', title='Moped Division: Tomos A55 Technical and Tuning', url='https://www.mopeddivision.com/tomos-a55-technical-and-tuning/', local='raw/web/mopeddivision_a55_tech.html'),
 'MD-AIRSAL': dict(type='aftermarket-spec', title='Moped Division: Tomos A55 70cc Airsal Cylinder Kit with Head (product page)', url='https://www.mopeddivision.com/products/tomos-a55-70cc-airsal-cylinder-kit-with-head.html', local='raw/web/mopeddivision_airsal70.html'),
 'CC-SM': dict(type='aftermarket-spec', title='CycleChaos wiki: Tomos Streetmate (aggregator, low trust)', url='https://www.cyclechaos.com/wiki/Tomos_Streetmate', local='raw/web/cyclechaos_streetmate.html'),
}

# ----------------------------------------------------------------------------------------------
# 1. PARTS
CAT_MEMBER = {'streetmate45': 'streetmate', 'racing45_en': 'racing', 'racing_si': 'racing', 'revival_ts45': 'revival_ts',
              'flexer25_si': 'flexer', 'flexer25xl': 'flexer', 'youngstr_xl': 'youngst_r', 'classic_xl': 'classic_xl',
              'standard25xl': 'standard', 'quadro25ex': 'quadro'}
SIBLINGS = {  # members without own catalogue -> closest catalogue platform (derived, for modelling)
 'luxe': ('standard25xl', 'Luxe = Standard/Quadro A34 frame, 1080 mm WB, 2.25-16 (NL-KAT11 p.16; TSI-WEB17 luxe)'),
 'xl45_taxxity': ('standard25xl', 'Taxxity (NL 2005-08): 2.25-16, 50 kg, same spec block as Classic/Standard (TNL-WEB taxxity)'),
 'roadie': ('standard25xl', 'Roadie 2017-18: 1080/1640/780 mm, 2.25-16, drums 105 (TSI-WEB17 roadie) = Standard platform + side boxes, chrome rims'),
 'sport_r': ('flexer25xl', "Sport'R/FunSport'R: 1115 mm WB (TSI-WEB12 funsportr-25), Flexer-type frame; FunSport'R 2.50/2.75-16"),
 'pack_r': ('youngstr_xl', "Pack'R EX: 3.00-12, WB 1155, central shock (NL-KAT11 p.16) - small-wheel platform, closest to Youngst'R"),
 'funtastic': ('racing_si', 'Funtastic = Racing derivative (TSI-WEB12 funtastic-25: "Izvedenka modela Racing"), 1160 WB, 120/70-12'),
 'arrow': ('youngstr_xl', "US Arrow/Arrow-R: 120/70-12 single shock, A55 - US twin of Youngst'R/Racing (TUSA-04, MYR-VIN)"),
 'sprint_a55': ('standard25xl', 'Sprint Sport (EU 2017): 1080/1640/780 2.25-16 (TSI-WEB17); US Sprint frame = Targa line (OBN-SPT)'),
 'st_lx_a55': ('standard25xl', 'US ST/LX A55: 2.25-16 drums 105, Targa/Targa LX frame lineage (OBN-SPT, MYR-VIN); no own catalogue'),
 'street_soul': (None, '2005 EICMA prototype, twin-tube frame; no technical data found'),
}
SPEED = lambda name: (re.search(r'\b(45|25|20)\b', name) or [None, None])[1]
COLOUR_CODES = {
 'LAK': dict(meaning='colour painted - state the vehicle colour when ordering ("241000LAK - color painted parts; please provide information of color")', finish='gloss (vehicle colour)', ral=None),
 'GRU': dict(meaning='ground coat (basis, grey)', finish='primer grey', ral=None),
 'KOM': dict(meaning='combination (all colours)', finish='combination', ral=None),
 'M71': dict(meaning='metal silver, standard tone', finish='metallic', ral='9006'),
 'M73': dict(meaning='not in the catalogue colour table; seen once (Revival TS rear fork 242071M73) - presumably another metallic', finish='metallic?', ral=None),
 'S91': dict(meaning='black, normal protection, standard (gloss) tone', finish='gloss', ral='9017'),
 'S92': dict(meaning='black, normal protection, matt tone', finish='matte', ral='9017'),
 'S01': dict(meaning='white, standard tone', finish='gloss', ral='9003'),
 'S51': dict(meaning='not in the catalogue colour table; seen on handlebars 242199S51/242320S51 - presumably a silver/satin finish', finish='?', ral=None),
 'X91': dict(meaning='black, temperature-resistant paint ("241000X91 - black painted parts; black-temperature resistant color")', finish='heat-resistant black', ral=None),
 'C51': dict(meaning='chromed, blue-light tone ("241000C51 - chromed")', finish='chrome', ral=None),
 'Z51': dict(meaning='zinc plated, blue-light tone', finish='zinc', ral=None),
 'SS': dict(meaning='suffix on stud 205386SS (not in table; possibly stainless/special steel)', finish='?', ral=None),
}
FLAGS = {'a,b': 'options', '1,2': 'different parts with the same ref (variants, see dates/notes)', 'G': 'ground coat', 'L': 'painted',
         'C': 'chromed', 'M': 'optional', 'N': 'unprotected plastic', 'P': 'as needed', 'Z': 'interchangeable',
         'x/z/3/4/A/B': 'seen in rows, not in the legend - kept verbatim'}
SECTION_EN = {  # Slovene section names (racing_si, flexer25_si) -> English
 'POKROVI MOTORJA': 'engine covers / cylinder', 'PREDLEŽNA GRED': 'countershaft / mainshaft', 'ZAGONSKI': 'starter mechanism',
 'MAGNETNI': 'magneto / electric starter', 'UPLINJAČ': 'carburettor / intake silencer', 'IZPUŠNI': 'exhaust / seat',
 'BLATNIKI': 'mudguards / decals', 'OKVIR': 'frame / rear fork', 'PREDNJE VILICE': 'front fork', 'KRMILO': 'handlebar / controls',
 'PREDNJE KOLO': 'front wheel', 'ZADNJE KOLO': 'rear wheel', 'ELEKTRIČNA': 'electrical', 'OLJNA': 'oil pump / oil tank',
 'OHIŠJE': 'crankcase / cylinder', 'ROČIČNA': 'crankshaft / clutch'}

def slugify(s):
    s = s.lower()
    for a, b in (('č', 'c'), ('š', 's'), ('ž', 'z')): s = s.replace(a, b)
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')

def build_parts():
    cat = J('_work/catalogue_rows.json')
    diag = {}
    for f in glob.glob(os.path.join(ROOT, 'fiche', '*', 'p*.png')):
        cid = os.path.basename(os.path.dirname(f)); m = re.match(r'p(\d+)_', os.path.basename(f))
        diag[(cid, int(m.group(1)))] = os.path.relpath(f, ROOT)
    catalogues = []; idx = collections.defaultdict(lambda: {'names': set(), 'catalogues': set(), 'members': set(), 'rows': 0})
    tot_rows = 0; tot_unparsed = 0
    for cid, c in cat.items():
        mem = CAT_MEMBER[cid]
        models = []
        for m in c['models']:
            col = m['column'] or (c['columns'][0] if len(c['columns']) == 1 else None)
            models.append(dict(column=col, typeCode=m['typeCode'], vinType=m['vinType'], name=m['name'].replace(' Spare parts catalgue', ''),
                               member=mem, speedClass_kmh=SPEED(m['name']),
                               engineTopEnd=('A56 (factory) = "A55" (US/forum): Nikasil alu cylinder, piston-port' if m['vinType'].startswith('A26') and cid != 'youngstr_xl'
                                             else 'A5/Colibri-derived cast cylinder with reed valve ("A52" in dealer use)')))
        colmap = {m['column']: m for m in models if m['column']}
        extra_cols = [x for x in c['columns'] if x not in colmap]
        sections = collections.OrderedDict()
        for r in c['rows']:
            key = (r['section'], r['diagramPage'])
            sections.setdefault(key, []).append(r)
        assemblies = []
        for i, ((sec, dp), rows) in enumerate(sections.items(), 1):
            pages = sorted({r['page'] for r in rows})
            parts = []
            for r in rows:
                pn = r['partNo']; m = re.match(r'^(\d{3})\.(\d{3})$', pn)
                cc = None; norm = pn
                if m: norm = m.group(1) + m.group(2)
                m2 = re.match(r'^(\d{5,6})\s?([A-Z]{2,3}\d{0,2}|[A-Z]\d{2})$', pn)
                if m2: norm, cc = m2.group(1), m2.group(2)
                if re.fullmatch(r'\d{5}', norm): norm = '0' + norm
                appl = []
                for col, q in (r.get('qty') or {}).items():
                    if q not in ('.', '-', '', None) and col in colmap:
                        appl.append(colmap[col]['typeCode'])
                part = dict(ref=r['ref'], flag=r['flag'], partNo=pn, partNoNorm=norm, colourCode=cc, name=r['name'].strip())
                if r.get('nameEn'): part['nameEn'] = r['nameEn'].strip()
                part.update(qty=r.get('qty') or {}, applicability=appl, pdfPage=r['page'])
                if not r.get('qty'): part['note'] = 'qty columns not captured by the parser (check raw line / PDF page)'
                part['raw'] = r['raw'].rstrip()
                if r.get('continued'): part['rawContinued'] = [x.rstrip() for x in r['continued']]
                parts.append(part)
                ix = idx[norm]; ix['names'].add(part.get('nameEn') or part['name']); ix['catalogues'].add(cid); ix['members'].add(mem); ix['rows'] += 1
            secen = next((v for k, v in SECTION_EN.items() if sec.upper().startswith(k)), None)
            assemblies.append(dict(code=f'{cid}-{i:02d}', name=sec, nameEn=secen, diagram=diag.get((cid, dp)), diagramPdfPage=dp,
                                   pdfPages=pages, parts=parts))
        tot_rows += len(c['rows']); tot_unparsed += len(c['unparsed'])
        catalogues.append(dict(id=cid, source=c['source'], member=mem, pdf=c['pdf'], pdfPageCount=c['pages'],
                               models=models, qtyColumns=c['columns'],
                               unmappedQtyColumns=extra_cols or None,
                               assemblies=assemblies, rowCount=len(c['rows']),
                               unparsedLines=[u if isinstance(u, str) else u.get('raw', str(u)) for u in c['unparsed']]))
    shared = sorted(((k, v) for k, v in idx.items() if len(v['catalogues']) >= 6), key=lambda kv: -len(kv[1]['catalogues']))
    partIndex = {k: dict(names=sorted(v['names'])[:4], catalogues=sorted(v['catalogues']), members=sorted(v['members']), rows=v['rows'])
                 for k, v in sorted(idx.items())}
    top_end = {
     'A56_A55': {'note': 'Factory catalogues call the Nikasil piston-port top end "A56" (A56-B = 45 km/h, A56-D = 25 km/h); Tomos USA and forums call the engine "A55". Fitted to A26-type vehicles (Streetmate, Revival TS, Racing; US Arrow, Sprint, ST, LX from 2005-07).',
                 'parts': {'cylinder_with_piston_A56B': '233711 (Streetmate/Revival TS)', 'cylinder_A56B_racing': '236807', 'cylinder_A56D_racing': '236808',
                           'head': '233702', 'piston_A56B': '233709 (rect. rings, US 06-18) / 236805 (Racing SI ref 26; trapezoidal rings US 04-06 per MYR-A55V)',
                           'piston_A56D': '233710 / 236806', 'head_gasket_A56_0.25': '233717', 'head_gasket_A56_1.20 (25 km/h)': '233722',
                           'base_gasket_0.4': '233714', 'stud_M7/M6x115': '233716', 'gasket_set_A56': '236459', 'spark_plug': '044617 NGK BR8ES (45) / 044618 NGK BR6ES (25)'},
                 'src': ['TSI-SM45 p.5', 'TSI-RACSI p.5', 'MYR-A55V']},
     'A5_A52': {'note': 'Colibri/A5-derived cast cylinder with reed valve, used on A24/A34-type vehicles (Flexer, Standard XL, Quadro, Classic XL) and on the Youngst\'R XL (A26BAC). Dealer/forum name "A52"; the lineup calls the family A52/A55.',
                'parts': {'cylinder_45': '229402', 'cylinder_25': '229404', 'head_45': '223466', 'head_25': '229288', 'piston_38.0x50': '227868',
                          'ring_38.0': '222041', 'spark_plug': '044511 Bosna F75 / Bosch W7AC / Champion L86', 'reed_valve': '222238', 'gasket_set_A5-A': '233560'},
                'src': ['TSI-CXL p.5', 'TSI-YXL p.5', 'OBN-FLXXL p.5']},
     'shared_bottom_end': {'crankshaft_A35': '223421', 'front_sprocket_Z26': '209078', 'front_sprocket_Z20 (20 km/h)': '236345', 'starter_chain_32_rollers': '217582', 'starter_sprocket_Z25': '217584'}}
    out = dict(
        bike=FAMILY, schema='parts.json (family): catalogues[].assemblies[].parts[] with ref/flag/partNo/partNoNorm/colourCode/name/nameEn/qty{column:qty}/applicability[typeCode]/pdfPage/raw. Qty "." or "-" = not fitted to that column.',
        generated=TODAY,
        catalogueSources=[dict(id=k, **SRC[k]) for k in ['TSI-SM45', 'TSI-RAC45', 'TSI-RACSI', 'TSI-REV', 'TSI-FLX25', 'OBN-FLXXL', 'TSI-YXL', 'TSI-CXL', 'TSI-STD', 'TSI-QDR', 'OBN-RAC', 'OBN-YNG', 'OBN-SPT', 'TF-FLXEXP']],
        partNumberConventions=dict(
            partNo='6-digit Tomos number (some printed with the leading zero dropped -> partNoNorm zero-pads to 6; NNN.NNN accessory style also normalised). Painted/finished parts carry a 3-character finish suffix (see colourCodes).',
            colourCodes=COLOUR_CODES, flags=FLAGS,
            changeNotation='"01/00 do" = fitted until Jan 2000; "11/01 od" = fitted from Nov 2001 (catalogue legend)',
            vehicleType='Type code = 6-digit model number + VIN type (e.g. 236260 A26BBC); "VIN type is digits 4-11 (EU)". A26* = A56/A55 vehicles, A24*/A34* = A5-type small-wheel/16-inch mopeds.',
            src='legend pages of every catalogue (e.g. TSI-CXL p.2-3)'),
        engineTopEnds=top_end,
        siblingsWithoutCatalogue={k: dict(closestCatalogue=v[0], basis=v[1], tag='derived') for k, v in SIBLINGS.items()},
        catalogues=catalogues,
        partIndex=partIndex,
        sharedAcrossSixPlusCatalogues=[dict(partNo=k, names=sorted(v['names'])[:3], catalogues=len(v['catalogues'])) for k, v in shared[:80]],
        totals=dict(catalogues=len(catalogues), rows=tot_rows, unparsedLines=tot_unparsed, uniquePartNumbers=len(partIndex),
                    assemblies=sum(len(c['assemblies']) for c in catalogues),
                    diagramsLinked=sum(1 for c in catalogues for a in c['assemblies'] if a['diagram'])),
        verification=dict(method='every row keeps the verbatim catalogue text line (raw); spot checks in VERIFICATION.md; qty columns mapped by x-position of header letters.',
                          knownIssues=['racing45_en is bilingual: name holds the Slovene text, nameEn the English where split; continuation lines sometimes merged - prefer racing_si for names',
                                       'youngstr_xl: some engine-section rows show qty only for B/D (column C values missing in the text layer) - check PDF',
                                       'classic_xl header shows a D column with no model listed; D qty kept verbatim, not mapped',
                                       '58 part numbers printed with 5 digits (leading zero dropped) - zero-padded in partNoNorm',
                                       'Racing SI rear wheel lists VERIŽNIK Z26-Gd25 with part 209078 (the engine Z26 number elsewhere) - verbatim, verify'],
                          verified=False))
    W('parts.json', out)
    return out

# ----------------------------------------------------------------------------------------------
# 2. DIMENSIONS
DIM = []
def E(key, member, value, unit, src, loc, quote, tag, verified=True, variant=None, note=None, conf=None):
    d = dict(key=key, member=member, variant=variant, value=value, unit=unit,
             source=dict(id=src, type=SRC.get(src, {}).get('type', tag) if src else tag, url=SRC.get(src, {}).get('url') if src else None, loc=loc, quote=quote),
             tag=tag, verified=verified)
    if note: d['note'] = note
    if conf: d['confidence'] = conf
    DIM.append(d)

def num(s):
    m = re.search(r'(\d+(?:[.,]\d+)?)', s or '');
    return float(m.group(1).replace(',', '.')) if m else None

def tyre_od(spec):
    """inch-bias (aspect ~100 %) or metric -> overall diameter mm (derived)"""
    s = spec.replace(',', '.').replace('’', '').replace('”', '').replace('"', '').replace("''", '')
    m = re.match(r'\s*(\d+)/(\d+)\s*[-x ]\s*(\d+)', s)
    if m: w, a, r = map(float, m.groups()); return round(r * 25.4 + 2 * w * a / 100, 1)
    m = re.match(r'\s*(\d+(?:\.\d+)?)\s*[-x ]\s*(\d+)', s)
    if m: w, r = map(float, m.groups()); return round((r + 2 * w) * 25.4, 1)
    fr = {'2 1/4': 2.25, '2 1/2': 2.5, '2 3/4': 2.75, '3 1/4': 3.25, '2¼': 2.25, '2½': 2.5, '2¾': 2.75, '3¼': 3.25}
    for k, v in fr.items():
        m = re.match(r'\s*' + re.escape(k) + r'\s*-\s*(\d+)', s)
        if m: return round((float(m.group(1)) + 2 * v) * 25.4, 1)
    return None

SI_LABELS = {'Maksimalna hitrost': 'vehicle.top_speed', 'Premer in hod': 'engine.bore_x_stroke', 'Kompresijsko razmerje': 'engine.compression_ratio',
             'Uplinjač': 'engine.carburettor', 'Vžigalnik': 'engine.ignition', 'Menjalnik': 'drive.gearbox', 'Končni prenos': 'drive.final',
             'Prednje vzmetenje': 'chassis.front_suspension', 'Zadnje vzmetenje': 'chassis.rear_suspension', 'Prednja zavora': 'brake.front',
             'Zadnje zavora': 'brake.rear', 'Zadnja zavora': 'brake.rear', 'Prednja pnevmatika': 'wheel.front.tyre', 'Zadnja pnevmatika': 'wheel.rear.tyre',
             'Medosna razdalja': 'vehicle.wheelbase', 'Skupna dolžina': 'vehicle.length', 'Višina sedeža': 'rider.seat_height',
             'Teža vozila': 'vehicle.mass_dry', 'Prostornina rezervoarja goriva': 'fuel.tank_capacity', 'Prostornina oljnega rezervoarja': 'oil.tank_capacity',
             'Nosilnost': 'vehicle.payload', 'Poraba goriva': 'vehicle.fuel_consumption', 'Mazanje z oljem': 'engine.lubrication',
             # NL
             'Boring x slag': 'engine.bore_x_stroke', 'Compressieverhouding': 'engine.compression_ratio', 'Carburateur': 'engine.carburettor',
             'Ontsteking': 'engine.ignition', 'Versnelling': 'drive.gearbox', 'Eindaandrijving': 'drive.final', 'Voorvering': 'chassis.front_suspension',
             'Achtervering': 'chassis.rear_suspension', 'Voorrem': 'brake.front', 'Achterrem': 'brake.rear', 'Voorband': 'wheel.front.tyre',
             'Achterband': 'wheel.rear.tyre', 'Wielbasis': 'vehicle.wheelbase', 'Totale lengte': 'vehicle.length', 'Zithoogte': 'rider.seat_height',
             'Gewicht van het voertuig': 'vehicle.mass_dry', 'Inhoud van de benzinetank': 'fuel.tank_capacity', 'Inhoud van de olietank': 'oil.tank_capacity',
             'Draagvermogen': 'vehicle.payload', 'Oliesmering': 'engine.lubrication',
             # EN (2017)
             'Bore and Stroke': 'engine.bore_x_stroke', 'Max speed': 'vehicle.top_speed', 'Compression Ratio': 'engine.compression_ratio', 'Carburetion': 'engine.carburettor',
             'Ignition': 'engine.ignition', 'Power EURO 2': 'engine.power_euro2', 'Power EURO 4': 'engine.power_euro4', 'Power': 'engine.power',
             'Transmission': 'drive.gearbox', 'Final Drive': 'drive.final', 'Front Suspension': 'chassis.front_suspension', 'Rear Suspension': 'chassis.rear_suspension',
             'Front Brake': 'brake.front', 'Rear Brake': 'brake.rear', 'Front Tyre': 'wheel.front.tyre', 'Rear Tyre': 'wheel.rear.tyre', 'Wheelbase': 'vehicle.wheelbase',
             'Overall Length': 'vehicle.length', 'Seat Height': 'rider.seat_height', 'Dry Weight': 'vehicle.mass_dry', 'Fuel Capacity': 'fuel.tank_capacity',
             'Oil Tank Capacity': 'oil.tank_capacity', 'Carrying Capacity': 'vehicle.payload', 'Uphill with 80 kg load': 'vehicle.gradeability_80kg',
             'Fuel Consumption': 'vehicle.fuel_consumption', 'Oil Injection': 'engine.lubrication', 'Starting': 'electrical.starting'}
NUMKEYS = {'vehicle.wheelbase': 'mm', 'vehicle.length': 'mm', 'rider.seat_height': 'mm', 'vehicle.mass_dry': 'kg', 'vehicle.payload': 'kg'}

def parse_label_pages(lines):
    out = []; L = [l.strip() for l in lines if l.strip()]
    i = 0
    while i < len(L) - 1:
        lab = L[i]
        if lab in SI_LABELS and L[i + 1] not in SI_LABELS:
            val = L[i + 1]
            j = i + 2
            while j < len(L) and L[j] not in SI_LABELS and len(L[j]) < 40 and not L[j].isupper() and L[j] not in ('Mere', 'Ostalo', 'Opcija', 'Motor', 'Tip', 'Okvir/Vzmetenje/Zavore', 'Prenos moči', 'CHOOSE YOUR COLOR'):
                val += ' ' + L[j]; j += 1
            out.append((lab, SI_LABELS[lab], val.strip())); i = j
        else:
            i += 1
    return out

WEB12 = {'classic-xl-25': 'classic_xl', 'flexer-25-sm': 'flexer', 'funsportr-25': 'sport_r', 'funtastic-25': 'funtastic', 'racing-25': 'racing',
         'racing-tt-25': 'racing', 'revival-ts-45': 'revival_ts', 'standard-25': 'standard', 'streetmate-45': 'streetmate',
         'youngstr-full--25--45': 'youngst_r', 'luxe-ex-25': 'luxe'}
WEB12_SUSPECT = {'classic-xl-25': 'tomos.si page repeats the Flexer block (1115/1695/800 mm, 55 kg); KATALOG-2016 and NL-KAT11 give Classic XL 1080/1640/780 mm, 64 kg -> web page value likely template copy',
                 'standard-25': 'tomos.si page repeats the Flexer block (1115/1695/800 mm, 55 kg); KATALOG-2016/NL-KAT11/TSI-WEB17 give Standard 1080/1640/780 mm -> likely template copy'}
WEB17 = {'classic': 'classic_xl', 'flexer': 'flexer', 'flexer-delivery': 'flexer', 'funtastic': 'funtastic', 'luxe': 'luxe', 'quadro': 'quadro',
         'racing-tt': 'racing', 'roadie': 'roadie', 'sprint-sport': 'sprint_a55', 'standard': 'standard'}

def add_spec(member, variant, src, loc, key, raw):
    unit = NUMKEYS.get(key)
    if unit:
        E(key, member, num(raw), unit, src, loc, raw, SRC[src]['type'], True, variant)
    else:
        E(key, member, raw, None, src, loc, raw, SRC[src]['type'], True, variant)

def build_dimensions():
    # --- tomos.si 2012-2016 (hub copies)
    for slug, mem in WEB12.items():
        f = glob.glob(os.path.join(HUBMODELS, f'*_{slug}.txt'))
        if not f: continue
        lines = open(f[0], encoding='utf-8', errors='replace').read().splitlines()
        loc = os.path.relpath(f[0], TOMOS)
        for lab, key, val in parse_label_pages(lines):
            add_spec(mem, slug, 'TSI-WEB12', loc, key, val)
            if slug in WEB12_SUSPECT and key in ('vehicle.wheelbase', 'vehicle.length', 'rider.seat_height', 'vehicle.mass_dry', 'vehicle.payload'):
                DIM[-1]['verified'] = False; DIM[-1]['note'] = WEB12_SUSPECT[slug]; DIM[-1]['confidence'] = 'low'
    # --- tomos.si 2017-18 WordPress
    for slug, mem in WEB17.items():
        t = open(os.path.join(ROOT, 'text', f'si2017_{slug}.txt'), encoding='utf-8').read().splitlines()
        try: a = t.index('TECHNICAL DATA'); b = t.index('CHOOSE YOUR COLOR') if 'CHOOSE YOUR COLOR' in t else len(t)
        except ValueError: continue
        for lab, key, val in parse_label_pages(t[a:b]):
            add_spec(mem, slug + ' (2017)', 'TSI-WEB17', f'raw/tomos-si-2017/en_{slug}.html "TECHNICAL DATA"', key, val)
    # --- KATALOG-2016 table (p.18-19), hand-transcribed from text/KATALOG-2016.txt
    K16 = {'flexer': ('FLEXER SM', 1115, 1695, 800, 57, '2,5-16', '2,5-16', 'Boben (105 mm)', 'Boben (105 mm)', '3,5 l, od tega 0,5 l rezerva', '/', 105, 'Mešanica'),
           'standard': ('STANDARD', 1080, 1640, 780, 64, '2,5-16', '2,5-16', 'Boben (105 mm)', 'Boben (105 mm)', '4,0 l, od tega 0,5 l rezerva', '/', 106, 'Mešanica'),
           'standard#xl': ('STANDARD XL', 1080, 1640, 780, 64, '2,5-16', '2,5-16', 'Boben (105 mm)', 'Boben (105 mm)', '4,0 l, od tega 0,5 l rezerva', '/', 106, 'Oljna črpalka Dell’Orto'),
           'funtastic': ('FUNTASTIC', 1160, 1655, 790, 65, '120/70-12', '120/70-12', 'kolut (190 mm)', 'boben (110 mm)', '3,5 l, od tega 0,5 l rezerva', '/', 95, 'Mešanica'),
           'classic_xl': ('CLASSIC XL', 1080, 1640, 780, 64, '2,5-16', '2,5-16', 'Boben (105 mm)', 'Boben (105 mm)', '4,0 l, od tega 0,5 l rezerva', '1,0 l', 106, 'Oljna črpalka Dell’Orto')}
    for k, v in K16.items():
        mem = k.split('#')[0]; var = v[0]
        loc = 'KATALOG-2016 p.18-19 "TEHNIČNI PODATKI" column ' + var
        for key, val, unit in (('vehicle.wheelbase', v[1], 'mm'), ('vehicle.length', v[2], 'mm'), ('rider.seat_height', v[3], 'mm'), ('vehicle.mass_dry', v[4], 'kg'), ('vehicle.payload', v[11], 'kg')):
            E(key, mem, val, unit, 'TSI-KAT16', loc, f'{val} {unit}', 'oem-brochure', True, var)
        for key, val in (('wheel.front.tyre', v[5]), ('wheel.rear.tyre', v[6]), ('brake.front', v[7]), ('brake.rear', v[8]), ('fuel.tank_capacity', v[9]), ('oil.tank_capacity', v[10]), ('engine.lubrication', v[12])):
            E(key, mem, val, None, 'TSI-KAT16', loc, val, 'oem-brochure', True, var)
        cr = '8,0 : 1 (25 km/h)' if mem == 'funtastic' else '6,0 : 1 (25 km/h)'
        E('engine.compression_ratio', mem, '10,0 : 1 (45 km/h) / ' + cr, None, 'TSI-KAT16', loc, '10,0 : 1 (45 km/h) ' + cr, 'oem-brochure', True, var)
        carb = "Dell'Orto 14 PHVA (45 km/h) / Dell'Orto 10 PHVA (25 km/h)" if mem == 'funtastic' else "12 mm Dell'Orto SHA 14-12 (45 km/h) / 9 mm Dell'Orto SHA 14-9 (25 km/h)"
        E('engine.carburettor', mem, carb, None, 'TSI-KAT16', loc, carb, 'oem-brochure', True, var)
    E('wheel.front.tyre', 'standard', '2,5-16 (KATALOG-2016) vs 2.25-16 (NL-KAT11, TSI-WEB17)', None, 'TSI-KAT16', 'p.18-19', "2,5-16''", 'oem-brochure', False, 'conflict', 'KATALOG-2016 prints 2,5-16 for Standard/Standard XL/Classic XL; all other factory sources give 2.25-16 for the 1080 mm frame. Treat 2.25-16 as primary.', 'medium')
    # --- NL Katalog 2011 spec table (p.16) - hand-transcribed
    NL = [('flexer', 'FLEXER XL', 1115, 1695, 800, 52, '2.50 – 16”', '2.50 – 16”', '0,8 l', 105, '10.0:1 (45) / 6.0:1 (25)', 'SHA 14-12 (45) / SHA 14-9 (25)', 'Oliepomp Dell’Orto'),
          ('flexer', 'FLEXER EX 25', 1115, 1695, 800, 53, '2.50 – 16”', '2.50 – 16”', '0,8 l', 105, '6.0:1 (25)', 'SHA 14-9', 'Oliepomp Dell’Orto'),
          ('standard', 'STANDARD', 1080, 1640, 780, 52, '2.25 – 16”', '2.25 – 16”', '/', 106, '10.0:1 (45) / 6.0:1 (25)', 'SHA 14-12 (45) / SHA 14-9 (25)', 'Mengsel'),
          ('standard', 'STANDARD XL', 1080, 1640, 780, 53, '2.25 – 16”', '2.25 – 16”', '1,0 l', 106, '10.0:1 (45) / 6.0:1 (25)', 'SHA 14-12 (45) / SHA 14-9 (25)', 'Oliepomp Dell’Orto'),
          ('luxe', 'LUXE 25', 1080, 1640, 780, 53, '2.25 – 16”', '2.25 – 16”', '/', 104, '6.0:1', 'SHA 14-9', 'Mengsel'),
          ('luxe', 'LUXE EX 25', 1080, 1640, 780, 54, '2.25 – 16”', '2.25 – 16”', '1,0 l', 104, '6.0:1', 'SHA 14-9', 'Oliepomp Dell’Orto'),
          ('quadro', 'QUADRO', 1080, 1640, 780, 59, '2.25 – 16”', '2.25 – 16”', '/', 98, '10.0:1 (45) / 6.0:1 (25)', 'SHA (45) / SHA (25)', 'Mengsel'),
          ('quadro', 'QUADRO EX', 1080, 1640, 780, 60, '2.25 – 16”', '2.25 – 16”', '1,0 l', 98, '10.0:1 (45) / 6.0:1 (25)', 'SHA (45) / SHA (25)', 'Oliepomp Dell’Orto'),
          ('pack_r', "PACK'R EX", 1155, 1650, 810, 62, '3.00 - 12”', '3.00 - 12”', '0,8 l', 96, '6.0:1', 'SHA 14-9', 'Oliepomp Dell’Orto'),
          ('classic_xl', 'CLASSIC XL', 1080, 1640, 780, 64, '2.25 – 16”', '2.25 – 16”', '1,0 l', 160, '6.0:1', 'SHA 14-9', 'Oliepomp Dell’Orto'),
          ('revival_ts', 'REVIVAL TS', 1195, 1826, 800, 68, '2.5 - 17”', '3.25 - 16”', '0,8 l', 169, '10.0:1 (45) / 8.0:1 (25)', '14mm PHVA (45) / 10 mm PHVA (25)', 'Oliepomp Dell’Orto')]
    for mem, var, wb, ln, sh, kg, tf, tr, oil, pay, cr, carb, lub in NL:
        loc = 'Katalog_NL_2011_LR p.16 "TECHNISCHE GEGEVENS" column ' + var
        for key, val, unit in (('vehicle.wheelbase', wb, 'mm'), ('vehicle.length', ln, 'mm'), ('rider.seat_height', sh, 'mm'), ('vehicle.mass_dry', kg, 'kg'), ('vehicle.payload', pay, 'kg')):
            E(key, mem, val, unit, 'NL-KAT11', loc, f'{val} {unit}', 'oem-brochure', True, var)
        for key, val in (('wheel.front.tyre', tf), ('wheel.rear.tyre', tr), ('oil.tank_capacity', oil), ('engine.compression_ratio', cr), ('engine.carburettor', carb), ('engine.lubrication', lub)):
            E(key, mem, val, None, 'NL-KAT11', loc, val, 'oem-brochure', True, var)
        E('brake.front', mem, 'Schijf (230 mm)' if mem == 'revival_ts' else 'Trommel (105 mm)', None, 'NL-KAT11', loc, 'Schijf (230 mm)' if mem == 'revival_ts' else 'Trommel (105 mm)', 'oem-brochure', True, var)
    E('vehicle.payload', 'classic_xl', 'conflict: 160 kg (NL-KAT11) vs 106 kg (KATALOG-2016) vs 98 kg (TSI-WEB17)', None, 'NL-KAT11', 'p.16', '160 kg', 'oem-brochure', False, 'conflict', 'NL 160 kg probably a typo/two-seat homologation; prefer 106 kg', 'low')
    # --- tomos.nl 2005-2012 pages
    NLSLUG = {'25funsportrestart': 'sport_r', 'funsportrestart': 'sport_r', 'sportr': 'sport_r', '25luxe': 'luxe', '25luxeestart': 'luxe', 'luxeestart': 'luxe',
              'luxeex': 'luxe', '25packrestart': 'pack_r', 'packrestart': 'pack_r', 'packrex': 'pack_r', '25youngstrex': 'youngst_r', 'youngstr': 'youngst_r',
              'classic': 'classic_xl', 'classicxl': 'classic_xl', 'flexer': 'flexer', 'flexerex': 'flexer', 'flexerxl': 'flexer', 'funtastic': 'funtastic',
              'quadroestart': 'quadro', 'quadroex': 'quadro', 'revival': 'revival_ts', 'revivalts': 'revival_ts', 'standard': 'standard', 'standardxl': 'standard',
              'standaard': 'standard', 'streetmate': 'streetmate', 'taxxity': 'xl45_taxxity'}
    nlmap = {'Tankinhoud': 'fuel.tank_capacity', 'Remsysteem': 'brake.system', 'Startsysteem': 'electrical.starting', 'Snelheid': 'vehicle.top_speed',
             'Bandenmaat': 'wheel.tyres', 'Gewicht': 'vehicle.mass_dry', 'Prijs': 'commercial.price_nl'}
    for p in J('_work/nl_pages.json'):
        mem = NLSLUG.get(p['slug'])
        if not mem: continue
        sp = p['spec']
        if sp.get('Koeling', '').endswith(':'): continue  # broken capture (labels only)
        var = f"tomos.nl {p['slug']} ({p['timestamp'][:4]})"
        for k, key in nlmap.items():
            if k in sp:
                v = sp[k]
                if key == 'vehicle.mass_dry':
                    E(key, mem, num(v), 'kg', 'TNL-WEB', p['wayback'], f'Gewicht: {v}', 'oem-brochure', True, var)
                else:
                    E(key, mem, v, None, 'TNL-WEB', p['wayback'], f'{k}: {v}', 'oem-brochure', True, var)
    # --- tomosusa 2004 techdata + 2007 pages + owner's manuals
    us = [('streetmate', 'Streetmate 2004 (US)', 'TUSA-04', 'techdata&model=streetmate (20041113094156)', [('engine.designation', 'A55 single cylinder, two-stroke, air cooled'), ('engine.power', '2.3 kW at 5700 r.p.m.'), ('engine.torque', '4.7 Nm at 3800 r.p.m.'), ('engine.compression_ratio', '10 : 1'), ('engine.ignition', 'CDI electronic ignition (12V / 80W)'), ('wheel.tyres', '2.75-17" | 3.25-16"'), ('chassis.rear_suspension', 'Swing arm with two shocks'), ('vehicle.mass_dry_lb', '143 Lbs.'), ('rider.seat_height_in', "31''"), ('vehicle.payload_lb', '350 Lbs.'), ('fuel.tank_capacity', '0.92 gallons with reserve 0.24 gallon')]),
          ('revival_ts', 'Revival TS 2004 (US)', 'TUSA-04', 'techdata&model=revival-ts (20041113075814)', [('engine.designation', 'A55 single cylinder, two-stroke, air cooled'), ('engine.power', '2.3 kW at 5700 r.p.m.'), ('engine.torque', '4.7 Nm at 3800 r.p.m.'), ('wheel.tyres', '2.75-17" | 3.25-16"'), ('vehicle.mass_dry_lb', '143 Lbs.'), ('rider.seat_height_in', "31''"), ('vehicle.payload_lb', '350 Lbs.')]),
          ('arrow', 'Arrow 2004-05 (US)', 'TUSA-04', 'techdata&model=arrow (20041113093921)', [('engine.designation', 'A55 single cylinder, two-stroke, air cooled'), ('engine.power', '2.3 kW at 5700 r.p.m.'), ('engine.torque', '4.7 Nm at 3800 r.p.m.'), ('wheel.tyres', '120/70-12" | 120/70-12"'), ('chassis.rear_suspension', 'Swing arm with single shock'), ('brake.system', 'disc / drum'), ('vehicle.mass_dry_lb', '143 Lbs.'), ('rider.seat_height_in', "31.5''"), ('vehicle.payload_lb', '300 Lbs.'), ('fuel.tank_capacity', '0.92 gallons with reserve 0.2 gallon')]),
          ('st_lx_a55', 'Tomos ST 2004 (US, A35 era)', 'TUSA-04', 'techdata&model=tomos-st (20041113094107)', [('engine.power', '1.8 kW at 5200 r.p.m.'), ('engine.torque', '3.5 Nm at 3500 r.p.m.'), ('vehicle.top_speed', '30 mph'), ('wheel.tyres', '2.25-16" 2.25-16"'), ('vehicle.mass_dry_lb', '112.5 Lbs.'), ('vehicle.payload_lb', '320 Lbs.'), ('fuel.tank_capacity', '1.05 gallons with reserve 0.13 gallon and 0.16 gallon for oil')]),
          ('arrow', 'Arrow R 2007 (US)', 'TUSA-07', '/pages/model/arrowr (2007)', [('brake.system', 'Front: Disc 190mm, Rear: Drum 110mm'), ('wheel.tyres', 'Front: 120/70-12, Rear: 120/70-12'), ('vehicle.mass_dry_lb', '140 lbs'), ('fuel.tank_capacity', '0.92 gallons, including 0.13 reserve'), ('vehicle.top_speed', '30 MPH')]),
          ('st_lx_a55', 'LX 2007 (US)', 'TUSA-07', '/pages/model/lx (2007)', [('brake.system', 'Front: Drum 105mm, Rear: Drum 105mm'), ('wheel.tyres', 'Front: 2.25-16, Rear: 2.25-16'), ('vehicle.mass_dry_lb', '119 lbs'), ('fuel.tank_capacity', '1.06 gallons, including 0.06 reserve')]),
          ('st_lx_a55', 'ST 2007 (US)', 'TUSA-07', '/pages/model/st (2007)', [('brake.system', 'Front: Drum 105mm, Rear: Drum 105mm'), ('wheel.tyres', 'Front: 2.25-16, Rear: 2.25-16'), ('vehicle.mass_dry_lb', '112 lbs'), ('fuel.tank_capacity', '1.06 gallons, including 0.06 reserve')]),
          ('sprint_a55', 'Sprint 2007 (US)', 'TUSA-07', '/pages/model/sprint (2007)', [('brake.system', 'Front: Drum 105mm, Rear: Drum 105mm'), ('wheel.tyres', 'Front: 2.25-16, Rear: 2.25-16'), ('vehicle.mass_dry_lb', '106 lbs'), ('engine.lubrication', 'PREMIX unit')]),
          ('revival_ts', 'Revival TS 2007 (US)', 'TUSA-07', '/pages/model/revivalts (2007)', [('brake.system', 'Front: Disc 230mm, Rear: Drum 105mm'), ('wheel.tyres', 'Front: 2.25-17, Rear: 3.25-16'), ('vehicle.mass_dry_lb', '143 lbs')]),
          ('streetmate', 'Streetmate 2007 (US)', 'TUSA-07', '/pages/model/streetmate (2007)', [('brake.system', 'Front: Disc 230mm, Rear: Drum 105mm'), ('wheel.tyres', 'Front: 2.25-17, Rear: 3.25-16'), ('vehicle.mass_dry_lb', '143 lbs')]),
          ('streetmate', 'Streetmate R 2007 (US)', 'TUSA-07', '/pages/model/streetmater (2007)', [('brake.system', 'Front: Disc 230mm, Rear: Drum 105mm'), ('wheel.tyres', 'Front: 2.25-17, Rear: 3.25-16'), ('vehicle.mass_dry_lb', '140 lbs'), ('fuel.tank_capacity', '1.06 gallons, including 0.06 reserve')]),
          ('streetmate', 'Streetmate (US OM)', 'OM-SM', 'Tomos_streetmate_workshop_manual_24.jpg / _25.jpg "TECHNICAL SPECIFICATIONS"', [('engine.bore', 'Cylinder bore diameter 38 mm'), ('engine.stroke', 'Piston stroke 43 mm'), ('engine.compression_ratio', '10 (+ - 1) : 1'), ('engine.power', '2.3 kW at 5700 min-1'), ('engine.torque', '4.7 Nm at 3800 min-1'), ('engine.carburettor', "14mm Dell'Orto PHVA"), ('fuel.tank_capacity', '0.92 gal (0.13 gal reserve)'), ('oil.tank_capacity', '0.2 gal'), ('chassis.front_suspension_travel_in', 'Front forks travel 2.8 inches'), ('chassis.rear_suspension_travel_in', 'Rear shock absorber travel 1.6 inches'), ('wheel.tyres', '2 3/4 - 17 / 3 1/4 - 16'), ('brake.system', 'Disc (230 mm) / Drum (105 mm)'), ('vehicle.wheelbase_in', '47 inches'), ('vehicle.length_in', '71 inches'), ('vehicle.mass_dry_lb', 'Dry weight (empty fuel tank) 153 lbs'), ('vehicle.payload_lb', 'Carrying capacity 340 lbs'), ('rider.seat_height_in', 'Seat height 30.3 inches')]),
          ('revival_ts', 'Revival Standard / Full optional (US OM, A35-era Revival)', 'OM-REV', 'Tomosrevivalom004.jpg / 005.jpg "TECNICAL SPECIFICATIONS"', [('engine.bore', 'Cylinder bore diameter 38 mm'), ('engine.stroke', 'Piston stroke 43 mm'), ('engine.compression_ratio', '10:1'), ('engine.power', '1.5 kW at 5000 min-1'), ('engine.torque', '3.5 Nm at 2800 min-1'), ('vehicle.top_speed', '30 mph'), ('vehicle.gradeability_180lb', '20%'), ('fuel.tank_capacity', '1 gal (0.1 gal reserve)'), ('oil.tank_capacity', '0.2 gal'), ('chassis.front_suspension_travel', 'Front shock absorber travel 70 mm'), ('chassis.rear_suspension_travel', 'Rear shock absorber travel 40 mm'), ('wheel.tyres', '2 1/2-17" / 2 3/4-16"'), ('vehicle.wheelbase', 'Wheelbase 1195 mm'), ('vehicle.length', 'Total length of vehicle 1825 mm'), ('vehicle.mass_dry_lb', 'Vehicle mass (empty fuel tank) 180 lbs'), ('vehicle.gvw_lb', 'Maximum permitted total weight 350 lbs')]),
          ]
    for mem, var, src, loc, kv in us:
        for key, val in kv:
            v = val; unit = None
            if key.endswith('_lb'): v = num(val); unit = 'lb'
            elif key.endswith('_in'): v = num(val); unit = 'in'
            elif key in ('vehicle.wheelbase', 'vehicle.length', 'chassis.front_suspension_travel', 'chassis.rear_suspension_travel', 'engine.bore', 'engine.stroke'):
                v = num(val); unit = 'mm'
            E(key, mem, v, unit, src, loc, val, SRC[src]['type'], True, var)
    for mem, var, wb, ln, sh, kg, pay in (('streetmate', 'Streetmate 45 (tomos.si 2012-16)', None, None, None, None, None),):
        pass
    # --- metric conversions of US OM values (derived)
    for key, inch, mem, var in (('vehicle.wheelbase', 47, 'streetmate', 'Streetmate (US OM) 47 in'), ('vehicle.length', 71, 'streetmate', 'Streetmate (US OM) 71 in'),
                                ('rider.seat_height', 30.3, 'streetmate', 'Streetmate (US OM) 30.3 in'), ('chassis.front_suspension_travel', 2.8, 'streetmate', 'fork travel 2.8 in'),
                                ('chassis.rear_suspension_travel', 1.6, 'streetmate', 'shock travel 1.6 in'), ('rider.seat_height', 31.5, 'arrow', 'Arrow 31.5 in')):
        E(key, mem, round(inch * 25.4, 1), 'mm', 'OM-SM' if mem == 'streetmate' else 'TUSA-04', 'converted from inch', f'{inch} in x 25.4', 'derived', True, var, 'unit conversion only (US rounding: 47 in = 1193.8 mm vs EU 1195 mm)')
    # --- catalogue-derived rows (wheels, sprockets, chains, discs, shocks, bulbs)
    cat = J('_work/catalogue_rows.json')
    PAT = [('drive.sprocket.front.teeth', r'FRONT SPROCKET Z=(\d+)', 'COUNTERSHAFT|PREDLEŽNA'),
           ('drive.sprocket.engine.teeth', r'^VERIŽNIK Z(\d+)$', 'PREDLEŽNA|COUNTERSHAFT'),
           ('drive.sprocket.rear.teeth', r"(?:REAR SPROCKET|SPOCKET|VERIŽNIK'?)\s*Z=?(\d+)", 'REAR WHEEL|ZADNJE KOLO'),
           ('drive.chain.rollers', r'CHAIN\s*\(?(\d{2,3})\s*(?:ROLLERS)?\)?(?:\s|\(|$)|VERIGA (\d{2,3}) VALJ', 'REAR WHEEL|ZADNJE KOLO'),
           ('drive.starter_chain.rollers', r'CHAIN \((\d+) ROLLERS\)', 'STRARTER|ZAGONSKI'),
           ('wheel.rim', r'RIM\s+([0-9.,]+A?\s*X\s*\d+)', None),
           ('wheel.spoke_length', r'SPOKE\w*\s+WITH NIPPLE\s*\(?L\s*=?\s*(\d+)', None),
           ('wheel.tyre_catalogue', r"(?:TIRE|TYRE|PNEVMATIKA)'?\s*(\S.*)", None),
           ('brake.front.disc', r'BRAKE DISC\s*(\d+)?|ZAVORNI KOLUT|FRONT BRAKE DISC', None),
           ('chassis.shock', r'SHOCK ABSORBER[^|]*|VZMETNI BLAŽILEC[^|]*', None)]
    for cid, c in cat.items():
        mem = CAT_MEMBER[cid]
        models = {m['column'] or c['columns'][0]: m for m in c['models']}
        for r in c['rows']:
            nm = r['name'].strip()
            for key, rx, secrx in PAT:
                if secrx and not re.search(secrx, r['section'], re.I): continue
                m = re.search(rx, nm, re.I)
                if not m: continue
                if key == 'drive.chain.rollers' and 'STRARTER' in r['section'].upper(): continue
                val = next((g for g in m.groups() if g), None) if m.groups() else None
                val = val or nm
                fitted = [f"{models[k]['typeCode']} {models[k]['name'][:22]}" for k, q in (r.get('qty') or {}).items() if q not in ('.', '-', '') and k in models]
                v = int(val) if re.fullmatch(r'\d+', str(val).strip()) else str(val).strip()
                E(key, mem, v, None if not isinstance(v, int) else ('teeth' if 'teeth' in key else 'rollers' if 'rollers' in key else 'mm'),
                  SRC_CAT[cid], f"{os.path.basename(c['pdf'])} p.{r['page']} [{r['section']}] ref {r['ref']}", r['raw'].strip(), 'oem-manual', True,
                  f"{cid}: part {r['partNo']}; fitted to: {', '.join(fitted) if fitted else ('qty not captured by parser - see raw' if not r.get('qty') else 'none listed (alternative/not fitted)')}")
                break
    # --- derived: tyre OD, rolling circumference, ratios
    tyres = {'2.25-16': 'standard/luxe/quadro/classic_xl/roadie/xl45_taxxity/st_lx_a55/sprint_a55', '2.50-16': 'flexer/sport_r (front)', '2.75-16': 'sport_r rear (FunSport\'R)',
             '2.50-17': 'revival_ts front', '2.75-17': 'streetmate front', '3.25-16': 'streetmate/revival_ts rear', '120/70-12': 'youngst_r/funtastic/racing/arrow', '3.00-12': 'pack_r'}
    for t, who in tyres.items():
        od = tyre_od(t)
        E('wheel.tyre.od', who, od, 'mm', None, 'derived', f'{t}: inch-bias OD = (rim + 2 x section) x 25.4 (aspect ~100 %); metric: rim x 25.4 + 2 x w x aspect', 'derived', False, t,
          'nominal new-tyre OD; real tyres differ +-2 %; use for photo scaling and wheel modelling', 'medium')
    gear = [('streetmate', '45 km/h', 26, 31, 571.5, 'MD-A55 / TF-SMTUNE: front 26, rear 31; chain 104'),
            ('streetmate', '25 km/h', 26, 37, 571.5, 'TF-SMTUNE: rear 37 for 25 km/h'),
            ('racing', '45 km/h', 26, 26, 472.8, 'TSI-RACSI rear VERIŽNIK Z26 (209078) col A'),
            ('racing', '25 km/h', 26, 31, 472.8, 'TSI-RACSI rear VERIŽNIK Z31 (236381) col B'),
            ('flexer', '25 km/h (Flexer 25-XL)', 26, 33, 533.4, 'OBN-FLXXL rear sprocket Z=33 (231349) col E')]
    for mem, var, zf, zr, od, basis in gear:
        E('drive.final_ratio', mem, round(zr / zf, 3), 'ratio', None, 'derived', f'{zr}/{zf}', 'derived', False, var,
          f'{basis}; rear rolling circumference ~{round(math.pi * od * 0.97)} mm (OD {od} mm, 3 % squat assumed); primary/2-speed internal ratios NOT found in public sources', 'medium')
    # --- estimated hard points (P17 chassis) from OM-REV Fig.4 line drawing; x from front axle rearward, h above ground
    HP = [('chassis.head.top', [264, 892], 30, 'px (205,140)'), ('chassis.head.bottom', [211, 737], 30, 'px (190,185)'),
          ('chassis.rake_deg', 24, 3, 'fork line axle (131,318) -> clamp (205,140)'), ('chassis.swingarm.pivot', [675, 326], 40, 'px (320,305)'),
          ('chassis.swingarm.length', 520, 40, 'pivot to rear axle'), ('engine.crank_centre', [543, 343], 30, 'flywheel cover centre px (283,300)'),
          ('engine.cyl_tilt_deg', 60, 8, 'cylinder axis from vertical, forward'), ('chassis.shock.eye_upper', [835, 720], 40, 'px (365,190)'),
          ('chassis.shock.eye_lower', [965, 440], 40, 'px (402,272)'), ('rider.seat_low_point', [871, 789], 20, 'seat top mid px (375,170); spec 790-800')]
    for key, v, tol, how in HP:
        E(key, 'revival_ts', v, 'mm' if not key.endswith('_deg') else 'deg', 'OM-REV', 'references/side_views/revival_om_fig4_rightside.png ' + how,
          'measured on line drawing; x-scale 3.57 mm/px (WB 1195), y-scale 3.43 mm/px (tyre heights)', 'estimated', False, 'P17 platform (also streetmate)',
          f'tol {tol}; drawing is schematic (about 4 % short horizontally)', 'low')
        DIM[-1]['tol'] = tol
    # --- engine core facts
    E('engine.displacement', 'all', 49, 'cc', 'TSI-KAT16', 'p.18 "Tip"', '49cc zračno hlajen - dvotaktni', 'oem-brochure', True, 'all members')
    E('engine.bore', 'all', 38.0, 'mm', 'TSI-KAT16', 'p.18 "Premer in hod"', '38,0 mm x 43,0 mm', 'oem-brochure', True, 'all members')
    E('engine.stroke', 'all', 43.0, 'mm', 'TSI-KAT16', 'p.18 "Premer in hod"', '38,0 mm x 43,0 mm', 'oem-brochure', True, 'all members')
    E('engine.piston_length', 'A55/A56', 50, 'mm', 'TF-SMTUNE', 'p.16', 'Cylinder Piston Length: 50mm', 'owner-measured', False, 'A56 piston', 'community document; A5 piston 227868 also "38,0 X 50 mm" in TSI-CXL p.5', 'high')
    E('engine.piston_pin', 'A55/A56', '11.98 x 32.0', 'mm', 'MYR-A55V', 'parts list ref 28', '233762 ... piston pin ’05-18 11.98 x 32.0', 'aftermarket-spec', False, 'A55')
    E('engine.ring', 'A55/A56', '38 x 1.5 (2 rings)', 'mm', 'TF-SMTUNE', 'p.16', 'Standard Piston Rings: Two, 38mm x 1.5C (Class C)', 'owner-measured', False, 'A55')
    E('engine.cylinder_stud', 'A55/A56', 'M7 (case) / M6 (head) x 115', 'mm', 'TSI-SM45', 'p.5 ref 18', 'CYLINDER STUD BOLT M7/M8X115', 'oem-manual', True, 'A56', 'catalogue prints M7/M8; TF-SMTUNE p.16 says M7 crankcase side, M6 head side')
    E('exhaust.flange_id', 'A55 45 km/h', 20, 'mm', 'TF-SMTUNE', 'p.23', 'The unrestricted versions have a straight, thicker bend (~20 mm inner diameter)', 'owner-measured', False, '45 km/h', None, 'medium')
    E('exhaust.flange_id', 'A55 25 km/h / 236213', 17, 'mm', 'TF-SMTUNE', 'p.23', 'S-bended, narrow 17mm flange', 'owner-measured', False, '25 km/h & Youngster/Flexer/Sport\'R 236213')
    E('exhaust.port_angle_vs_A35', 'A55', 25, 'deg', 'TF-SMTUNE', 'p.23', 'clear angle difference of approximately 25 degrees', 'owner-measured', False, 'A55 vs A35')
    E('intake.manifold_id', 'A55 45 km/h', 15, 'mm', 'TF-SMTUNE', 'p.1', 'Intake Manifold: 15mm', 'owner-measured', False, '45 km/h')
    E('intake.rubber_id', 'A55', '14 (45 km/h) / 9 (25 km/h)', 'mm', 'TF-SMTUNE', 'p.22', 'the standard part’s diameter is 14mm, while the restricted version has a passage of just 9mm', 'owner-measured', False, None)
    E('intake.carb_mounts', 'A55 PHVA', 'air side ID 32 / OD ~35; outlet ID 18 / OD ~22', 'mm', 'TF-SMTUNE', 'p.19', 'Air intake mount inside diameter: 32mm ... Mixture outlet mount inside diameter: 18mm', 'owner-measured', False, None)
    E('vehicle.top_speed', 'streetmate (US)', 'indicated 38 mph = true 36 mph (13,540 mi, stock A55)', None, 'MYR-VIN', 'Shaun’s 2005 Streetmate', 'The indicated speed is 38mph, true speed is 36mph', 'owner-measured', False, 'US 30-mph spec')
    E('vehicle.top_speed', 'all', '45 / 25 / 20 km/h EU classes (bromfiets / snorfiets / 20-XL pedal), 30 mph US', None, 'TSI-KAT16', 'p.18 + TSI-YXL models', 'Maksimalna hitrost 45 km/h ... 25 km/h; YOUNGST\'R 20 -XL PEDAL', 'oem-brochure', True, None)
    out = dict(bike=FAMILY, generated=TODAY,
               notes=['Every entry: key (canonical DATA-MODEL vocabulary where possible), member (lineup id; "all" = family-wide), variant (market/year/speed), value, unit, source{id,type,url,loc,quote}, tag, verified.',
                      'Text values are kept verbatim when a number would lose meaning (tyre sizes, brake specs).',
                      'Conflicts are kept side by side; see entries with variant "conflict" and notes.',
                      'Platform groups: (a) 1080 mm WB A34 frame 2.25-16 (Standard, Luxe, Quadro, Classic XL, Roadie, Taxxity, Sprint Sport); (b) 1115 mm WB A24 frame 2.50-16 (Flexer, Sport\'R/FunSport\'R); (c) 1155-1160 mm WB 12-inch mono-shock (Youngst\'R, Funtastic, Racing, Pack\'R 1155, US Arrow); (d) 1195 mm WB 17/16-inch twin-shock (Streetmate, Revival TS).'],
               entries=DIM,
               totals=dict(entries=len(DIM), byTag=dict(collections.Counter(d['tag'] for d in DIM)),
                           byMember=dict(collections.Counter(d['member'] for d in DIM)), verified=sum(1 for d in DIM if d['verified'])))
    W('dimensions.json', out)

SRC_CAT = {'streetmate45': 'TSI-SM45', 'racing45_en': 'TSI-RAC45', 'racing_si': 'TSI-RACSI', 'revival_ts45': 'TSI-REV', 'flexer25_si': 'TSI-FLX25',
           'flexer25xl': 'OBN-FLXXL', 'youngstr_xl': 'TSI-YXL', 'classic_xl': 'TSI-CXL', 'standard25xl': 'TSI-STD', 'quadro25ex': 'TSI-QDR'}

# ----------------------------------------------------------------------------------------------
# 3. SERVICE DATA
def S(item, value, unit, doc, page, quote, kind, verified, applies='A55 (Streetmate class)', standard=None, limit=None, note=None):
    d = dict(item=item, applies=applies, value=value, unit=unit, standard=standard if standard is not None else value, service_limit=limit,
             source=dict(doc=doc, url=SRC.get(doc, {}).get('url'), page=page, quote=quote), kind=kind, verified=verified)
    if note: d['note'] = note
    return d

def build_service():
    sec = collections.OrderedDict()
    sec['engine'] = [
     S('engine type', 'single-cylinder two-stroke, air-cooled, 49 cc, 2-speed automatic (centrifugal clutches)', None, 'OM-SM', 'p.24-25', 'single-cylinder, two-stroke air - cooled ... Transmission Automatic centrifugal clutch', 'oem', True),
     S('bore x stroke', '38 x 43', 'mm', 'OM-SM', 'p.24', 'Cylinder bore diameter 38 mm, Piston stroke 43 mm', 'oem', True, 'all members'),
     S('compression ratio 45 km/h / US', '10 (+-1):1', None, 'OM-SM', 'p.24', 'Compression ratio 10 (+ - 1) : 1', 'oem', True),
     S('compression ratio 25 km/h (A56-D, Revival TS/Racing/Funtastic)', '8.0:1', None, 'TSI-KAT16', 'p.18', '8,0 : 1 (25 km/h)', 'oem', True, 'Funtastic, Revival TS 25, Racing 25'),
     S('compression ratio 25 km/h (A5-type SHA models)', '6.0:1', None, 'TSI-KAT16', 'p.18', '6,0 : 1 (25 km/h)', 'oem', True, 'Flexer, Standard, Luxe, Quadro, Classic XL, Roadie, Sprint Sport'),
     S('power 45 km/h (EURO 4 homologation) / US', '2.3 kW at 5700 rpm', 'kW', 'OM-SM', 'p.24', '2.3 kW at 5700 min-1', 'oem', True),
     S('power 45 km/h (EURO 2, SHA models)', '1.7', 'kW', 'TSI-WEB17', 'en/moped/standard', 'Power EURO 2 1,7 kW (45km/h) | 1,0 kW (25km/h)', 'oem', True, 'SHA-carb models 2017'),
     S('power 25 km/h', '1.0', 'kW', 'TSI-WEB17', 'en/moped/*', '1,0 kW (25km/h)', 'oem', True, 'all 25 km/h'),
     S('power 25 km/h Streetmate', '1 kW at 2950-2970 rpm', 'kW', 'TF-SMTUNE', 'p.1', 'Engine Power: 1KW, 2950-2970 RPM. Compression Ratio: 8:1', 'community', False, 'Streetmate 25'),
     S('torque 45 / US', '4.7 Nm at 3800 rpm', 'Nm', 'OM-SM', 'p.24', '4.7 Nm at 3800 min-1', 'oem', True),
     S('power/torque A35-era Revival (US 30 mph)', '1.5 kW at 5000 rpm; 3.5 Nm at 2800 rpm', None, 'OM-REV', 'p.4', '1.5 kW at 5000 min-1 ... 3.5 Nm at 2800 min-1', 'oem', True, 'Revival (2002-04, A35)'),
     S('power/torque ST 2004 (US, A35)', '1.8 kW at 5200 rpm; 3.5 Nm at 3500 rpm', None, 'TUSA-04', 'techdata tomos-st', '1.8 kW at 5200 r.p.m. ... 3.5 Nm at 3500 r.p.m.', 'oem', True, 'ST 2004'),
     S('intake type A55', 'piston-port, closed piston (A35 used reed valve)', None, 'TF-SMTUNE', 'p.17-18', 'The standard piston shipped with the A55 engine is a closed piston without ports ... The first A3 engine was piston controlled, while the A35 engine was reed valve controlled.', 'community', False, note='MD-A55 also: "Piston port intake"'),
     S('piston-to-wall / ring gap (new A55)', '0.005 in ring gap', 'in', 'MYR-VIN', 'Shaun’s Streetmate', 'A new Tomos A55 cylinder with a new piston ring has a 0.005″ ring gap.', 'community', False),
     S('piston diameter A55', '37.95', 'mm', 'MYR-A55V', 'ref 26', 'piston A55 ’06-18 37.95 rectangular rings', 'aftermarket', False),
     S('cylinder base gasket', '0.4 (A56; 3 gaskets recommended on 2003-04 cylinders per TF-SMTUNE)', 'mm', 'TSI-SM45', 'p.5 ref 19', 'CYLINDER GASKET-0,4 mm', 'oem', True, note='TF-SMTUNE p.3/7: "Added three base gaskets to enhance port timing"'),
     S('head gasket', 'A56-0.25 (45) / A56-1.20 (25)', 'mm', 'TSI-RACSI', 'p.5 ref 22x', 'TESNILO GLAVE VALJA A56-0,25 ... A56-1,20', 'oem', True),
     S('squish clearance', '>= 0.6 (0.8 recommended)', 'mm', 'TF-SMTUNE', 'p.18', 'This margin should not be less than 0.6mm ... at least 0.8mm', 'community', False),
     S('port timing (degrees)', None, 'deg', 'TF-SMTUNE', 'p.7', 'no degree values published; only that 2003-04 cylinders may leave exhaust/transfer partially covered at BDC', 'gap', False, note='NOT FOUND in public sources - measure on a cylinder'),
    ]
    sec['fuel_carburettor'] = [
     S('carburettor 45 (A55)', "Dell'Orto PHVA 14 (233730)", None, 'TSI-SM45', 'p.13', "CARBURATOR DELL'ORTO PHVA 14", 'oem', True, 'Streetmate/Revival TS/Racing 45'),
     S('carburettor 25 (A55)', "Dell'Orto PHVA 10 (233750)", None, 'TSI-RACSI', 'UPLINJAČ', "UPLINJAČ DELL'ORTO PHVA 10", 'oem', True, 'Racing/Revival TS 25'),
     S('carburettor A5-type', "Dell'Orto SHA 14-12 (45, 236212) / SHA 14-9 (25, 236202)", None, 'TSI-CXL', 'carburettor page', 'CARBURETOR 236212 (B) / 236202 (C,E)', 'oem', True, 'Classic XL/Flexer/Standard/Quadro/Youngst\'R XL'),
     S('main jet PHVA14 45', 55, None, 'TSI-SM45', 'p.13 ref 4', 'MAIN JET 55', 'oem', True),
     S('main jet PHVA10 25', 53, None, 'TSI-RACSI', 'ref 4', 'GLAVNA ŠOBA 53', 'oem', True),
     S('idle (pilot) jet PHVA', 25, None, 'TSI-RACSI', 'ref 5', 'ŠOBA PROSTEGA TEKA 25', 'oem', True),
     S('starter (choke) jet PHVA', 40, None, 'TSI-RACSI', 'ref 6', 'ŠOBA HLADNEGA ZAGONA 40', 'oem', True),
     S('atomiser PHVA14', '209 GA', None, 'TSI-SM45', 'p.13 ref 3', 'JET 209 GA', 'oem', True),
     S('needle / clip PHVA14', 'A07 (catalogue); clip position 5 (45) / 4 (25)', None, 'TF-SMTUNE', 'p.1', 'Needle: Tapered, E-clip 5 position (Needle raised) ... Needle position: 4', 'community', False),
     S('main jet SHA 14-12 (45)', 51, None, 'TSI-CXL', 'carburettor ref 2', 'JET 51 (B)', 'oem', True, 'A5-type 45'),
     S('main jet SHA 14-9 (25)', 49, None, 'TSI-CXL', 'carburettor ref 2', 'JET 49 (C,E)', 'oem', True, 'A5-type 25'),
     S('US recall jetting 2002-05', 'main 52->56, pilot 29->25 (243221), starter 50->40 (243222); new head 233702', None, 'TF-SMTUNE', 'p.3', 'Main Jet from 52 to 56 - Pilot Jet from 29 to 25 (Part Nr. 243221) - Started Jet from 50 to 40', 'community', False, 'US A55 2002-05'),
     S('air mixture screw (recall setting)', '1 3/4 turns out (from 2 1/2)', 'turns', 'TF-SMTUNE', 'p.3', 're-set the air mixture screw from 2½ to 1¾', 'community', False),
     S('fuel', 'unleaded, 2-stroke oil injection (Dell\'Orto pump) or 1:50 premix on Mix models', None, 'TSI-WEB17', 'Oil Injection', 'STANDARD: Mix | STANDARD XL: Dell’Orto oil pump', 'oem', True, 'all'),
     S('premix ratio (Sprint US)', '50:1 (2.5 oz/gal)', None, 'MYR-BASICS', 'gasoline', 'Only Sprint model is pre-mixed with oil 50:1 or 2.5 ounces per gallon', 'aftermarket', False, 'Sprint US'),
     S('premix ratio (OM Revival)', '1:50 (2 %)', None, 'OM-REV', 'p.9', 'Regular + two-stroke engine oil, in the ratio 1:50 (2%)', 'oem', True, 'Revival'),
     S('oil pump', "Dell'Orto (PLA S24 per TF-SMTUNE)", None, 'TF-SMTUNE', 'p.29', 'Dell’Orto oil pump', 'community', False),
     S('fuel tank', '3.5 l incl. 0.5 l reserve (Flexer/Funtastic/Racing/Streetmate/Revival); 4.0 l incl. 0.5 l (1080-frame models)', 'l', 'TSI-KAT16', 'p.18', '3,5 l, od tega 0,5 l rezerva / 4,0 l, od tega 0,5 l rezerva', 'oem', True, 'all'),
     S('oil tank', '0.8 l (Flexer XL/EX, Racing, Funtastic, Streetmate, Revival TS, Pack\'R) / 1.0 l (Standard XL, Luxe EX, Quadro EX, Classic XL)', 'l', 'NL-KAT11', 'p.16', 'Inhoud van de olietank 0,8 l ... 1,0 l', 'oem', True, 'all'),
     S('fuel consumption', '1.8 l/100 km (45) / 2.5 l/100 km (25)', 'l/100km', 'TSI-KAT16', 'p.18', '1,8 l / 100km (45km/h) 2,5 l / 100km (25km/h)', 'oem', True, 'all'),
    ]
    sec['ignition_electrical'] = [
     S('ignition', 'ISKRA CDI, magneto 12 V 80 W (4 coils, Hall sensor)', None, 'OM-SM', 'p.25', 'Magneto 12V 80W ... Spark advance preset', 'oem', True, note='coil count/Hall sensor: TF-SMTUNE p.1/24'),
     S('ignition timing A55 45', '~1.5 mm BTDC (stator mark 1-2 mm below upper mark; restricted ~1.2 mm / lower mark)', 'mm BTDC', 'TF-SMTUNE', 'p.1, p.5', 'default pre-ignition timing should be approx. 1.5mm before TDC for the A55 engines', 'community', False),
     S('ignition timing Revival (A35-era OM)', 1.5, 'mm BTDC', 'OM-REV', 'p.5', 'Spark advance 1.5 mm prior to TDC', 'oem', True, 'Revival (A35)'),
     S('spark plug A56 45', 'NGK BR8ES (Bosch Super FE80R)', None, 'TSI-SM45', 'p.5 ref 23', 'SPARK PLUG BR8ES, B.SUPER FE80R', 'oem', True),
     S('spark plug A56 25', 'NGK BR6ES (Bosch Super FE70CR)', None, 'TSI-RACSI', 'ref 23', 'SVEČKA NGK BR6ES, B.SUPER FE70CR', 'oem', True),
     S('spark plug A5-type', 'Bosna F75 / Bosch W7AC / Champion L86', None, 'TSI-CXL', 'p.5 ref 23', 'SPARK PLUG (BOSNA- F75, BOSCH-W7AC,CHAMPION-L86)', 'oem', True, 'A5-type'),
     S('spark plug gap', 0.8, 'mm', 'OM-SM', 'p.25', 'Spark plug electrode clear. 0.8 mm', 'oem', True, note='MD-A55: ".85mm"; TF-SMTUNE: 0.8-1.0'),
     S('headlight bulb', '12 V 35/35 W BA20D (+ 12 V 4 W position)', None, 'OM-SM', 'p.25', '12V 35W/35W + 12V/4W position lamp', 'oem', True),
     S('tail/stop', '12 V 5 W + 12 V 10 W', None, 'OM-SM', 'p.25', '12V 5W + 12V/10W stop lamp', 'oem', True),
     S('battery / fuse', '12 V 4 Ah / 8 A', None, 'OM-SM', 'p.25', 'Battery 12V 4Ah, Fuse 8A', 'oem', True),
     S('starter motor', '12 V 170 W', None, 'OM-REV', 'p.4', 'Electric (FULL OPTIONAL) 12V 170W', 'oem', True, 'Revival / Racing (catalogue)'),
    ]
    sec['drive'] = [
     S('gearbox oil type', 'ATF A or ATF F', None, 'OM-SM', 'p.11 (manual p.14)', 'For the gearbox apply the automatic gearbox oil: ATF A or ATF F.', 'oem', True),
     S('gearbox oil quantity', 'approx. 10 fl oz (~300 ml)', 'fl oz', 'OM-SM', 'p.11 (manual p.14)', 'pour approx. 10 fluid ounces of oil through the refilling opening', 'oem', True, note='300 ml = derived conversion; check level at control plug'),
     S('engine sprocket', 'Z26 (209078); Z20 (236345) for 20 km/h', 'teeth', 'TSI-CXL', 'COUNTERSHAFT ref 17', 'FRONT SPROCKET Z=26 / Z=20', 'oem', True, 'all'),
     S('rear sprocket Streetmate 45', 31, 'teeth', 'MD-A55', 'Technical', 'Front Sprocket: 26T Rear Sprocket: 31T', 'aftermarket', False, 'Streetmate 45', note='MD also says "Replace the larger 27T rear sprocket" (US 30-mph spec?) - conflict'),
     S('rear sprocket Streetmate 25', 37, 'teeth', 'TF-SMTUNE', 'p.1', 'Rear Tooth Sprocket: 37', 'community', False, 'Streetmate 25'),
     S('rear sprocket Racing', 'Z26 (45) / Z31 (25), Gd25', 'teeth', 'TSI-RACSI', 'ZADNJE KOLO ref 17', "VERIŽNIK'Z26-Gd25 / VERIŽNIK'Z31-Gd25", 'oem', True, 'Racing'),
     S('rear sprocket Flexer 25-XL', 'Z33 (alt. Z22)', 'teeth', 'OBN-FLXXL', 'REAR WHEEL ref 21', 'REAR SPROCKET Z=33', 'oem', True, 'Flexer 25-XL'),
     S('drive chain', '415, 104 rollers (Streetmate; 106 alt.)', None, 'TSI-SM45', 'REAR WHEEL ref 32', 'CHAIN 104 ROLLERS', 'oem', True, 'Streetmate', note='415 pitch: MD-A55 "Chain Size 415 x 104 links"'),
     S('drive chain other', "Youngst'R 95 (45)/100 (25,20); Racing 98 (45)/101 (25); Classic XL 90 (45)/95 (25)/92 (20); Flexer XL 93", 'rollers', 'TSI-YXL', 'REAR WHEEL ref 40', 'CHAIN 95 / CHAIN 100', 'oem', True, 'see dimensions.json for per-catalogue rows'),
     S('starter (pedal) chain', '32 rollers ANSI #35 3/8 x 3/16, sprocket Z25', None, 'TSI-SM45', 'STARTER ref 5-6', 'CHAIN SPROCKET Z=25, CHAIN (32 ROLLERS)', 'oem', True, note='#35 width: MYR-A55V note 2'),
     S('chain slack', '10-15 mm up/down', 'mm', 'OM-SM', 'p.16', 'chain tension ... yields 10 - 15 mm (fig.)', 'oem', False, note='read from page image; Revival OM p.17 says "chain yields 10 mm up or down"'),
     S('primary / internal gear ratios', None, None, None, None, 'not published in any public source found', 'gap', False, 'all', note='GAP'),
    ]
    sec['chassis'] = [
     S('front fork travel', '2.8 in (71 mm)', 'in', 'OM-SM', 'p.25', 'Front forks travel 2.8 inches', 'oem', True, 'Streetmate'),
     S('rear shock travel', '1.6 in (41 mm)', 'in', 'OM-SM', 'p.25', 'Rear shock absorber travel 1.6 inches', 'oem', True, 'Streetmate'),
     S('fork travel Revival', '70 / 40', 'mm', 'OM-REV', 'p.5', 'Front shock absorber travel 70 mm, Rear 40 mm', 'oem', True, 'Revival'),
     S('tyre pressure Streetmate', '34 PSI front / 37 PSI rear', 'psi', 'OM-SM', 'p.25', 'Front tire inflation pressure 34 PSI, Rear 37 PSI', 'oem', True, 'Streetmate'),
     S('tyre pressure Revival', '41 / 41', 'psi', 'OM-REV', 'p.5', 'Front tire inflation pressure 41 PSI, Rear 41 PSI', 'oem', True, 'Revival'),
     S('brake lever free play', '10-15 mm', 'mm', 'OM-SM', 'p.16', 'free play 10-15 mm (fig.)', 'oem', False, note='read from page image (Revival OM p.17 shows 10-15 mm & 3 mm)'),
     S('brakes', 'disc 230 + drum 105 (Streetmate/Revival TS); disc 190 + drum 110 (12-inch); drums 105/105 (16-inch)', 'mm', 'TSI-KAT16', 'p.18', 'kolut (230 mm) / boben (105 mm) / kolut (190 mm) / boben (110 mm)', 'oem', True, 'all'),
     S('max total weight', '~170 kg without driver (frame)', 'kg', 'TF-SMTUNE', 'p.25', 'The maximum allowed weight is about ~170kg calculated without driver.', 'community', False),
    ]
    sec['maintenance'] = [
     S('service intervals US', '300 / 1000 / 2000 / 3000 mi (2/3/6/12 months) schedule table', None, 'OM-REV', 'p.19', 'MAINTENANCE SCHEDULE Interval (miles) 300 1000 2000 3000', 'oem', False, 'Revival US', note='Streetmate OM p.17: 250/1,100/2,200/4,500 mi - read from page image, verify'),
     S('greases', 'SAE 30 engine oil and LIS 2 grease for other components', None, 'OM-SM', 'p.11', 'application of SAE 30 grade engine oil and LIS 2 grease is recommended', 'oem', True),
     S('engine oil (injection)', 'two-stroke oil, check at each refuel; ~13 oz tank (US)', None, 'MYR-BASICS', 'oil tank', 'Oil tank is under the seat ... 13', 'aftermarket', False),
    ]
    sec['tuning'] = [
     S('cylinder kit Airsal 70cc A55 with head', 'USD 225.00', 'USD', 'MD-AIRSAL', 'product page', 'Tomos A55 70cc Airsal Cylinder Kit with Head $225.00 ... all Tomos mopeds that come with the A55 engine', 'aftermarket', True, 'A55'),
     S('cylinder kit Airsal 65cc 44 mm A55', 'listed by tomoshop.nl / maxiscoot (price not retrieved; site blocked automated fetch)', None, None, None, 'search snippet only', 'aftermarket', False, 'A55'),
     S('expansion chambers A55', "Biturbo A55 (25 mm), Tecno Bullet (26), Tecnigas Next R (28), RS cigar (28), Tecno STD Speedy (26), Imperial Blitz; Tecno Funtastic (flange 22 mm)", None, 'TF-SMTUNE', 'p.23', 'Tecno Funtastic Exhaust (Exhaust Flange diameter: 22mm ...)', 'aftermarket', False, 'A55', note='sizes from josdijkman/tomoshop search snippets; links in SOURCES.md'),
     S('derestriction (MD)', 'rear sprocket 22T (top speed) or 24T (all-round) instead of 27T; A55 speed kit (filter + jets); performance pipe', None, 'MD-A55', 'Tuning', 'Replace the larger 27T rear sprocket with a 22T or 24T', 'aftermarket', True, 'US A55'),
     S('carb upgrade', 'PHVA 12-17.5 fits same mounts; 12 mm+ recommended with a fast exhaust', None, 'TF-SMTUNE', 'p.10, p.19', 'If a fast exhaust is assembled on the vehicle, it is recommended to upgrade to a 12mm+ carburetor', 'community', False, 'A55'),
     S('25 -> 45 parts (factory differences)', 'PHVA10->PHVA14, MJ53->55, head gasket 1.20->0.25, BR6ES->BR8ES, rear sprocket Z31->Z26 (Racing), intake rubber 9->14 mm, exhaust S-bend 17 mm -> straight 20 mm', None, 'TSI-RACSI', 'col A vs B', 'see catalogue rows', 'oem', True, 'Racing / Streetmate', note='legal status varies by country; for modelling only'),
    ]
    out = dict(bike=FAMILY, generated=TODAY,
               sources=[dict(id=k, **SRC[k]) for k in ['OM-SM', 'OM-REV', 'TSI-SM45', 'TSI-RACSI', 'TSI-CXL', 'TSI-KAT16', 'NL-KAT11', 'TSI-WEB17', 'TUSA-04', 'TF-SMTUNE', 'MD-A55', 'MD-AIRSAL', 'MYR-A55V', 'MYR-BASICS', 'MYR-VIN', 'OBN-FLXXL', 'TSI-YXL']],
               note='No factory WORKSHOP manual for the A55/A52 was found online (only owner\'s manuals, parts catalogues and community tuning docs). kind: oem | community | aftermarket | gap.',
               sections=sec, totals=dict(rows=sum(len(v) for v in sec.values()), verified=sum(1 for v in sec.values() for r in v if r['verified'])))
    W('service-data.json', out)

# ----------------------------------------------------------------------------------------------
# 4. COLOURS
def build_colours():
    swatch = {'Tomos_Colors3': ('črna / black', '#242427', 'classic_02, flexer_xl, funtastic_00, luxe_01, quadro_02, sprint_00 = black bikes'),
              'Tomos_Colors5': ('modra / blue (dark)', '#003f90', 'flexer_ex_07, standard_00 = blue bikes'),
              'Tomos_Colors25': ('baby blue (light blue)', '#3f71c5', 'quadro_00 = light grey-blue bike; swatch rendered darker than paint'),
              'Tomos_Colors24': ('zelena / green (lime)', '#3ab916', 'racing_01 = lime green'),
              'Tomos_Colors14': ('oranžna / orange', '#e87e04', 'racing_00, funtastic_03 = orange'),
              'Tomos_Colors11': ('slonokoščena / ivory', '#e9e6df', 'flexer_ex_01 = ivory'),
              'Tomos_Colors18': ('srebrna / silver', '#e1e2e3', 'luxe_03 = silver/white'),
              'Tomos_Colors16': ('rdeča / red', None, 'standard_04 = red (swatch file not archived)'),
              'Tomos_Colors23': ('mint zelena / mint green', None, 'classic_03 = mint (swatch not archived)'),
              'Tomos_Colors22': ('white? (not in 2016 colour list)', None, 'sprint_04 = white (swatch not archived)'),
              'Tomos_Colors': ('unknown (swatch and photo not archived)', None, ''),
              'Tomos_Colors17': ('unknown (swatch and photo not archived)', None, '')}
    tabs = []
    for line in open(os.path.join(ROOT, '_work', 'si2017_colour_tabs.tsv'), encoding='utf-8'):
        m, sw, im = line.rstrip('\n').split('\t')
        for s, u in zip(sw.split(','), im.split(',')):
            b = os.path.basename(u); loc = os.path.join('references', 'tomos_si_2017', b.rsplit('.', 1)[0] + '.jpg')
            tabs.append(dict(slug=m, member=WEB17[m], swatch=s, colourName=swatch[s][0], swatchHex=swatch[s][1], photo=u,
                             localPhoto=loc if os.path.exists(os.path.join(ROOT, loc)) else None))
    entries = []
    def C(member, years, market, name, src, loc, quote, tag='oem-brochure', verified=True, hex_=None, note=None, photo=None):
        entries.append(dict(member=member, years=years, market=market, colourName=name, approxHex=hex_, hexSource=('estimated' if hex_ else None),
                            source=dict(id=src, url=SRC.get(src, {}).get('url'), loc=loc, quote=quote), tag=tag, verified=verified, note=note, referencePhoto=photo))
    # NL web pages (descriptions)
    NLC = [('flexer', '2005', 'magic silver metallic; zwart', 'flexer 20051013'), ('flexer', '2008-2011', 'zwart (Flexer XL)', 'flexerxl 20080713/20111231'),
           ('flexer', '2010-2011', 'zwart (Flexer EX)', 'flexerex'), ('standard', '2005', 'zwart; ultrablauw; magic silver metallic; knalrood (25 km/h)', 'standard 20051013'),
           ('standard', '2012', 'zwart; magic silver metallic; magic blue metallic (25 km/h)', 'standard 20120104'), ('standard', '2010-2012', 'zwart; magic blue metallic (25) - Standard XL', 'standardxl'),
           ('luxe', '2005', 'magic red metallic; magic blue metallic (25-Luxe)', '25luxe 20051013'),
           ('luxe', '2006-2009', 'magic blue metallic (white parts incl. basket); copper metallic (black parts incl. basket) - Luxe e-start', '25luxeestart'),
           ('luxe', '2010-2012', 'zwart; polar blue; copper metallic', 'luxeestart'), ('quadro', '2005', 'blue metallic; magic silver metallic (euro-2)', 'quadroestart 20051013'),
           ('quadro', '2012', 'zwart; polar blue; graphito', 'quadroestart 20120104'), ('quadro', '2010-2011', 'zwart; graphito (Quadro EX)', 'quadroex'),
           ('classic_xl', '2005-2006', 'blue metallic / chroom (Classic, euro-2, pre-XL)', 'classic'), ('classic_xl', '2011-2012', 'zwart; lichtblauw', 'classicxl'),
           ('pack_r', '2005', 'knalrood; silver-black', 'packrestart 20051013'), ('pack_r', '2009-2012', 'graphito; magic blue metallic', 'packrestart/packrex'),
           ('sport_r', '2007', "knalrood (Sport'R 25)", 'sportr 20071026'), ('sport_r', '2007-2009', "zwart (FunSport'R e-start 25)", 'funsportrestart'),
           ('youngst_r', '2005', 'magic silver metallic/copper metallic combination; zwart', 'youngstr 20051013'), ('youngst_r', '2012', 'zwart; magic blue metallic (25 km/h)', 'youngstr 20120126'),
           ('youngst_r', '2009', "magic white pearl effect with black components (Youngst'R EX 25)", '25youngstrex'), ('funtastic', '2006-2010', 'orange; zwart', 'funtastic'),
           ('revival_ts', '2005', 'magic red metallic (Revival TS); blue metallic (Revival)', 'revivalts/revival 20051013'), ('revival_ts', '2012', 'magic red metallic; blue metallic', 'revivalts 20120104'),
           ('streetmate', '2005-2012', 'magic silver metallic', 'streetmate'), ('xl45_taxxity', '2005-2008', 'zwart; magic blue metallic', 'taxxity')]
    for mem, yrs, name, loc in NLC:
        C(mem, yrs, 'NL', name, 'TNL-WEB', 'tomos.nl /pages/model/' + loc, name)
    NLK = [('flexer', 'Zwart (Flexer XL, Flexer EX 25)'), ('standard', 'Zwart; Magic silver; Magic blue (Standard); Zwart; Magic blue (Standard XL)'),
           ('luxe', 'Zwart; Copper; Polar blue (Luxe 25, Luxe EX 25)'), ('quadro', 'Zwart; Graphito; Polar blue (Quadro); Zwart; Graphito (Quadro EX)'),
           ('pack_r', "Graphito; Magic blue (Pack'R EX 25)"), ('classic_xl', 'Zwart; Baby blue'), ('revival_ts', 'Blue metallic')]
    for mem, name in NLK:
        C(mem, '2011-2012', 'NL', name, 'NL-KAT11', 'model pages p.4-14 + KLEURENOVERZICHT p.17', name, photo='references/katalog_nl_2011/')
    C('all', '2016', 'SI', 'range colours: modra, rdeča, slonokoščena, zelena, oranžna, mint zelena, baby blue, črna, srebrna', 'TSI-KAT16', 'p.19 "BARVE"', 'Modra RDEČA SLONOKOŠČENA ZELENA ORANŽNA MINT ZELENA BABY BLUE ČRNA SREBRNA', note='per-model colour dots on each model page (references/katalog2016/)', photo='references/katalog2016/')
    US = [('streetmate', '2004', 'Magic Metallic Silver', 'TUSA-04', 'colors&model=streetmate'), ('revival_ts', '2004', 'Diamond Metallic Black', 'TUSA-04', 'colors&model=revival-ts'),
          ('arrow', '2004-05', 'Silver / Black; Silver / Red', 'TUSA-04', 'colors&model=arrow'), ('st_lx_a55', '2004 (A35)', 'ST: Classic Black, Laser Red, Ultra Blue', 'TUSA-04', 'colors&model=tomos-st'),
          ('arrow', '2007', 'Arrow R: Orange, Red, Black', 'TUSA-07', 'pages/model/arrowr'), ('st_lx_a55', '2007', 'LX: Black, Silver, Red; ST: Red, Black, Blue', 'TUSA-07', 'pages/model/lx, st'),
          ('revival_ts', '2007', 'Midnight blue, Black', 'TUSA-07', 'pages/model/revivalts'), ('sprint_a55', '2007', 'Black', 'TUSA-07', 'pages/model/sprint'),
          ('streetmate', '2007', 'Streetmate: Silver, Copper, Black; Streetmate R: Black, Red, Blue', 'TUSA-07', 'pages/model/streetmate, streetmater')]
    for mem, yrs, name, src, loc in US:
        C(mem, yrs, 'US', name, src, loc, name)
    MY = [('arrow', '2005', 'silver/black; silver/red (VIN 78)'), ('arrow', '2006-08', 'Arrow-R: matte black 2006-07, gloss black 2008; orange 06-08; 99 yellow 06-07; red 2008 (VIN 76/77)'),
          ('streetmate', '2005-11', 'silver (VIN 79/80); copper 2007-08; black 2007 matte / 2008 gloss'),
          ('streetmate', '2008-13', 'Streetmate-R: black, sky blue (silver wheels); red (black wheels); silver (black wheels) 2011-13 (VIN 93/94)'),
          ('revival_ts', '2004-11', 'midnight blue sparkle 04-11; burgundy red 04-05; dark gray sparkle 06-08 (VIN 81/82)'),
          ('sprint_a55', '2007-13', 'black (silver wheels); silver (silver/black wheels) 2008-13 (VIN 87/88)'),
          ('st_lx_a55', '2007-12', 'ST: black (silver/black wheels); red, ultra blue (VIN 89/90)'),
          ('st_lx_a55', '2007-13', 'LX: black (silver wheels); red, silver, ultra blue (VIN 91/92)'),
          ('sprint_a55', '2017-18', 'Sprint: black (black aluminium wheels); Sprint Classic: ivory (chrome spoke wheels) (VIN B1)'),
          ('racing', '2017-18', 'Racing TT (US): light green (VIN B1)')]
    for mem, yrs, name in MY:
        C(mem, yrs, 'US', name, 'MYR-VIN', 'A55 colour table', name, 'aftermarket-spec', False)
    for t in tabs:
        C(t['member'], '2017-2018', 'SI/EU', t['colourName'], 'TSI-WEB17', f"en/moped/{t['slug']} CHOOSE YOUR COLOR tab {t['swatch']}", t['photo'],
          'oem-brochure', t['colourName'].split()[0] not in ('unknown', 'white?'), t['swatchHex'],
          'colour name inferred from swatch file + matching studio photo (tab order); hex sampled from 50x50 web swatch (approx.)', t['localPhoto'])
    C('streetmate', '2003-2013', 'all', 'Tomos colour number 070 = Streetmate Silver (metallic); dull grey variant exists', 'TF-SMTUNE', 'p.25', 'Tomos Streetmate Silver: 070', 'owner-measured', False)
    C('revival_ts', '2004-2013', 'all', 'Tomos colour number 064 = Revival TS Red', 'TF-SMTUNE', 'p.25', 'Tomos Revival TS Red: 064', 'owner-measured', False)
    codes = [dict(code=k, rawCodes=[k], maker='Tomos', name=v['meaning'], nameSource='catalogue colour table (all 2010-12 catalogues)', finish=v['finish'],
                  ralSimilar=v['ral'], approxHex={'9006': '#a5a5a5', '9017': '#1e1e1e', '9003': '#f4f4f4'}.get(v['ral']), hexSource='estimated (RAL nominal)' if v['ral'] else None,
                  material={'chrome': dict(baseColor='#d8d8d8', metalness=1.0, roughness=0.08), 'zinc': dict(baseColor='#b8bcc0', metalness=1.0, roughness=0.35),
                            'matte': dict(baseColor='#1e1e1e', metalness=0, roughness=0.75), 'gloss': dict(baseColor='#1e1e1e', metalness=0, roughness=0.25, clearcoat=1.0),
                            'metallic': dict(baseColor='#a5a5a5', metalness=0.6, roughness=0.35, clearcoat=1.0)}.get(v['finish']))
             for k, v in COLOUR_CODES.items()]
    # per-part allocation from catalogues: which parts are LAK (body colour), S91 (black), C51 (chrome)
    parts = json.load(open(os.path.join(ROOT, 'parts.json'), encoding='utf-8'))
    alloc = collections.defaultdict(list)
    for c in parts['catalogues']:
        for a in c['assemblies']:
            for p in a['parts']:
                if p['colourCode'] or p['flag'] in ('L', 'C', 'G'):
                    alloc[c['id']].append(dict(partNo=p['partNo'], name=p.get('nameEn') or p['name'], colourCode=p['colourCode'], flag=p['flag']))
    out = dict(bike=FAMILY, generated=TODAY,
               colourCodeSystem='Tomos 2010-12 catalogues append a 3-character finish code to painted/plated parts (e.g. 242349LAK frame painted, 237153S91 stand black, 242170C51 carrier chromed). LAK = body colour, ordered by naming the vehicle colour - so the catalogues do NOT encode the actual paint colour. Paint names come from brochures/web pages; the only Tomos colour numbers found are 070 (Streetmate silver) and 064 (Revival TS red) in a community document. No OEM RGB/RAL for body colours was found.',
               sources=[dict(id=k, **SRC[k]) for k in ['TSI-CXL', 'TSI-KAT16', 'NL-KAT11', 'TNL-WEB', 'TSI-WEB17', 'TUSA-04', 'TUSA-07', 'MYR-VIN', 'TF-SMTUNE']],
               colourCodes=codes, colourCharts=dict(si2017_swatches={k: dict(name=v[0], swatchHex=v[1], evidence=v[2]) for k, v in swatch.items()}, si2017_tabs=tabs),
               modelYearColours=entries, perPartAllocation=dict(alloc),
               notes=['approxHex values are estimates (web swatch / RAL nominal); tag estimated.', 'Reference photos: references/tomos_si_2017/*.jpg (1000x869, studio 3/4 front-right views, colour-accurate web renders), references/tomos_nl/*.jpg, references/katalog_nl_2011/, references/katalog2016/, references/usa_brochure_2004/.'],
               totals=dict(modelYearColourEntries=len(entries), distinctNames=len({e['colourName'] for e in entries}), colourCodes=len(codes), si2017Tabs=len(tabs)))
    W('colours.json', out)

if __name__ == '__main__':
    build_parts()
    build_dimensions()
    build_service()
    build_colours()
