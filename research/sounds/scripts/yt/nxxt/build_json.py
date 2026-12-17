#!/usr/bin/env python3
"""Build research/sounds/yt/{nx650,xt600}.json from yt_single_analyse.py outputs (metadata + metrics only,
no audio).  usage: python3 -I build_json.py <workdir with meta_compact.json and seg2/> <out dir>
Grades: A = clean, unclipped (< 1 % samples >= 0.9 FS, crest >= 11 dB), comb and envelope f0 agree, stable
firing; B = usable with a stated caveat (mild clipping, short, unknown exhaust, lumpy idle, ride-by Doppler,
transient-only); C = do not calibrate against (hard clipping, wind, no clear firing pulses)."""
import json, os, sys

W, OUT = sys.argv[1], sys.argv[2]
meta = json.load(open(os.path.join(W, 'meta_compact.json')))

COMMON = dict(
    rpmRule='4-stroke single: rpm = 120 x firing frequency (NX650 RD02/RD08 is a single with RFVC 4 valves and TWO exhaust ports '
            'feeding two header pipes, still ONE firing per 720 deg; XT600 2KF/43F/3AJ/3TB/DJ02 is a 4-valve single with two '
            'exhaust ports merging into one header).',
    methods=dict(
        scripts='research/sounds/scripts/yt/yt_single_analyse.py (scan / seg / trans), yt_spectro_png.py (visual check), '
                'nxxt/segments_steady.txt, nxxt/segments_trans.txt, nxxt/build_json.py. numpy-only; audio decoded by ffmpeg to 24 kHz mono.',
        steady='seg: firing f0 = harmonic comb (whitened spectrum, harmonics 1-15) refined around a hint, cross-checked by the '
               'autocorrelation period of the >150 Hz envelope (f0Agreement). bandsReFiring_dB = band power minus power within '
               '+-0.25 f0 of harmonics 1-4 (strongly mic/codec LF-dependent: phone mics and YouTube AAC/Opus roll off < 40-60 Hz, so '
               'at idle the firing band is attenuated and these numbers are large); bandsReTotal_dB = band power re 20 Hz-11 kHz. '
               'Cycles: one marker per firing (HF-envelope or low-passed waveform peaks); periodJitter* = std / robust MAD / '
               'quadratic-detrended / mean |dP| of firing periods; firingEnergyJitter*Detrended = std of per-firing RMS (>150 Hz = HF, '
               '<500 Hz = LF) divided by its 9-firing moving mean; halfOrderRatio_dB = mean level at (k-0.5) f0 re k f0 (k<=10; '
               'near 0 dB = strong alternate-cycle variation or wrong f0); hfPulse = mean >150 Hz envelope over one firing (64 '
               'phase bins, 0 = 25 % of a cycle before the marker; duty50 = fraction of the cycle above half peak).',
        transient='trans: 0.3 s window / 0.05 s hop comb+Viterbi track; rpmMin/Median/Max = 3rd/50th/98th percentile of frames '
                  'with comb confidence > 1; riseRate/fallRate = 90th / 10th percentile of the 0.2 s slope of the smoothed track '
                  '(rpm/s). Ride-by tracks include Doppler (approach reads high, receding low). track = [t, rpm, conf] every 0.1 s.',
        quality='samplesAbove0p9FsPct (decoded level), crestFactor_dB, clipping on 48 kHz decode, 0.25 s level steps (AGC proxy); '
                'speech/music: syllabic 2.5-7 Hz modulation of the 300-3400 Hz envelope and off-comb tonal peaks were scanned, '
                'plus a spectrogram look at every kept clip. None of the kept segments has talking or music over it unless noted.'),
    caveats=['YouTube audio is lossy (Opus ~130 kb/s or AAC 128 kb/s) and often loudness-normalised; absolute levels are meaningless, '
             'use relative band shapes and rpm/jitter only.',
             'Phone and action-cam mics have unknown low-frequency roll-off and often AGC/limiting; compare band shapes between '
             'segments of the SAME clip (stock vs aftermarket pairs from one channel are the most valuable).',
             'Audio files are kept locally under research/sounds/yt-raw/<bike>/ (gitignored, never shipped) for measurement only.'])


def load(vid, kind):
    p = os.path.join(W, 'seg2', f'{vid}.{kind}.json')
    return json.load(open(p)) if os.path.exists(p) else []


def find(lst, t0, t1):
    for d in lst:
        if abs(d['t0'] - t0) < 0.01 and abs(d['t1'] - t1) < 0.01: return d
    raise KeyError((t0, t1))


def steady(d):
    keep = ['f0Hz', 'rpm', 'rpmRange1s', 'f0EnvAutocorrHz', 'envAutocorrPeak', 'f0Agreement', 'levelDbfs', 'samplesAbove0p9FsPct',
            'crestFactor_dB', 'centroidHz', 'firingBandReTotal_dB', 'bandsReFiring_dB', 'bandsReTotal_dB', 'harmonics1to12_dB',
            'halfOrderRatio_dB', 'nhrSpectral_dB_0_2k', 'nCycles', 'cycleMarker', 'periodJitterPct', 'periodJitterRobustPct',
            'periodJitterDetrendedPct', 'periodJitterLocalPct', 'firingEnergyJitterHFPct', 'firingEnergyJitterLFPct',
            'firingEnergyJitterHFDetrendedPct', 'firingEnergyJitterLFDetrendedPct', 'firingEnergyLag1Corr', 'hfPulse']
    return {k: d[k] for k in keep if k in d}


def trans(d):
    keep = ['rpmMin', 'rpmMedian', 'rpmMax', 'tAtMax', 'trackedFrac', 'riseRate_rpm_s_p90', 'fallRate_rpm_s_p10', 'levelRangeDb', 'note']
    out = {k: d[k] for k in keep if k in d}
    if 'track' in d: out['track'] = d['track']
    return out


# ------------------------------------------------------------------ per-video curation
# segs: (kind, t0, t1, condition, grade, note)
V = {
 'nx650': [
  dict(id='2LFxktvqsMU', model='NX650 RD02 1993', exhaust='stock 2-into-2, both OEM silencers', mods='none stated', mic='hand-held camera at the rear, ~1 m (exhaust side), stationary',
       summary='Best stock RD02 idle reference: warm engine, long steady idle, one set of blips. 0-81 s is riding with wind noise (rejected).',
       segs=[('s', 88, 122, 'idle-warm', 'A', 'peaks reach 0.9 FS in 0.7 % of samples, crest 15 dB, not flat-topped'),
             ('s', 131, 141, 'idle-warm', 'A', 'after the blips'),
             ('t', 122, 131, 'free-revs', 'B', 'blips to ~4200 rpm'),
             ('x', 0, 81, 'onboard-ride-wind', 'C', 'rejected: wind/handling broadband noise, firing f0 not trackable')]),
  dict(id='6rLUSoyuYtM', model="NX650 RD02 '88", exhaust='stock 2-into-2 (title/description: stock exhaust)', mods='none stated', mic='phone, near the silencers, stationary, evening',
       summary='Clean stock RD02 idle; second half the mic moves (brighter spectrum). 0-12 s and 60-68 s are engine-off handling.',
       segs=[('s', 14, 29, 'idle-warm', 'A', ''), ('s', 30, 44, 'idle-warm', 'B', 'mic moved: centroid 267 -> 723 Hz, 0.5-2 kHz bands +6-9 dB'),
             ('t', 45, 60, 'free-revs', 'B', 'small blips only (to ~3250 rpm)')]),
  dict(id='Cjz5XyHzDkY', model='NX650 (year not stated)', exhaust='stock (title)', mods='none stated', mic='phone/camera at the roadside; bike idles in front, rides away, returns, then an accelerating pass',
       summary='Stock idle plus the only usable NX650 ride-by: accelerating approach 3700 -> 6300 rpm (apparent), pass at ~55.4 s.',
       segs=[('s', 36, 43, 'idle-warm', 'A', 'cleanest; very stable (jitter 2.6 %)'), ('s', 10, 15, 'idle-warm', 'B', 'handling transients'),
             ('t', 46.5, 58.8, 'ride-by-accelerating-pass', 'B', 'apparent rpm includes Doppler; rpm climbs ~5000 -> 6300 over 49-55 s at roughly 200 rpm/s, pass ~55.4 s, then throttle off'),
             ('t', 0, 9.5, 'riding-near-mic', 'B', 'low-speed riding around the mic, two handling clicks at ~4 s and ~6.5 s'),
             ('t', 15, 31, 'ride-away-and-back', 'C', 'distant, low level')]),
  dict(id='0DieiOyDQQ4', model='NX650 RD02 1989 (same bike as 9ZP0j3to5Ug / nxD_mwzuvrc)', exhaust='stock twin silencers ("escapes de origen")', mods='none stated', mic='phone ~0.5 m behind the silencers, hot level',
       summary='Stock half of a same-bike / same-phone stock-vs-Arrow comparison (Borja F.G.). Short.',
       segs=[('s', 0, 10.5, 'idle', 'B', 'hot: 2.6 % of samples >= 0.9 FS, crest 12.9 dB (limiter likely)'), ('t', 10, 16, 'free-revs', 'B', 'one blip to ~5800 rpm (peak uncertain)')]),
  dict(id='9ZP0j3to5Ug', model='NX650 RD02 1989', exhaust='Arrow Paris-Dakar replica slip-on WITH dB-killer (catalogue nx650-arrow-paris-dakar)', mods='as title', mic='phone ~0.5 m behind the can, hot level',
       summary='Arrow with dB-killer, same bike/phone as the stock and no-dB-killer clips. 0-25 s is quiet (engine off / talking at low level, rejected).',
       segs=[('s', 26, 41.5, 'idle', 'B', '1.1 % >= 0.9 FS'), ('s', 50, 56, 'idle', 'B', '1.7 % >= 0.9 FS'), ('t', 41.5, 50, 'free-revs', 'B', 'blips; peak ~6300 rpm uncertain')]),
  dict(id='nxD_mwzuvrc', model='NX650 RD02 1989', exhaust='Arrow Paris-Dakar replica WITHOUT dB-killer', mods='as title', mic='phone ~0.5 m behind the can, hot level',
       summary='Arrow, dB-killer out: much darker idle: 0.5-8 kHz bands 11-14 dB lower re total than the same can with the killer (9ZP0j3to5Ug); idle ~1460 rpm.',
       segs=[('s', 27, 35.5, 'idle', 'B', '1.8 % >= 0.9 FS'), ('s', 55, 59, 'idle', 'B', '2.4 % >= 0.9 FS; very regular (robust jitter 1.8 %)'),
             ('s', 42, 44.5, 'idle', 'B', 'short'), ('t', 35.5, 55, 'free-revs', 'B', 'blips to ~3600 rpm')]),
  dict(id='HGtV-td-TAA', model='NX650 RD08 2001', exhaust='stock dual silencers (5-28 s) then GPR Furore Nero single can (30-51 s)', mods='GPR is the 2-into-1 conversion (catalogue nx650-gpr-midline-2in1 family)', mic='phone, rear, stationary; same position both halves (assumed)',
       summary='Only stock-vs-GPR pair. Stock idle is lumpy and blipped constantly; GPR idle cleaner. No clipping. Cut at ~28.5 s.',
       segs=[('s', 24.5, 28, 'idle-stock', 'B', 'lumpy idle ~1100 rpm, envelope periodicity weak (0.29)'), ('s', 16.5, 19.5, 'idle-stock', 'C', 'comb ~1000 rpm, envelope does not confirm'),
             ('s', 37.3, 39.4, 'idle-gpr', 'B', 'short but clean (~1190 rpm)'), ('s', 47.5, 50, 'idle-gpr', 'B', ''), ('s', 32.9, 37, 'idle-gpr', 'B', 'idle settling after a blip'),
             ('t', 6, 28, 'free-revs-stock', 'C', 'track noisy; blips appear to reach ~4500-5500 rpm, 7000+ peaks are tracking errors'),
             ('t', 30, 51, 'free-revs-gpr', 'B', 'clean blips 1150 -> 2400-3400 rpm, rise ~0.3-0.5 s, fall ~0.5 s; first blip at ~32.5 s reads 5400 (uncertain)')]),
  dict(id='3jntaMsto4s', model='NX650 RD08 (motorrad-news.com "ab Werk")', exhaust='stock RD08', mods='none', mic='press video, camera mic at the rear (distance unknown)',
       summary='Factory-stock RD08 from a magazine. Idle reads ~1950-2050 rpm (above the 1300 spec: warm-up or high idle setting); revs held at 3600-4000.',
       segs=[('s', 9, 34, 'idle', 'B', 'rpm well above spec idle; constant tone ~1.2 kHz in the background (camera/ambient)'), ('s', 56, 66, 'idle', 'B', ''),
             ('t', 34, 56, 'free-revs', 'B', 'revs held ~3600-4000 with blips; peaks >6500 uncertain'), ('t', 66, 79, 'free-revs', 'B', '')]),
  dict(id='56HLEfRBaNA', model='NX650 (forum video, year not stated)', exhaust='stock (assumed, not stated)', mods='lithium battery', mic='camera near the engine/left side, stationary, cold weather',
       summary='Cold start on the starter: cranking 16-19.5 s, catch, fast idle with choke rising 1340 -> 1780 rpm over 14 s.',
       segs=[('s', 20, 34, 'cold-fast-idle-warming', 'B', 'rpm ramps 1340 -> 1780; weak firing pulses at this mic (mechanical noise)'), ('s', 51, 58, 'cold-fast-idle', 'B', ''),
             ('t', 15, 21, 'crank-and-catch', 'B', 'cranking then first fire; track before the catch is not firing rpm'), ('t', 40, 51, 'revs-cold', 'C', 'low level / distant')]),
  dict(id='sxUaRSjhSIg', model='NX650 RD02 1991', exhaust='not stated', mods='not stated', mic='onboard camera',
       summary='0-180 km/h (speedo) pull in 24 s. Hard clipped (6 % of samples at >= 0.99 FS, crest 8.7 dB): rpm trend only.',
       segs=[('t', 4, 34, 'wot-onboard-0-180kmh', 'C', 'clipped; rpm track unreliable above ~6000')]),
 ],
 'xt600': [
  dict(id='pOEN5Uor5o0', model='XT600E 1994 (DJ02/3TB family)', exhaust='GPR Trevale slip-on (aftermarket)', mods='as description', mic='Zoom H1 recorder (autolevel) on the bike, onboard; Xiaomi Yi camera',
       summary='Best XT600 clip: clean high-rpm onboard audio, WOT in top gear climbing slowly 5250 -> 6630 rpm (twice), plus gear pulls and steady 2950 rpm cruise.',
       segs=[('s', 63, 95, 'wot-top-gear-slow-climb', 'A', 'rpm 5260 -> 6630 over 30 s; jitter 2.4 % detrended'), ('s', 133, 160, 'wot-top-gear-slow-climb', 'A', '5340 -> 6500'),
             ('s', 101, 108, 'wot-top-gear', 'A', '~6000'), ('s', 200, 205, 'cruise-steady', 'A', '~2950 rpm part throttle'),
             ('t', 19, 45, 'accel-through-gears', 'B', 'pulls 2400 -> 3120 (shift ~20.9 s), 2780 -> 3480 (shift ~24.5 s), part throttle 25-36 s, 2440 -> 3950 (shift ~41 s), 3010 -> 4490; shift drops ~700 rpm in ~0.2 s'),
             ('t', 44, 63, 'wot-upshift', 'A', '4440 -> 6185 rpm'), ('t', 160, 200, 'decel', 'B', 'overrun 6270 -> 3100 rpm'), ('t', 206, 236, 'accel', 'B', ''),
             ('t', 0, 19, 'ride', 'B', '')]),
  dict(id='RSQBp-xp6Ng', model='XT600 43F 1986', exhaust='stock silencer, dB-killer OUT', mods='description: header gasket blows out at 2:08 (extra leak hiss after ~128 s)', mic='iPhone 7 mounted near the rear/silencer, onboard (GoPro video)',
       summary='Stock silencer without dB-killer, steady road cruise ~2750-3000 rpm. Hot but not flat-topped.',
       segs=[('s', 101, 109, 'cruise-steady', 'A', '0.7 % >= 0.9 FS, crest 12.8 dB, stable level'), ('s', 60, 70, 'cruise-steady', 'B', ''),
             ('s', 112, 134, 'cruise-steady', 'B', 'from ~128 s the blown header gasket adds a leak sound'),
             ('s', 2, 14, 'low-speed-roll', 'B', '~1640 rpm'), ('s', 83, 88, 'low-speed-roll', 'B', '~1640 rpm'),
             ('t', 88, 101, 'ride-accel', 'B', '1880 -> 3500 rpm'), ('t', 14, 60, 'ride-mixed', 'B', ''), ('t', 134, 158, 'ride-decel', 'B', 'header leak present')]),
  dict(id='8OoTZF_GsF8', model='XT600E (year not stated)', exhaust='part 1 (10-63 s): ORIGINAL silencer; part 2 (68-117 s): "RP" aftermarket/custom silencer (title "ORIGINAL/RP")', mods='part order inferred from the title', mic='camera at the rear, stationary; level/position looks similar in both parts',
       summary='Stock XT600E cold start with choke: fast idle 2320 -> 1960 -> 1390 rpm; then idle and blips. Part 2 (RP can) idles at ~1710 rpm: +8 dB more 200-500 Hz and 3-8 dB less above 500 Hz (re total) than the stock idle.',
       segs=[('s', 12, 19, 'cold-fast-idle-part1-stock', 'A', 'very stable 2320 rpm'), ('s', 20, 35, 'fast-idle-part1-stock', 'B', 'rpm falling 2040 -> 1880'),
             ('s', 36, 42, 'idle-part1-stock', 'B', 'idle ~1390, jitter 5.8 %'), ('s', 53, 64, 'idle-part1-stock', 'B', 'idle ~1395'),
             ('s', 68, 108, 'idle-part2-RP', 'A', '40 s steady ~1710 rpm'), ('t', 42, 53, 'free-revs-part1-stock', 'B', 'blips to ~5000'),
             ('t', 107, 114, 'free-revs-part2-RP', 'B', 'slow rev to ~4000')]),
  dict(id='epQrT2zHmAg', model='XT600 1994', exhaust='not stated (looks stock in the tags: none)', mods='not stated', mic='phone near the silencer, stationary',
       summary='Kick start of a cold 1994 XT600: catch, fast idle 1950 -> 2120 rpm, blips.',
       segs=[('s', 18, 23.5, 'cold-fast-idle', 'A', 'stable, envelope periodicity 0.75'), ('s', 5.5, 11, 'cold-start-fast-idle', 'B', 'first seconds after the catch'),
             ('t', 11, 18, 'free-revs-cold', 'B', 'to ~4400'), ('t', 0, 6, 'kick-start-catch', 'C', 'kick strokes, not firing rpm')]),
  dict(id='uE5DWLC43dE', model='XT600 2KF', exhaust='not stated (restored bike)', mods='fresh rebuild', mic='camera beside the bike on a stand',
       summary='Mostly repeated kicks (0-185 s, no running); engine runs 186-201 s.',
       segs=[('s', 195, 200, 'idle', 'B', '~1555 rpm, short'), ('s', 187.5, 191, 'first-run-idle', 'B', '~1740'), ('t', 185, 201, 'first-start-revs', 'B', 'blips to ~4100; 5400 peak uncertain'),
             ('x', 0, 185, 'kick-attempts', 'C', 'no running engine')]),
  dict(id='KrUUWpMox_I', model='XT600 2KF 1989', exhaust='not stated (appears stock)', mods='not stated', mic='camera, stationary, distance unknown',
       summary='2KF start and warm-up: idle ~1900 then ~1670 rpm, two sets of blips.',
       segs=[('s', 48, 64, 'idle', 'B', 'jitter 5.7 % (lumpy), envelope periodicity 0.43'), ('s', 26, 42, 'idle', 'B', 'fast idle ~1900 (warming)'),
             ('t', 42, 48, 'free-revs', 'B', 'to ~4200'), ('t', 64, 74, 'free-revs', 'B', 'to ~4800'), ('t', 0, 26, 'start-sequence', 'C', 'starter/kick + catch, track unreliable')]),
  dict(id='g09pxZOidDQ', model='XT600 2KF', exhaust='Sebring silencer (catalogue xt600-sebring-enduro)', mods='not stated', mic='phone, stationary; second clip from the roadside',
       summary='Sebring 2KF: idle and blips, then a roadside ride-by (approach in a low gear, pass ~61.5 s, ride away).',
       segs=[('s', 20, 31, 'idle', 'B', '~1460 rpm; strong half-order content'), ('s', 0, 10, 'idle', 'B', 'envelope period not confirmed; 11-19 s has handling clicks (excluded)'),
             ('t', 31, 49.5, 'free-revs', 'B', 'to ~4000'), ('t', 49.5, 66, 'ride-by-approach-pass', 'B', 'apparent 3500 -> 4300 rpm accelerating approach, pass ~61.7 s; Doppler included'),
             ('t', 66, 85, 'ride-away', 'C', 'distant')]),
  dict(id='LCawH4JXpqs', model='XT600E DJ02 1999', exhaust='Sebring stainless silencer + stainless "Leistungskruemmer" header', mods='K&N air filter (description)', mic='camera, stationary, near the rear',
       summary='Sebring + header + K&N on an XT600E: low idle ~1110-1170 rpm with strong alternate-cycle variation (half-order -3 dB, per-firing energy jitter 20-35 %).',
       segs=[('s', 25, 50, 'idle', 'B', 'lumpy idle; crest 17.5 dB'), ('s', 93, 106, 'idle', 'B', ''), ('s', 56, 68, 'idle', 'B', ''),
             ('t', 85, 93, 'free-revs', 'B', 'to ~3700'), ('t', 66, 80, 'free-revs', 'C', 'track unstable')]),
  dict(id='rEbn0hJm9Ts', model='XT600Z Tenere 3AJ 1989', exhaust='not stated', mods='not stated', mic='close to the engine (mechanical noise dominates)',
       summary='Engine (not exhaust) sound at idle ~1030-1230 rpm; firing pulses barely visible -> not an exhaust reference.',
       segs=[('s', 15, 29, 'idle', 'C', 'envelope periodicity 0.26, pulse duty ~0.9 (no clear blow-down)'), ('s', 1, 15, 'idle', 'C', ''), ('s', 29, 40, 'idle', 'C', '')]),
  dict(id='NcieGpkcwd8', model='XT600 (year not stated)', exhaust='Marving silencer + abp stainless header (catalogue xt600-marving-amacal)', mods='as description', mic='phone very close, overloaded',
       summary='Marving can, but hard clipped (13-28 % of samples >= 0.9 FS, crest 7-10 dB). Idle rpm ~1300 is valid; spectra are not.',
       segs=[('s', 13, 38, 'idle', 'C', 'clipped; use rpm/jitter only'), ('s', 55, 62, 'idle', 'C', 'clipped'), ('t', 38, 55, 'free-revs', 'C', 'clipped')]),
 ]}

REJECTED = {
 'nx650': [dict(id='5s7-0ERjaz8', why='"HONDA NX 650 DOMINATOR (PURE SOUND)" 10 min: not available (removed/blocked) at download time'),
           dict(id='FQyidOPJosQ', why='Harris Works exhaust: not available'), dict(id='kxOcvJDx54g', why='"1994 sound": not available'),
           dict(id='x2cigT8FfHE', why='Arrow with modified baffle, 24 s: skipped (two cleaner Arrow clips kept)'),
           dict(id='MAMn5WzKVSE', why='DOMINATOR EXHAUST brand (aftermarket maker named Dominator) promo compilation: not an OEM/known exhaust reference'),
           dict(id='4TTZO-CbisE', why='Arrow onboard 7 min with commentary over it'), dict(id='zFnj9J2q458', why='FMF exhaust (not in the catalogue), not downloaded'),
           dict(id='1ZHoWU_p4Zk', why='supermoto GoPro top speed: wind-dominated action-cam audio, not downloaded')],
 'xt600': [dict(id='F8RNc3hmGd0', why='"PURE SOUND ONBOARD" 15 min: description carries an AI/CGI-generated disclaimer -> not trusted as a real recording'),
           dict(id='RoeyMsdJwag', why='"Exhaust review SoundCheck" 15 min with music symbols in the title: likely music; not downloaded'),
           dict(id='3fa4gw1fYng', why='"XT 600 acceleration" no exhaust/model info; slot used for better-documented clips'),
           dict(id='ufiZtOlMu0o', why='GPR official promo 21 s: not downloaded (GPR Trevale onboard clip kept instead)'),
           dict(id='5JTz8kjmERg', why='2KF with no silencer ("just pipe"): out of scope for the catalogue'),
           dict(id='ycohiHnro2g', why='XT600E supermoto 25 min onboard: too long, unknown exhaust')]}

for bike, vids in V.items():
    out = dict(bike=bike, generated='2026-12-17', note='Local measurement targets from YouTube; metadata and metrics only, no audio.',
               **COMMON, videos=[], rejectedCandidates=[])
    for v in vids:
        m = dict(meta.get(v['id'], {}))
        S = load(v['id'], 'seg'); T = load(v['id'], 'trans')
        segs = []
        for kind, t0, t1, cond, grade, note in v['segs']:
            e = dict(t0=t0, t1=t1, condition=cond, grade=grade)
            if note: e['note'] = note
            if kind == 's':
                d = find(S, t0, t1); e['kind'] = 'steady'; e['metrics'] = steady(d)
                e['rpm'] = d['rpm']
            elif kind == 't':
                d = find(T, t0, t1); e['kind'] = 'transient'; e['metrics'] = trans(d)
                e['rpm'] = [d.get('rpmMin'), d.get('rpmMax')]
            else:
                e['kind'] = 'rejected'
            segs.append(e)
        grades = [s['grade'] for s in segs if s['kind'] != 'rejected']
        out['videos'].append(dict(videoId=v['id'], url=m.get('url'), title=m.get('title'), channel=m.get('channel'),
                                  uploadDate=m.get('uploadDate'), durationS=m.get('durationS'),
                                  descriptionExcerpt=(m.get('description') or '')[:300], model=v['model'], exhaust=v['exhaust'],
                                  mods=v['mods'], micPosition=v['mic'], summary=v['summary'],
                                  bestGrade=min(grades) if grades else 'C', localFile=f'research/sounds/yt-raw/{bike}/' + v['id'] + '.*',
                                  segments=segs))
    out['rejectedCandidates'] = [dict(r, url='https://www.youtube.com/watch?v=' + r['id']) for r in REJECTED[bike]]
    json.dump(out, open(os.path.join(OUT, f'{bike}.json'), 'w'), indent=1, ensure_ascii=False)
    print(bike, len(out['videos']), 'videos')
