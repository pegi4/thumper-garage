"""Condense ss_single_analyse.py scan JSONs (whole file or .cNNNN chunks) -> block table + candidate segments.
usage: python3 -I ss_condense.py <scan dir> <bike> <videoId> [--block 2] [--idlemax 2600]
Frames are 'clean' when comb confidence >= 2, level within 30 dB of the file max, no speech flags
(speechPitchy < 0.3, syllabicMod < 0.3) and no strong off-comb tonal peaks (offCombTonal_dB < 5).
Candidates: steady runs (rpm within +-4 % of the run median for >= 2 s) and sweeps (rpm rising or
falling by > 25 % within <= 6 s with comb confidence >= 1.5)."""
import json, sys, glob, os
import numpy as np
a = sys.argv[1:]; d, bike, vid = a[0], a[1], a[2]
blk = float(a[a.index('--block') + 1]) if '--block' in a else 2.0
idlemax = float(a[a.index('--idlemax') + 1]) if '--idlemax' in a else 2600
fs = sorted(glob.glob(os.path.join(d, bike, vid + '.json')) + glob.glob(os.path.join(d, bike, vid + '.c*.json')))
fr = []; clip = []; agc = []
for f in fs:
    j = json.load(open(f)); fr += j['frames']; clip.append(j['clipping']); agc.append(j['agc'])
t = np.array([q['t'] for q in fr]); rpm = np.array([q['rpm'] for q in fr], float); conf = np.array([q['conf'] for q in fr])
lvl = np.array([q['lvl'] for q in fr]); B = np.array([q['bandsReFiring'] for q in fr])
sp = np.array([q['speechPitchy'] or 0 for q in fr]); sy = np.array([q['syllabicMod'] or 0 for q in fr])
off = np.array([q['offCombTonal_dB'] for q in fr]); wind = np.array([q['windLF_dB'] for q in fr])
print(f"# {bike}/{vid} frames {len(fr)} clip {clip} agc {agc}")
clean = (conf >= 2) & (lvl > lvl.max() - 30) & (sp < 0.3) & (sy < 0.3) & (off < 5)
print("   t0  rpm  rpmMin rpmMax conf  lvl  clean%  bands[60-200 200-500 .5-1k 1-2k 2-4k 4-8k]  off  wind sp  syl")
for b0 in np.arange(t.min() // blk * blk, t.max() + 1e-9, blk):
    m = (t >= b0) & (t < b0 + blk)
    if not m.any(): continue
    bm = np.median(B[m], 0)
    print(f"{b0:6.0f} {np.median(rpm[m]):5.0f} {np.percentile(rpm[m],10):5.0f} {np.percentile(rpm[m],90):5.0f} {np.median(conf[m]):4.1f} {np.median(lvl[m]):6.1f} {100*clean[m].mean():4.0f}  "
          + ' '.join(f'{v:5.1f}' for v in bm) + f"  {np.median(off[m]):5.1f} {np.median(wind[m]):5.1f} {sp[m].max():.1f} {np.median(sy[m]):.2f}")
# steady runs
print("## steady runs (>=2 s, +-4 %)")
i = 0; n = len(t)
while i < n:
    if not clean[i]: i += 1; continue
    j = i + 1; gap = 0
    while j < n:
        med = np.median(rpm[i:j][clean[i:j]])
        if clean[j] and abs(rpm[j] - med) / med <= 0.04: gap = 0
        elif not clean[j] and gap < 3: gap += 1
        else: break
        j += 1
    j -= gap
    if t[j - 1] - t[i] >= 2.0:
        m = slice(i, j); r = rpm[m][clean[m]]
        print(f"  {t[i]:7.1f}-{t[j-1]:7.1f}  rpm {np.median(r):5.0f} ({r.min():.0f}-{r.max():.0f})  conf {np.median(conf[m]):.1f} lvl {np.median(lvl[m]):.1f}  {'IDLE' if np.median(r) < idlemax else 'steady'}")
    i = max(j, i + 1)
print("## sweeps (>25 % in <=6 s, conf>=1.5)")
ok = (conf >= 1.5) & (sp < 0.3) & (lvl > lvl.max() - 30)
i = 0
while i < n - 5:
    if not ok[i]: i += 1; continue
    # extend monotonic (allow 3 % back-steps) up or down
    for sgn in (1, -1):
        j = i; ext = rpm[i]
        while j + 1 < n and ok[j + 1] and t[j + 1] - t[i] <= 6 and sgn * (rpm[j + 1] - ext) > -0.03 * ext:
            j += 1; ext = max(ext, rpm[j]) if sgn > 0 else min(ext, rpm[j])
        if j > i and sgn * (rpm[j] - rpm[i]) / rpm[i] > 0.25 and t[j] - t[i] >= 0.8:
            print(f"  {t[i]:7.1f}-{t[j]:7.1f}  {'UP ' if sgn>0 else 'DN '} {rpm[i]:5.0f}->{rpm[j]:5.0f}  {(rpm[j]-rpm[i])/(t[j]-t[i]):+6.0f} rpm/s conf {np.median(conf[i:j+1]):.1f} lvl {np.median(lvl[i:j+1]):.1f}")
            i = j; break
    i += 1
