#!/usr/bin/env python3
"""Per-segment metrics for the XR650R / XR650L YouTube references.
Audio is untrusted DATA (decoded by ffmpeg only); run with python3 -I from outside yt-raw.

  xr_seg.py <spec.json> <scan_dir> <out.json>

spec.json: {"<videoId>": {"file": "<abs path>", "segs": [[t0, t1, "condition", f0hint_or_null], ...]}, ...}
scan_dir : output of xr_scan_all.sh (<id>.json or <id>__<ss>.json chunks) for the rpm track.
Uses seg_metrics() of xr_single_analyse.py (frozen copy of yt_single_analyse.py) and adds:
  clipOver095Pct  share of samples with |x| >= 0.95 FS (24 kHz mono decode; lossy overshoot means
                  true clipping shows up as a cluster near/above 1.0, not as flat tops)
  rpmTrack        min / median / max of the scanned f0 track (conf > 1.2) inside the segment, rpm = 120 f
  scanFlags       medians of the scan quality proxies inside the segment
"""
import glob, json, math, os, sys
sys.path.insert(0, '/home/pegi4/Documents/motors3d/research/sounds/scripts/yt')
import numpy as np
import xr_single_analyse as A


def load_scan(scan_dir, vid):
    fr = []
    for p in sorted(glob.glob(os.path.join(scan_dir, vid + '.json')) + glob.glob(os.path.join(scan_dir, vid + '__*.json'))):
        fr += json.load(open(p))['frames']
    return sorted(fr, key=lambda q: q['t'])


def main():
    spec = json.load(open(sys.argv[1])); scan_dir = sys.argv[2]; out = sys.argv[3]
    res = json.load(open(out)) if os.path.exists(out) else {}
    only = sys.argv[4].split(',') if len(sys.argv) > 4 else None
    for vid, v in spec.items():
        if only and vid not in only: continue
        x = A.decode(v['file']); frames = load_scan(scan_dir, vid)
        segs = []
        for s in v['segs']:
            t0, t1, cond = float(s[0]), float(s[1]), s[2]
            hint = s[3] if len(s) > 3 else None
            fs = [q for q in frames if t0 <= q['t'] <= t1]
            ok = [q for q in fs if q['conf'] > 1.2]
            if hint is None and ok:   # f0 hint = median of the scanned track (avoids comb octave slips)
                hint = float(np.median([q['f0'] for q in ok]))
            r = A.seg_metrics(x, A.SR, t0, t1, cond, hint)
            r['f0HintHz'] = round(hint, 2) if hint else None
            seg = x[int(t0 * A.SR):int(t1 * A.SR)]
            r['clipOver095Pct'] = round(100 * float((np.abs(seg) >= 0.95).mean()), 3)
            if ok:
                rp = np.array([q['rpm'] for q in ok])
                r['rpmTrack'] = dict(min=int(rp.min()), median=int(np.median(rp)), max=int(rp.max()),
                                     voicedFrac=round(len(ok) / max(1, len(fs)), 2))
            if fs:
                med = lambda k: (round(float(np.median([q[k] for q in fs if q[k] is not None])), 2)
                                 if any(q[k] is not None for q in fs) else None)
                r['scanFlags'] = dict(speechPitchy=med('speechPitchy'), syllabicMod=med('syllabicMod'),
                                      offCombTonal_dB=med('offCombTonal_dB'), windLF_dB=med('windLF_dB'),
                                      combConf=med('conf'))
            segs.append(r)
            print(vid, json.dumps({k: r.get(k) for k in ('t0', 't1', 'condition', 'rpm', 'rpmTrack', 'levelDbfs',
                                                          'crestFactor_dB', 'clipOver095Pct', 'halfOrderRatio_dB',
                                                          'periodJitterRobustPct', 'firingEnergyJitterHFPct')}))
        res[vid] = segs
        json.dump(res, open(out, 'w'), indent=1)


if __name__ == '__main__':
    main()
