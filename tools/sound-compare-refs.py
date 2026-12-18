"""Build the shipped reference snippets + card data for the Sound Compare page (tools/sound-compare.html).

    python3 -I tools/sound-compare-refs.py            # writes public/sound-refs/*.ogg + public/sound-refs/refs.json

For every card below: cut a <= 15 s excerpt of a CC0 / CC BY / PD recording (research/tomos/sounds/raw/**, untrusted data:
only DECODED by ffmpeg, never executed), encode it as Opus-in-Ogg (small, 30 ms fades), and track its firing frequency
(numpy harmonic sieve + Viterbi path, 50 ms hop) so the page can drive the live physical model along the SAME rpm trace.
rpm = 60 * f0 * rpmScale (2T single: one firing per revolution; rpmScale 2 = the recording is read as 4-stroking at light
load, see the card note). Numbers are DERIVED, not verified by a tachometer.

Licence policy (research/tomos/sounds/RECORDINGS.md section 1): only CC0 / CC BY / PD may ship; every card carries the
exact attribution line from RECORDINGS.json. fs-699628 (dibko) has an extra condition: in-app use only, credit to dibko and
freesound.org, the raw file is not redistributed (we ship a 13 s re-encoded excerpt inside the page, with the credit).
fs-787922 (klankbeeld) carries the same conditions on its Freesound page (credit klankbeeld + freesound.org, no stock use, no raw
re-upload): same treatment (12 s excerpt, credit line).
numpy only; run with python3 -I from the repo root.
"""
import json, math, os, subprocess, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'research/tomos/sounds')
OUT = os.path.join(ROOT, 'public/sound-refs')
SR = 16000
REC = {r['id']: r for r in json.load(open(os.path.join(RAW, 'RECORDINGS.json')))['recordings']}

# ── cards ────────────────────────────────────────────────────────────────────
# model: bike / exhaust / kit / listener = the closest configuration the physical model has (src/audio/physical/bikes.js
# LAB_ENGINES); drive: 'trace' replays the recording's rpm trace in follow mode, throttle = thrBase + thrGain * d(rpm)/dt
# (rpm/s), clamped 0..1 (rising rpm = open grip, falling = shut); 'steady' = fixed rpm / throttle (the card can switch).
CARDS = [
    dict(id='old-tomos', rec='fs-699628', t0=4.0, t1=17.0, fmin=60, fmax=130,
         title='Old Tomos (Slovenia), steady ~5300 rpm, stock pipe',
         what='Road Tomos (model not stated, manual gearbox by ear) holding ~88 Hz on the road past the microphone, Lokanja vas, SI. The closest free recording to an APN 6.',
         model=dict(bike='tomos_apn6', exhaust='tomos_apn6-stock', listener='side', kit=None),
         drive=dict(mode='trace', thrBase=0.6, thrGain=0.0, gear=3, speed=40, rpm=5300, thr=0.6),
         note='Pass-by: the level swells as the bike nears the mic; the model stands still at 3.5 m (loudness-matched over the whole clip).'),
    dict(id='wws-d7', rec='wws-tomos-d7', t0=14.0, t1=29.0, fmin=35, fmax=230,
         title='Tomos D7 racer (Technical Museum of Slovenia), blips on the expansion chamber',
         what='Works racer, 7-speed, Dell\'Orto 22, open expansion chamber; stationary run-up in the TMS depot.',
         model=dict(bike='tomos_d7', exhaust='tomos_d7-chamber', listener='side', kit=None),
         drive=dict(mode='trace', thrBase=0.12, thrGain=1 / 4000, gear=0, speed=0, rpm=7000, thr=0.3),
         note='Free revs on the stand: throttle follows the rpm slope (open while it rises, shut while it falls).'),
    dict(id='wws-d3', rec='wws-tomos-colibri-special-d3', t0=3.5, t1=15.5, fmin=30, fmax=230,
         title='Tomos Colibri special D-3 racer (1959), warm-up hold ~5000 rpm',
         what='Early 3-speed racer on the Colibri base, Dell\'Orto 18, open expansion-type pipe; stationary warm-up in the TMS depot.',
         model=dict(bike='tomos_apn6', exhaust='tomos_apn6-chamber', listener='side', kit=dict(cyl='apn6s', carb='sha1616', restrict='48')),
         drive=dict(mode='trace', thrBase=0.15, thrGain=1 / 4000, gear=0, speed=0, rpm=5000, thr=0.2),
         note='No D-3 engine in the model: closest = APN 6 with the APN 6S cylinder (CR 9), SHA 16 carb and the generated chamber.'),
    dict(id='wws-d9', rec='wws-tomos-d9', t0=27.0, t1=40.0, fmin=30, fmax=230,
         title='Tomos D-9 racer (rotary disc), high revs 7-10k',
         what='Rotary-disc racer, Dell\'Orto 22; stationary run-up in the TMS depot.',
         model=dict(bike='tomos_d7', exhaust='tomos_d7-chamber', listener='side', kit=None),
         drive=dict(mode='trace', thrBase=0.15, thrGain=1 / 4000, gear=0, speed=0, rpm=9000, thr=0.4),
         note='No D-9 engine in the model: closest = the D7 (also disc intake, racer chamber).'),
    dict(id='automatic', rec='fs-787922', t0=42.0, t1=54.0, fmin=30, fmax=80, rpmScale=2,
         title='Tomos Automatic pass-by (NL), light-load cruise',
         what='Stock Tomos Automatic (tag; most likely A3/A35) cruising past an MS pair at ~50 m.',
         model=dict(bike='tomos_a35', exhaust='tomos_a35-stock', listener='side', kit=None),
         drive=dict(mode='trace', thrBase=0.15, thrGain=0.0, gear=2, speed=32, rpm=5300, thr=0.15),
         note='f0 ~45 Hz read as 4-stroking at ~5400 rpm (light-load cruise; the 5 % Doppler drop over the clip says ~30 km/h, i.e. ~5400 rpm in 2nd), not 2700 rpm firing every rev. Switch to steady 2700 / throttle 0.3 to hear the other reading. The real mic is ~50 m away (air + ground filter the top end); the model listener is 3.5 m.'),
    dict(id='simson-7000', rec='fs-488695', t0=14.0, t1=27.0, fmin=40, fmax=160,
         title='Simson Schwalbe 50 (fan-cooled), steady ~6950 rpm',
         what='Stock fan-cooled 50 cc two-stroke, very clean firing: the best free proxy for a stock APN 4/6 timbre.',
         model=dict(bike='tomos_apn6', exhaust='tomos_apn6-stock', listener='side', kit=None),
         drive=dict(mode='trace', thrBase=0.25, thrGain=1 / 4000, gear=0, speed=0, rpm=6950, thr=0.25),
         note='On the stand, no load. Not a Tomos: different pipe and cylinder; listen for the overall character.'),
    dict(id='simson-3600', rec='fs-488695', t0=37.0, t1=51.0, fmin=30, fmax=120,
         title='Simson Schwalbe 50, steady ~3600 rpm',
         what='Same recording, low steady speed.',
         model=dict(bike='tomos_apn6', exhaust='tomos_apn6-stock', listener='side', kit=None),
         drive=dict(mode='trace', thrBase=0.12, thrGain=1 / 4000, gear=0, speed=0, rpm=3600, thr=0.12),
         note='Light throttle on the stand: the model may 4-stroke here (its own misfire rule).'),
    dict(id='gilera-12k', rec='fs-140384', t0=43.5, t1=53.0, fmin=120, fmax=240,
         title='Gilera Runner SP50 (de-restricted), close mic, hold ~12,500 rpm',
         what='50 cc 2T scooter with the factory restrictors removed, mic ~1 inch above the exhaust, free-rev hold.',
         model=dict(bike='tomos_a35', exhaust='tomos_a35-homoet-p4', listener='exhaust', kit=dict(cyl='parmakit70', carb='phbg175', restrict='50')),
         drive=dict(mode='trace', thrBase=0.35, thrGain=1 / 4000, gear=0, speed=0, rpm=12500, thr=0.35),
         note='Not a Tomos: closest high-revving model = A35 + Parmakit 70 + PHBG 17.5 + Homoet P4, ISO-style 0.5 m listener. rpm derived (octave/third checked against the 70 Hz reading).'),
]


def load(path, t0, t1, sr=SR):
    cmd = ['ffmpeg', '-v', 'error', '-nostdin', '-ss', str(t0), '-t', str(t1 - t0), '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).astype(np.float64)


def track(x, fmin, fmax, win=0.25, hop=0.05, K=8):
    """harmonic sieve (harmonic vs inter-harmonic log contrast) on log-spaced candidates + Viterbi smoothing"""
    n = int(win * SR); h = int(hop * SR); nfft = 1 << 14
    w = np.hanning(n)
    cands = fmin * 2 ** (np.arange(0, math.log2(fmax / fmin), 1 / 96))
    ks = np.arange(1, K + 1)
    hb = np.clip(np.round(np.outer(cands, ks) * nfft / SR).astype(int), 0, nfft // 2)
    ib = np.clip(np.round(np.outer(cands, ks - 0.5) * nfft / SR).astype(int), 0, nfft // 2)
    SC, T = [], []
    pad = np.concatenate([np.zeros(n // 2), x, np.zeros(n // 2)])  # frame centred on t
    for i in range(0, len(x), h):
        seg = pad[i:i + n]
        if len(seg) < n: break
        LS = np.log(np.abs(np.fft.rfft(seg * w, nfft)) + 1e-9)
        Lm = np.maximum.reduce([np.roll(LS, k) for k in (-2, -1, 0, 1, 2)])
        SC.append(Lm[hb].mean(1) - LS[ib].mean(1)); T.append(i / SR)
    SC = np.array(SC); NT, C = SC.shape; W = 24; lam = 0.04; free = 3
    D = SC[0].copy(); back = np.zeros((NT, C), dtype=np.int32)
    for t in range(1, NT):
        best = np.full(C, -1e9); arg = np.zeros(C, dtype=np.int32)
        for d in range(-W, W + 1):
            sh = np.full(C, -1e9)
            if d > 0: sh[d:] = D[:C - d]
            elif d < 0: sh[:d] = D[-d:]
            else: sh[:] = D
            v = sh - lam * max(0, abs(d) - free)
            m = v > best; best[m] = v[m]; arg[m] = (np.arange(C) - d)[m]
        D = best + SC[t]; back[t] = arg
    j = int(np.argmax(D)); f = np.zeros(NT)
    for t in range(NT - 1, -1, -1): f[t] = cands[j]; j = back[t, j]
    # 5-point median
    fm = np.array([np.median(f[max(0, i - 2):i + 3]) for i in range(NT)])
    return np.array(T), fm


def main():
    os.makedirs(OUT, exist_ok=True)
    cards = []
    for c in CARDS:
        r = REC[c['rec']]
        assert r['licence'] in ('CC0', 'CC BY 4.0', 'CC BY 3.0', 'Public domain'), r['licence']
        src = os.path.join(RAW, r['file'].split(' ')[0])
        dur = round(c['t1'] - c['t0'], 3)
        assert dur <= 15.0
        fn = '%s.ogg' % c['id']
        ch = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', src], capture_output=True, text=True, check=True).stdout.strip().strip(',').split(',')[0] or 2)
        subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-ss', str(c['t0']), '-t', str(dur), '-i', src,
                        '-af', 'afade=t=in:d=0.03,afade=t=out:st=%.3f:d=0.03' % (dur - 0.03),
                        '-ar', '48000', '-ac', str(min(ch, 2)), '-c:a', 'libopus', '-b:a', '96k' if ch > 1 else '64k', '-vbr', 'on',
                        '-map_metadata', '-1', os.path.join(OUT, fn)], check=True)
        x = load(src, c['t0'], c['t1'])
        T, F = track(x, c['fmin'], c['fmax'])
        k = c.get('rpmScale', 1)
        trace = [[round(float(t), 2), int(round(float(f) * 60 * k))] for t, f in zip(T, F)]
        rpm = np.array([p[1] for p in trace])
        card = {k2: c[k2] for k2 in ('id', 'title', 'what', 'model', 'drive', 'note')}
        card.update(dict(
            file=fn, seconds=dur, window=[c['t0'], c['t1']],
            recording=dict(id=r['id'], url=r['url'], licence=r['licence'], attribution=r['attribution'], bike=r['bike'],
                           conditions=r.get('conditions'), sourceFile=os.path.basename(src)),
            rpmScale=k, rpmStats=dict(p10=int(np.percentile(rpm, 10)), p50=int(np.percentile(rpm, 50)), p90=int(np.percentile(rpm, 90))),
            trace=trace))
        if c['rec'] == 'fs-699628':
            card['recording']['credit'] = 'Recording by dibko on freesound.org (freesound.org/s/699628/), CC BY 4.0. Excerpt for in-app comparison only; not for redistribution as stock audio.'
        if c['rec'] == 'fs-787922':   # klankbeeld's page carries the same conditions as dibko's (checked 2026-12-18)
            card['recording']['credit'] = 'Recording by klankbeeld on freesound.org (freesound.org/s/787922/), CC BY 4.0. Excerpt for in-app comparison only; not for redistribution as stock audio.'
        cards.append(card)
        print('%-12s %5.1f s  rpm p10/50/90 %5d %5d %5d  %s' % (c['id'], dur, *card['rpmStats'].values(), fn), file=sys.stderr)
    json.dump({'built': 'tools/sound-compare-refs.py', 'note': 'rpm traces DERIVED from the recordings (60 x f0 x rpmScale), not tachometer data',
               'cards': cards}, open(os.path.join(OUT, 'refs.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main()
