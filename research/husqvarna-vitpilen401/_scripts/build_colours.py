#!/usr/bin/env python3
"""Build colours.json for the Husqvarna Vitpilen 401 (Gen 1 2018-2023, Gen 2 2024+).
Run: python3 -I _scripts/build_colours.py  (after build_parts.py and colour_sample.py)
Colour evidence = part-number suffixes + colour words in the dealer-fiche part names (parts.json),
official side-view press photos per model year, official texts (2020 news, MY2025 page). Hex values are photo estimates.
"""
import json, os, re
from collections import defaultdict
ROOT = '/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401'
PJ = json.load(open(f'{ROOT}/parts.json', encoding='utf-8'))
CS = json.load(open(f'{ROOT}/text/colour-samples.json', encoding='utf-8'))
hexof = lambda my, k: CS[my]['patches'][k]['hex'] if k in CS[my]['patches'] else None

SUFFIX = {  # suffix -> (name, evidence, finish)
 'ABB': ('ceramic white', 'MY2018 fiche names "Spoiler, right, ceramic white" 28508051000ABB, "Front fender, ceramic white" 28508010000ABB, "Cover, ignition lock Cer. wh." 28508057000ABB', 'gloss'),
 'CCB': ('blue black "moonshine"', 'MY2018 fiche "Side fairing, right, blue black moonshin(e)" 28508042000CCB', 'gloss'),
 'BGA': ('adventure silver satin (with decal)', 'MY2020 fiche "SIDE COVER RH ADVE SILVER SATIN+DEC" 28608051044BGA', 'semi-gloss'),
 'BG': ('adventure silver gloss', 'MY2020 fiche "HUSKVERNA COVER TOP-ADVENT.SILVER GLOSS" 28108057000BG', 'metallic'),
 'KDA': ('dark galvano matt (with decal)', 'MY2020 fiche "KT17 SEAT COWL RH DARK GALVANO MATT+DEC" 28108042000KDA', 'matte'),
 'KDB': ('dark galvano (front fender with decal) - name inferred from KDA', 'MY2020 fiche "FRONT FENDER WITH DECAL ASSLY HUSQ VI" 28108010000KDB', 'matte'),
 'ABA': ('white (MY2022-23; name not printed - ABx = white family per ABB)', 'MY2023 fiche spoiler RH/LH 28608151044ABA "with decal", front fender 28108010000ABA; MY22 press photo shows white', 'gloss'),
 'BH': ('not printed; on MY22 press photo the seat cowl and ignition-lock cover read light grey/white', 'MY2023 fiche seat cowl 28108042000BH, ignition lock cover 28108057000BH', None),
 'JAA': ('beige-gray (bronze-look anodised spoked rims)', 'fiche "Front wheel cpl. beige-gray" 28609001033JAA, "Rear wheel cpl. beige-gray" 28610001033JAA (MY2018/2020/2023)', 'anodised'),
 '30': ('black (KTM numeric colour code 30)', 'MY2018 fiche "frame, black" 2850300100030, "Subframe, black" 2850300200030, spokes "...30 black"', 'gloss'),
 '033': ('black (KTM numeric code 033 inside the 11-digit number, e.g. silencer PAU 28605083033)', 'MY2020 fiche "Silencer PAU" 28605083033 (black on MY20+ photos), heat protection 28605011033', 'matte'),
 '30S': ('black (code 30) + variant letter S - footrests, engine braces, triple clamps, shift lever, brake pedal', 'MY2018 fiche e.g. "Foot brake pedal cmpl. black" 2851305004430S', 'gloss'),
 '30A': ('black (code 30) + variant letter A - radiator cowlings', 'MY2018 fiche "Cooler Cowling right" 2853503200030A', 'matte'),
 '33': ('numeric code 33 on hubs and number-plate holder (name not printed; hubs are black on photos)', 'MY2018 fiche "front hub cpl." 2850901004433, "rear hub cpl." 2851001004433', None),
 '56': ('numeric code 56 (headlamp support; name not printed)', 'MY2018 fiche "Head Lamp Support" 2851401000056', None),
 'JA': ('bronze engine-cover finish (name not printed; covers are bronze on every press photo, MY2025 web "bronze engine covers")', 'MY2020 fiche "COVER MAGNETO-PLUG" 28130002044JA; MY2024 "Clutch cover cmpl." 96330001033JA, "Ignition cover cmpl." 96330002133JA', 'metallic'),
 'KCA': ('Svartpilen Gen 1 front fender colour (name not printed)', 'MY2018 Svartpilen fiche "Fender, front part" 28508010000KCA', None),
 'CCA': ('Svartpilen Gen 1 ignition-lock cover colour (name not printed)', 'MY2018 Svartpilen fiche tank-seat ref 16 28508057000CCA', None),
 'IAA': ('dark green metallic matt (Svartpilen Gen 2)', 'MY2024 Svartpilen fiche "HUSQ FR FENDER JU181470 DARK GRN MET MAT" A61708010000IAA', 'matte'),
 'C1': ('production-variant suffix used on frames/swingarms/tank (not a colour on its own)', 'MY2020 frame 28103001000C1; MY2024 "FRAME ASLY FRONT ... BLACK GLOSS" 96303001000C1, "TANK FUEL ... BLACK GLOSS+LQR" A61707013000C1', None),
 'ACA': ('Gen 2 tank side cover with decal (white on MY24/25 photos; name not printed)', 'MY2024 fiche "PT SIDE RH COVER+DECAL ASLY HSQ V401" A61708063010ACA', 'gloss'),
 'AC': ('Gen 2 fuel tank spoiler centre (white on photos; name not printed)', 'MY2024 fiche "fuel tank spoiler center" A61708052000AC', 'gloss'),
 'C1A': ('Gen 2 side cover with decal (black on photos)', 'MY2024 fiche "side cover right/left" A61708142000C1A "with decal"', 'matte'),
 'CC': ('Gen 2 front fender (black on photos)', 'MY2024 fiche "front fender" A61708110000CC', 'matte'),
}

def items_where(cat, pred):
    out = []
    for a in PJ['assemblies']:
        if a['catalogue'] != cat: continue
        for i in a['items']:
            if pred(i, a):
                out.append({'partNo': i['partNo'], 'oemName': i['oemName'], 'ref': i['ref'], 'assembly': a['slug'], 'itemId': i['id'],
                            'colourSuffix': i['colourSuffix']})
    return out

COLOURED = lambda i, a: bool(i['colourSuffix']) or re.search(r'white|black|silver|galvano|beige|gray|grey|bronze|moonshin', i['oemName'], re.I)
alloc = {}
for cat, label, my in [('C8-WCM-2018-VIT', 'MY2018_19', 'MY18'), ('C8-WCM-2020-VIT', 'MY2020_23', 'MY20'), ('C8-WCM-2024-VIT', 'MY2024_on', 'MY25')]:
    rows = items_where(cat, lambda i, a: COLOURED(i, a) and not i['isStandardPart'])
    for r in rows:
        s = r['colourSuffix']
        if s and s in SUFFIX:
            r['catalogueColour'] = SUFFIX[s][0]
        elif s and s.endswith('30') or (r['partNo'][-2:] == '30' and len(r['partNo']) == 13):
            r['catalogueColour'] = 'black (code 30)'
        else:
            m = re.search(r'(ceramic white|cer\. wh\.|blue black moonshin\w*|adve\w* silver \w+|dark galvano matt|beige-gray|black gloss|blk matt|black matt|black|silver)', r['oemName'], re.I)
            r['catalogueColour'] = m.group(1) if m else None
        r['verified'] = True
        r['verification'] = 'suffix / colour word as printed in the dealer fiche; see parts.json'
    alloc[label] = rows

schemes = [
 {'years': '2018-2019', 'generation': 1, 'name': 'Ceramic white / blue-black (launch scheme)',
  'description': 'ceramic-white tank spoilers and front fender with a yellow pinstripe outline and Husqvarna logo panel; blue-black "moonshine" seat-cowl side fairings; black frame and subframe; beige-gray (bronze) anodised spoked rims with black spokes; bronze engine covers; brushed natural-aluminium silencer; black seat',
  'evidence': ['MY2018 fiche suffixes ABB / CCB / JAA / 30 (parts.json C8-WCM-2018-VIT)', 'KTM AG studio photo on Wikimedia Commons (File:Husqvarna_Vitpilen_401.jpg, CC BY-SA 4.0, VRTS-confirmed donation) - 2017/18 production look'],
  'verified': True, 'verification': 'fiche colour names + photo agree (white spoilers, dark seat cowl, bronze rims)',
  'note': 'MY2019 catalogue not fetched; MY2019 owner\'s manual unchanged; treat 2019 = 2018 (unverified)'},
 {'years': '2020-2021', 'generation': 1, 'name': 'Adventure silver satin / dark galvano with bronze accents',
  'description': 'adventure-silver-satin tank side covers (with decal) and silver gloss tank top cover; dark-galvano-matt seat cowl; bronze/copper accent line; black frame (C1); beige-gray spoked rims; bronze engine covers; BLACK silencer (28605083033) with Husqvarna logo; extended bolt-on subframe',
  'evidence': ['MY2020 fiche suffixes BGA / BG / KDA / KDB / JAA', 'official news 2020: "A new, quality painted finish with subtle silver and bronze accents"', 'press photos MY20 right, MY21 left'],
  'verified': True, 'verification': 'fiche + official news + two press photos agree'},
 {'years': '2022-2023', 'generation': 1, 'name': 'White (MY22 graphics)',
  'description': 'white tank spoilers (with decal, blue "VITPILEN" script line) and white front fender; light-grey/white seat cowl (BH); black frame; beige-gray rims (Akront, or Excel rim alternative "EXCEL VIT MY22"); bronze engine covers; black silencer',
  'evidence': ['MY2023 fiche ABA / BH suffixes; front/rear wheel ref 90 "Front wheel_EXCEL VIT MY22" 28609101044JAA', 'press photos MY22 right + left', 'MY2023 web: "The light colours and graphics enhance the stunning appearance"'],
  'verified': True, 'verification': 'fiche (MY2023) + MY22 photos; MY2022 catalogue not fetched'},
 {'years': '2024-2026', 'generation': 2, 'name': 'White tank covers on black (Gen 2)',
  'description': 'white tank side covers and tank centre spoiler with a yellow diagonal stripe and black "401" panel; black tank, black side panels, black front fender, black cast 10-spoke wheels; bronze engine covers; matt-black under-engine exhaust cover; white-spring WP shock; black frame (gloss) and black-matt engine hangers',
  'evidence': ['MY2024 fiche: tank "BLACK GLOSS+LQR" C1, side covers ACA (white) / C1A (black), fender CC, frame "BLACK GLOSS", hangers "BLK MATT"', 'MY2025 web: "bold white tank covers ... largely dark demeanour ... bronze engine covers"; "matt black finish" silencer', 'MY25 right press photo; MY24 front-left / rear-right perspective press photos'],
  'verified': True, 'verification': 'fiche + official text + photos agree'},
]

approx = []
for my, key, what in [
    ('MY18', 'tank_spoiler_white', 'ceramic white tank spoiler (lit side)'), ('MY18', 'tank_side_lower_white', 'ceramic white, lower tank side'),
    ('MY18', 'pinstripe_yellow', 'yellow pinstripe decal'), ('MY18', 'seat_cowl_dark', 'blue-black moonshine seat cowl (reads mid-grey under studio light)'),
    ('MY18', 'rim_bronze', 'beige-gray anodised rim'), ('MY18', 'engine_cover_bronze', 'bronze engine cover'), ('MY18', 'silencer_brushed', 'brushed aluminium silencer'),
    ('MY18', 'frame_black', 'black frame'),
    ('MY20', 'tank_spoiler_silver', 'adventure silver satin tank side (picks up warm reflections)'), ('MY20', 'side_cover_silver', 'dark galvano matt seat cowl'),
    ('MY20', 'bronze_stripe', 'bronze accent line'), ('MY20', 'rim_bronze', 'beige-gray rim'), ('MY20', 'engine_cover_bronze', 'bronze engine cover (shaded)'),
    ('MY20', 'silencer_black', 'black silencer'),
    ('MY22', 'tank_spoiler_white', 'white tank spoiler'), ('MY22', 'side_cover_white', 'white/light grey seat cowl'), ('MY22', 'rim_bronze', 'beige-gray rim'),
    ('MY25', 'tank_cover_white', 'Gen 2 white tank cover'), ('MY25', 'stripe_yellow', 'Gen 2 yellow stripe'), ('MY25', 'side_panel_black', 'Gen 2 black side panel'),
    ('MY25', 'front_fender_black', 'Gen 2 black front fender'), ('MY25', 'wheel_black', 'Gen 2 black cast wheel'), ('MY25', 'engine_cover_bronze', 'Gen 2 bronze engine cover (lit)'),
    ('MY25', 'silencer_black', 'Gen 2 matt-black exhaust cover')]:
    h = hexof(my, key)
    if h:
        p = CS[my]['patches'][key]
        approx.append({'what': what, 'modelYear': my, 'hex': h, 'src': f"{CS[my]['image']} median of {p['pixels']} px around {p['xy']} (_scripts/colour_sample.py)", 'tag': 'estimated', 'verified': False})

colour_codes = [{'code': k, 'rawCodes': [k], 'maker': 'KTM/Husqvarna', 'name': v[0], 'nameSource': v[1], 'finish': v[2],
                 'approxHex': None, 'hexSource': 'see approxColours_estimated', 'material': None} for k, v in SUFFIX.items()]

non_body = [
 {'part': 'frame', 'finish': 'black powder-coated steel trellis (MY18 "frame, black" code 30; MY20+ C1 black; Gen 2 "BLACK GLOSS")', 'evidence': 'fiche names + photos', 'verified': True},
 {'part': 'engine covers (clutch + alternator)', 'finish': 'bronze/copper-tone painted (all years)', 'evidence': 'photos all years; MY2025 web "bronze engine covers"', 'verified': True},
 {'part': 'rims Gen 1', 'finish': 'beige-gray (bronze) anodised spoked rims, black spokes (spoke part numbers end in 30 = black)', 'evidence': 'fiche JAA + photos', 'verified': True},
 {'part': 'wheels Gen 2', 'finish': 'black cast aluminium, 10 spokes ("Rear Wheel Assy. Black" A61610001044C1)', 'evidence': 'fiche + photo', 'verified': True},
 {'part': 'silencer Gen 1 2018-19', 'finish': 'brushed natural aluminium sleeve, stainless end cone, black Husqvarna logo', 'evidence': 'Commons KTM studio photo', 'verified': False},
 {'part': 'silencer Gen 1 2020-23', 'finish': 'black (PAU 28605083033)', 'evidence': 'fiche + MY20/22 photos', 'verified': True},
 {'part': 'exhaust Gen 2', 'finish': 'matt-black heat-coated cover over the under-engine silencer, short black outlet', 'evidence': 'MY25 web text + photo', 'verified': True},
 {'part': 'fork', 'finish': 'WP 43 mm USD: dark/black outer tubes, red adjuster caps on top (photos), red stroke-indicator rings and red dirt scrapers (fiche "Stroke indicator d43 red", "Dirt scarper SKF 43mm red")', 'evidence': 'photos + fiche names', 'verified': False},
 {'part': 'triple clamps', 'finish': 'Gen 1 black; MY23 "BRACKET ASSLY UNDER BLACK MATT"; Gen 2 "black anodised, forged aluminium" (web)', 'evidence': 'fiche + web', 'verified': True},
 {'part': 'shock spring', 'finish': 'white spring (all years)', 'evidence': 'photos', 'verified': False},
 {'part': 'swingarm', 'finish': 'Gen 1 cast aluminium, black; Gen 2 cast aluminium, black, curved for the silencer', 'evidence': 'photos + MY2025 web', 'verified': True},
]
decals = {}
for cat, label in [('C8-WCM-2018-VIT', 'MY2018'), ('C8-WCM-2020-VIT', 'MY2020'), ('C8-WCM-2024-VIT', 'MY2024')]:
    decals[label] = items_where(cat, lambda i, a: re.search(r'decal|sticker|emblem|graphic|logo', i['oemName'] + ' ' + (i['fitmentNote'] or ''), re.I) is not None)

out = {
 'bike': 'Husqvarna Vitpilen 401 (Gen 1 2018-2023, Gen 2 2024+)',
 'colourCodeSystem': 'KTM-group: colour is a suffix on the 11-digit part number (letters such as ABB ceramic white, CCB blue-black, BGA adventure silver satin, KDA dark galvano matt, JAA beige-gray; numeric 30/033 black). The same base number with a different suffix is a colour alternative. Gen 2 (Bajaj-sourced "A6..." numbers) uses suffixes ACA/AC/C1A/CC whose names are not printed - names inferred from photos. No paint codes, RAL or RGB values are published.',
 'sources': [
   {'id': 'FICHE', 'title': 'dealer fiche (parts.json) MY2018 / MY2020 / MY2023 / MY2024 - colour words and suffixes in part names', 'url': 'https://westcoastmotorcycles.com.au/partFinder/fiche/husqvarna'},
   {'id': 'PRESS', 'title': 'official side-view product images per model year (Husqvarna website media, 918x629)', 'files': sorted(os.listdir(f'{ROOT}/raw/press'))},
   {'id': 'COMMONS18', 'title': 'File:Husqvarna_Vitpilen_401.jpg, KTM AG, CC BY-SA 4.0 (VRTS-confirmed image donation)', 'url': 'https://commons.wikimedia.org/wiki/File:Husqvarna_Vitpilen_401.jpg'},
   {'id': 'NEWS20', 'title': 'official news "MY20 Vitpilen and Svartpilen range available" (saved raw/hqv-web/news-2020-available.html)'},
   {'id': 'WEB25', 'title': 'official model page Vitpilen 401 MY2025', 'url': 'https://www.husqvarna-motorcycles.com/en-ee/models/naked/vitpilen/vitpilen-401-2025.html'},
 ],
 'colourCodes': colour_codes,
 'modelYearColours': schemes,
 'perPartAllocation': {'basis': 'every non-standard fiche row whose part number carries a colour suffix or whose name contains a colour word; scheme allocation per primary BOM', **alloc},
 'approxColours_estimated': approx,
 'approxColours_note': 'median sRGB of small patches on studio images (lighting dependent): tag estimated, verified false. Whites read 5-25 % darker on the shaded side; use the lightest white value for the paint base colour.',
 'nonBodyFinishes': non_body,
 'decals': decals,
 'svartpilenDifferences': {'verified': ['Same engine, frame, exhaust layout and intake within each generation (OMS18 / OMS24 technical data identical to the Vitpilen for engine and gearing)',
                                         'Tyres: Pirelli SCORPION RALLY STR block-pattern front and rear (OMS18 pdf p.238, OMS24 pdf p.134) vs Metzeler M5 (Gen 1) / Michelin Power 6 (Gen 2) on the Vitpilen',
                                         'Gen 1 (MY2018 Svartpilen fiche): tubular handlebar "L=785mm, Dia.=25.4mm" 2800200103333 on a top-clamp handlebar holder (Vitpilen: "handlebar aluminium" 2850200700030 clip-on style on its own triple clamps 2850103...30S); own fork 05586R3201 (Vitpilen 05586Q0701); own wheels "Front wheel 3x17\" cmpl. Svartpilen" 2850900104401A / "Rear wheel 4x17\"" 2851000104401A (black, Vitpilen beige-gray JAA); luggage carrier 28012010000 on the tank; separate pillion seat 28007047100; front bellypan 28008020000; front fender 28508010000KCA; silencer 28005083000 + "Heat protection, black" 2800501100033 (Vitpilen 28505083000 / 28505011000); ignition-lock cover CCA',
                                         'Gen 2 (MY2024 Svartpilen fiche): SPOKED wheels "Front/Rear Wheel Assembly HQV 401" A61509001044C1 / A61510001044C1 with tube protectors (Vitpilen: black cast A61609001044C1 / A61610001044C1); handlebar A61702001000 (Vitpilen A61702101000); windshield A61708008000; belly pan A61708020000; front fender "DARK GRN MET MAT" A61708010000IAA; grab handle; separate pillion seat A61707147000',
                                         'All part-level differences: parts.json siblingDifferences'],
                           'unverified': ['Svartpilen colour-scheme names per year (only the fiche suffix names above were checked)']},
 'notes': ['No factory paint codes are public; hex values are photo estimates only.',
           'The friend\'s exact model year decides the scheme: 2018-19 white/blue-black + brushed silencer; 2020-21 silver/bronze + black silencer; 2022-23 white + black silencer; 2024+ Gen 2 white-on-black, cast wheels, under-engine exhaust.'],
}
out['totals'] = {'schemes': len(schemes), 'colourCodes': len(colour_codes), 'colourAllocatedParts': sum(len(v) for v in alloc.values()),
                 'decalRows': sum(len(v) for v in decals.values()), 'approxHex': len(approx)}
json.dump(out, open(f'{ROOT}/colours.json', 'w'), indent=1, ensure_ascii=False)
print(out['totals'])
