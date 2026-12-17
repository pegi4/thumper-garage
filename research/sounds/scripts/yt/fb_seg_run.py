#!/usr/bin/env python3
"""Segment-driven analysis with rpm-range hints (resolves the octave ambiguity the way a listener does).
usage: python3 -I fb_seg_run.py <spec.json> <bike> <out.json> [videoId ...]
spec: {"<videoId>": {"layout": "i4"|"t270", "segs": [[t0, t1, "label", rpm_lo, rpm_hi, "condition", "note"], ...]}}
For each segment: decode [t0-1.5, t1+1.5] only, track the firing (i4) / cycle (t270) frequency inside the hint range,
then compute the fb_analyse segment metrics. Prints one line per segment."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import fb_analyse as Y

RAW = '/home/pegi4/Documents/motors3d/research/sounds/yt-raw'

def find(bike, vid):
    for f in os.listdir(os.path.join(RAW, bike)):
        if f.rsplit('.', 1)[0] == vid: return os.path.join(RAW, bike, f)
    return None

def run_seg(path, layout, t0, t1, rlo, rhi):
    pad = 1.5; c0 = max(0.0, t0 - pad); c1 = t1 + pad
    xs = Y.decode(path, (c0, c1)); x = xs.mean(axis=1)
    if layout == 'i4':
        lo, hi = rlo / 30.0, rhi / 30.0
        narrow = hi / lo < 1.9
        t, ff, conf, lev = Y.track(x, lo, hi, kmax=16, octave_fix=not narrow, off='quarter' if narrow else 'half')
        fc = ff / 4
    else:
        lo, hi = rlo / 120.0, rhi / 120.0
        t, ff, conf, lev = Y.track(x, lo, hi, kmax=40)
        fc = ff
    feats = Y.frame_features(x, xs, hop=0.25)
    r = Y.seg_metrics(x, t, fc, conf, ff, t0 - c0, min(t1, c0 + len(x) / Y.SR) - c0, layout, feats, 0.25)
    # shift times back to video time
    r['t0'] = round(t0, 2); r['t1'] = round(t1, 2)
    if 'orders' in r: r['orders']['window'] = [round(v + c0, 2) for v in r['orders']['window']]
    m = (t >= t0 - c0) & (t <= t1 - c0)
    rpm = fc[m] * 120
    if m.sum() > 2:
        step = max(1, int(m.sum() / 24))
        r['rpmTrack'] = [[round(float(tt + c0), 2), int(v)] for tt, v in zip(t[m][::step], rpm[::step])]
    peak = float(np.abs(xs[int((t0 - c0) * Y.SR): int((t1 - c0) * Y.SR)]).max())
    r['segPeak_dBFS'] = round(20 * math.log10(peak + 1e-12), 2)
    r['segClipPct'] = round(float(np.mean(np.abs(xs[int((t0 - c0) * Y.SR): int((t1 - c0) * Y.SR)]) > 0.985) * 100), 3)
    return r

def main():
    spec = json.load(open(sys.argv[1])); bike = sys.argv[2]; outp = sys.argv[3]; only = sys.argv[4:]
    res = json.load(open(outp)) if os.path.exists(outp) else {}
    for vid, sp in spec.items():
        if only and vid not in only: continue
        path = find(bike, vid)
        if not path: print('missing', vid); continue
        segs = []
        for s in sp['segs']:
            t0, t1, label, rlo, rhi = s[:5]
            r = run_seg(path, sp['layout'], t0, t1, rlo, rhi)
            r['label'] = label; r['condition'] = s[5] if len(s) > 5 else label; r['note'] = s[6] if len(s) > 6 else ''
            r['rpmHint'] = [rlo, rhi]
            segs.append(r)
            q = r.get('quality', {}); rp = r.get('rpm', {}); o = r.get('orders', {}); cy = r.get('cycle', {})
            ex = ''
            if o: ex = f" ORD rpm{o['rpm']} nf{o.get('nonFiring_dB')} k2m4 {o.get('k2mod4_dB')} oe{o.get('oddEven_dB')}"
            print(f"{vid} {label:>10} {t0:6.1f}-{t1:6.1f} rpm {rp.get('median')} [{rp.get('p10')},{rp.get('p90')}] c{rp.get('conf')} "
                  f"lvl {r.get('level_dBFS')} pk {r['segPeak_dBFS']} clip {r['segClipPct']} cent {r.get('centroidHz')} crest {r.get('crest_dB')} "
                  f"sp {q.get('speechMod')} wind {q.get('wind_dB')} toff {q.get('tonalOffComb')} jit {cy.get('intervalJitterRobustPct')} "
                  f"ejit {cy.get('firingEnergyJitterPct')} pm {cy.get('envPeakToMean')} sl {cy.get('slotEnergy_dB_0vs1', cy.get('slotEnergy_dB'))}{ex}")
            print('      bands', r.get('bands_dB_re_firing'))
        res[vid] = dict(layout=sp['layout'], segments=segs)
    json.dump(res, open(outp, 'w'), indent=1)

main()
