#!/usr/bin/env python3
"""Normalise the heterogeneous per-bike research/sounds/yt/*.json files (one schema per collecting task) into one
flat segment list: bike, videoId, url, title, channel, uploadDate, exhaust, mic, localFile, t0, t1, condition, grade, rpm.
Metadata only.  Usage: python3 -I idx_collect.py <repo-root> <out.json>"""
import json, glob, os, sys

root, out = sys.argv[1], sys.argv[2]


def first(d, *ks, default=None):
    for k in ks:
        if isinstance(d, dict) and d.get(k) not in (None, ''):
            return d[k]
    return default


def gradeof(s):
    g = first(s, 'grade')
    if g is None and isinstance(s.get('quality'), dict): g = s['quality'].get('grade')
    if g is None and isinstance(s.get('quality'), str) and s['quality'] in ('A', 'B', 'C'): g = s['quality']
    if g is None and isinstance(s.get('metrics'), dict): g = s['metrics'].get('grade')
    return g


def rpmof(s):
    r = s.get('rpm')
    if isinstance(r, dict): return first(r, 'median', 'p50')
    if isinstance(r, list) and r: return r[len(r) // 2]
    if isinstance(r, (int, float)): return r
    if 'rpm_p10_p50_p90' in s: return s['rpm_p10_p50_p90'][1]
    if isinstance(s.get('atPeak'), dict): return s['atPeak'].get('rpm')
    if isinstance(s.get('metrics'), dict) and isinstance(s['metrics'].get('rpm'), (int, float)): return s['metrics']['rpm']
    if isinstance(s.get('rpmTrack'), dict): return s['rpmTrack'].get('p50')
    return None


def rpmrange(s):
    r = s.get('rpm')
    if isinstance(r, dict): return [first(r, 'p10'), first(r, 'p90')]
    if isinstance(r, list) and len(r) >= 3: return [r[0], r[-1]]
    if 'rpm_p10_p50_p90' in s: return [s['rpm_p10_p50_p90'][0], s['rpm_p10_p50_p90'][2]]
    if isinstance(s.get('rpmTrack'), dict): return [s['rpmTrack'].get('p10'), s['rpmTrack'].get('p90')]
    if 'rpmRange1s' in s: return s['rpmRange1s']
    if isinstance(s.get('metrics'), dict) and 'rpmRange1s' in s['metrics']: return s['metrics']['rpmRange1s']
    return None


rows = []
for f in sorted(glob.glob(os.path.join(root, 'research/sounds/yt/*.json'))):
    d = json.load(open(f)); bike = os.path.basename(f)[:-5]
    for v in d.get('videos', []):
        if v.get('kept') is False: continue
        vid = first(v, 'videoId', 'id')
        ex = first(v, 'exhaust', 'exhaustMods', default='')
        mods = first(v, 'mods', default='')
        mic = first(v, 'mic', 'micPosition', default='')
        lf = first(v, 'localFile', 'localAudio', 'sourceAudio', 'audio', default=None)
        if isinstance(lf, dict): lf = first(lf, 'file', 'path', 'localFile')
        for s in v.get('segments', []):
            rows.append(dict(bike=bike, videoId=vid, url=v.get('url'), title=v.get('title'), channel=v.get('channel'),
                             uploadDate=v.get('uploadDate'), durationS=v.get('durationS'),
                             exhaust=ex if isinstance(ex, str) else json.dumps(ex), mods=mods if isinstance(mods, str) else json.dumps(mods),
                             mic=mic if isinstance(mic, str) else json.dumps(mic), localFile=lf,
                             t0=s.get('t0'), t1=s.get('t1'), condition=first(s, 'condition', 'cond', 'label', default=''),
                             kind=s.get('kind'), grade=gradeof(s), rpm=rpmof(s), rpmRange=rpmrange(s), note=s.get('note')))
json.dump(rows, open(out, 'w'), indent=1)
from collections import Counter
c = Counter((r['bike'], r['grade']) for r in rows)
for b in sorted({r['bike'] for r in rows}):
    print(b, {g: c[(b, g)] for g in ('A', 'B', 'C', None) if c[(b, g)]})
