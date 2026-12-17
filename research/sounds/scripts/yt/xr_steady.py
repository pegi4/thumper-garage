#!/usr/bin/env python3
"""Find the steadiest window (min relative rpm spread of the scanned f0 track) inside given ranges.
  xr_steady.py <scan_dir> <videoId> <len_s> t0-t1 [t0-t1 ...]"""
import glob, json, os, sys
import numpy as np
d, vid, L = sys.argv[1], sys.argv[2], float(sys.argv[3])
fr = []
for p in sorted(glob.glob(os.path.join(d, vid + '.json')) + glob.glob(os.path.join(d, vid + '__*.json'))):
    fr += json.load(open(p))['frames']
t = np.array([q['t'] for q in fr]); f = np.array([q['f0'] for q in fr]); c = np.array([q['conf'] for q in fr])
for rg in sys.argv[4:]:
    a, b = map(float, rg.split('-')); best = None
    for s in np.arange(a, b - L + 0.01, 0.5):
        m = (t >= s) & (t <= s + L)
        if m.sum() < 5: continue
        ok = m & (c > 1.2)
        if ok.sum() < 0.85 * m.sum(): continue
        sp = np.std(np.log(f[ok]))
        if best is None or sp < best[0]: best = (sp, s, np.median(f[ok]) * 120)
    print(vid, rg, None if best is None else f"{best[1]:.1f}-{best[1]+L:.1f} spread {100*best[0]:.1f}% rpm {best[2]:.0f}")
