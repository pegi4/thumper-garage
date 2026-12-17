# Compare model WAVs (vit-spec-render.mjs) with the proxy windows (rec-tilt.py output): tilt / centroid / harmonic contrast.
#   python3 -I vit-spec-compare.py <wav dir> <rec-tilt.jsonl>
import sys, json, os
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from specnp import decode, analyse
d, recf = sys.argv[1], sys.argv[2]
recs = {}
for l in open(recf):
    r = json.loads(l); recs[r['name']] = r
jobs = json.load(open(os.path.join(d, 'jobs.json')))
for n, j in jobs.items():
    x = decode(os.path.join(d, n + '.wav'), 48000, 0.2, 60.0)
    f0 = j['meanRpm'] / 120
    m = analyse(x, 48000, f0)
    r = recs.get(j['ref'], {})
    dt = [round(float(a) - float(b), 1) for a, b in zip(m['tilt'], r.get('tilt', []))]
    print(f"{n:22s} model tilt {[float(v) for v in m['tilt']]} cen {m['cen']:5d} q {float(m.get('q', 0)):5.1f} | ref {j['ref']:22s} tilt {r.get('tilt')} cen {r.get('cen')} q {r.get('q')} | Δtilt {dt} rms {round((sum(v*v for v in dt)/max(1,len(dt)))**0.5,1)}")
