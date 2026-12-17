"""Write references/sound/RECORDINGS.json and references/sound/EXHAUSTS.json for the BMW F 900 XR
(same schema as research/sounds/RECORDINGS.json and research/sounds/EXHAUSTS.json, bike key 'f900xr').
Usage: python3 -I build_sound_refs.py <bike-dir>
"""
import json, os, sys, math
ROOT = sys.argv[1]
OUT = os.path.join(ROOT, 'references', 'sound'); os.makedirs(OUT, exist_ok=True)

def orders(i):
    p = os.path.join(ROOT, 'references', 'sound-analysis', f'fs-{i}.orders.json')
    return json.load(open(p)) if os.path.exists(p) else None

CC0 = ('CC0 1.0', ['http://creativecommons.org/publicdomain/zero/1.0/'])
REC = [
 dict(id='881965', author='W3J', title='Motorcycle(CFMOTO 450MT) start riding on the road', bike='CFMOTO 450MT (2024+) - proxy: 449 cc parallel twin with 270-deg crank (same 270/450 firing pattern as F 900 XR)',
      relation='T270', cc=449, engine='liquid-cooled DOHC 8-valve parallel twin, 270-deg crank (manufacturer spec; not verified here)', exhaust='presumably stock',
      scenario='start, idle, departure, clutch shifts 1-6, stop; on-bike wireless lavalier', dur=395.4, sr=48000, ch=1, lic=('CC BY 4.0', ['https://creativecommons.org/licenses/by/4.0/']),
      desc='[RODE Wireless GO II] Start engine(Inline twin, 450cc), depart, clutch shift 1-6, stop',
      q='Clean idle segment at 261-266 s; odd cycle harmonics k5/k7 as strong as k8 -> textbook 270-deg twin signature. Wind on riding parts. Best shippable reference for the firing rhythm.', ship=True),
 dict(id='515105', author='alopezdesign', title='start up engine CRF1000 africa twin', bike='Honda CRF1000L Africa Twin - proxy: 998 cc parallel twin, 270-deg crank (Unicam SOHC)',
      relation='T270', cc=998, engine='liquid-cooled SOHC 8-valve parallel twin, 270-deg crank', exhaust='not stated (probably stock)',
      scenario='cold? start-up and short idle', dur=9.9, sr=44100, ch=1, lic=CC0, desc='CRF1000 africa twin start engine',
      q='Short (10 s). Idle cycle 8.7 Hz (~1044 rpm). Odd/even +1.0 dB.', ship=True),
 dict(id='515106', author='alopezdesign', title='start up engine CRF1000 africa twin 2', bike='Honda CRF1000L Africa Twin - proxy (270-deg parallel twin)',
      relation='T270', cc=998, engine='as 515105', exhaust='not stated', scenario='start-up and idle', dur=12.5, sr=44100, ch=1, lic=CC0,
      desc='start up engine CRF1000 africa twin', q='Short. Odd/even -9.3 dB (idle not yet settled in analysed window).', ship=True),
 dict(id='544617', author='Singular_Estudio', title='Royal Enfield Engine interceptor 650cc start on off idle close perspective', bike='Royal Enfield Interceptor 650 - proxy: 648 cc air/oil-cooled parallel twin, 270-deg crank',
      relation='T270', cc=648, engine='air/oil-cooled SOHC 8-valve parallel twin, 270-deg crank', exhaust='stock twin peashooters (2-into-2)',
      scenario='start, idle, off; close perspective, several angles', dur=308.4, sr=96000, ch=2, lic=CC0,
      desc='Record at garage outside with MixPre3 and a Rode NTG2 96khz 24bit. Close perspective and from various angles.',
      q='Highest technical quality (96 kHz, shotgun mic). Air-cooled, mechanical noise higher than F 900; 2-into-2 vs F 900 2-into-1. Odd/even -1.6 dB.', ship=True),
 dict(id='622420', author='fluctuating_frequency', title='riding on triumph bonneville speedmaster motorcycle.wav', bike='Triumph Bonneville Speedmaster 1200 - proxy: 270-deg parallel twin (on-board)',
      relation='T270 (mixed)', cc=1200, engine='liquid-cooled SOHC 8-valve parallel twin, 270-deg crank', exhaust='not stated',
      scenario='riding, on-board, heavy wind', dur=282.2, sr=48000, ch=1, lic=CC0, desc='the sound of riding on a bonneville speedmaster motorcycle, such wind',
      q='Wind-dominated; order analysis unreliable (odd/even -16.8 dB). Use only for riding-ambience reference.', ship=True),
 dict(id='641223', author='AlexanderChe', title='bike, ignition, start, idle, working, rev, bmw f800gs', bike='BMW F 800 GS - CONTRAST: 798 cc parallel twin with 360-deg crank (even 360/360 firing), predecessor class',
      relation='T360 (contrast)', cc=798, engine='liquid-cooled DOHC 8-valve parallel twin, 360-deg crank with balancing con-rod', exhaust='presumably stock',
      scenario='ignition, start, idle, revs', dur=214.4, sr=48000, ch=2, lic=CC0, desc='Bmw f800gs bike ignition, start, idle working, some revs. Recorded via Tascam dr100mk2',
      q='Clean. Comb search locked at 2x cycle frequency (no odd cycle harmonics present) -> 360-deg signature; odd/even -26.4 dB. Use as the "what the F 900 must NOT sound like" contrast.', ship=True),
 dict(id='724080', author='brucehep', title='Motorcycle Startup and Idle', bike='BMW F 800 GS Adventure - CONTRAST (360-deg twin)', relation='T360 (contrast)', cc=798,
      engine='as 641223', exhaust='stock (mic next to exhaust)', scenario='cranking, start, idle', dur=19.2, sr=44100, ch=1, lic=CC0,
      desc='Samson microphone attached to my Samsung phone with the microphone located next to the exhaust pipe of my BMW F800GSA motorbike',
      q='Phone mic near outlet; idle 11.5 Hz comb (=2x?). odd/even -24.0 dB.', ship=True),
 dict(id='724077', author='brucehep', title='Motorcycle Accelerate and Cruise 24-sec', bike='BMW F 800 GS Adventure - CONTRAST (360-deg twin)', relation='T360 (contrast)', cc=798,
      engine='as 641223', exhaust='stock (mic near exhaust)', scenario='accelerating through gears, cruise', dur=24.0, sr=44100, ch=1, lic=CC0,
      desc='microphone placed near the exhaust pipe of my BMW F800GSA motorcycle ... accelerating up through the gears and then settling to a cruise speed', q='Not order-analysed (non-stationary).', ship=True),
 dict(id='724078', author='brucehep', title='Motorcycle Accelerate and Cruise 28-sec', bike='BMW F 800 GS Adventure - CONTRAST (360-deg twin)', relation='T360 (contrast)', cc=798,
      engine='as 641223', exhaust='stock', scenario='accelerating through gears, cruise', dur=28.0, sr=44100, ch=1, lic=CC0, desc='as 724077 (28 s)', q='Not order-analysed.', ship=True),
 dict(id='632219', author='golovlev.sound', title='motorcycle, bmw, idle, underground, garage.wav', bike='unknown BMW motorcycle (model not stated)', relation='?', cc=None,
      engine='unknown', exhaust='unknown', scenario='idle in underground garage, reverberant', dur=30.3, sr=48000, ch=2, lic=CC0, desc='Bmw motorcycle engine idle. Background hum',
      q='Engine unknown (boxer twin likely); reverberant. Odd/even -2.4 dB at comb 19.2 Hz. Not usable as F 900 reference.', ship=False),
]
recs = []
for r in REC:
    o = orders(r['id'])
    slug = f"fs-{r['id']}"
    recs.append({
        'file': f"raw/sounds/{slug}/{r['id']}-hq.ogg", 'slug': slug, 'source': 'freesound.org', 'bike': r['bike'], 'relation': r['relation'],
        'engineCc': r['cc'], 'engine': r['engine'], 'exhaust': r['exhaust'], 'scenario': r['scenario'], 'durationS': r['dur'], 'sampleRate': r['sr'],
        'channels': r['ch'], 'codec': 'vorbis',
        'downloadedVariant': 'Freesound public HQ preview (OGG Vorbis); lossless original requires a Freesound login',
        'licence': r['lic'][0], 'licenceUrls': r['lic'][1], 'author': r['author'],
        'attribution': f"\"{r['title']}\" by {r['author']} (freesound.org/s/{r['id']}/), {r['lic'][0]}",
        'url': f"https://freesound.org/people/{r['author']}/sounds/{r['id']}/", 'originalDescription': r['desc'], 'qualityNotes': r['q'],
        'shippableInApp': r['ship'],
        'analysis': ({'json': f"references/sound-analysis/fs-{r['id']}.orders.json", 'script': '_scripts/twin_orders.py',
                      'segmentS': o['segmentS'], 'cycleFreqHz': o['cycleFreqHz'], 'rpmIf4Stroke': o['rpmIf4Stroke'],
                      'oddEvenEnergyRatio_dB': o['oddEvenEnergyRatio_dB'], 'cycleHarmonics_dB_k1_8': o['cycleHarmonics_dB_k1_16'][:8]} if o else None),
    })
# Theory: relative amplitude of cycle harmonic k for two equal pulses spaced 270 deg in a 720-deg cycle: |1+exp(i*2*pi*k*270/720)|
theory = {f'k{k}': round(abs(complex(1, 0) + complex(math.cos(2 * math.pi * k * 270 / 720), math.sin(2 * math.pi * k * 270 / 720))), 3) for k in range(1, 17)}
theory360 = {f'k{k}': round(abs(complex(1, 0) + complex(math.cos(2 * math.pi * k * 360 / 720), math.sin(2 * math.pi * k * 360 / 720))), 3) for k in range(1, 9)}
json.dump({'_meta': {'bike': 'BMW F 900 XR', 'searched': '2026-12-17: Freesound (text search f900, f 900, xr, f850, f750, bmw twin, 270 twin), Wikimedia Commons categories BMW F900XR/F900R/F850GS/F750GS; no freely licensed F 900 R/XR or F 750/850 GS recording found. YouTube/social: links only (see SOURCES.md).',
                         'relationCodes': {'T270': 'parallel twin with 270-deg crank (same 270/450 firing as the F 900)', 'T360': '360-deg parallel twin (contrast)', '?': 'engine unverified'},
                         'theoryPulseComb': {'note': 'derived: relative amplitude (max 2) of cycle harmonic k (engine order k/2) for two identical pulses 270 deg apart; k4 (2nd engine order) cancels completely, k8 is maximal, odd k (half orders) strong',
                                             'twin270': theory, 'twin360': theory360}},
           'recordings': recs}, open(os.path.join(OUT, 'RECORDINGS.json'), 'w'), indent=1, ensure_ascii=False)

EXH = {'_meta': {'schema': 'same as research/sounds/EXHAUSTS.json (stock/options/intake)', 'units': 'mm, kg, dB(A)',
                 'basis': 'oem = BMW document; fiche = dealer ETK fiche; maker = exhaust maker page; photo = measured on calibrated press photo P90579160 (references/sideview-2025-P90579160-points.json); est = estimate with pm; derived = computed'},
 'f900xr': {
  'stock': {
    'description': 'Twin headers leave the exhaust ports at the FRONT of the forward-inclined cylinder head, drop vertically in front of the engine, turn rearward under the crankcase into ONE silver under-engine box (pre-silencer + 3-way catalyst, part of the one-piece "Exhaust manifold" 18 51 8 394 361 EU5), then a short stainless underfloor rear silencer ("Rear muffler" 18 51 8 565 022) on the RIGHT, low behind the right footrest, with a dark faceted end cap (18 51 8 358 802) whose outlet points rearward just ahead of the rear axle. Two lambda sensors (cable 625 mm and 500 mm, 11 78 8 405 117 / 11 78 8 393 838). Manifold-to-silencer joint with clamp D=53 mm (18 51 8 553 721). Same P/Ns in the 2020-24 and 2025+ catalogues.',
    'layout': '2-into-1, single silencer RIGHT, underfloor', 'ports': 2,
    'geometry': {'header_od_mm': 42, 'header_len_mm': 650, 'collector_box_len_mm': 255, 'link_pipe_od_mm': 51, 'canister_len_mm': 510, 'canister_od_mm': 140, 'outlet_mm': 50,
                 'core': 'baffled (multi-chamber, not published)', 'packing': 'unknown', 'muffler_volume_l': 6.0, 'silencers': 1},
    'geometry_notes': {
      'header_od_mm': {'pm': 4, 'basis': 'est', 'source': 'photo proportion vs 120/70 front tyre; BMW publishes no pipe sizes'},
      'header_len_mm': {'pm': 150, 'basis': 'est', 'source': 'photo: port (approx. x 1.20, y 0.50 m) -> vertical run -> lowest bend (1.155, 0.226) -> box front (1.00, 0.19); per pipe to the box'},
      'collector_box_len_mm': {'pm': 40, 'basis': 'photo', 'source': 'pre_silencer_box_front/rear points x 1.002 / 0.747 m'},
      'link_pipe_od_mm': {'pm': 3, 'basis': 'fiche+est', 'source': 'fiche 18_1765 ref 11 Clamp D=53MM (clamp nominal diameter); pipe OD assumed ~2 mm under clamp size'},
      'canister_len_mm': {'pm': 40, 'basis': 'photo', 'source': 'silencer_body_front_lower (0.543, 0.160) to rear_upper_corner (0.120, 0.444): 0.509 m along its axis'},
      'canister_od_mm': {'pm': 25, 'basis': 'est', 'source': 'faceted non-round body; equivalent round diameter from side-view height'},
      'outlet_mm': {'pm': 10, 'basis': 'est', 'source': 'end cap opening not measurable in side view'},
      'muffler_volume_l': {'pm': 2.0, 'basis': 'derived', 'source': 'pi/4 x 0.14^2 x 0.45 m internal, minus walls'}},
    'materials': 'stainless steel headers, box and silencer (PK2019: "underfloor silencer system made of stainless steel"); silver/brushed finish, dark end cap',
    'weightKg': 6.8, 'weight_note': 'Rear silencer (slip-on part) as stated by SC-Project ("OEM 6.8 kg") and Mivv ("stock 6.80 kg") for the 2025 model; LeoVince implies 6.82 kg (3.29 kg + 7.78 lb saving); Akrapovic "-1.6 kg (21.6 %)" implies 7.41 kg incl. its link pipe. Treat 6.8 +/-0.4 kg as stock silencer. Full system weight not published.',
    'spark_arrestor': False,
    'dB': {'value': 92, 'method': 'stationary noise, ECE R41 (reference speed presumably 4250 rpm = 0.5 x 8500 rated); drive-by 77 dB(A)', 'source': 'https://www.motorradundreisen.de/motorraddatenbank/bmw/f-900-xr-11334.html (secondary database; official value is field U.1 of the registration certificate, not public)', 'verified': False},
    'sound': 'Uneven 270/450 firing: "loping" V2-like idle with strong half-order (odd cycle-harmonic) content, deep for a 900 twin; BMW press: "a particularly powerful, emotional sound - similar to that of a 90-degree V2 engine" (PK2019 p.9). 2025+ BMW-Akrapovic sports silencer option is louder/raspier (no dB published).',
    'sources': ['PK2019 pp. 9-10 (engine and silencer text)', 'fiche f-900-xr-0k21-0k23-ece 18_1765 and f-900-xr-25-0r01-0r03-ece 18_1765', 'references/sideview-2025-P90579160-points.json']},
  'options': [
    {'name': 'Akrapovic Slip-On Line (Titanium)', 'code': 'S-B9SO1-HAPLT (2020-2024, also listed as S-B9SO2-HAPLT; carbon-sleeve S-B9SO2-APC)', 'years': '2020-2024',
     'materials': 'titanium outer sleeve, stainless link pipe and pre-muffler, carbon end cap', 'weightKg': 5.8, 'weight_note': 'derived 7.41 - 1.6 kg; maker states -1.6 kg (21.6 %)',
     'gains': '+0.6 kW @ 7400 rpm, +0.6 Nm @ 7300 rpm (maker dyno)', 'homologation': 'EC/ECE type approved', 'dB': None, 'geometry': {'layout': 'underfloor right, replaces rear silencer only'},
     'sources': ['https://www.chromeburner.com/eu/en/akrapovic-slip-on-line-titanium-f900r-xr-2020-s-b9so1-haplt', 'https://www.rideapart.com/news/440836/bmw-f-900-new-akrapovic-exhaust/']},
    {'name': 'BMW Motorrad sports silencer (developed with Akrapovic), Original BMW Motorrad Accessories', 'code': 'fiche 77_1794 "Nachrüstung Abgasanlage" (retrofit exhaust system) in the 2025 catalogue; dealer lists no part rows', 'years': '2025+',
     'weight_note': 'approx. 1.2 kg lighter than stock (PK2024)', 'sources': ['PK2024 accessories section', 'press photo P90579142']},
    {'name': 'SC-Project Conic titanium slip-on', 'code': 'B36D-34T', 'years': '2025-2026', 'weightKg': 4.3, 'weight_note': 'maker: 4.3 kg vs OEM 6.8 kg',
     'gains': '+1.7 hp @ 6750 rpm (maker)', 'homologation': 'Euro 5+ approved, removable dB killer', 'geometry': {'canister': 'conical, round, titanium'},
     'sources': ['https://shop.sc-project.com/en/brands/bmw/f-900-xr-2025/b36d-34t-conic-titanium-exhaust']},
    {'name': 'Mivv X-M1 titanium slip-on', 'code': 'B.037.LC4T (also LC4B black, LDRX/LDRB Delta Race, LEC/LNC; C1 = cat-delete link; 2020 codes B.037.LEC / LC4B)', 'years': '2020-2026',
     'weightKg': 2.2, 'weight_note': 'maker: 2.20 kg vs stock 6.80 kg (2025 model)', 'gains': 'maker wheel dyno: stock 91.9 CV @ 9300 rpm / 74.9 Nm @ 5800; with Mivv 92.9 CV @ 9400 (wheel figures)',
     'homologation': 'Euro 5 approved (not for 35 kW version)', 'sources': ['https://mivv.com/en/exhaust/b-037-lc4t-bmw-f-900-xr-2025/', 'https://mivv.com/en/exhaust/b-037-lec-bmw-f-900-xr-2020/']},
    {'name': 'LeoVince Factory S Titanium slip-on', 'code': '14353STU (Parts Unlimited 1811-4146)', 'years': '2020-2026', 'weightKg': 3.29,
     'weight_note': 'maker: 7.25 lb, 7.78 lb lighter than OEM', 'dB': {'value': 93.0, 'method': 'stationary @ 4250 rpm with dB killer (maker)'}, 'homologation': 'not EPA compliant (US listing); EU version homologated', 'status': 'listed as discontinued (US)',
     'sources': ['https://www.leovince.com/en-us/product/1811-4146-factory-s-titanium-bmw-f-900-r-xr-a2-2020-2026']},
    {'name': 'Not yet checked', 'code': None, 'note': 'Arrow, Remus, GPR, Zard, HP Corse, Bodis, Wunderlich (site 403 to scripts) - follow-up'}],
  'intake': [
    {'item': 'Throttle bodies', 'value': '2 x 48 mm (one throttle housing assembly 13 54 8 564 772, electronic, ride-by-wire)', 'source': 'PK2019/PK2024 spec table "throttle valve 48"; fiche 13_1968'},
    {'item': 'Intake manifolds', 'value': '2 x 11 00 8 569 335, clamped to airbox with clamps D=61 mm, B=9 mm', 'source': 'fiche 11_6779, 13_1962'},
    {'item': 'Airbox / intake muffler', 'value': 'one airbox (13 71 8 404 341 MY2020-24, 13 71 8 404 342 MY2025+) under the tank, flat panel element 13 72 8 561 572, two intake snorkels left/right (13 71 8 558 947/948)', 'source': 'fiche 13_1962 (both catalogues)'},
    {'item': 'Intake sound', 'value': 'airbox volume and snorkel dimensions not published (gap); airbox P/N changed for 2025 (EU5+)', 'source': 'fiche diff'}],
 }}
json.dump(EXH, open(os.path.join(OUT, 'EXHAUSTS.json'), 'w'), indent=1, ensure_ascii=False)
print(len(recs), 'recordings;', len(EXH['f900xr']['options']), 'exhaust options (incl. not-checked placeholder)')
print(theory)
