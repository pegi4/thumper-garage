#!/usr/bin/env python3
"""Build research/sounds/yt/tomos-apn6.json and tomos-apn4.json (metadata + measurements only, no audio).

usage: python3 -I apn_build_json.py <meta_dir> <seg_dir> <scan_dir> <out_dir>
  meta_dir: yt-dlp --skip-download -J output per video id (<id>.json; parsed as JSON data only)
  seg_dir : apn_analyse.py seg outputs (<id>.json); scan_dir: apn_analyse.py scan outputs (<id>.json)
Grades and the exhaust / mic notes below are the analyst's judgement (task yt-tomos-apn, 2026-12-17); the mic position
is INFERRED from the audio metrics and the title, it was not seen in the video.
"""
import sys, json, os
import numpy as np

meta_dir, seg_dir, scan_dir, out_dir = sys.argv[1:5]

GRADING = ("A = engine dominant (scan comb confidence q50 >= ~1.8 or firing-template NCC p50 >= ~0.75 with >= 80 % reliable "
           "cycles), no clipping, no handling/speech flux, steady mic: usable as a hard target for rpm, firing regularity and "
           "band shape. B = usable for rpm and coarse spectrum, but weaker periodicity (idle irregularity or noise), distant/"
           "muffled mic, wind or short. C = do not use for targets (clipping, handling noise / probable speech, very low level).")

# videoId -> annotation. seg grades follow the order of apn_segments.txt
ANN = {
 # ------------------------------------------------------------------ APN 6 family
 'JH3B3QIavpo': dict(bike='tomos-apn6', model='APN 6 (1982, "original")', exhaust='stock (title: "original"; not otherwise stated)',
     mic='handheld, near the bike (inferred)', grades=['B', 'B'],
     notes='0-4.7 s very quiet (-46 dB) then a 30 dB step: mic/camera moved or engine started off-screen; use 5 s onward. '
           'Idle is irregular (SHR -4..-6 dB, template NCC 0.44-0.51): typical 2T idle with skipped/weak firings.'),
 'ygjoeflnCi8': dict(bike='tomos-apn6', model='APN 6 ("Standard")', exhaust='stock ("Standard")', mic='handheld, close (inferred)',
     grades=['B', 'B', 'B', 'B'], notes='Idle ~2200 rpm with two free-rev blips to ~4500-5000 rpm (scan peaks 4800-5000).'),
 'Bt_Sy7ssfyk': dict(bike='tomos-apn6', model='APN 6 1984', exhaust='not stated; engine stock per description (Bing 12, 38 mm piston, standard crank, 4-speed) -> treated as stock',
     mic='onboard POV camera on the rider (title "POV Drive")', grades=['A', 'A', 'B', 'A', 'A', 'B'],
     notes='Best stock riding reference. WOT in top gear holds 5800-6200 rpm and peaks at ~7150 rpm (119-125 s), consistent with '
           'the TN top speed 48 km/h. 0-38 s is a quiet pre-ride part (level -50 dB), not analysed. Gear changes visible as rpm drops '
           'at ~77, ~92 and ~126 s. Same channel as hV2FabhQuY8 (probably the same bike, unverified).'),
 'hV2FabhQuY8': dict(bike='tomos-apn6', model='APN 6 (probably the 1984 bike of Bt_Sy7ssfyk, same channel)', exhaust='not stated (assumed stock)',
     mic='handheld, near the bike (inferred)', grades=['B', 'B', 'A', 'B'],
     notes='Cold start: 3-8 s early blips (track 7000-8500 rpm, low confidence), warm-up fast idle ~2300 rpm (43-60 s) settling to '
           '~1900 rpm (88-99 s, clean). 99.5-110.5 s: unloaded free-rev blips, scan peaks 8400-10500 rpm (derived, octave not verified).'),
 'iUGm-vXl2qs': dict(bike='tomos-apn6', model='APN 6', exhaust='A/B: MF Power vs original exhaust (title). First half assumed MF Power, second half original',
     mic='handheld, similar position in both halves (inferred)', grades=['A', 'B', 'B', 'B', 'A'],
     notes='Assignment of halves is from the title order plus the first half being ~5 dB louder and brighter (centroid 0.8-2.2 kHz vs '
           '0.6-1.8 kHz): medium confidence. 25-30 s is a cut (-60 dB). Segments 1-2 = MF Power, 3-5 = original.',
     segExhaust=['MF Power (assumed)', 'MF Power (assumed)', 'original (assumed)', 'original (assumed)', 'original (assumed)']),
 'rKGcTWPoIcY': dict(bike='tomos-apn6', model='APN 6 / APN 4 engine, original', exhaust='Tomos SL 50 and SLC 50 exhausts on an original APN engine (bent header, extra gaskets). Which sweep is which pipe is not stated in the metadata',
     mic='dyno room, fixed mic/camera near the bike (inferred)', grades=['A', 'A', 'B', 'B', 'B', 'B'],
     notes='Two clean WOT dyno sweeps (~5000 -> 7250 and 5070 -> 7450 rpm) with run-down after each; idle on the roller between runs. '
           'Brightest stock-engine spectra of the set (1-2 kHz band +2 dB re firing band). Sweep 1 / sweep 2 = SL 50 / SLC 50 in some order.'),
 'lE24ojNPZzY': dict(bike='tomos-apn6', model='APN 50 cc (original engine)', exhaust='Laser and MF Power (model 1) exhausts; order not stated, assumed Laser first (title order)',
     mic='dyno room, fixed mic (inferred)', grades=['B', 'A', 'B', 'B'],
     notes='Two WOT dyno sweeps from ~3000 to 7400-7700 rpm. 40-58 s and 97-107 s are exhaust-swap / handling parts (shape flux up to 15), '
           'not analysed. Second sweep reaches 7700 rpm and has the clearer firing (q 2.1, SHR -17.6 dB).',
     segExhaust=['Laser (assumed)', 'MF Power (assumed)', 'Laser (assumed)', 'MF Power (assumed)']),
 '7wLEWqYh78w': dict(bike='tomos-apn6', model='APN 6', exhaust='MF Power exhaust', mic='handheld close to the tailpipe (inferred: very high centroid 2-4 kHz)',
     grades=['A', 'B', 'B'], notes='Digital silence 0-5 s and 30-34 s. Fast idle 2580 rpm very regular (NCC 0.93), then lower idle and '
           'a blip (segment p90 5700 rpm; one low-confidence scan frame at 7700 rpm).'),
 'pcpYtgGuOcA': dict(bike='tomos-apn6', model='APN 6 heavily tuned', exhaust='JJ systems tuning exhaust (expansion chamber) matched to ports; Italkit Gilardoni 74 cc reed-valve kit, modified ports, Dell\'Orto 24, Kokusan ignition, gearing 14-32',
     mic='onboard (camera on the bike / rider), at speed (inferred)', grades=['A', 'A', 'B', 'B'],
     notes='The author states "Top speed 105 km/h at 10500 rpm"; our 2T track gives 9460-10170 rpm (p10-p90, 22-34 s) and peaks of 10600 rpm in the scan: '
           'independent confirmation of rpm = 60 x f0 and of the absence of octave errors. Strong wind rumble below 200 Hz at speed '
           '(LF non-harmonic ratio +14 dB): use for firing timing and harmonic structure, not for low-band level.'),
 'Dv_l3DuCbLs': dict(bike='tomos-apn6', model='APN 6', exhaust='not stated', mic='handheld, rider rides away from the camera (inferred: level falls 23 dB in 23-37 s)',
     grades=['C', 'A', 'A'], notes='0-10 s distant/quiet idle with handling noise. 10.5-17.5 s rev-up, 23.5-37 s pull-away / ride-away at 4000-5400 rpm '
           'with very regular firing (NCC 0.93, robust period jitter 0.55 %).'),
 # ------------------------------------------------------------------ APN 4 / 4MS / 7 relatives
 'Nbd_mPxnQrY': dict(bike='tomos-apn4', model='APN 4 1981', exhaust='not stated; rebuilt engine with L 39.5 mm (oversize) piston',
     mic='very close, overloaded (inferred)', grades=['C'], notes='Cold start; 4.8 % of samples clipped once running (12 s onward): reject for spectra.'),
 '9RMF4w830Y8': dict(bike='tomos-apn4', model='Colibri APN 4 1975 (TOMOS Klub)', exhaust='not stated (club restoration, probably original)',
     mic='handheld, close (inferred, bright: centroid 3.4-5 kHz)', grades=['B', 'B', 'B'],
     notes='1-15 s quiet (-45 dB, hiss-dominated), engine idle from ~16 s at a steady ~2500 rpm with clean harmonic spectrum (SHR -17.6 dB) '
           'but irregular firing energy (7.7 % weak firings, lag-1 correlation -0.31: alternating strong/weak).'),
 'CBCJLKcPJtI': dict(bike='tomos-apn4', model='APN 4 L 1977 (for sale)', exhaust='not stated', mic='handheld (inferred)', grades=['B'],
     notes='Short steady idle ~2440 rpm.'),
 '4G75SBbTH5Y': dict(bike='tomos-apn4', model='APN 4', exhaust='not stated', mic='distant or covered mic (inferred: centroid 220-400 Hz, HF bands -15..-21 dB)',
     grades=['B', 'C', 'B'], notes='Muffled. Idle 1700-2100 rpm and irregular blips.'),
 'Ybs_4xH9sYs': dict(bike='tomos-apn4', model='APN 4MS', exhaust='not stated', mic='handheld; moves closer after 16 s (inferred)',
     grades=['A', 'B'], notes='Clean idle ~2200 rpm (NCC 0.81, 99.6 % reliable cycles): best APN 4 idle target.'),
 'IPMNb8Tz0DY': dict(bike='tomos-apn4', model='APN 4', exhaust='Laser exhaust + Dell\'Orto carburettor (title)', mic='handheld, close (inferred)',
     grades=['C', 'B', 'B'], notes='0-30 s low level with handling-type flux (p90 5.5): reject. 31-102 s idle ~1900 rpm and blips to 3000-3600 rpm; '
           '0.1-0.4 % clipped samples in the louder part.'),
 'NfqaaA2tv3E': dict(bike='tomos-apn4', model='APN 4', exhaust='Tomos 15 SL ("T15 SL") silencer on a welded APN header; uploader says it is quiet with a nice tone',
     mic='handheld; close to the tailpipe after 54 s (inferred: centroid 2-4 kHz)', grades=['B', 'B', 'C'],
     notes='Long steady idle ~1770 rpm. 54-77 s blips with the mic at the outlet; firing template unreliable (NCC 0.31).'),
 '-kkn2iNqyz4': dict(bike='tomos-apn4', model='APN 4', exhaust='Master Racing exhaust', mic='very close, loud (inferred)', grades=['C', 'C'],
     notes='Very loud recording (-11 dBFS RMS), 0.2 % clipped samples and weak periodicity (NCC 0.36): qualitative only (bright: '
           'bands 0.5-8 kHz +12..+15 dB re firing band).'),
 'x5J927Fq-rE': dict(bike='tomos-apn4', model='APN 7', exhaust='not stated', mic='handheld, close (inferred)', grades=['B', 'B', 'B', 'B', 'B', 'B'],
     notes='High idle ~3150-3300 rpm. At 27-30.6 s and 44-45.5 s the scan locks to half the firing rate (SHR -3..-4 dB): period-2 '
           'episodes (4-stroking / alternate weak firing) at idle. Firing template NCC only 0.36-0.46: treat jitter values as upper bounds.'),
 'fWGVwiKjYZY': dict(bike='tomos-apn4', model='APN 7', exhaust='not stated', mic='handheld, close (inferred)', grades=['A', 'B', 'A'],
     notes='Very clean idle at ~3100 rpm (scan q 3.0, SHR -23 dB, robust period jitter 1.3 %): the most regular idle in the set.'),
}

REJECTED = {
 'nM8aHm09BgA': dict(bike='tomos-apn6', reason='description declares a music track ("Muzikica: Firelight - Kubbi"); stock silencer with the damper insert removed. '
                     'Audio downloaded for a music-detector test, then deleted; not analysed further.'),
 'PnT4Q_Gqg-o': dict(bike='tomos-apn6', reason='"TOMOS APN6 1984 COLD START": YouTube says "This video is not available" (metadata fetch failed).'),
 've76BSVNiTY': dict(bike='tomos-apn4', reason='"Tomos apn 4s": not available.'),
}

# promising candidates seen in the searches but not downloaded (cap of ~10 per bike)
NOT_DOWNLOADED = {
 'tomos-apn6': [
  ('yc5UDdqFU4I', 'Gilardoni 74 + JJ systems "PURE SOUND" (same bike as pcpYtgGuOcA, standing)'),
  ('5xaC54wgcsY', 'Gilardoni 74 + JJ systems acceleration uphill (same bike)'),
  ('1aS8m-pGH_k', 'APN6 POV in mud with MF Power (836 s)'), ('01LDge0VR4I', 'ride with MF Power (627 s)'),
  ('QzBxosIfTFk', 'first start with Laser exhaust'), ('s76H8GtZaLk', 'Laser exhaust'), ('dzzsMZY-730', 'Master exhaust'),
  ('Sme5hNbE-Ck', 'Stealth Tuning short exhaust pipe test'), ('YVMfHKdG5fs', 'exhaust sound (2010)'), ('KgA47RGaPj0', 'APN 6 sound'),
  ('B54c-UJ7zJE', 'APN 6 sound'), ('Rg3hiOKRNOU', 'cold start'), ('iKW2hjw8oMc', 'cold start at -9 C'), ('EKhbpbPqnxw', 'cold start'),
  ('cSD-US6iMJQ', 'APN 6S start and warm-up'), ('7fCQl62lpjY', 'APN 6S test ride'), ('PJs-0hKgBww', 'APN 6S ride, lightly modified'),
  ('Im4o4Y8ESQw', 'test ride (304 s)'), ('MWEFW2aW-5A', 'APN6S 2003 running'), ('tWj9k7fcCEE', 'APN 95 cc tuned 18 HP dyno + ride-by')],
 'tomos-apn4': [
  ('AsRCPWApfyo', 'APN 4H restoration, Starodobnik TV (probably narration)'), ('Ohe6TJus1p4', 'APN 4 E90'),
  ('h8BTsVXRHCs', 'APN 4S, Dell\'Orto'), ('xSNCk4PO64E', 'APN 4'), ('OkRihqGgAlQ', 'APN with SL Kantor exhaust'),
  ('uUNPt6dkccA', 'APN-SL'), ('8seZMlWsX_M', 'APN junior 50 cc'), ('tY8AWtOOzV8', 'APN 7 1986'), ('W_U7HZcvGyc', 'APN 7')],
}

QUERIES = ['Tomos APN 6', 'tomos apn 6 zvok', 'tomos apn6 original izpuh', 'tomos apn 6 stock exhaust sound', 'tomos apn 6 cold start',
           'tomos apn 6 ride onboard', 'tomos apn 4 zvok', 'tomos apn 4', 'tomos apn 6s sound', 'tomos apn 7',
           'tomos apn 6 originalni auspuh', 'tomos apn 6 vožnja', 'tomos apn6 auspuff original', 'tomos apn 4 original auspuh vožnja',
           'tomos apn 6 standard', 'tomos apn 6 4 brzine', 'tomos apn 6s alpino ride']

def r(v, n=1):
    return None if v is None else round(float(v), n)

def scan_stats(track, t0, t1):
    R = [x for x in track if t0 <= x['t'] <= t1]
    if not R: return {}
    a = lambda k: np.array([x[k] for x in R], float)
    return dict(combQ_p50=r(np.median(a('q')), 2), shr_p50_dB=r(np.median(a('shr'))), shapeFlux_p90=r(np.percentile(a('flux'), 90)),
                lfNonHarmonic_p50_dB=r(np.median(a('lfNhr'))), level_p10_p90_dBFS=[r(np.percentile(a('lvl'), 10)), r(np.percentile(a('lvl'), 90))])

KEEP = ('f0Hz_p10_p50_p90', 'rpm_p10_p50_p90', 'f0Trend', 'levelDbfs', 'clipFracPct', 'crestFactorDb', 'firingBandHz', 'bands_dB_re_firing',
        'centroidHz', 'centroidOverF0', 'hfShareAbove2k_dB', 'harmonics_dB_re_max', 'shr_dB', 'strongestHarmonic', 'nCycles', 'cycleNccP50',
        'reliableCycleFracPct', 'periodJitterPct', 'periodJitterStdPct', 'periodJitterLocalPct', 'firingEnergyJitterPct_hf',
        'firingEnergyJitterPct_lowband', 'firingRmsJitterPct_lowband', 'firingEnergyLag1Corr', 'weakFiringFracPct', 'alternationIndex',
        'envShape', 'cycleCrestDb_p50', 'shapeFlux40ms_p50', 'lfNhr_dB', 'steadyF0')

out = {'tomos-apn6': [], 'tomos-apn4': []}
for vid, an in ANN.items():
    m = json.load(open(os.path.join(meta_dir, vid + '.json')))
    sg = json.load(open(os.path.join(seg_dir, vid + '.json')))
    sc = json.load(open(os.path.join(scan_dir, vid + '.json')))
    segs = []
    for i, s in enumerate(sg['segments']):
        seg = dict(t0=s['t0'], t1=s['t1'], condition=s['label'], grade=an['grades'][i],
                   rpm_p10_p50_p90=s['rpm_p10_p50_p90'], exhaust=(an.get('segExhaust') or [None] * 99)[i])
        if seg['exhaust'] is None: del seg['exhaust']
        met = {k: s[k] for k in KEEP if k in s}
        met['scan'] = scan_stats(sc['track'], s['t0'], s['t1'])
        seg['metrics'] = met
        segs.append(seg)
    desc = (m.get('description') or '').replace('\n', ' ').strip()
    out[an['bike']].append(dict(
        videoId=vid, url='https://www.youtube.com/watch?v=' + vid, title=m.get('title'), channel=m.get('channel'),
        uploadDate=m.get('upload_date'), durationS=m.get('duration'), descriptionExcerpt=desc[:300],
        model=an['model'], exhaustMods=an['exhaust'], micPosition=an['mic'], notes=an['notes'],
        localAudio=f"research/sounds/yt-raw/{an['bike']}/{vid}.<ext> (gitignored, never committed or shipped)",
        fileQuality=dict(clipFracPct=sc['summary']['clipFracPct'], levelJumpsAtSteadyF0=sc['summary']['levelJumpsSteadyF0']),
        segments=segs))

COMMON = dict(
    generatedBy='task yt-tomos-apn (2026-12-17); scripts research/sounds/scripts/yt/apn_analyse.py (scan + seg), apn_segments.txt, '
                'apn_build_json.py; synthetic self-test apn_selftest.py',
    purpose='Local measurement targets for the physical two-stroke sound model (spectra, rpm, firing texture). YouTube audio is never '
            'committed, shipped or copied into public/. Metadata and derived numbers only.',
    rpmAssumption='2-stroke single, one firing per revolution: rpm = 60 x f0. Cross-check: pcpYtgGuOcA author states 105 km/h at '
                  '10500 rpm, measured up to 10600 rpm; Bt_Sy7ssfyk stock WOT top gear 6000-7150 rpm vs TN top speed 48 km/h.',
    methods=dict(
        f0='Viterbi-smoothed harmonic comb (k = 1..30 on the whitened spectrum minus half-harmonics) plus the same comb on the '
           'spectrum of the 150 Hz-3 kHz Hilbert envelope; 0.4 s window, 0.1 s hop (scan) / 0.3 s, 0.05 s (segments).',
        bands='Welch PSD (8192, Hann). bands_dB_re_firing = band power re the firing band [0.5 f0, 3.5 f0] (median f0 of the segment). '
              'Phone/camera mics roll off below ~100-150 Hz, so at idle (f0 25-40 Hz) the firing band is under-recorded and the '
              'higher bands read high (+5..+15 dB). Compare like with like (idle with idle, WOT with WOT, same mic class).',
        cycles='Firing-by-firing tracking: mean-cycle template (20 Hz-3 kHz band) + normalised cross-correlation, sequential, search '
               '+-25 % of a period. periodJitterPct = robust (MAD) std of period / 9-cycle moving average; periodJitterLocalPct = '
               'mean |P_i - P_i-1| / mean P; firingRmsJitterPct_lowband = robust CV of per-firing RMS / 9-cycle trend; '
               'firingEnergyLag1Corr < -0.3 and alternationIndex > ~0.5 indicate alternating strong/weak firings (4-stroking). '
               'cycleNccP50 = how alike successive firings are (1 = identical); jitter values from segments with NCC < ~0.5 are upper bounds.',
        selfTest='apn_selftest.py synthetic pulse trains: true period jitter 0.5 / 1 (sweep 4800->7200 rpm) / 1 (9600-10200 rpm) / 2 / 3 % (SNR 3 dB) -> measured '
                 '0.55 / 1.08 / 1.12 / 1.80 / 2.50 %; per-firing RMS jitter is under-read by 0.6-0.9x (noise and tails between firings). With a wrong f0 range the NCC '
                 'drops to 0.5-0.66, which is the warning sign.',
        envShape='Mean 150 Hz-4 kHz Hilbert envelope over reliable cycles, 64 phase bins from 25 % of a period before the firing mark; '
                 'rise 10->100 %, decay to 1/e, duty above 50 %.',
        quality='clipping = |x| >= 0.98 after decode; shapeFlux = frame-to-frame change of the 1/3-octave shape 250 Hz-4 kHz (handling/'
                'speech proxy; engine-only ~1-2.5); lfNonHarmonic = 20-200 Hz energy off the firing harmonics re on them (wind proxy; '
                '> ~+6 dB = wind/rumble dominated); levelJumpsAtSteadyF0 = AGC proxy. Music overlay could not be detected reliably '
                'from the signal (tested on nM8aHm09BgA); videos were screened by title/description instead.'),
    grading=GRADING,
    searchQueries=QUERIES,
    tool='yt-dlp 2026.10.26, audio only (format 251 Opus / 140 AAC as served), no cookies or login; no sign-in or bot check was met.')

titles = {'tomos-apn6': 'Tomos APN 6 (incl. APN 6S): stock and with aftermarket / tuning exhausts',
          'tomos-apn4': 'Tomos APN 4 / 4MS and APN 7 (close relatives of the APN 6)'}
for bike in out:
    doc = dict(bike=bike, scope=titles[bike], **COMMON, videos=out[bike],
               rejected=[dict(videoId=k, **{kk: vv for kk, vv in v.items() if kk != 'bike'}) for k, v in REJECTED.items() if v['bike'] == bike],
               candidatesNotDownloaded=[dict(videoId=a, url='https://www.youtube.com/watch?v=' + a, note=b) for a, b in NOT_DOWNLOADED[bike]])
    p = os.path.join(out_dir, bike + '.json')
    json.dump(doc, open(p, 'w'), indent=1, ensure_ascii=False)
    print(p, len(out[bike]), 'videos', sum(len(v['segments']) for v in out[bike]), 'segments')
