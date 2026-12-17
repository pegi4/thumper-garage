#!/usr/bin/env python3
"""Assemble research/sounds/yt/<bike-id>.json (metadata + metrics only, no audio) for the tomos-other set.

usage: python3 -I tomos_other_assemble.py
Inputs (all local):
  research/sounds/yt-raw/<bike>/<id>.info.json   yt-dlp metadata (untrusted; parsed as JSON only)
  research/sounds/yt/analysis/<bike>/<id>.json   tomos_other_analyse.py output
  research/sounds/scripts/yt/tomos_other_annotations.json   hand notes (exhaust, mods, mic, context, caps)
Auto rules (then capped / overridden by the annotations):
  condition: steady & rpm50 < 2700 -> idle; steady above -> 'held revs (no load)' when the context is
             stationary, 'steady cruise / constant throttle' when onboard, 'pass-by' when ride-by;
             rising -> 'free-rev blip' (stationary) or 'WOT pull in gear' (onboard); falling -> 'rev-down / overrun'
  grade A: q >= 2.0, >= 1.5 s (rising >= 0.8 s), clip < 0.05 %, no tones, no AGC step, speech index < 0.35,
           cycle metrics present, not octave-flagged
        B: q >= 1.5 and >= 0.8 s (rising >= 0.5 s);  C: the rest with q >= 1.3
  octave flag: another segment within 3 s has an rpm ratio of 2.0 +- 6 % (tracker or 4-stroking ambiguity)
"""
import json, os, glob, re

ROOT = '/home/pegi4/Documents/motors3d/research/sounds'
BIKES = {
    'tomos-a35': 'Tomos Automatic A35 family (A35 engine: Sprint, Targa, Targa LX, Streetmate, Revival, Classic, Flexer, LX, Califone/Mofa)',
    'tomos-a3': 'Tomos Automatic A3 family (A3 / A3S / A3M / A3MS / A3ML, 2-speed automatic, 38 x 43 mm, 1.5 kW @ 5500)',
    'tomos-colibri': 'Tomos Colibri (T12 / Colibri 1989-97 automatic) and Colibri 14 / 15 (14 TL/TLS/M, 15 SL/SLC) foot-shift line',
    'tomos-alpino': 'Tomos Alpino (APN 6 / APN 6S Alpino, Alpino 45): 4-speed foot shift, 1.8 kW @ 5000',
    'tomos-racers': 'Tomos racers and sport: D6 / DMS / DM GP 50 (and GP replicas), BT 50 / BT 50 S / BT 50 N sport moped',
}
GRADE_ORDER = {'A': 0, 'B': 1, 'C': 2}


def cond(seg, ctx):
    k, rpm = seg['kind'], seg['rpm2T'][1]
    if k == 'steady':
        if rpm < 2700: return 'idle' if ctx != 'onboard' else 'idle / roll-on at low rpm'
        return {'stationary': 'held revs (no load)', 'onboard': 'steady cruise / constant throttle',
                'ride-by': 'pass-by', 'mixed': 'steady (held revs or cruise)'}.get(ctx, 'steady')
    if k == 'rising':
        if ctx == 'stationary' or seg.get('rpmRatePerS', 0) > 6000: return 'free-rev blip'
        return 'WOT pull in gear' if ctx == 'onboard' else 'rev-up'
    return 'rev-down / overrun'


def grade(seg, dur, octave):
    c = seg.get('cycles') or {}
    rising = seg['kind'] != 'steady'
    if (seg['q'] >= 2.0 and dur >= (0.8 if rising else 1.5) and seg['clipPct'] < 0.05 and seg['toneCount'] < 1
            and seg['agcSteps'] == 0 and seg['speechIdx'] < 0.35 and c.get('periodJitterPct') is not None and not octave):
        return 'A'
    if seg['q'] >= 1.5 and dur >= (0.5 if rising else 0.8):
        return 'B'
    return 'C'


def main():
    ann = json.load(open(os.path.join(ROOT, 'scripts/yt/tomos_other_annotations.json')))
    for bike, desc in BIKES.items():
        vids = []
        for ip in sorted(glob.glob(os.path.join(ROOT, 'yt-raw', bike, '*.info.json'))):
            vid = os.path.basename(ip)[:-len('.info.json')]
            a = ann.get(vid)
            if a is None or a.get('bike', bike) != bike: continue
            ap = os.path.join(ROOT, 'yt/analysis', bike, vid + '.json')
            if not os.path.exists(ap): continue
            info = json.load(open(ip, encoding='utf-8'))
            an = json.load(open(ap))
            ctx = a.get('context', 'mixed')
            segs = []
            raw = [s for s in an['segments'] if s['q'] >= 1.3 and (s['t1'] - s['t0']) >= (0.5 if s['kind'] != 'steady' else 0.8)]
            for s in raw:
                dur = round(s['t1'] - s['t0'], 1)
                octave = any(o is not s and abs(o['t0'] - s['t1']) < 3.0 + (o['t1'] - o['t0']) and
                             0.94 < max(o['rpm2T'][1], s['rpm2T'][1]) / max(1, min(o['rpm2T'][1], s['rpm2T'][1])) / 2 < 1.06
                             for o in an['segments'] if abs(o['t0'] - s['t0']) < 8)
                g = grade(s, dur, octave)
                cap = a.get('gradeCap')
                if cap and GRADE_ORDER[g] < GRADE_ORDER[cap]: g = cap
                cd = cond(s, ctx)
                note = None
                for ov in a.get('segmentOverrides', []):
                    if ov['t0'] - 0.6 <= s['t0'] and s['t1'] <= ov['t1'] + 0.6:
                        cd = ov.get('condition', cd); note = ov.get('note', note)
                        if 'grade' in ov: g = ov['grade']
                if any(x[0] <= s['t0'] and s['t1'] <= x[1] for x in a.get('excludeRanges', [])): continue
                if g == 'C' and dur < 1.0: continue  # short weak fragments add nothing
                seg = dict(t0=s['t0'], t1=s['t1'], condition=cd, kind=s['kind'], grade=g,
                           rpm=s['rpm2T'], rpmRatePerS=s.get('rpmRatePerS'), firingHz=s['f0Hz'],
                           octaveAmbiguous=octave or None, note=note,
                           metrics=dict(q=s['q'], shr_dB=s['shr_dB'], level_dBFS=s['lvl_dBFS'], centroidHz=s['centroidHz'],
                                        bands_dB_re_firing=s['bands_dB_re_firing'], crest=s['crest'], crest999=s['crest999'],
                                        clipPct=s['clipPct'], speechIdx=s['speechIdx'], toneCount=s['toneCount'],
                                        agcSteps=s['agcSteps'], cycles=s['cycles']))
                segs.append({k: v for k, v in seg.items() if v is not None})
            best = sorted([s for s in segs if s['grade'] == 'A'], key=lambda s: -s['metrics']['q'])[:4]
            vids.append(dict(
                videoId=vid, url='https://www.youtube.com/watch?v=' + vid, title=info.get('title'),
                channel=info.get('channel'), uploadDate=info.get('upload_date'), durationS=info.get('duration'),
                sourceAudio=dict(codec=info.get('acodec'), sampleRate=info.get('asr'), abr=info.get('abr')),
                model=a.get('model'), exhaust=a.get('exhaust'), mods=a.get('mods'), mic=a.get('mic'), context=ctx,
                kept=a.get('keep', True), rejectReason=a.get('rejectReason'), notes=a.get('notes'),
                videoGrade=(min((s['grade'] for s in segs), key=lambda g: GRADE_ORDER[g]) if segs else 'C') if a.get('keep', True) else 'reject',
                bestSegments=[dict(t0=s['t0'], t1=s['t1'], condition=s['condition'], rpm50=s['rpm'][1]) for s in best],
                fileDurationS=an['durationS'], clipPctFile=an['clipPctFile'],
                segments=segs if a.get('keep', True) else []))
        vids.sort(key=lambda v: (not v['kept'], GRADE_ORDER.get(v['videoGrade'], 3), v['videoId']))
        out = dict(
            bikeId=bike, description=desc,
            generated='2026-12-17 by task yt-tomos-other (scripts: research/sounds/scripts/yt/tomos_other_*.{sh,py})',
            policy='LOCAL MEASUREMENT ONLY. Audio lives in research/sounds/yt-raw/<bike>/ (gitignored, never committed, never shipped). '
                   'This file holds metadata and derived numbers only.',
            method=dict(
                rpm='2-stroke single: rpm = 60 x firing frequency (one firing per revolution). 4-stroking (firing every 2nd rev) '
                    'at idle / light load halves the firing rate: see octaveAmbiguous, shr_dB and cycles.doublePeriodPct.',
                firingTrack='0.5 s Hann frames / 0.1 s hop, 22.05 kHz mono; log-contrast harmonic comb (k f on, (k-1/2) f off) on the '
                            'whitened spectrum + comb on the 150-3000 Hz envelope spectrum; Viterbi path; q = comb score (>2 clear).',
                bands='Power in 60-200, 200-500, 500-1k, 1-2k, 2-4k, 4-8k Hz in dB relative to the firing band '
                      '(power within +-12 % of k x f0, k = 1..3), segment mean.',
                cycles='Peaks of the 150-3000 Hz Hilbert envelope; periodJitterPct = sd/mean of periods normalised by the local '
                       'expected period; localJitterPct = mean |dP|/P; firingEnergyJitter_dB = robust sd of per-firing energy about a '
                       '9-firing running median; doublePeriodPct = % of periods 1.7-2.3x expected (missed firing / 4-stroking); '
                       'pulseRiseFrac / pulseDecayTo30Frac = mean pulse envelope rise (10-90 %) and decay-to-30 % as a fraction of '
                       'one cycle; pulsePeakToMean = envelope peak / mean over a cycle. Trust only where q >= 2.',
                quality='speechIdx = 3-7 Hz modulation share of the 300-3400 Hz envelope (>0.35 with low q = talking); '
                        'toneCount = persistent non-harmonic spectral peaks (music); agcSteps = >= 6 dB level steps in <= 0.3 s with '
                        'unchanged f0 and centroid (phone AGC); clipPct = samples within 2 % of a full-scale peak.',
                grades='A: q >= 2, >= 1.5 s (rev changes >= 0.8 s), no clipping/music/AGC/speech, cycle metrics present, no octave '
                       'flag. B: q >= 1.5. C: weaker. Capped per video by hand notes (music, wind, unknown model ...).',
                caveats='Phone / camera audio: absolute levels and the 4-8 kHz band are codec- and mic-dependent; compare bands '
                        'within one video. Upload codecs: opus ~130 kbit/s or AAC 128 kbit/s. Conditions are inferred from the '
                        'rpm track plus the hand notes, not from watching every frame.'),
            videosKept=sum(v['kept'] for v in vids), videos=vids)
        json.dump(out, open(os.path.join(ROOT, 'yt', bike + '.json'), 'w'), indent=1, ensure_ascii=False)
        print(bike, 'kept', out['videosKept'], 'of', len(vids), '| A segs',
              sum(1 for v in vids for s in v['segments'] if s['grade'] == 'A'))


if __name__ == '__main__':
    main()
