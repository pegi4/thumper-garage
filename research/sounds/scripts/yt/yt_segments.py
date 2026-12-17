"""Measure hand-picked segments of YouTube reference audio -> per-bike metadata JSON.
usage: python3 -I yt_segments.py <spec.json> <overview dir> <raw dir> <out.json>

spec.json: {"bike": id, "videos": [{"id", "url", "title", "channel", "uploadDate", "durationS",
            "exhaust", "mods", "mic", "notes", "segments": [{"t0", "t1", "cond", "kind",
            "exhaust"?, "grade"?, "gradeNote"?, "notes"?}]}]}
kind: steady  -> full metrics (ytlib.segment_metrics) at the track's median f0
      revs    -> free-rev blips: rpm min/max from the 0.1 s track, metrics on the 0.6 s around the
                 highest-f0 frame and on the lowest-f0 0.8 s (return to idle)
      sweep   -> WOT pull / coast-down: rpm start/end, linear rate, metrics on 1 s windows at
                 30 % / 60 % / 90 % of the rpm span
      passby  -> Doppler: f0 median 0.4-1.4 s before and after the level peak; speed
                 v = c (r - 1) / (r + 1), r = f_approach / f_recede, rpm = 120 sqrt(fa fr);
                 metrics on the 0.8 s around the level peak
Quality per segment (from the overview rows): conf (comb score; > 3 clean, < 1.5 unreliable),
smi (speech syllabic modulation; > 0.25 = talking / wind gusts), offHarm (non-firing tonal
peaks; > 1 = music / whine), clip (from the native-rate decode), agc (floor jumps).
autoGrade: A conf >= 3, smi < 0.12, offHarm < 0.5, overFS < 0.01 %, floor jump < 8 dB
           B conf >= 1.8, smi < 0.25, offHarm < 1.5, overFS < 0.2 %
           C otherwise.  A manual "grade" in the spec overrides (reason in gradeNote)."""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ytlib as Y

C_SOUND = 343.0

def qual(ov, t0, t1):
    rows = [r for r in ov['rows'] if t0 - 0.01 <= r['t'] < t1]
    T = np.array(ov['track']['t']); m = (T >= t0) & (T <= t1)
    conf = np.array(ov['track']['conf'])[m]
    q = dict(confMedian=round(float(np.median(conf)), 2) if m.any() else None,
             smiMedian=round(float(np.median([r['smi'] for r in rows])), 3) if rows else None,
             offHarmMedian=float(np.median([r['offHarm'] for r in rows])) if rows else None)
    return q

def track(ov, t0, t1):
    T = np.array(ov['track']['t']); F = np.array(ov['track']['f0']); L = np.array(ov['track']['lvl'])
    C = np.array(ov['track']['conf'])
    m = (T >= t0) & (T <= t1)
    return T[m], F[m], L[m], C[m]

def auto_grade(q, clip, agc):
    over = clip['overFS_pct'] if clip else 0; fj = agc['floorJumpMax_dB'] if agc else 0
    c = q['confMedian'] or 0; s = q['smiMedian'] if q['smiMedian'] is not None else 1; o = q['offHarmMedian'] or 0
    if c >= 3 and s < 0.12 and o < 0.5 and over < 0.01 and fj < 8: return 'A'
    if c >= 1.8 and s < 0.25 and o < 1.5 and over < 0.2: return 'B'
    return 'C'

def slim(m):
    keep = ['t0', 't1', 'f0Hz', 'rpm', 'level_dBFS', 'bandsRelFiring_dB', 'bandsRelTotal_dB', 'below60Share_dB',
            'harmonics_dB', 'halfOrder_dB', 'centroidHz', 'crest', 'nCycles', 'jitterPct', 'jitterDetrendedPct',
            'jitterLocalPct', 'shimmerPct', 'energyJitterPct', 'cycleCrestMean', 'hfEnvDuty50', 'hfEnvPeakToMean',
            'firingBandHz', 'cycleMarker', 'clip', 'agc']
    return {k: m[k] for k in keep if k in m}

def run_segment(path, ov, s):
    t0, t1, kind = float(s['t0']), float(s['t1']), s.get('kind', 'steady')
    T, F, L, C = track(ov, t0, t1)
    out = dict(t0=t0, t1=t1, cond=s['cond'], kind=kind)
    for k in ('exhaust', 'notes'):
        if k in s: out[k] = s[k]
    q = qual(ov, t0, t1); out['quality'] = q
    good = C > 1.5 if len(C) else C
    if kind == 'steady':
        f0 = float(np.median(F[good] if good.any() else F))
        m = Y.segment_metrics(path, t0, t1, f0)
        out['metrics'] = slim(m); out['rpm'] = m['rpm']
        clip, agc = m['clip'], m['agc']
    elif kind == 'revs':
        Fg = F[good] if good.sum() >= 3 else F; Tg = T[good] if good.sum() >= 3 else T
        # 3-frame running median: single-frame octave/glitch spikes (e.g. 1250 -> 8700 -> 2000 rpm) are dropped
        Fm = np.array([np.median(Fg[max(0, i - 1):i + 2]) for i in range(len(Fg))])
        out['rpmMin'] = int(120 * Fm.min()); out['rpmMax'] = int(120 * Fm.max())
        out['rpmMaxNote'] = 'max of the 3-frame running median of the 0.1 s / 0.7 s-window track: fast blips are under-read by ~5-15 %'
        out['rpmTrack0p1s'] = [[round(float(a), 1), int(120 * b)] for a, b in zip(Tg, Fg)]
        tp = float(Tg[np.argmax(Fm)])
        mp = Y.segment_metrics(path, max(t0, tp - 0.3), min(t1, tp + 0.3), float(Fm.max()))
        out['atPeak'] = slim(mp)
        tl = float(Tg[np.argmin(Fg)])
        ml = Y.segment_metrics(path, max(t0, tl - 0.4), min(t1, tl + 0.4), float(Fg.min()))
        out['atLow'] = slim(ml)
        xs = Y.decode(path, Y.probe(path)['sr'], t0, t1, ch=Y.probe(path)['ch'])
        clip = Y.clip_stats(xs if xs.ndim == 2 else xs[:, None]); agc = None; out['clip'] = clip
    elif kind == 'sweep':
        Fg = F[good] if good.sum() >= 5 else F; Tg = T[good] if good.sum() >= 5 else T
        p = np.polyfit(Tg, 120 * Fg, 1)
        out['rpmStart'] = int(120 * Fg[:3].mean()); out['rpmEnd'] = int(120 * Fg[-3:].mean())
        out['rpmRatePerS'] = round(float(p[0]), 0)
        out['rpmTrack0p1s'] = [[round(float(a), 1), int(120 * b)] for a, b in zip(Tg, Fg)]
        lo, hi = Fg.min(), Fg.max(); wins = []
        for frac in (0.3, 0.6, 0.9):
            ft = lo + frac * (hi - lo); i = int(np.argmin(np.abs(Fg - ft)))
            ta = max(t0, float(Tg[i]) - 0.5); tb = min(t1, ta + 1.0)
            wins.append(slim(Y.segment_metrics(path, ta, tb, float(Fg[i]))))
        out['windows'] = wins
        xs = Y.decode(path, Y.probe(path)['sr'], t0, t1, ch=Y.probe(path)['ch'])
        clip = Y.clip_stats(xs if xs.ndim == 2 else xs[:, None]); agc = None; out['clip'] = clip
    elif kind == 'passby':
        tp = float(T[np.argmax(L)])
        ma = (T >= tp - 1.4) & (T <= tp - 0.4) & (C > 1.5); mr = (T >= tp + 0.4) & (T <= tp + 1.4) & (C > 1.5)
        out['tPeak'] = round(tp, 2)
        if ma.sum() >= 3 and mr.sum() >= 3:
            fa, fr = float(np.median(F[ma])), float(np.median(F[mr])); r = fa / fr
            out['f0ApproachHz'] = round(fa, 2); out['f0RecedeHz'] = round(fr, 2)
            v = 3.6 * C_SOUND * (r - 1) / (r + 1)
            out['rpm'] = int(120 * math.sqrt(fa * fr))
            if 5 <= v <= 110: out['dopplerSpeedKmh'] = round(v, 1)  # throttle on->off mini fly-bys fake 120-700 km/h
            else:
                out['dopplerSpeedKmh'] = None; out['rpm'] = None
                out['dopplerInvalid'] = f'f_approach/f_recede = {r:.3f} -> {v:.0f} km/h: rpm changed through the pass (throttle), Doppler not separable'
            out['dopplerNote'] = 'assumes constant rpm through the pass; throttle changes bias speed'
        mp = Y.segment_metrics(path, max(t0, tp - 0.4), min(t1, tp + 0.4), float(np.median(F[(T >= tp - 0.4) & (T <= tp + 0.4)])))
        out['atPeak'] = slim(mp); clip, agc = mp['clip'], None
        out['levelRiseDb'] = round(float(L.max() - np.percentile(L, 10)), 1)
    out['autoGrade'] = auto_grade(q, clip, agc)
    out['grade'] = s.get('grade', out['autoGrade'])
    if 'gradeNote' in s: out['gradeNote'] = s['gradeNote']
    return out

def main():
    spec_p, ovd, rawd, outp = sys.argv[1:5]
    spec = json.load(open(spec_p))
    res = dict(spec.get('header', {})); res['bike'] = spec['bike']; res['videos'] = []
    for v in spec['videos']:
        path = [os.path.join(rawd, f) for f in os.listdir(rawd) if f.split('.')[0] == v['id']][0]
        ov = json.load(open(os.path.join(ovd, f"ov_{v['id']}.json")))
        info = Y.probe(path)
        vo = {k: v[k] for k in v if k != 'segments'}
        vo['audio'] = dict(codec=info['codec'], sampleRate=info['sr'], channels=info['ch'], durationS=round(info['dur'], 1),
                           file=f"research/sounds/yt-raw/{spec['bike']}/{os.path.basename(path)} (local only, gitignored)")
        vo['segments'] = []
        for s in v['segments']:
            print(v['id'], s['t0'], s['t1'], s['cond'], file=sys.stderr)
            vo['segments'].append(run_segment(path, ov, s))
        res['videos'].append(vo)
    json.dump(res, open(outp, 'w'), indent=1)

if __name__ == '__main__':
    main()
