"""Build research/bmw-f900xr/service-data.json.

Every row carries the exact quote that must appear in the cited document. The script searches the
document's extracted text (pdftotext -raw, pages split on form feeds; text/*.raw.txt) and records the
PDF page where the quote was found. verified=True means "quote found verbatim (whitespace/hyphenation
normalised) on that page by this script". Rows can also list other editions in which the same quote is
checked (presentIn / absentIn), which documents year applicability.

Run from anywhere: python3 -I build_service_data.py <bike-dir>
Reads only text files produced by pdftotext (no downloaded file is executed or imported).
"""
import json, os, re, sys, datetime

ROOT = sys.argv[1]
T = lambda f: os.path.join(ROOT, 'text', f)

DOCS = {
    'RM-0K21-1119': ('BMW Motorrad Rider\'s Manual F 900 XR, EU, edition 11/2019 (type 0K21/0K41), EN', 'F_0K21_RM_1119_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K21_RM_1119_01.pdf', 'raw/bmw-rm-0K21/F_0K21_RM_1119_01.pdf'),
    'RM-0K21-0520': ('Rider\'s Manual F 900 XR, EU, edition 05/2020 ("07.2020 onward"), EN', 'F_0K21_RM_0520_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K21_RM_0520_01.pdf', 'raw/bmw-rm-0K21/F_0K21_RM_0520_01.pdf'),
    'RM-0K21-0321': ('Rider\'s Manual F 900 XR, EU, edition 03/2021 ("08.2021 onward"), EN', 'F_0K21_RM_0321_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K21_RM_0321_01.pdf', 'raw/bmw-rm-0K21/F_0K21_RM_0321_01.pdf'),
    'RM-0K21-0622': ('Rider\'s Manual F 900 XR, EU, edition 06/2022 ("06/2022 onward"), EN', 'F_0K21_RM_0622_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K21_RM_0622_01.pdf', 'raw/bmw-rm-0K21/F_0K21_RM_0622_01.pdf'),
    'RM-0K21-0623': ('Rider\'s Manual F 900 XR, EU, edition 06/2023 ("06.2023 onward"), EN', 'F_0K21_RM_0623_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K21_RM_0623_01.pdf', 'raw/bmw-rm-0K21/F_0K21_RM_0623_01.pdf'),
    'RM-0K23-1119-US': ('Rider\'s Manual F 900 XR, USA (type 0K23), edition 11/2019, US English', 'F_0K23_RM_1119_07.raw.txt',
                        'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K23_RM_1119_07.pdf', 'raw/bmw-rm-us/F_0K23_RM_1119_07.pdf'),
    'RM-0K23-0520-US': ('Rider\'s Manual F 900 XR, USA (type 0K23), edition 05/2020, US English', 'F_0K23_RM_0520_07.raw.txt',
                        'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K23_RM_0520_07.pdf', 'raw/bmw-rm-us/F_0K23_RM_0520_07.pdf'),
    'RM-0K21-0623-US': ('Rider\'s Manual F 900 XR, USA (0K23, file 0K21), edition 06/2023, US English', 'F_0K21_RM_0623_07.raw.txt',
                        'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0K21_RM_0623_07.pdf', 'raw/bmw-rm-us/F_0K21_RM_0623_07.pdf'),
    'RM-0R01-1124': ('Rider\'s Manual F 900 XR (model revision, type 0R01/0R11), edition 11/2024 ("From October 2024"), EN', 'F_0R01_RM_1124_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0R01_RM_1124_01.pdf', 'raw/bmw-rm-0R01/F_0R01_RM_1124_01.pdf'),
    'RM-0R01-0725': ('Rider\'s Manual F 900 XR (0R01/0R11), edition 07/2025 ("From August 2025"), EN', 'F_0R01_RM_0725_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0R01_RM_0725_01.pdf', 'raw/bmw-rm-0R01/F_0R01_RM_0725_01.pdf'),
    'RM-0R01-0326': ('Rider\'s Manual F 900 XR (0R01/0R11), edition 03/2026 ("08.2026 onward"), EN', 'F_0R01_RM_0326_01.raw.txt',
                     'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0R01_RM_0326_01.pdf', 'raw/bmw-rm-0R01/F_0R01_RM_0326_01.pdf'),
    'RM-0R03-0326-US': ('Rider\'s Manual F 900 XR, USA (type 0R03), edition 03/2026, US English', 'F_0R03_RM_0326_07.raw.txt',
                        'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/F_0R03_RM_0326_07.pdf', 'raw/bmw-rm-us/F_0R03_RM_0326_07.pdf'),
    'PK2019': ('BMW Group press kit "The new BMW F 900 R and F 900 XR", 11/2019, EN, 41 pp (technical specifications p.37-38, output/torque chart p.36)',
               'presskit-2019-EN.raw.txt', 'https://www.press.bmwgroup.com/global/article/detail/T0301997EN/the-new-bmw-f-900-r-and-f-900-xr',
               'raw/press-global-2019-T0301997/press-kit-2019-EN.pdf'),
    'PK2024': ('BMW Group press kit "The new BMW F 900 R and F 900 XR", 11/2024 (MY2025 model revision), EN, 18 pp',
               'presskit-2024-EN.raw.txt', 'https://press.bmwgroup.com/global/article/detail/T0446319EN/bmw-motorrad-presents-the-new-bmw-f-900-r-and-f-900-xr',
               'raw/press-global-2024-T0446319/press-2024.pdf'),
    'PR-MY2027': ('BMW Group press release "BMW Motorrad model update for model year 2027" (T0458673EN), PDF', 'press-MY2027-T0458673EN.raw.txt',
                  'https://www.press.bmwgroup.com/global/article/detail/T0458673EN/bmw-motorrad-model-update-for-model-year-2027', 'raw/press-modelyear/T0458673EN.pdf'),
    'SIB-111121': ('BMW Motorrad USA Service Information Bulletin 11 11 21 "Inaccurate oil level reading on dipstick" (2021-11-22), via NHTSA',
                   'nhtsa-MC-10205097-9999.raw.txt', 'https://static.nhtsa.gov/odi/tsbs/2021/MC-10205097-9999.pdf', 'raw/nhtsa/MC-10205097-9999.pdf'),
}
EU2020 = ['RM-0K21-1119', 'RM-0K21-0520', 'RM-0K21-0321', 'RM-0K21-0622', 'RM-0K21-0623']
EU2025 = ['RM-0R01-1124', 'RM-0R01-0725', 'RM-0R01-0326']
ALL_EU = EU2020 + EU2025

def norm(s):
    s = s.replace('\u00ad', '').replace('\u2011', '-').replace('\u2013', '-').replace('\u2212', '-')
    s = re.sub(r'-\s*\n\s*', '-', s)            # keep hyphen, join line-broken words ("4-\npis" -> "4-pis")
    s = re.sub(r'\s+', ' ', s)
    return s.strip()
def norm_loose(s):  # also drop hyphen line-breaks entirely ("pis-ton" -> "piston")
    return re.sub(r'(\w)- (\w)', r'\1\2', re.sub(r'(\w)-(\w)', r'\1\2', norm(s)))

_cache = {}
def pages(doc):
    if doc not in _cache:
        raw = open(T(DOCS[doc][1]), encoding='utf-8', errors='replace').read()
        _cache[doc] = [(norm(p), norm_loose(p)) for p in raw.split('\f')]
    return _cache[doc]

def find(doc, quote):
    q, ql = norm(quote), norm_loose(quote)
    for i, (p, pl) in enumerate(pages(doc)):
        if q in p or ql in pl:
            return i + 1
    return None

R = []
def row(section, item, value, unit, doc, quote, applies=None, kind='oem-manual', note=None, check=None, std=None, limit=None, alts=None):
    R.append(dict(section=section, item=item, value=value, unit=unit, doc=doc, quote=quote, applies=applies,
                  kind=kind, note=note, check=check or [], standard=std, service_limit=limit, alts=alts or []))

# ---------------------------------------------------------------- identity
S = 'identity'
row(S, 'Engine type code (2020-2024)', 'A24A09A', None, 'RM-0K21-1119', 'Engine type A24A09A', '0K21/0K23/0K41 MY2020-2024', check=EU2020 + ['RM-0K23-1119-US'])
row(S, 'Engine type code (2025+ model revision)', 'A24A09B', None, 'RM-0R01-1124', 'Engine type A24A09B', '0R01/0R03/0R11 MY2025+', check=EU2025)
row(S, 'Engine number location', 'crankcase top section, near oil/coolant heat exchanger', None, 'RM-0K21-1119',
    'Engine number location Crankcase top section, near oil/coolant heat ex-changer', 'all')
row(S, 'Type plate location', 'frame, front left at steering head', None, 'RM-0K21-1119', 'Type plate location Frame, front left at steering head', 'all', check=ALL_EU)
row(S, 'VIN location', 'frame, front right', None, 'RM-0K21-1119', 'Position of the vehicle identification number Frame, front right', 'all', check=ALL_EU)
row(S, 'Frame type', 'monocoque bridge-type steel frame', None, 'RM-0K21-1119', 'Frame type Monocoque bridge-type steel frame', 'MY2020-2024')
row(S, 'Frame type (press)', 'steel bridge frame in monocoque design, load-bearing engine', None, 'PK2019',
    'Steel bridge frame in monocoque design, load-bearing engine', 'MY2020-2024', kind='oem-brochure')
row(S, 'Frame (press 2024)', 'bridge-type steel frame in shell construction, load-bearing engine', None, 'PK2024',
    'Bridge-type steel frame in shell construction, load-bearing engine', 'MY2025+', kind='oem-brochure')

# ---------------------------------------------------------------- engine
S = 'engine'
row(S, 'Design', 'water-cooled 2-cylinder 4-stroke in-line, 4 valves/cyl via rocker arms (cam followers), DOHC, dry sump', None, 'RM-0K21-1119',
    'Water-cooled, 2-cylinder 4-stroke engine with four valves per cylinder operated via rocker arms, two overhead camshafts and dry-sump lubrication', 'all', check=ALL_EU)
row(S, 'Displacement', 895, 'cm3', 'RM-0K21-1119', 'Displacement 895 cm3', 'all', check=ALL_EU)
row(S, 'Bore', 86, 'mm', 'RM-0K21-1119', 'Cylinder bore 86 mm', 'all', check=EU2020, note='2025+ manuals omit bore/stroke; press kit 11/2024 still gives 86/77')
row(S, 'Stroke', 77, 'mm', 'RM-0K21-1119', 'Piston stroke 77 mm', 'all', check=EU2020)
row(S, 'Bore/stroke (press 2024)', '86/77', 'mm', 'PK2024', 'Bore/stroke mm 86/77', 'MY2025+', kind='oem-brochure')
row(S, 'Compression ratio', 13.1, ':1', 'RM-0K21-1119', 'Compression ratio 13.1:1', 'all', check=EU2020, alts=['Compression ratio 13.1 : 1'])
row(S, 'Compression ratio (2025+ manual)', 13.1, ':1', 'RM-0R01-1124', 'Compression ratio 13.1 : 1', 'MY2025+', check=EU2025)
row(S, 'Firing interval', '270/450', 'deg crank', 'PK2019', 'an ignition distance of 270/450 degrees', 'all', kind='oem-brochure',
    note='BMW wording: "a crankshaft with 90 degree offset crankpins and an ignition distance of 270/450 degrees"; repeated in PK2024 ("270/450 degree firing interval")')
row(S, 'Crankpin offset', 90, 'deg', 'PK2019', 'a crankshaft with 90 degree offset crankpins', 'all', kind='oem-brochure',
    note='90 deg pin offset (equivalently a "270-degree" crank). Which cylinder fires first is not published (gap).')
row(S, 'Firing interval (2024 kit)', '270/450', 'deg crank', 'PK2024', 'With a 270/450 degree firing interval', 'MY2025+', kind='oem-brochure')
row(S, 'Balancing', 'two counterbalance shafts, in front of and behind the crankshaft', None, 'PK2019',
    'two counterweight shafts in front of and behind the crankshaft', 'all', kind='oem-brochure')
row(S, 'Cam drive', 'toothed chain, two overhead camshafts, cam followers', None, 'PK2019', 'two overhead camshafts which are powered by a toothed chain', 'all', kind='oem-brochure')
row(S, 'Pistons', 'forged (previously cast on F 850)', None, 'PK2019', 'new forged pistons were used (previously cast pistons)', 'all', kind='oem-brochure')
row(S, 'Intake valve head diameter', 33.5, 'mm', 'PK2019', 'Ø intake/outlet mm 33.5/27.2', 'MY2020-2024', kind='oem-brochure')
row(S, 'Exhaust valve head diameter', 27.2, 'mm', 'PK2019', 'Ø intake/outlet mm 33.5/27.2', 'MY2020-2024', kind='oem-brochure',
    note='PK2024 prints 27.3 mm for the same engine (see next row); rounding or re-measure, unresolved')
row(S, 'Exhaust valve head diameter (press 2024)', 27.3, 'mm', 'PK2024', 'Ø intake/outlet mm 33.5/27.3', 'MY2025+', kind='oem-brochure')
row(S, 'Throttle valve diameter', 48, 'mm', 'PK2019', 'Ø throttle valve mm 48', 'all', kind='oem-brochure', check=[])
row(S, 'Throttle valve diameter (2024 kit)', 48, 'mm', 'PK2024', 'Ø throttle valve mm 48', 'MY2025+', kind='oem-brochure')
row(S, 'Engine control unit', 'BMS-M', None, 'PK2019', 'Engine control BMS-M', 'MY2020-2024', kind='oem-brochure')
row(S, 'Engine control unit (2024 kit)', 'BMS-ME', None, 'PK2024', 'Engine control BMS-ME', 'MY2025+', kind='oem-brochure')
row(S, 'Rated power (EU 0K21)', 77, 'kW @ 8500 rpm', 'RM-0K21-1119', 'Nominal capacity 77 kW, at engine speed: 8500 min-1', 'EU MY2020-2024', check=EU2020)
row(S, 'Rated power (EU, regular-fuel OE, national)', 73, 'kW @ 8500 rpm', 'RM-0K21-1119',
    '73 kW, (control is national-market-specific) at en-gine speed: 8500 min-1', 'EU MY2020-2024 option "with regular-grade fuel"')
row(S, 'Peak torque (EU 0K21)', 92, 'Nm @ 6500 rpm', 'RM-0K21-1119', 'Torque 92 Nm, at engine speed: 6500 min-1', 'EU MY2020-2024', check=EU2020)
row(S, 'Peak torque (EU, regular-fuel OE, national)', 88, 'Nm @ 6750 rpm', 'RM-0K21-1119',
    '88 Nm, (control is national-market-specific) at en-gine speed: 6750 min-1', 'EU MY2020-2024 option')
row(S, 'Rated power (A2 0K41)', 70, 'kW @ 8000 rpm', 'RM-0K21-1119', 'Nominal capacity 70 kW, at engine speed: 8000 min-1', 'A2 type 0K41 MY2020-2024')
row(S, 'Rated power (A2 0K41, 35 kW reduction OE)', 35, 'kW @ 6500 rpm', 'RM-0K21-1119', '35 kW, at engine speed: 6500 min-1', 'A2 0K41')
row(S, 'Peak torque (A2 0K41)', 88, 'Nm @ 6750 rpm', 'RM-0K21-1119', 'Torque 88 Nm, at engine speed: 6750 min-1', 'A2 0K41')
row(S, 'Peak torque (A2 0K41, 35 kW)', 66, 'Nm @ 4500 rpm', 'RM-0K21-1119', '66 Nm, at engine speed: 4500 min-1', 'A2 0K41 35 kW')
row(S, 'Rated power (USA 0K23)', 73, 'kW (99 hp) @ 8500 rpm', 'RM-0K23-1119-US', 'Nominal capacity 99 hp (73 kW), at engine speed: 8500 min-1', 'USA MY2020',
    note='USA 05/2020 and 06/2023 editions print "98 hp (73 kW)"')
row(S, 'Rated power (USA 0K23, later editions)', 73, 'kW (98 hp) @ 8500 rpm', 'RM-0K23-0520-US', 'Nominal capacity 98 hp (73 kW), at engine speed: 8500 min-1', 'USA MY2021-2024', check=['RM-0K21-0623-US'])
row(S, 'Peak torque (USA 0K23)', 88, 'Nm (65 lb-ft) @ 6750 rpm', 'RM-0K23-1119-US', 'Torque 65 lb/ft (88 Nm), at engine speed: 6750 min-1', 'USA MY2020-2024', check=['RM-0K23-0520-US', 'RM-0K21-0623-US'])
row(S, 'Rated power (2025+ 0R01)', 77, 'kW @ 8500 rpm', 'RM-0R01-1124', 'Nominal capacity 77 kW, at rpm: 8500 min-1', 'EU MY2025+', check=EU2025)
row(S, 'Peak torque (2025+ 0R01)', 93, 'Nm @ 6750 rpm', 'RM-0R01-1124', 'Torque 93 Nm, at rpm: 6750 min-1', 'MY2025+', check=EU2025)
row(S, 'Rated power (2025+ A2 0R11)', 70, 'kW @ 7500 rpm', 'RM-0R01-1124', 'Nominal capacity 70 kW, at rpm: 7500 min-1', 'A2 0R11 MY2025+')
row(S, 'Rated power (USA 2025+ 0R03)', 77, 'kW (103 hp) @ 8500 rpm', 'RM-0R03-0326-US', 'Nominal capacity 103 hp (77 kW), at RPM: 8500 min-1', 'USA MY2025+')
row(S, 'Peak torque (USA 2025+ 0R03)', 93, 'Nm (69 lb-ft) @ 6750 rpm', 'RM-0R03-0326-US', 'Torque 69 lb/ft (93 Nm), at RPM: 6750 min-1', 'USA MY2025+')
row(S, 'Maximum engine speed (2020-2024)', 9000, 'rpm', 'RM-0K21-1119', 'Maximum engine speed max 9000 min-1', 'MY2020-2024', check=EU2020 + ['RM-0K23-1119-US'])
row(S, 'Maximum engine speed (2025+)', 9250, 'rpm', 'RM-0R01-1124', 'Maximum engine speed max. 9250 min-1', 'MY2025+', check=EU2025 + ['RM-0R03-0326-US'])
row(S, 'Idle speed', 1250, 'rpm ±50, engine warm', 'RM-0K21-1119', 'Idle speed 1250±50 min-1', 'all', check=ALL_EU)
row(S, 'Power output (press 2019 short version)', 77, 'kW @ 8750 rpm', 'PK2019', '77 kW (105 hp) at 8 750 rpm', 'MY2020', kind='oem-brochure',
    note='CONFLICT: the same kit says 8 500 rpm in ch.2 and in the spec table, and the chart peak is at ~8 450-8 500 rpm; 8 750 is a press-kit typo')
row(S, 'Torque spread (press)', '>87 Nm from 4500 to 8500 rpm', None, 'PK2019', 'More than 87 Nm torque in the relevant lower speed range from 4 500 to 8 500 rpm', 'MY2020', kind='oem-brochure')
row(S, 'A2 type code note', 'separate 70 kW type code required to throttle to 35 kW; no later change between 70 and 77 kW versions', None, 'PK2019',
    'A subsequent change between the 70 kW (95 hp) and 77 kW (105 hp) versions is not possible', 'EU', kind='oem-brochure')
row(S, 'Silencer (press)', 'new underfloor silencer system of stainless steel', None, 'PK2019',
    'The sound is rounded off by a completely new and very sporty underfloor silencer system made of stainless steel', 'MY2020+', kind='oem-brochure')
row(S, 'Emission control (2019)', 'closed-loop three-way catalytic converter, EU-5', None, 'PK2019',
    'Closed-loop three-way catalytic converter, exhaust standard EU-5', 'MY2020-2024', kind='oem-brochure')
row(S, 'Emission control (2024)', 'closed-loop three-way catalytic converter, EU-5+', None, 'PK2024',
    'Closed-loop three-way catalytic converter, exhaust standard EU-5+', 'MY2025+', kind='oem-brochure')
row(S, 'Spark plug (MY2020 first edition)', 'NGK LMAR8J-9E', None, 'RM-0K21-1119', 'Spark plugs, manufacturer and designation NGK LMAR8J-9E', 'RM 11/2019 (EU and US)', check=['RM-0K23-1119-US'])
row(S, 'Spark plug (editions 05/2020-06/2023)', 'NGK LMAR9J-9E', None, 'RM-0K21-0520', 'Spark plugs, manufacturer and designation NGK LMAR9J-9E', 'MY2021-2024 manuals',
    check=['RM-0K21-0321', 'RM-0K21-0622', 'RM-0K21-0623', 'RM-0K23-0520-US', 'RM-0K21-0623-US'], note='heat range one step colder than the 11/2019 edition')
row(S, 'Spark plug (2025+)', 'NGK LMAR8J-9E', None, 'RM-0R01-1124', 'Spark plugs, manufacturer and designation NGK LMAR8J-9E', 'MY2025+', check=EU2025 + ['RM-0R03-0326-US'])

# ---------------------------------------------------------------- fuel, oil, coolant
S = 'fuel_oil_coolant'
row(S, 'Fuel grade (recommended)', 'premium unleaded 95 RON / 90 AKI, max 15 % ethanol', None, 'RM-0K21-1119', 'Premium unleaded (maximum 15% ethanol, E15) 95 ROZ/RON 90 AKI', 'EU 0K21')
row(S, 'Fuel tank capacity', 15.5, 'l', 'RM-0K21-1119', 'Fuel tank capacity approx. 15.5 l', 'all', check=ALL_EU)
row(S, 'Reserve fuel (2020-2024)', 3.5, 'l', 'RM-0K21-1119', 'Reserve fuel approx. 3.5 l', 'MY2020-2024', check=EU2020)
row(S, 'Reserve fuel (2025+)', 4, 'l', 'RM-0R01-1124', 'Reserve fuel approx. 4 l', 'MY2025+', check=EU2025)
row(S, 'Fuel consumption WMTC', 4.2, 'l/100 km', 'RM-0K21-1119', 'Fuel consumption 4.2 l/100 km, according to WMTC', 'MY2020-2024')
row(S, 'CO2 WMTC', 99, 'g/km', 'RM-0K21-1119', 'CO2 emission 99 g/km, according to WMTC', 'MY2020-2024')
row(S, 'Exhaust emissions standard (RM)', 'EU 5', None, 'RM-0K21-1119', 'Exhaust emissions standard EU 5', 'all (RM 2025+ still prints "EU 5"; PK2024 says EU-5+)', check=ALL_EU)
row(S, 'Plastic fuel tank mass', 2.8, 'kg', 'PK2019', 'The XR tank weighs only 2.8 kg', 'MY2020+', kind='oem-brochure', note='welded plastic tank, world first (press)')
row(S, 'Engine oil capacity with filter change', 3.0, 'l', 'RM-0K21-1119', 'Engine oil, capacity approx. 3.0 l, with filter change', 'all', check=EU2020)
row(S, 'Engine oil specification', 'SAE 5W-40, API SL / JASO MA2', None, 'RM-0K21-1119', 'Specification SAE 5W-40, API SL / JASO MA2', 'all', check=ALL_EU)
row(S, 'Engine oil top-up MIN to MAX', 0.5, 'l', 'RM-0R01-1124', 'Engine oil, quantity for topping up max. 0.5 l, Difference between MIN and MAX', 'MY2025+ (also 06/2023 EU)', check=['RM-0K21-0623'], alts=['Engine oil, quantity for topping up max 0.5 l, Difference between MIN and MAX'])
row(S, 'Max total oil permitted (dipstick SIB)', 4, 'l', 'SIB-111121', 'Up to a total or 4 liters of oil maximum is allowed in this engine', 'K84 built before 2021-09-13 (engine 3721116N)', kind='oem-manual',
    note='dry-sump engine without separate oil tank; an expander plug between sumps was deleted from engine no. 3721116N on')
row(S, 'Coolant MIN-MAX quantity', 0.2, 'l', 'RM-0K21-0623', 'Coolant topping up quantity 0.2 l, Difference between MIN and MAX marks', 'MY2023+', check=EU2025)
row(S, 'Coolant circuit total', 1.8, 'l', 'RM-0K21-0623', '1.8 l, Coolant circuit, total', 'MY2023+', check=EU2025)

# ---------------------------------------------------------------- drivetrain
S = 'drivetrain'
row(S, 'Clutch', 'multi-plate oil-bath, anti-hopping, cable', None, 'RM-0K21-1119', 'Clutch type Multi-plate oil-bath (anti-hopping)', 'all', check=ALL_EU)
row(S, 'Gearbox', 'claw-shifted 6-speed integrated in engine housing', None, 'RM-0K21-1119', 'Claw-shifted 6-speed manual gearbox integrated in the engine housing', 'MY2020-2024')
row(S, 'Primary ratio', 1.821, None, 'RM-0K21-1119', '1.821, Primary transmission ratio', 'all', check=EU2020 + EU2025, alts=['1.821, Primary transmission'])
for g, r in [(1, '2.833'), (2, '2.067'), (3, '1.600'), (4, '1.308'), (5, '1.103'), (6, '0.968')]:
    sfx = {1: 'st', 2: 'nd', 3: 'rd'}.get(g, 'th')
    row(S, f'Gear {g} ratio', float(r), None, 'RM-0K21-1119', f'1:{r}, {g}{sfx} gear', 'all', check=EU2020 + EU2025, alts=[f'{r}, {g}{sfx} gear'])
row(S, 'Gear ratios (press 2024)', '2.833/2.067/1.600/1.308/1.103/0.968, primary 1.821', None, 'PK2024', 'Primary ratio 1.821', 'MY2025+', kind='oem-brochure')
row(S, 'Final drive sprockets', '17/44', 'teeth', 'RM-0K21-1119', 'Final drive, number of teeth (Pinion / sprocket) 17/44', 'MY2020-2022 manuals', check=['RM-0K21-0520', 'RM-0K21-0321', 'RM-0K21-0622'])
row(S, 'Final drive ratio', 2.588, None, 'RM-0R01-1124', 'Gear ratio of the final drive 2.588 (44/17 teeth)', 'all', check=['RM-0K21-0623'] + EU2025)
row(S, 'Secondary drive (press)', 'endless O-ring chain with jerk damping in rear hub', None, 'PK2019', 'Endless O-ring chain with jerk damping in the rear wheel hub', 'MY2020-2024', kind='oem-brochure')
row(S, 'M Endurance chain', 'part of Comfort Package factory option from MY2027', None, 'PR-MY2027', 'Factory option: Comfort Package with new content M Endurance Chain', 'MY2027', kind='oem-brochure')
row(S, 'Chain deflection (sag)', '35...45', 'mm', 'RM-0K21-1119', '35...45 mm (Motorcycle with no weight applied, supported on its side stand)', 'all, standard suspension', check=ALL_EU)
row(S, 'Chain deflection, lowered suspension', '30...40', 'mm', 'RM-0K21-1119', '30...40 mm (Motorcycle with no weight applied, supported on its side stand)', 'low-slung OE')
row(S, 'Chain wear limit (10 rivets)', 144, 'mm max', 'RM-0K21-0623', 'max 144 mm (measured from the centre of 10 rivets, chain pulled taut)', 'MY2023+',
    note='10 pitches of 15.875 mm = 158.75 mm, so "10 rivets" here is not 10 pitches: 144 mm = 9 pitches x 16.0 mm (0.8 % stretch). Pitch 525 inferred, see dimensions.json')
row(S, 'Chain lubrication interval', 800, 'km max', 'RM-0K21-1119', 'Lubricate the drive chain every 800 km at the latest', 'all')

# ---------------------------------------------------------------- chassis
S = 'chassis'
row(S, 'Front suspension (RM)', 'telescopic forks', None, 'RM-0K21-1119', 'Type of front suspension Telescopic forks', 'MY2020-2024')
row(S, 'Front suspension (RM 2025)', 'upside-down telescopic fork', None, 'RM-0R01-1124', 'Type of front suspension Upside-down telescopic fork', 'MY2025+')
row(S, 'Fork tube diameter', 43, 'mm', 'PK2019', 'USD telescopic fork Ø 43 mm', 'all', kind='oem-brochure')
row(S, 'Front wheel travel', 170, 'mm', 'RM-0K21-1119', 'Spring travel, front 170 mm, at front wheel', 'all', check=ALL_EU)
row(S, 'Front wheel travel, lowered', 150, 'mm', 'RM-0K21-1119', '150 mm, at front wheel', 'low-slung OE', check=ALL_EU)
row(S, 'Rear wheel travel', 172, 'mm', 'RM-0K21-1119', 'Spring travel at rear wheel 172 mm, at rear wheel', 'all', check=ALL_EU)
row(S, 'Rear wheel travel, lowered', 152, 'mm', 'RM-0K21-1119', '152 mm, at rear wheel', 'low-slung OE', check=ALL_EU)
row(S, 'Rear suspension', 'cast aluminium double swinging arm, central strut with coil spring, adjustable rebound and preload', None, 'RM-0K21-1119',
    'Central spring strut with coil spring, adjustable rebound stage damping and spring preload', 'all')
row(S, 'Wheelbase (2019 kit)', 1521, 'mm', 'PK2019', 'Wheelbase 1 526 mm 1 518 mm 1 521 mm', 'MY2020-2024', kind='oem-brochure',
    note='table columns F 800 R / F 900 R / F 900 XR; spec table p.38 "Wheelbase mm 1,518 1,521"')
row(S, 'Wheelbase (2024 kit)', 1535, 'mm', 'PK2024', 'Wheelbase mm 1,514 1,535', 'MY2025+', kind='oem-brochure',
    note='CONFLICT: motorradundreisen.de database gives 1 523 mm for 2025-2027; side-photo calibration gives 1 531 ±10 mm')
row(S, 'Steering head angle (2019 kit)', 60.5, 'deg (from horizontal)', 'PK2019', 'Steering head angle ° 60.5', 'MY2020-2024', kind='oem-brochure',
    note='See VERIFICATION/dimensions: 60.5 deg with 31 mm offset and 105.2 mm trail is geometrically inconsistent (would give ~134 mm trail)')
row(S, 'Steering head angle (2024 kit)', 64, 'deg', 'PK2024', 'Steering head angle ° 64', 'MY2025+', kind='oem-brochure')
row(S, 'Fork offset (2019 kit)', 31, 'mm', 'PK2019', 'Fork offset 42.5 mm 23 mm 31 mm', 'MY2020-2024', kind='oem-brochure', note='columns F 800 R / F 900 R / F 900 XR')
row(S, 'Trail (castor) 2019 kit', 105.2, 'mm', 'PK2019', 'Wheel castor mm 114.3 105.2', 'MY2020-2024', kind='oem-brochure')
row(S, 'Trail (castor) 2024 kit', 105, 'mm', 'PK2024', 'Wheel castor mm 114 105', 'MY2025+', kind='oem-brochure')

# ---------------------------------------------------------------- brakes
S = 'brakes'
row(S, 'Front brake', 'twin floating discs Ø 320 mm, 4-piston radial calipers', None, 'PK2019',
    'Hydraulically activated twin disc brake, floating brake discs, Ø 320 mm', 'MY2020-2024', kind='oem-brochure')
row(S, 'Front brake (2024 kit)', 'twin floating discs Ø 320 mm, 4-piston radial calipers', None, 'PK2024', 'floating brake discs, Ø 320 mm', 'MY2025+', kind='oem-brochure')
row(S, 'Rear brake', 'single disc Ø 265 mm, 1-piston floating caliper', None, 'PK2019', 'Hydraulically activated single disc brake, Ø 265 mm, 1-piston floating caliper', 'all', kind='oem-brochure')
row(S, 'Front disc thickness new', 4.5, 'mm', 'RM-0K21-1119', 'Brake disc thickness, front 4.5 mm, When new', 'all', check=ALL_EU, std=4.5, limit=4.0)
row(S, 'Front disc thickness wear limit', 4.0, 'mm min', 'RM-0K21-1119', 'min 4.0 mm, Wear limit', 'all', check=ALL_EU, alts=['min. 4.0 mm, Wear limit'])
row(S, 'Rear disc thickness new', 5.0, 'mm', 'RM-0K21-1119', 'Brake disc thickness, rear 5.0 mm, When new', 'all', check=ALL_EU, std=5.0, limit=4.5)
row(S, 'Rear disc thickness wear limit', 4.5, 'mm min', 'RM-0K21-1119', 'min 4.5 mm, Wear limit', 'all', check=ALL_EU, alts=['min. 4.5 mm, Wear limit'])
row(S, 'Brake-pad wear limit front/rear (friction material only)', 1.0, 'mm min', 'RM-0K21-1119', 'min 1.0 mm (Friction pad only, without backing plate', 'all', check=ALL_EU, alts=['min. 1.0 mm (Friction pad only, without backing plate'])
row(S, 'Front pad material', 'sintered metal', None, 'RM-0K21-1119', 'Brake-pad material, front Sintered metal', 'all', check=ALL_EU)
row(S, 'Rear pad material', 'organic', None, 'RM-0K21-1119', 'Brake-pad material, rear Organic material', 'all', check=ALL_EU)
row(S, 'Front brake lever play', '0.7...1.7', 'mm at piston', 'RM-0K21-1119', 'Play of brake controls (Front brake) 0.7...1.7 mm, measured at piston', 'MY2020')
row(S, 'Footbrake lever clearance', '2.0...3.0', 'mm', 'RM-0K21-1119', 'Blow-by clearance of the footbrake lever 2.0...3.0 mm', 'MY2020')
row(S, 'Brake fluid', 'DOT4', None, 'RM-0K21-1119', 'Brake fluid, DOT4', 'all')

# ---------------------------------------------------------------- wheels and tyres
S = 'wheels_tyres'
row(S, 'Front rim', '3.50 x 17 cast aluminium', None, 'RM-0K21-1119', 'Front-wheel rim size 3.50" x 17"', 'all', check=ALL_EU)
row(S, 'Rear rim', '5.50 x 17 cast aluminium', None, 'RM-0K21-1119', 'Rear wheel rim size 5.50" x 17"', 'all', check=ALL_EU)
row(S, 'Front tyre', '120/70 ZR 17', None, 'RM-0K21-1119', 'Tyre designation, front 120/70 ZR 17', 'all', check=ALL_EU)
row(S, 'Rear tyre', '180/55 ZR 17', None, 'RM-0K21-1119', 'Tyre designation, rear 180/55 ZR 17', 'all', check=ALL_EU)
row(S, 'Front load index', 58, None, 'RM-0K21-1119', 'Load index, front tyre 58', 'all', check=ALL_EU)
row(S, 'Rear load index', 73, None, 'RM-0K21-1119', 'Load index, rear tyre 73', 'all', check=ALL_EU)
row(S, 'Speed category', 'W (>= 270 km/h)', None, 'RM-0K21-1119', 'Speed category, front/rear tyres W, required at least: 270 km/h', 'all')
row(S, 'Tyre pressure front (cold)', 2.5, 'bar', 'RM-0K21-1119', 'Tyre pressure, front 2.5 bar, tyre cold', 'all', check=ALL_EU)
row(S, 'Tyre pressure rear (cold)', 2.9, 'bar', 'RM-0K21-1119', 'Tyre pressure, rear 2.9 bar, tyre cold', 'all', check=ALL_EU)
row(S, 'Front wheel imbalance max', 5, 'g', 'RM-0K21-1119', 'Permissible front-wheel imbalance max 5 g', 'MY2020')
row(S, 'Rear wheel imbalance max', 45, 'g', 'RM-0K21-1119', 'Permissible rear-wheel imbalance max 45 g', 'MY2020')
row(S, 'Wheels 2025 lighter', 'approx. 1.8 kg lighter (from S 1000 R per US press)', None, 'PK2024', 'They weigh around 1.8 kg less than the previous models', 'MY2025+', kind='oem-brochure')

# ---------------------------------------------------------------- electrical
S = 'electrical'
row(S, 'Alternator (2019 kit)', 416, 'W', 'PK2019', 'Alternator W 416', 'MY2020-2024', kind='oem-brochure')
row(S, 'Alternator (2024 kit)', 420, 'W', 'PK2024', 'Alternator W 420', 'MY2025+', kind='oem-brochure')
row(S, 'Starter', 0.9, 'kW', 'PK2019', 'Starter kW 0.9', 'all', kind='oem-brochure')
row(S, 'Battery (2020-2024)', '12 V 12 Ah AGM', None, 'RM-0K21-1119', 'Battery rated capacity 12 Ah', 'MY2020-2024', check=EU2020)
row(S, 'Battery (2025+)', '12 V 9 Ah AGM, 0.8 kg lighter', None, 'RM-0R01-1124', 'Battery rated capacity 9 Ah', 'MY2025+', check=EU2025)
row(S, 'Main fuse', 40, 'A', 'RM-0K21-1119', 'Main fuse 40 A, Voltage regulator', 'all', check=ALL_EU)
row(S, 'Fuse slot 1', 10, 'A', 'RM-0K21-1119', '10 A, Slot 1: instrument cluster', 'all')
row(S, 'Fuse slot 2', 7.5, 'A', 'RM-0K21-1119', '7.5 A, Slot 2: multifunction switch left', 'all')
row(S, 'On-board sockets rating', 5, 'A', 'RM-0K21-1119', 'Electrical rating of on-board sockets 5 A', 'MY2020')
row(S, 'Keyless Ride key battery', 'CR 2032', None, 'RM-0K21-1119', 'with Keyless RideOE CR 2032', 'OE')
row(S, 'Alarm (DWA) battery', 'CR 123 A', None, 'RM-0K21-1119', 'Battery type CR 123 A', 'OE')
row(S, 'Lighting', 'all LED', None, 'RM-0R01-1124', 'All light sources LED', 'MY2025+')

# ---------------------------------------------------------------- dimensions and weights
S = 'dimensions_weights'
row(S, 'Length over rear wheel', 2160, 'mm', 'RM-0K21-1119', 'Length of motorcycle 2160 mm, over rear wheel', 'all', check=ALL_EU)
row(S, 'Length, lowered', 2150, 'mm', 'RM-0K21-1119', '2150 mm, over rear wheel', 'MY2020-2024 low-slung OE', check=EU2020)
row(S, 'Height over windscreen (2020-2024)', '1320...1420', 'mm', 'RM-0K21-1119', 'Height of motorcycle 1320...1420 mm, over windscreen, at DIN unladen weight', 'MY2020-2024', check=EU2020)
row(S, 'Height over windscreen, lowered (2020-2024)', '1300...1400', 'mm', 'RM-0K21-1119', '1300...1400 mm, over windscreen, at DIN unladen weight', 'low-slung OE')
row(S, 'Height without mirrors (2025+)', 1416, 'mm', 'RM-0R01-1124', 'Height of motorcycle 1416 mm, without mirrors, at DIN unladen weight', 'MY2025+', check=EU2025)
row(S, 'Width with hand lever (2020-2024)', 860, 'mm', 'RM-0K21-1119', 'Width of motorcycle 860 mm, using the hand lever', 'MY2020-2024', check=EU2020)
row(S, 'Width with cases (OA)', 1000, 'mm', 'RM-0K21-0321', 'with caseOA 1000 mm', 'MY2021-2024 accessory cases')
row(S, 'Width with hand protectors (2025+)', 920, 'mm', 'RM-0R01-1124', 'Width of motorcycle 920 mm, with hand protectors', 'MY2025+', check=EU2025)
row(S, 'Width incl. mirrors (2024 kit)', 920, 'mm', 'PK2024', 'Total width including mirrors mm 870 920', 'MY2025+', kind='oem-brochure')
row(S, 'Seat height (2020-2024)', 825, 'mm', 'RM-0K21-1119', 'Height of rider\'s seat 825 mm, without rider, at DIN unladen weight', 'MY2020-2024', check=EU2020)
row(S, 'Seat height, low seat OE', 795, 'mm', 'RM-0K21-1119', '795 mm, without rider, at DIN unladen weight', 'all', check=EU2025)
row(S, 'Seat height, lowered suspension OE', 775, 'mm', 'RM-0K21-1119', '775 mm, without rider, at DIN unladen weight', 'all', check=EU2025)
row(S, 'Seat height (2025+)', 820, 'mm', 'RM-0R01-1124', 'Height of rider\'s seat 820 mm, without rider, at DIN unladen weight', 'MY2025+', check=EU2025)
row(S, 'Seat height, high seat OE (2025+)', 845, 'mm', 'RM-0R01-1124', '845 mm, without rider, at DIN unladen weight', 'MY2025+')
row(S, 'Inside-leg arc (2020-2024)', 1840, 'mm', 'RM-0K21-1119', 'Rider\'s inside-leg arc, heel to heel 1840 mm', 'MY2020-2024')
row(S, 'Inside-leg arc (2025+)', 1830, 'mm', 'RM-0R01-1124', 'Rider\'s inside-leg arc, heel to heel 1830 mm', 'MY2025+')
row(S, 'Kerb weight DIN, 90 % fuel (2020-2024)', 219, 'kg', 'RM-0K21-1119', 'Vehicle kerb weight 219 kg, DIN unladen weight, ready for road, 90 % load of fuel', 'MY2020-2024', check=EU2020)
row(S, 'Kerb weight DIN, 90 % fuel (2025+)', 216, 'kg', 'RM-0R01-1124', 'Vehicle kerb weight 216 kg, DIN unladen weight, ready for road, 90 % load of fuel', 'MY2025+', check=EU2025)
row(S, 'Front wheel load, unladen', 112, 'kg', 'RM-0K21-1119', 'Wheel load, front, at unladen weight 112 kg', 'MY2020-2022', check=['RM-0K21-0520', 'RM-0K21-0321', 'RM-0K21-0622'])
row(S, 'Rear wheel load, unladen', 107, 'kg', 'RM-0K21-1119', 'Wheel load, rear, at unladen weight 107 kg', 'MY2020-2022', check=['RM-0K21-0520', 'RM-0K21-0321', 'RM-0K21-0622'])
row(S, 'Permissible front wheel load', 180, 'kg', 'RM-0K21-1119', 'Permissible wheel load, front max 180 kg', 'MY2020')
row(S, 'Permissible rear wheel load', 300, 'kg', 'RM-0K21-1119', 'Permissible wheel load, rear max 300 kg', 'MY2020')
row(S, 'Permissible gross weight', 438, 'kg', 'RM-0K21-1119', 'Permissible gross vehicle weight 438 kg', 'all', check=EU2020)
row(S, 'Max payload (2020-2024)', 219, 'kg', 'RM-0K21-1119', 'Maximum payload 219 kg', 'MY2020-2024')
row(S, 'Max payload (2025+)', 222, 'kg', 'RM-0R01-1124', 'Maximum payload 222 kg', 'MY2025+', check=EU2025)
row(S, 'Top speed', '>200', 'km/h', 'RM-0K21-1119', 'Top speed >200 km/h', 'all', check=EU2025)
row(S, '0-100 km/h (press)', 3.6, 's', 'PK2019', 'Acceleration 0-100 km/h s 3.7 3.6', 'MY2020-2024', kind='oem-brochure', note='columns F 900 R / F 900 XR')
row(S, 'Seat-height range with all options (press)', '775-870', 'mm', 'PK2019', 'extends from 770 to 865 mm for the F 900 R and 775 to 870 mm for the F 900 XR', 'MY2020-2024', kind='oem-brochure')
row(S, 'Ergonomics vs F 900 R (press)', 'handlebar 30 mm higher and 85 mm further back; footrests 45 mm lower and 45 mm further forward', None, 'PK2019',
    'the handlebars are 30 mm higher and 85 mm further back, while the footrests are 45 mm lower and 45 mm further forward', 'MY2020-2024', kind='oem-brochure')

# ---------------------------------------------------------------- threaded fasteners (torques)
S = 'torques'
row(S, 'Front wheel-speed sensor to fork leg, M6x16 (replace, micro-encapsulated)', 8, 'Nm', 'RM-0K21-1119', 'M6 x 16, Replace screw micro-encapsulated 8 Nm', 'all', check=ALL_EU)
row(S, 'Front-wheel cover to fork, M5x14 (replace)', 2, 'Nm', 'RM-0K21-1119', 'M5 x 14, Replace screw micro-encapsulated 2 Nm', 'all', check=ALL_EU)
row(S, 'Front brake caliper to fork, M10x65', 38, 'Nm', 'RM-0K21-1119', 'M10 x 65 38 Nm', 'all', check=ALL_EU)
row(S, 'Front quick-release axle clamp, M8x35 (tighten 6x alternately)', 19, 'Nm', 'RM-0K21-1119', 'M8 x 35 Tightening sequence: Tighten screws six times in alternate sequence 19 Nm', 'all', check=ALL_EU)
row(S, 'Axle screw in front quick-release axle, M20x1.5', 50, 'Nm', 'RM-0K21-1119', 'M20 x 1.5 50 Nm', 'all', check=ALL_EU)
row(S, 'Rear wheel-speed sensor to caliper carrier, M6x16', 8, 'Nm', 'RM-0K21-1119', 'brake caliper carrier M6 x 16, Replace screw micro-encapsulated 8 Nm', 'all')
row(S, 'Rear quick-release axle in swinging arm, M24x1.5 (manuals 11/2019-03/2021)', 100, 'Nm', 'RM-0K21-0520', 'M24 x 1.5 mechanical 100 Nm', 'manual editions 11/2019, 05/2020, 03/2021',
    check=['RM-0K21-1119', 'RM-0K21-0321'], note='thread-locking compound "mechanical"')
row(S, 'Rear quick-release axle in swinging arm, M24x1.5 (manuals 06/2022+)', 125, 'Nm', 'RM-0K21-0622', 'M24 x 1.5 125 Nm', 'manual editions 06/2022 onward (incl. 2025+)',
    check=['RM-0K21-0623'] + EU2025, note='torque raised from 100 to 125 Nm between the 03/2021 and 06/2022 editions; reason not stated')
row(S, 'Mirror locknut to clamping piece, M10x1.25 LH thread', 22, 'Nm', 'RM-0K21-1119', 'M10 x 1.25 Left-hand thread, 22 Nm', 'all', check=ALL_EU)
row(S, 'Mirror adapter to clamping block, M10x14-4.8', 25, 'Nm', 'RM-0K21-1119', 'M10 x 14 - 4.8 25 Nm', 'all', check=ALL_EU)
row(S, 'Wiring harness to battery, M6x13.5', 5, 'Nm', 'RM-0R01-1124', 'M6 x 13.5 5 Nm', 'MY2025+', check=EU2025)
row(S, 'Battery holder to rear-wheel cover, M5x12', 2, 'Nm', 'RM-0R01-1124', 'M5 x 12 2 Nm', 'MY2025+', check=EU2025)

# ---------------------------------------------------------------- maintenance
S = 'maintenance'
row(S, 'Oil change with filter', 'every 10 000 km or annually', None, 'RM-0K21-0623', 'annually or every 10000 km (whichever comes first)', 'all',
    note='schedule chart p.245 (rendered pages/rm0623-p245_maintenance-schedule-251.png): items 2,3 every 10 000 km')
row(S, 'Running-in check', '500-1200 km', None, 'RM-0K21-0623', 'BMW Motorrad running-in check (including oil change and oil filter change)', 'all', note='column "500 - 1200 km" in chart')
row(S, 'Valve clearance check', 'every 20 000 km (chart)', None, 'RM-0K21-0623', 'Check valve clearances', 'all',
    note='chart marks item 4 at 20 000/40 000/60 000/80 000/100 000 km (read from page image; value not in text layer). Clearance values are NOT published in the RM (gap)')
row(S, 'Spark plugs replace', 'every 20 000 km (chart)', None, 'RM-0K21-0623', 'Replace all spark plugs', 'all', note='item 5 at 20 000 km steps (image)')
row(S, 'Air filter element replace', 'every 20 000 km (chart)', None, 'RM-0K21-0623', 'Replace air-filter element', 'all', note='item 6 at 20 000 km steps (image)')
row(S, 'Fork oil change', 'every 30 000 km (chart)', None, 'RM-0K21-0623', 'Oil change in the tele-scopic forks', 'all', note='item 7 at 30 000/60 000/90 000 km (image)')
row(S, 'Brake fluid change', 'after 1 year, then every 2 years', None, 'RM-0K21-0623', 'for the first time after one year, then every two years', 'all')


def build():
    out_rows = []
    for r in R:
        p = find(r['doc'], r['quote'])
        pres, absn = [], []
        for d in r['check']:
            (pres if any(find(d, q) for q in [r['quote']] + r['alts']) else absn).append(d)
        rec = {k: v for k, v in r.items() if k not in ('check', 'alts') and v is not None}
        rec['source'] = {'doc': r['doc'], 'pdfPage': p, 'quote': r['quote']}
        rec.pop('doc'); rec.pop('quote')
        rec['verified'] = p is not None
        rec['verification'] = (f'quote found on pdf page {p} by build_service_data.py' if p else 'QUOTE NOT FOUND in extracted text') + \
            f' [{datetime.date.today().isoformat()}]'
        if r['check']:
            rec['presentIn'] = pres; rec['quoteNotFoundIn'] = absn
        out_rows.append(rec)
    sections = {}
    for rec in out_rows:
        sections.setdefault(rec.pop('section'), []).append(rec)
    data = {
        'bike': 'BMW F 900 XR (K84), 2020-2027: types 0K21 (EU 77 kW), 0K41 (EU A2 70/35 kW), 0K23 (USA), 0K24; model revision 2025+: 0R01 (EU), 0R11 (A2), 0R03 (USA), 0R04',
        'generated_by': '_scripts/build_service_data.py',
        'conventions': 'Units as given. kind: oem-manual | oem-brochure | aftermarket-spec | owner-measured | derived | estimated. '
                       'source.pdfPage = PDF page of the cited file (printed page = pdfPage - 2 in RM 11/2019). verified = quote found verbatim by script. '
                       'presentIn/quoteNotFoundIn = other editions in which the same quote (or a listed wording variant) was / was not found; not-found can mean a wording/layout change, not necessarily a different value.',
        'sources': [{'id': k, 'title': v[0], 'url': v[2], 'file': v[3], 'text': 'text/' + v[1]} for k, v in DOCS.items()],
        'sections': sections,
    }
    data['totals'] = {'rows': len(out_rows), 'verified': sum(r['verified'] for r in out_rows),
                      'byKind': {k: sum(1 for r in out_rows if r['kind'] == k) for k in sorted({r['kind'] for r in out_rows})}}
    json.dump(data, open(os.path.join(ROOT, 'service-data.json'), 'w'), indent=1, ensure_ascii=False)
    bad = [r for r in out_rows if not r['verified']]
    print(json.dumps(data['totals']))
    for b in bad: print('NOT FOUND:', b['item'], '|', b['source'])
    for r in out_rows:
        if r.get('quoteNotFoundIn'): print('absent in', r['quoteNotFoundIn'], '<-', r['item'])

build()
