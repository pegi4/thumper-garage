# pick stationary windows and pulls from an auto yt_analyse json (track at 0.5 s)
import json, sys
import numpy as np
d = json.load(open(sys.argv[1])); L = float(sys.argv[2]) if len(sys.argv) > 2 else 4.0
bins = [(1000, 1800), (1800, 3000), (3000, 4000), (4000, 5000), (5000, 6500), (6500, 8500), (8500, 15000)]
t = np.array(d['track']['t']); r = np.array(d['track']['rpm'], float); c = np.array(d['track']['conf']); lv = np.array(d['track']['dBFS'])
sp = np.array(d['frames']['speechMod'][:len(t)])
n = int(L / 0.5); cand = []
for i in range(0, len(t) - n):
    w = r[i:i + n]
    if lv[i:i + n].min() < -45 or np.median(c[i:i + n]) < 3.5: continue
    st = np.percentile(w, 90) / np.percentile(w, 10)
    if st < 1.05: cand.append((st - 1 - 0.01 * np.median(c[i:i + n]) + 0.1 * np.median(sp[i:i + n]), t[i], t[i + n - 1], np.median(w)))
cand.sort(); used = []; per = {}
for sc, a, b, m in cand:
    if any(not (b < u0 or a > u1) for u0, u1 in used): continue
    bi = [k for k, (lo, hi) in enumerate(bins) if lo <= m < hi]
    if not bi or per.get(bi[0], 0) >= 2: continue
    per[bi[0]] = per.get(bi[0], 0) + 1; used.append((a, b)); print(f'steady {a:.1f} {b:.1f} rpm {m:.0f} score {sc:.3f}')
# pulls
rs = np.convolve(r, np.ones(3) / 3, mode='same'); pulls = []
i = 0
while i < len(t) - 6:
    j = i
    while j + 1 < len(t) and rs[j + 1] >= rs[j] * 0.995 and c[j + 1] > 2.5: j += 1
    if t[j] - t[i] >= 2.5 and rs[j] / max(rs[i], 1) > 1.35: pulls.append((t[i], t[j], rs[i], rs[j]))
    i = j + 1
pulls.sort(key=lambda p: -(p[1] - p[0]))
for p in pulls[:6]: print(f'pull {p[0]:.1f} {p[1]:.1f} rpm {p[2]:.0f}->{p[3]:.0f}')
