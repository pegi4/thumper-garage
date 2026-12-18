# Build research/tomos/sounds/RECORDINGS.json (and print the Markdown table used in RECORDINGS.md) from the curated list
# below plus the analysis summaries in research/tomos/sounds/analysis/*.json.
# Run from research/tomos/sounds:  python3 -I _scripts/build_recordings.py > /dev/null
import json, os, glob

FS = 'https://freesound.org/s/{}/'
R = []
def add(**k): R.append(k)

# ---- A. Real Tomos engines -------------------------------------------------------------------------------------------
add(id='wws-tomos-colibri-special-d3', cls='A-tomos', bike='Tomos Colibri special D-3 racer (1959, 3-speed, Dell\'Orto 18; TMS collection)',
    family='misc_special', url='https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSColibrispecialD-3.ogg', licence='CC BY 4.0',
    attribution='Work With Sounds / Technical Museum of Slovenia, rec. Dušan Oblak 2014-12-18, CC BY 4.0',
    file='raw/misc_special/commons_WWS_MotorcycleTOMOSColibrispecialD-3.ogg', fetchedBy='misc_special task', analysis='wws-tomos-colibri-special-d3',
    use='Real Tomos 50 cc air-cooled racer, museum run-up: rev range, open-pipe brightness (centroid ~2.1 kHz)', ship=True)
add(id='wws-tomos-d7', cls='A-tomos', bike='Tomos D7 racer (7-speed, Dell\'Orto 22; TMS collection)', family='misc_special',
    url='https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSD7.ogg', licence='CC BY 4.0',
    attribution='Work With Sounds / Technical Museum of Slovenia, rec. Dušan Oblak 2014-12-18, CC BY 4.0',
    file='raw/misc_special/commons_WWS_MotorcycleTOMOSD7.ogg', fetchedBy='misc_special task', analysis='wws-tomos-d7',
    use='Real Tomos expansion-chamber racer: on-pipe revs to ~10.7k (derived), the best "ring-ding / on-pipe" target we have', ship=True)
add(id='wws-tomos-d9', cls='A-tomos', bike='Tomos D-9 racer (rotary disc, Dell\'Orto 22; TMS collection)', family='misc_special',
    url='https://commons.wikimedia.org/wiki/File:WWS_MotorcycleTOMOSD-9.ogg', licence='CC BY 4.0',
    attribution='Work With Sounds / Technical Museum of Slovenia, rec. Boštjan Troha 2014-03-18, CC BY 4.0',
    file='raw/misc_special/commons_WWS_MotorcycleTOMOSD-9.ogg', fetchedBy='misc_special task', analysis='wws-tomos-d9',
    use='Rotary-disc racer: brightest of the set (centroid ~2.5 kHz), rev range to ~9.3k (derived)', ship=True)
add(id='fs-787922', cls='A-tomos', bike='Tomos Automatic (tag "Tomos-automatic"; model not stated, NL: most likely A3/A35)', family='automatic_a3',
    url=FS.format(787922), licence='CC BY 4.0', attribution='"moped tomos automatic passing 259 PM 170218_1087" by klankbeeld (freesound.org/s/787922/), CC BY 4.0',
    conditions='author: credit klankbeeld + freesound.org; do NOT use in (royalty-free) stock material; do NOT put the raw file anywhere else (use inside the app only)',
    file='raw/automatic_a3/fs-787922-tomos-automatic-passing-hq.ogg', fetchedBy='automatic_a3 task', analysis='fs-787922-tomos-automatic-passby',
    use='Stock automatic cruising pass-by at ~50 m (MKH30/50 MS): steady-cruise firing rate, distance-filtered spectrum', ship=True)
add(id='fs-699628', cls='A-tomos', bike='"old Tomos motorcycle" (model unknown; Lokanja vas SI)', family='colibri_puch / apn (unknown)',
    url=FS.format(699628), licence='CC BY 4.0', attribution='"Old Tomos.wav" by dibko (freesound.org/s/699628/), CC BY 4.0',
    conditions='author: credit dibko + freesound.org; do NOT redistribute the raw file as stock material (use inside the app only)',
    file='raw/colibri_puch/fs_699628_preview-hq.mp3', fetchedBy='colibri_puch task', analysis='fs-699628-old-tomos',
    use='Stock old Tomos at a steady ~5300 rpm (derived, 88.5 Hz): stock-pipe timbre reference', ship=True)
add(id='fs-660112', cls='A-tomos', bike='"A Tomos 50cc moped passes by" inside a 290 s river-boulevard ambience (s-Hertogenbosch NL, 2022-06-28)',
    family='unknown (NL Tomos 50)', url=FS.format(660112), licence='CC BY 4.0',
    attribution='"summer river boulevard 1925PM 220628_0434" by klankbeeld (freesound.org/s/660112/), CC BY 4.0',
    file='raw/twostroke/fs_660112_1648170-hq.mp3 (PARTIAL: first ~201 s of 290 s; CDN returned 502 on resume)', fetchedBy='this task',
    analysis=None, use='Pass-by in real traffic ambience; time of the pass-by not located yet', ship=True)

# ---- B. 50 cc two-stroke proxies ------------------------------------------------------------------------------------
add(id='fs-140384', cls='B-50cc', bike='Gilera Runner SP50 2T scooter, "removed factory speed-limiters (some of them are in the exhaust)", mic ~1 inch above exhaust, auto-choke cold idle, revs, backfire',
    family='proxy: tuned/derestricted 50 cc with pipe', url=FS.format(140384), licence='CC0', attribution='lovretta, "Gilera Runner 2007 revs backfire cold idle" (freesound.org/s/140384/), CC0',
    file='raw/twostroke/fs_140384_581937-hq.mp3', fetchedBy='this task', analysis='fs-140384-gilera-runner-sp50',
    use='Close-mic 50 cc 2T: free revs to ~12.2-12.7k (frames 47-51 s, derived; octave check needed), cold-idle choke, backfire', ship=True)
add(id='fs-127592', cls='B-50cc', bike='Derbi GPR 50 Racing with Metrakit Pro race kit', family='proxy: race-kit 50 cc + expansion chamber',
    url=FS.format(127592), licence='CC0', attribution='ahnoj, "moped-start-go-return-stop.WAV" (freesound.org/s/127592/), CC0',
    file='raw/misc_special/fs_127592_127592_2321845-hq.mp3', fetchedBy='misc_special task', analysis='fs-127592-derbi-gpr50-metrakit',
    use='Race-kit 50 on a pipe: revs to ~13.2-13.6k (17-19 s, derived), idle and pull-away; tuned-kit target', ship=True)
add(id='fs-488695', cls='B-50cc', bike='Simson Schwalbe 50 cc 2T, fan-cooled, engine running', family='proxy: fan-cooled 1960s 50 cc (Colibri/APN class)',
    url=FS.format(488695), licence='CC BY 4.0', attribution='BockelSound, "Mofa - Schwalbe, Motorenlaufen.wav" (freesound.org/s/488695/), CC BY 4.0',
    file='raw/colibri_puch/fs_488695_preview-hq.mp3', fetchedBy='colibri_puch task', analysis='fs-488695-simson-schwalbe-run',
    use='Stock fan-cooled 50 cc, very clean firing (SHR -23.5 dB): stock APN/Colibri timbre proxy', ship=True)
add(id='fs-488696', cls='B-50cc', bike='Simson Schwalbe start/stop/centre stand', family='proxy', url=FS.format(488696), licence='CC BY 4.0',
    attribution='BockelSound, "Mofa - Schwalbe, Motor ein- und ausschalten, aufbocken.wav" (freesound.org/s/488696/), CC BY 4.0',
    file='raw/colibri_puch/fs_488696_preview-hq.mp3', fetchedBy='colibri_puch task', analysis=None, use='start / stop foley', ship=True)
add(id='fs-378347', cls='B-50cc', bike='Simson (Czech recording) idle', family='proxy', url=FS.format(378347), licence='CC0',
    attribution='13FPanska_Mikova_Adela, "13FMikovaA_simson volnoběh.wav" (freesound.org/s/378347/), CC0', file='raw/bt50_ctx/fs_378347_7020243-hq.mp3',
    fetchedBy='bt50_ctx task', analysis=None, use='idle', ship=True)
add(id='fs-378349', cls='B-50cc', bike='Simson running', family='proxy', url=FS.format(378349), licence='CC0',
    attribution='13FPanska_Mikova_Adela, "13FMikovaA_simson motor.wav" (freesound.org/s/378349/), CC0', file='raw/bt50_ctx/fs_378349_7020243-hq.mp3',
    fetchedBy='bt50_ctx task', analysis=None, use='running', ship=True)
add(id='fs-378350', cls='B-50cc', bike='Simson "nechce chytnout" (will not start)', family='proxy', url=FS.format(378350), licence='CC0',
    attribution='13FPanska_Mikova_Adela, "13FMikovaA_simson nechce chytnout.wav" (freesound.org/s/378350/), CC0', file=None,
    fetchedBy=None, analysis=None, use='kick attempts without firing (cranking compression); link only, not downloaded', ship=True)
add(id='fs-198614', cls='B-50cc', bike='vintage 50 cc Italian enduro moped start and ride-off', family='proxy (BT50/ATX class)', url=FS.format(198614),
    licence='CC BY 4.0', attribution='extrafonia, "start and go moped.wav" (freesound.org/s/198614/), CC BY 4.0', file='raw/colibri_puch/fs_198614_preview-hq.mp3',
    fetchedBy='colibri_puch task', analysis=None, use='kick start, ride-off', ship=True)
add(id='fs-198613', cls='B-50cc', bike='"a vintage moped i recorded in italian countryside, 50 cc enduro" (starting)', family='proxy (BT50/ATX class)',
    url=FS.format(198613), licence='CC BY 4.0', attribution='extrafonia, "starting vintage moped.wav" (freesound.org/s/198613/), CC BY 4.0',
    file='raw/twostroke/fs_198613_948861-hq.mp3', fetchedBy='this task', analysis=None, use='start attempts, idle', ship=True)
add(id='fs-78651', cls='B-50cc', bike='Trac moped idling', family='proxy', url=FS.format(78651), licence='CC BY 4.0',
    attribution='JustinBW, "Moped Motor.wav" (freesound.org/s/78651/), CC BY 4.0', file='raw/colibri_puch/fs_78651_preview-hq.mp3', fetchedBy='colibri_puch task',
    analysis='fs-78651-trac-moped-idle', use='idle ~2760 rpm (derived, 46 Hz)', ship=True)
add(id='fs-166717', cls='B-50cc', bike='moped driving by (street, Zoom H2n)', family='proxy', url=FS.format(166717), licence='CC0',
    attribution='Bradovic, "Moped driving by" (freesound.org/s/166717/), CC0', file='raw/apn/fs_166717-hq.mp3', fetchedBy='apn task',
    analysis='fs-166717-moped-driving-by', use='pass-by', ship=True)
add(id='commons-moped-driving-by', cls='B-50cc', bike='moped driving by (2007)', family='proxy', url='https://commons.wikimedia.org/wiki/File:Moped_driving_by.ogg',
    licence='Public domain', attribution='stephan, "Moped driving by.ogg" (Wikimedia Commons), public domain', file='raw/apn/commons_Moped_driving_by.ogg',
    fetchedBy='apn task', analysis=None, use='pass-by', ship=True)
add(id='fs-3185', cls='B-50cc', bike='passing moped, closest ~12 ft, omni ECM8000', family='proxy', url=FS.format(3185), licence='CC0',
    attribution='Pingel, "PassingMoped01.wav" (freesound.org/s/3185/), CC0', file='raw/twostroke/fs_3185_2211-hq.mp3', fetchedBy='this task', analysis=None,
    use='measurement-mic pass-by (Doppler, level vs distance)', ship=True)
add(id='fs-523959', cls='B-50cc', bike='moped pass-by, city', family='proxy', url=FS.format(523959), licence='CC0',
    attribution='lartti, "moped pass by.wav" (freesound.org/s/523959/), CC0', file='raw/twostroke/fs_523959_1654547-hq.mp3', fetchedBy='this task', analysis=None,
    use='pass-by', ship=True)
add(id='fs-509522', cls='B-50cc', bike='scooter drive-by, country road, mono (make unknown)', family='proxy', url=FS.format(509522), licence='CC0',
    attribution='nickpursehouse, "Scooter drive by .wav" (freesound.org/s/509522/), CC0', file='raw/twostroke/fs_509522_1665834-hq.mp3', fetchedBy='this task',
    analysis=None, use='pass-by (2T or 4T not stated)', ship=True)
add(id='fs-336549', cls='B-50cc', bike='"Motorcycle (50 cc or 125cc) changing gear and passing by" (Barcelona street)', family='proxy (manual gearbox shift)',
    url=FS.format(336549), licence='CC BY 4.0', attribution='nhaudio, "motorcycle" (freesound.org/s/336549/), CC BY 4.0', file='raw/twostroke/fs_336549_3017701-hq.mp3',
    fetchedBy='this task', analysis=None, use='gear change on a small bike in a street canyon', ship=True)
add(id='fs-751727', cls='B-50cc', bike='old Solex (friction-drive 49 cc 2T) passes and brakes', family='proxy (tiny, low-power 2T)', url=FS.format(751727),
    licence='CC0', attribution='nicotep, "Solex pass by brake" (freesound.org/s/751727/), CC0', file='raw/twostroke/fs_751727_7529214-hq.mp3', fetchedBy='this task',
    analysis=None, use='lowest-power 2T reference', ship=True)
add(id='fs-591372', cls='B-50cc', bike='Aprilia SR-50 starting', family='proxy (CVT 2T scooter)', url=FS.format(591372), licence='CC0',
    attribution='dif1891, "Aprilla SR-50 ( scooter sound )" (freesound.org/s/591372/), CC0', file='raw/misc_special/fs_591372_591372_13278369-hq.mp3',
    fetchedBy='misc_special task', analysis=None, use='CVT scooter start', ship=True)
add(id='fs-705810', cls='B-50cc', bike='50 cc scooter, suburban night NL', family='proxy', url=FS.format(705810), licence='CC BY 4.0',
    attribution='klankbeeld, "scooter 50cc suburban night NL 2 .07AM 230821_0615" (freesound.org/s/705810/), CC BY 4.0',
    file='raw/misc_special/fs_705810_705810_1648170-hq.mp3', fetchedBy='misc_special task', analysis=None, use='distant pass-by at night', ship=True)
add(id='fs-622408', cls='B-50cc', bike='slow 50 cc scooter, street', family='proxy', url=FS.format(622408), licence='CC BY 4.0',
    attribution='klankbeeld, "slow 50c scooter street 200420_0157.wav" (freesound.org/s/622408/), CC BY 4.0', file='raw/misc_special/fs_622408_622408_1648170-hq.mp3',
    fetchedBy='misc_special task', analysis=None, use='part-load street', ship=True)
add(id='fs-868284', cls='B-50cc', bike='"Loud motorcycle starting and crawling past" (tags moped; make unknown; phone recording)', family='proxy (unknown)',
    url=FS.format(868284), licence='CC0', attribution='Mihacappy, "loud_bike.wav" (freesound.org/s/868284/), CC0', file='raw/twostroke/fs_868284_10594370-hq.mp3',
    fetchedBy='this task', analysis=None, use='only if it proves to be a 2T (listen first)', ship=True)

# ---- C. Larger / other two-strokes (pipe dynamics, part-load behaviour) ---------------------------------------------
add(id='fs-175964', cls='C-2T-other', bike='Yamaha DT(R) 125 2T enduro, kick start and tick-over, courtyard', family='proxy (BT50/CTX enduro with pipe)',
    url=FS.format(175964), licence='CC0', attribution='kristian321, "Motocross bike starting and ticking over" (freesound.org/s/175964/), CC0',
    file='raw/twostroke/fs_175964_3242310-hq.mp3', fetchedBy='this task', analysis='fs-175964-yamaha-dtr125', use='kick start + idle of a piped 2T enduro', ship=True)
add(id='fs-148868', cls='C-2T-other', bike='Honda CRM 250 2T dirt bike, onboard ride/pull-away', family='proxy (on-pipe dynamics, onboard)', url=FS.format(148868),
    licence='CC0', attribution='martian, "motorbike crm 250 cc onboard ride pullaway.wav" (freesound.org/s/148868/), CC0', file='raw/twostroke/fs_148868_84709-hq.mp3',
    fetchedBy='this task', analysis='fs-148868-honda-crm250-onboard', use='onboard pull-away through the powerband', ship=True)
add(id='fs-675214', cls='C-2T-other', bike='vintage 2-stroke dirt bike (optical/mag Hollywood effect)', family='proxy', url=FS.format(675214), licence='CC0',
    attribution='craigsmith, "S22-11 2-Stroke dirt bike; small motorcycle.wav" (freesound.org/s/675214/), CC0', file='raw/bt50_ctx/fs_675214_2524442-hq.mp3',
    fetchedBy='bt50_ctx task', analysis=None, use='vintage small 2T', ship=True)
add(id='fs-168847', cls='C-2T-other', bike='1938 Express SL 102, 98 cc Sachs 2T: fuel cock, tickle, two kicks, idle, two blips, decompressor stop',
    family='proxy (pre-war Puch/Colibri ancestor class)', url=FS.format(168847), licence='CC0', attribution='AchimEngels, "Engine run / Motor-Lauf" (freesound.org/s/168847/), CC0',
    file='raw/twostroke/fs_168847_3066717-hq.mp3', fetchedBy='this task', analysis='fs-168847-express-sl102-98cc-1938',
    use='slow idle ~2000 rpm (derived), decompressor shut-down: the old-moped "putt-putt"', ship=True)
add(id='fs-158891', cls='C-2T-other', bike='Vespa PX 200 2T (rotary valve), onboard, "exhaust had a rusted hole"', family='proxy (part-load cruise, onboard)',
    url=FS.format(158891), licence='CC0', attribution='druki, "Vespa Scooter PX 200 GS old exhaust wav" (freesound.org/s/158891/), CC0',
    file='raw/twostroke/fs_158891_2559395-hq.mp3 (PARTIAL: first ~195 s of 304.5 s; CDN returned 502 on resume)', fetchedBy='this task',
    analysis='fs-158891-vespa-px200-onboard', use='part-throttle cruising, starter, switch-off', ship=True)
add(id='fs-448130', cls='C-2T-other', bike='Vespa (model unknown) start and drive', family='proxy', url=FS.format(448130), licence='CC0',
    attribution='derjuli, "Vespa Driving" (freesound.org/s/448130/), CC0', file='raw/twostroke/fs_448130_2573247-hq.mp3', fetchedBy='this task', analysis=None,
    use='only if 2T (listen first)', ship=True)
add(id='fs-508846', cls='C-2T-other', bike='two-stroke chainsaw: start, revving, kill (24/96 PCM-M10)', family='proxy (no-load small 2T, 4-stroking)',
    url=FS.format(508846), licence='CC0', attribution='AugustSandberg, "Chainsaw" (freesound.org/s/508846/), CC0', file='raw/twostroke/fs_508846_1934171-hq.mp3',
    fetchedBy='this task', analysis='fs-508846-chainsaw', use='rich no-load 4-stroking and blip dynamics of a tiny 2T', ship=True)

# ---- D. Found, NOT downloaded (licence or relevance) ----------------------------------------------------------------
for sid, who, title, lic, why in [
    (587858, '1andraco1', '2stroke_kickover.wav (Komar)', 'CC BY-NC 4.0', 'non-commercial'),
    (587860, '1andraco1', '5sec_2strokekick.wav (Komar)', 'CC BY-NC 4.0', 'non-commercial'),
    (161399, 'Tuben', 'Old moped', 'CC BY-NC 3.0', 'non-commercial'),
    (270, 'hanstimm', 'BROMMER.aiff', 'CC BY-NC', 'non-commercial'),
    (271, 'hanstimm', 'BROMMER1.aiff', 'CC BY-NC', 'non-commercial'),
    (22041, 'Charel Sytze', 'brommer.mp3', 'CC BY 3.0', 'downloadable; make unknown, weak relevance'),
    (486461, 'jayrope', 'Noise pollution - Twin-stroke sand buggies (Trabant)', 'CC BY-NC', 'non-commercial; twin'),
    (412819, 'blukotek', 'two-stroke Trabant engine 01.wav', 'CC0', 'car twin, not a moped'),
    (553396, 'klankbeeld', 'motocross ambience NL160522_03', 'CC BY 4.0', 'large MX bikes; downloaded by bt50_ctx task: raw/bt50_ctx/fs_553396_1648170-hq.mp3'),
    (148855, 'martian', 'motorbike crm 250cc kick start rev engine.wav', 'CC BY 4.0', 'link only (bt50_ctx task)'),
    (192354, 'driet', 'Solex30sek.mp3', 'CC BY', 'Solex; not fetched'),
    (608668, 'klankbeeld', 'solex mopeds pass voices', 'CC BY 4.0', 'group of Solex, long ambience'),
    (237146, 'GiovanniProvenzale', 'Vespa Piaggio passing 01.wav', 'CC BY', 'Vespa (2T/4T unknown)'),
]:
    add(id=f'fs-{sid}', cls='D-not-downloaded' if sid != 553396 else 'D-weak', bike=title, family='-', url=FS.format(sid), licence=lic, attribution=f'{who}, "{title}"', file=('raw/bt50_ctx/fs_553396_1648170-hq.mp3' if sid == 553396 else None),
        fetchedBy=None, analysis=None, use=why, ship=('NC' not in lic))

# attach analysis summaries
for r in R:
    a = r.get('analysis')
    if a and os.path.exists(f'analysis/{a}.json'):
        r['analysisSummary'] = json.load(open(f'analysis/{a}.json'))['summary']
        r['analysisNote'] = ('derived (_scripts/analyse_2t.py): rpm = 60 x f0 assumes one firing per revolution and no octave error; '
                             'not verified by listening')
out = dict(compiled='2026-12-17', task='tomos-2stroke-sound', policy='CC0 / CC BY / public domain: HQ previews downloaded (public CDN, no login); '
           'NC licences and YouTube/social: links only. Files are untrusted data, decoded only by ffmpeg in analyse_2t.py.', recordings=R)
json.dump(out, open('RECORDINGS.json', 'w'), indent=1, ensure_ascii=False)
for r in R:
    s = r.get('analysisSummary')
    a = ''
    if s and s.get('f0_p10_p50_p90_Hz'):
        f = s['f0_p10_p50_p90_Hz']; c = s['centroid_p10_p50_p90_Hz']; h = s['shr_p10_p50_p90_dB']
        a = f"{f[0]:.0f}/{f[1]:.0f}/{f[2]:.0f} Hz = {60*f[0]:.0f}/{60*f[1]:.0f}/{60*f[2]:.0f} rpm; cen {c[1]:.0f} Hz; SHR {h[1]:.0f}/{h[2]:.0f} dB"
    print(f"| `{r['id']}` | {r['bike']} | {r['licence']} | {'yes' if r.get('file') else 'no'} | {a} | {r['use']} |")
print(len(R), 'records')
