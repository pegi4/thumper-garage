#!/usr/bin/env python3
"""Model-vs-YouTube gap measurement for RECORDINGS-YT.md.  ONE metric code path for both the real segment (decoded
from research/sounds/yt-raw/** by ffmpeg only; files are untrusted data) and the model render, so the numbers are
comparable even though the per-bike JSONs were built by five different task scripts.
  python3 -I idx_measure.py <repo-root> <spec.json> <renders.json> <out.json>
Metrics (window a0..a1):
  rpm            firing comb (+-15 % around the hint, whitened harmonic comb, then +-4 % refine, 15 harmonics)
  bandsReTotal   6 bands (60-200 ... 4-8k) re the 60-8000 Hz total  [dB]  = spectral tilt, robust to gain
  bandsReFiring  same bands re the power on firing harmonics 1-4 (+-0.25 f)  [dB]
  bandsRe200     5 bands (200-500 ... 4-8k) re the 200-8000 Hz total; lfRe200 = 60-200 Hz re 200-8000 Hz
  centroid       power centroid 60-8000 Hz; centroid200 = 200-8000 Hz (mic-robust)
  crest, crest999  peak/RMS and 99.9th-percentile |x| / RMS  [dB]
  jitDet, jitLoc  period jitter (detrended std %, mean |dP| %) from one marker per mpr-event (HF envelope or low-passed
                  waveform, most regular wins; xr_single_analyse.detect_cycles); eJit = per-cycle HF RMS spread %
"""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))  # research/sounds/scripts/yt (our own scripts only)
from xr_single_analyse import decode, fft_band, envelope, whiten, comb_scores, refine_f0, detect_cycles  # noqa: E402

SR = 24000
BANDS = [(60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]
BN = ['60-200', '200-500', '0.5-1k', '1-2k', '2-4k', '4-8k']


def measure(seg, hint_f, fpr, mpr, tol=0.08):
    seg = seg - seg.mean()
    n = len(seg); nfft = 1 << int(math.ceil(math.log2(n * 2))); df = SR / nfft
    X = np.abs(np.fft.rfft(seg * np.hanning(n), nfft))
    fcap = float(min(3000.0, 30 * hint_f))
    cands = hint_f * np.exp(np.linspace(math.log(1 - tol), math.log(1 + tol), 281))
    W = whiten(X[:int((fcap * 1.2) / df) + 2], df)
    f0 = float(cands[np.argmax(comb_scores(W, df, cands, fcap))])
    f0, spec, df = refine_f0(seg, SR, f0)
    P = spec ** 2; f = np.arange(len(P)) * df
    rpm = 60 * f0 / fpr
    tot = P[(f >= 60) & (f < 8000)].sum() + 1e-20
    fm = np.zeros(len(f), bool)
    for k in range(1, 5): fm |= np.abs(f - k * f0) <= 0.25 * f0
    fir = P[fm].sum() + 1e-20
    bt = {}; bf = {}
    for nm, (a, b) in zip(BN, BANDS):
        pb = P[(f >= a) & (f < b)].sum() + 1e-20
        bt[nm] = round(10 * math.log10(pb / tot), 1); bf[nm] = round(10 * math.log10(pb / fir), 1)
    tot2 = P[(f >= 200) & (f < 8000)].sum() + 1e-20
    b2 = {nm: round(10 * math.log10((P[(f >= a) & (f < b)].sum() + 1e-20) / tot2), 1) for nm, (a, b) in zip(BN[1:], BANDS[1:])}
    lf = round(10 * math.log10((P[(f >= 60) & (f < 200)].sum() + 1e-20) / tot2), 1)
    m = (f >= 60) & (f < 8000)
    cen = float((f[m] * P[m]).sum() / P[m].sum())
    m2 = (f >= 200) & (f < 8000)
    cen2 = float((f[m2] * P[m2]).sum() / P[m2].sum())
    rms = math.sqrt(float(np.mean(seg ** 2))) + 1e-12
    out = dict(rpm=int(round(rpm)), fFireHz=round(f0, 2), bandsReTotal=bt, bandsReFiring=bf, centroidHz=int(round(cen)),
               bandsRe200=b2, lfRe200=lf, centroid200Hz=int(round(cen2)),
               crest=round(20 * math.log10(np.abs(seg).max() / rms), 1),
               crest999=round(20 * math.log10(np.percentile(np.abs(seg), 99.9) / rms), 1))
    fmk = rpm * mpr / 60
    cy = detect_cycles(seg, SR, fmk)
    if cy is not None:
        _, pk, d, valid, name = cy
        Pv = d[valid].astype(float)
        out.update(nCycles=int(valid.sum()), marker=name)
        if len(Pv) >= 6:
            ci = np.arange(len(Pv)); fit = np.polyval(np.polyfit(ci, Pv, 2), ci)
            out['jitDet'] = round(100 * float((Pv - fit).std() / Pv.mean()), 2)
        dd = np.abs(np.diff(d))[valid[1:] & valid[:-1]]
        if len(dd): out['jitLoc'] = round(100 * float(dd.mean()) / Pv.mean(), 2)
        hp = fft_band(seg, SR, lo=150); en = []
        for i in np.where(valid)[0]:
            a = int(pk[i] - 0.25 * d[i]); b = a + d[i]
            if a >= 0 and b <= len(seg): en.append(math.sqrt(float(np.mean(hp[a:b] ** 2))))
        if len(en) >= 5: en = np.array(en); out['eJit'] = round(100 * float(en.std() / en.mean()), 1)
    return out


def find_audio(root, ref, vid):
    d = os.path.join(root, 'research/sounds/yt-raw', ref)
    for fn in sorted(os.listdir(d)):
        if fn.startswith(vid + '.') and not fn.endswith('.json'): return os.path.join(d, fn)
    raise FileNotFoundError(vid)


def gap(r, m):
    g = {}
    dif = [m['bandsReTotal'][k] - r['bandsReTotal'][k] for k in BN]
    g['dBands'] = {k: round(v, 1) for k, v in zip(BN, dif)}
    g['tiltRms'] = round(math.sqrt(sum(v * v for v in dif) / len(dif)), 1)
    dff = [m['bandsReFiring'][k] - r['bandsReFiring'][k] for k in BN]
    g['dBandsReFiring'] = {k: round(v, 1) for k, v in zip(BN, dff)}
    g['centOct'] = round(math.log2(m['centroidHz'] / r['centroidHz']), 2)
    d2 = [m['bandsRe200'][k] - r['bandsRe200'][k] for k in BN[1:]]
    g['dBandsRe200'] = {k: round(v, 1) for k, v in zip(BN[1:], d2)}
    g['tiltRms200'] = round(math.sqrt(sum(v * v for v in d2) / len(d2)), 1)
    g['dLfRe200'] = round(m['lfRe200'] - r['lfRe200'], 1)
    g['centOct200'] = round(math.log2(m['centroid200Hz'] / r['centroid200Hz']), 2)
    for k in ('jitDet', 'eJit', 'crest999', 'crest'):
        if k in r and k in m: g['d_' + k] = round(m[k] - r[k], 1)
    # ranking score: mic-robust part only (>= 200 Hz: phones / action cams roll off the 60-200 Hz band)
    s = g['tiltRms200'] + 6 * abs(g['centOct200'])
    s += 0.5 * abs(g.get('d_jitDet', 0)) + 0.1 * min(30.0, abs(g.get('d_eJit', 0))) + 0.5 * abs(g.get('d_crest999', 0))
    g['score'] = round(s, 1)
    return g


def main():
    root, specf, rendf, outf = sys.argv[1:5]
    spec = json.load(open(specf)); rend = json.load(open(rendf))
    res = []
    for i, it in enumerate(spec['items']):
        key = f"{i:02d}_{it['model']}_{it['vid']}"
        rr = rend.get(key, {})
        row = dict(key=key, item=it)
        try:
            af = find_audio(root, it['ref'], it['vid'])
            seg = decode(af, SR, ss=it['a0'], dur=it['a1'] - it['a0'])
            row['real'] = measure(seg, it['rpm'] * it['fpr'] / 60, it['fpr'], it['mpr'], 0.05)
            row['real']['levelDbfs'] = round(10 * math.log10(float(np.mean(seg ** 2)) + 1e-20), 1)
            if 'error' in rr: raise RuntimeError('render: ' + rr['error'][:200])
            ms = decode(rr['file'], SR, ss=rr['a0'], dur=rr['a1'] - rr['a0'])
            row['model'] = measure(ms, rr['modelRpm'] * it['fpr'] / 60, it['fpr'], it['mpr'], 0.04)
            row['model']['controlRpm'] = rr['modelRpm']; row['model']['mode'] = rr['mode']
            row['gap'] = gap(row['real'], row['model'])
        except Exception as e:  # noqa: BLE001
            row['error'] = str(e)[:300]
        res.append(row)
        r, m, g = row.get('real', {}), row.get('model', {}), row.get('gap', {})
        print(f"{key:34s} rpm {r.get('rpm')}/{m.get('rpm')}  cen {r.get('centroidHz')}/{m.get('centroidHz')} c2 {r.get('centroid200Hz')}/{m.get('centroid200Hz')}  jit {r.get('jitDet')}/{m.get('jitDet')}  "
              f"eJit {r.get('eJit')}/{m.get('eJit')}  cr {r.get('crest999')}/{m.get('crest999')}  tilt {g.get('tiltRms')} t2 {g.get('tiltRms200')}  score {g.get('score')} {row.get('error', '')}")
    json.dump(dict(generated='2026-12-17', method=__doc__, items=res), open(outf, 'w'), indent=1)


if __name__ == '__main__':
    main()
