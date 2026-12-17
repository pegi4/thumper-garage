"""Build research/sounds/yt/<bike>.json (metadata + measurements only, no audio) for the small singles.
usage: python3 -I ss_build_json.py <bike> <notes.json> <meta dir> <scan dir> <seg dir> <out.json>
  notes.json : hand annotations per video (generation, exhaust, mods, mic, content, gradeCap, segment notes/grades)
  meta dir   : yt-dlp --dump-json metadata (<id>.json) -- only title/channel/upload_date/duration/chapters are read
  scan dir   : ss_single_analyse.py scan output (<bike>/<id>[.cNNNN].json)
  seg dir    : ss_single_analyse.py seg output (<bike>/<id>.seg.json)
Grades: auto grade from clipping, speech (syllabic modulation), comb confidence and the clean-frame share, then
capped by the per-video gradeCap and overridden by a per-segment 'grade' in notes.json (reason kept in 'gradeNote')."""
import json, sys, glob, os, math
import numpy as np
bike, notesf, metad, scand, segd, outf = sys.argv[1:7]
notes = json.load(open(notesf))
SWEEP = ('rev', 'pull', 'accel', 'ride-by', 'flames', 'dyno-wot', 'blip', 'gears', 'pass', 'hard-riding', 'flare')
ORDER = 'ABC'
def scan_frames(vid):
    fr = []
    for f in sorted(glob.glob(os.path.join(scand, bike, vid + '.json')) + glob.glob(os.path.join(scand, bike, vid + '.c*.json'))):
        j = json.load(open(f)); fr += j['frames']
    return fr
def file_quality(vid):
    cl, ag = [], []
    for f in sorted(glob.glob(os.path.join(scand, bike, vid + '.json')) + glob.glob(os.path.join(scand, bike, vid + '.c*.json'))):
        j = json.load(open(f)); cl.append(j['clipping']); ag.append(j['agc'])
    return dict(peakDbfs=max(c['peakDbfs'] for c in cl), over099Pct=round(max(c['over099Pct'] for c in cl), 3),
                plateauRuns3=sum(c['plateauRuns3'] for c in cl),
                agcLevelStep250ms_p95_dB=max(a['levelStep250ms_p95_dB'] for a in ag),
                agcLevelStep250ms_p99_dB=max(a['levelStep250ms_p99_dB'] for a in ag))
out = dict(bike=bike, generatedBy='research/sounds/scripts/yt/ss_build_json.py', date='2026-12-17',
           purpose='Local calibration targets from YouTube reference audio (measurement only; audio is NOT stored in the repo, '
                   'NOT redistributed, kept only in research/sounds/yt-raw/ which is gitignored).',
           method=notes['_method'], bikeNotes=notes.get('_bike', {}), videos=[], bestSegments=[], problems=notes.get('_problems', []))
for vid, nv in notes['videos'].items():
    m = json.load(open(os.path.join(metad, vid + '.json')))
    fr = scan_frames(vid)
    t = np.array([q['t'] for q in fr]); rpm = np.array([q['rpm'] for q in fr], float); conf = np.array([q['conf'] for q in fr])
    lvl = np.array([q['lvl'] for q in fr]); syl = np.array([q['syllabicMod'] or 0 for q in fr]); off = np.array([q['offCombTonal_dB'] for q in fr])
    wind = np.array([q['windLF_dB'] for q in fr])
    segs = json.load(open(os.path.join(segd, bike, vid + '.seg.json'))) if os.path.exists(os.path.join(segd, bike, vid + '.seg.json')) else []
    v = dict(videoId=vid, url=f'https://www.youtube.com/watch?v={vid}', title=m.get('title'), channel=m.get('channel'),
             uploadDate=m.get('upload_date'), durationS=m.get('duration'),
             chapters=[dict(t=c['start_time'], title=c['title']) for c in (m.get('chapters') or [])] or None)
    for k in ('model', 'generation', 'exhaust', 'mods', 'mic', 'content', 'notes'):
        if k in nv: v[k] = nv[k]
    v['fileQuality'] = file_quality(vid)
    cap = nv.get('gradeCap', 'A'); v['gradeCap'] = cap
    if 'gradeCapReason' in nv: v['gradeCapReason'] = nv['gradeCapReason']
    v['segments'] = []
    sn = nv.get('segments', {})
    for r in segs:
        key = f"{r['t0']}:{r['t1']}"; ns = sn.get(key, {})
        if ns.get('drop'): continue
        cond = ns.get('condition', r['condition'])
        sweep = any(s in cond for s in SWEEP) and 'steady' not in cond
        mk = (t >= r['t0']) & (t < r['t1'])
        ok = mk & (conf >= 1.5)
        q = dict(t0=r['t0'], t1=r['t1'], condition=cond)
        if ok.sum() >= 3:
            rr = rpm[ok]
            q['rpmTrack'] = dict(p10=int(np.percentile(rr, 10)), p50=int(np.median(rr)), p90=int(np.percentile(rr, 90)), max=int(rr.max()),
                                 confMedian=round(float(np.median(conf[mk])), 2), framesUsedPct=int(100 * ok.sum() / max(1, mk.sum())))
        if not sweep:
            q['rpm'] = r['rpm']; q['f0Hz'] = r['f0Hz']
            if 'rpmRange1s' in r: q['rpmRange1s'] = r['rpmRange1s']
        else:
            q['rpm'] = None
            q['rpmNote'] = 'transient: rpm from the 0.1 s comb track (rpmTrack); whole-segment f0 metrics omitted'
        b = r['bandsReFiring_dB']; tot = 10 * math.log10(sum(10 ** (x / 10) for x in b.values()))
        met = dict(levelDbfs=r['levelDbfs'], clipPct=r['clipPct'], crestFactor_dB=r['crestFactor_dB'], centroidHz=r['centroidHz'],
                   bandsShare_dB={k: round(x - tot, 1) for k, x in b.items()})
        if not sweep:
            met.update(bandsReFiring_dB=b, harmonics1to12_dB=r['harmonics1to12_dB'], halfOrderRatio_dB=r['halfOrderRatio_dB'],
                       nhrSpectral_dB_0_2k=r['nhrSpectral_dB_0_2k'])
            for k in ('nCycles', 'cycleMarker', 'periodJitterPct', 'periodJitterRobustPct', 'periodJitterDetrendedPct', 'periodJitterLocalPct',
                      'firingEnergyJitterHFPct', 'firingEnergyJitterLFPct', 'firingEnergyLag1Corr', 'hfPulse'):
                if k in r: met[k] = r[k]
        q['metrics'] = met
        sylm = float(np.median(syl[mk])) if mk.any() else 0.0
        cleanf = float(((conf >= 2) & (syl < 0.3) & (off < 5))[mk].mean()) if mk.any() else 0.0
        cm = float(np.median(conf[mk])) if mk.any() else 0.0
        q['quality'] = dict(cleanFramePct=int(100 * cleanf), syllabicModMedian=round(sylm, 2),
                            offCombTonalMedian_dB=round(float(np.median(off[mk])), 1) if mk.any() else None,
                            windLFMedian_dB=round(float(np.median(wind[mk])), 1) if mk.any() else None)
        dur = r['t1'] - r['t0']
        if not sweep:
            g = 'A' if (r['clipPct'] < 0.1 and cleanf >= 0.7 and sylm < 0.12 and cm >= 3 and dur >= 2.5) else \
                'B' if (r['clipPct'] < 1 and cleanf >= 0.4 and cm >= 2) else 'C'
        else:
            g = 'A' if (r['clipPct'] < 0.1 and sylm < 0.12 and cm >= 2.5) else 'B' if (r['clipPct'] < 1 and cm >= 1.8) else 'C'
        if not sweep and 'rpmTrack' in q and abs(r['rpm'] - q['rpmTrack']['p50']) > 0.08 * q['rpmTrack']['p50']:
            q['rpmDisagreement'] = f"segment comb {r['rpm']} vs track median {q['rpmTrack']['p50']} rpm: harmonic/octave ambiguity, f0 metrics unreliable"
            g = 'C'
        q['autoGrade'] = g
        g = ORDER[max(ORDER.index(g), ORDER.index(cap))]
        if 'grade' in ns: g = ns['grade']
        q['grade'] = g
        if 'note' in ns: q['note'] = ns['note']
        v['segments'].append(q)
        if g == 'A':
            out['bestSegments'].append(dict(videoId=vid, t0=r['t0'], t1=r['t1'], condition=cond, rpm=q.get('rpm') or q.get('rpmTrack', {}).get('p50'),
                                            exhaust=nv.get('exhaust'), generation=nv.get('generation')))
    out['videos'].append(v)
json.dump(out, open(outf, 'w'), indent=1, ensure_ascii=False)
print(outf, len(out['videos']), 'videos', sum(len(v['segments']) for v in out['videos']), 'segments', len(out['bestSegments']), 'grade A')
for v in out['videos']:
    print(' ', v['videoId'], v.get('exhaust', '')[:40], ' '.join(f"{s['t0']:.0f}-{s['t1']:.0f}:{s['condition'][:14]}:{s['grade']}" for s in v['segments']))
