"""Overview of one YouTube reference file: f0 track + quality proxies on a coarse grid.
usage: python3 -I yt_overview.py <audio> <out.json> [--fmin 8] [--fmax 110] [--agg 1.0] [--chunk 60]
Prints a table (one row per --agg seconds): t, level dB, f0, rpm(4T single), comb conf,
smi (speech syllabic modulation), offHarm (music/tonal peaks), hf share, speech-band share.
Audio is decoded in --chunk second pieces (memory)."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ytlib as Y

a = sys.argv[1:]; src, oj = a[0], a[1]
opt = dict(fmin=8.0, fmax=110.0, agg=1.0, chunk=60.0, hop=0.1)
i = 2
while i < len(a):
    opt[a[i].lstrip('-')] = float(a[i + 1]); i += 2
info = Y.probe(src); dur = info['dur']; SR = 24000
T, F, C, L, FEAT = [], [], [], [], []
c0 = 0.0
while c0 < dur - 1.0:
    c1 = min(dur, c0 + opt['chunk'])
    pad0 = max(0.0, c0 - 1.0); pad1 = min(dur, c1 + 1.0)
    x = Y.decode(src, SR, pad0, pad1)
    if len(x) < SR: break
    t, f0, conf, lvl = Y.f0_track(x, SR, opt['fmin'], opt['fmax'], hop_s=opt['hop'])
    ft = Y.frame_features(x, SR, t, f0)
    t = t + pad0
    m = (t >= c0) & (t < c1)
    T += list(t[m]); F += list(f0[m]); C += list(conf[m]); L += list(lvl[m]); FEAT += [f for f, k in zip(ft, m) if k]
    c0 = c1
T, F, C, L = map(np.array, (T, F, C, L))
rows = []
step = opt['agg']; t = 0.0
print(f"# {os.path.basename(src)} dur {dur:.1f}s sr {info['sr']} ch {info['ch']} {info['codec']}")
print("    t    lvl    f0    rpm  conf   smi  offH  hf   sb")
while t < dur:
    m = (T >= t) & (T < t + step)
    if m.any():
        idx = np.where(m)[0]
        f = float(np.median(F[idx])); c = float(np.median(C[idx])); l = float(np.max(L[idx]))
        smi = np.median([FEAT[j]['smi'] for j in idx if FEAT[j]['smi'] is not None] or [np.nan])
        oh = np.median([FEAT[j]['offHarm'] for j in idx if FEAT[j]['offHarm'] is not None] or [np.nan])
        hf = np.median([FEAT[j]['hfShare_dB'] for j in idx if FEAT[j]['hfShare_dB'] is not None] or [np.nan])
        sb = np.median([FEAT[j]['sbShare_dB'] for j in idx if FEAT[j]['sbShare_dB'] is not None] or [np.nan])
        rows.append(dict(t=round(t, 1), lvl=round(l, 1), f0=round(f, 2), rpm=int(120 * f), conf=round(c, 2),
                         smi=round(float(smi), 2), offHarm=float(oh), hf=round(float(hf), 1), sb=round(float(sb), 1)))
        r = rows[-1]
        print(f"{r['t']:6.1f} {r['lvl']:6.1f} {r['f0']:6.2f} {r['rpm']:5d} {r['conf']:5.2f} {r['smi']:5.2f} {r['offHarm']:4.0f} {r['hf']:5.1f} {r['sb']:5.1f}")
    t += step
json.dump(dict(file=os.path.basename(src), dur=dur, info=info, opt=opt, rows=rows,
               track=dict(t=[round(v, 2) for v in T], f0=[round(v, 2) for v in F], conf=[round(v, 2) for v in C],
                          lvl=[round(v, 1) for v in L])), open(oj, 'w'))
