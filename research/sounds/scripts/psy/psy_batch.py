#!/usr/bin/env python3
"""Psychoacoustic model-vs-real gap over the YouTube reference library and the CC calibration proxies.

  systemd-run --user --scope -p MemoryMax=512M -p MemorySwapMax=0 \
    tools/.psy-venv/bin/python -I research/sounds/scripts/psy/psy_batch.py [--jobs 3] [--only real|matched|cc] [--limit N]

Jobs (each one runs psy_metrics.py in its OWN `systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0`):
  matched  the 38 matched operating points of research/sounds/scripts/yt/idx/idx_spec.json: real window (a0..a1 of the
           video) and the model render in build/yt-index-renders/ (renders.json; missing renders are re-made with
           idx_render.mjs, the matched-operating-point twin of tools/engine-lab-render.mjs)
  real     every grade-A segment of research/sounds/yt/*.json (via idx_collect.py), for the spread between different
           real recordings of the same bike and condition
  cc       the freely licensed calibration proxies of tools/engine-lab.calibrate.mjs (CC0 / public domain) and model
           renders at their rpm (psy_cc_render.mjs -> build/psy/cc-renders/)
Windows: the centre WIN_S = 6 s of the segment / matched window (shorter segments: all of it, >= 1.4 s).
Results are cached per (file, size, mtime, window, rpm, metric version) in build/psy/cache/.
Output: research/sounds/yt/analysis/psy-gap.json (metrics only, no audio)."""
import argparse, hashlib, json, math, os, statistics, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../../..'))
IDX = os.path.join(ROOT, 'research/sounds/scripts/yt/idx')
PY = os.path.join(ROOT, 'tools/.psy-venv/bin/python')
CACHE = os.path.join(ROOT, 'build/psy/cache')
OUT = os.path.join(ROOT, 'research/sounds/yt/analysis/psy-gap.json')
WIN_S, MIN_S = 6.0, 1.4
sys.path.insert(0, HERE)
from psy_metrics import VERSION, GRID_VERSION  # noqa: E402

FAMILY = {  # engine families for the fallback spread pool
    'xr650r': '4T-single', 'xr650l': '4T-single', 'nx650': '4T-single', 'xt600': '4T-single', 'dr650se': '4T-single',
    'sm610': '4T-single', 'vit401': '4T-single', 'sx125': '4T-single-small', 'fz6': 'I4', 'f900xr': 'twin',
    'tomos-a35': '2T-moped', 'tomos-a3': '2T-moped', 'tomos-apn6': '2T-moped', 'tomos-apn4': '2T-moped',
    'tomos-colibri': '2T-moped', 'tomos-alpino': '2T-moped', 'tomos-racers': '2T-racer'}
FPR = {'fz6': (2, 0.5)}  # firings per rev, cycle markers per rev; default 4T (0.5, 0.5), 2T (1, 1)


def fpr_mpr(bike):
    if bike in FPR: return FPR[bike]
    return (1, 1) if bike.startswith('tomos') else (0.5, 0.5)


def cls_of(cond, kind=None):
    c = (cond or '').lower()
    if any(k in c for k in ('pass', 'fly-by', 'ride-by', 'drive-by')): return 'passby'
    if kind in ('rising', 'falling', 'transient') or any(k in c for k in ('blip', 'rev-down', 'upshift', 'rise', 'flare', 'overrun')):
        return 'transient'
    if any(k in c for k in ('fast idle', 'fast-idle', 'fastidle')): return 'fastidle'
    if 'idle' in c: return 'idle'
    if 'held' in c or 'no load' in c or c.strip() in ('rev', 'free-rev'): return 'held'
    if 'wot' in c or 'pull' in c or 'full throttle' in c: return 'wot'
    if any(k in c for k in ('cruise', 'steady', 'riding', 'rideaway')): return 'cruise'
    return 'other'


GROUP = {'idle': 'idle', 'fastidle': 'idle', 'held': 'revs', 'cruise': 'revs', 'wot': 'revs'}


def find_audio(ref, vid):
    d = os.path.join(ROOT, 'research/sounds/yt-raw', ref)
    for fn in sorted(os.listdir(d)):
        if fn.startswith(vid + '.') and not fn.endswith('.json'): return os.path.join(d, fn)
    raise FileNotFoundError(f'{ref}/{vid}')


def centre(a, b, win=WIN_S):
    d = b - a
    if d <= win: return a, d
    return a + (d - win) / 2, win


def job_key(f, ss, dur, rpm, fpr, mpr):
    st = os.stat(f)
    s = f'{VERSION}|{os.path.abspath(f)}|{st.st_size}|{int(st.st_mtime)}|{ss:.3f}|{dur:.3f}|{rpm}|{fpr}|{mpr}'
    return hashlib.sha1(s.encode()).hexdigest()[:20]


def run_job(j):
    out = os.path.join(CACHE, j['key'] + '.json')
    cmd = ['systemd-run', '--user', '--scope', '-q', '-p', 'MemoryMax=2G', '-p', 'MemorySwapMax=0', PY, '-I',
           os.path.join(HERE, 'psy_metrics.py'), j['file'], '--ss', f"{j['ss']:.3f}", '--dur', f"{j['dur']:.3f}", '--out', out]
    if j.get('rpm'): cmd += ['--rpm', str(j['rpm']), '--fpr', str(j['fpr']), '--mpr', str(j['mpr'])]
    if os.path.exists(out):
        r = json.load(open(out))
        if j.get('rpm') and 'error' not in r and (r.get('grid') or {}).get('version') != GRID_VERSION:
            subprocess.run(cmd + ['--grid-only'], capture_output=True, text=True, cwd=ROOT)  # cheap: order grid only
            r = json.load(open(out))
        return r
    r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT)
    if r.returncode != 0 or not os.path.exists(out):
        return {'error': (r.stderr or '')[-300:] or f'exit {r.returncode}'}
    return json.load(open(out))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--jobs', type=int, default=3)
    ap.add_argument('--only', choices=['real', 'matched', 'cc'])
    ap.add_argument('--limit', type=int)
    ap.add_argument('--reverse', action='store_true', help='work through the job list from the end (a second instance)')
    a = ap.parse_args()
    os.makedirs(CACHE, exist_ok=True)

    # ---- inputs
    spec = json.load(open(os.path.join(IDX, 'idx_spec.json')))['items']
    rdir = os.path.join(ROOT, 'build/yt-index-renders')
    rjson = os.path.join(rdir, 'renders.json')
    rend = json.load(open(rjson)) if os.path.exists(rjson) else {}
    missing = [f"{i:02d}_{it['model']}_{it['vid']}" for i, it in enumerate(spec)
               if f"{i:02d}_{it['model']}_{it['vid']}" not in rend or 'error' in rend[f"{i:02d}_{it['model']}_{it['vid']}"]
               or not os.path.exists(os.path.join(ROOT, rend[f"{i:02d}_{it['model']}_{it['vid']}"]['file']))]
    if missing and a.only in (None, 'matched'):
        print('re-rendering', missing, flush=True)
        subprocess.run(['systemd-run', '--user', '--scope', '-q', '-p', 'MemoryMax=2G', '-p', 'MemorySwapMax=0', 'node',
                        os.path.join(IDX, 'idx_render.mjs'), os.path.join(IDX, 'idx_spec.json'), 'build/yt-index-renders',
                        ','.join(k[:3] for k in missing)], cwd=ROOT, check=True)
        rend = json.load(open(rjson))
    segf = os.path.join(ROOT, 'build/psy/segs.json')
    subprocess.run([sys.executable, '-I', os.path.join(IDX, 'idx_collect.py'), ROOT, segf], check=True, capture_output=True)
    segs = json.load(open(segf))
    ccj = os.path.join(ROOT, 'build/psy/cc-renders/cc-renders.json')
    if not os.path.exists(ccj) and a.only in (None, 'cc'):
        subprocess.run(['systemd-run', '--user', '--scope', '-q', '-p', 'MemoryMax=2G', '-p', 'MemorySwapMax=0', 'node',
                        os.path.join(HERE, 'psy_cc_render.mjs'), 'build/psy/cc-renders'], cwd=ROOT, check=True)
    cc = json.load(open(ccj)) if os.path.exists(ccj) else []

    jobs = []

    def add(tag, f, a0, a1, rpm, fpr, mpr, meta):
        ss, dur = centre(a0, a1)
        if dur < MIN_S: return None
        j = dict(tag=tag, file=f, ss=ss, dur=dur, rpm=int(round(rpm)) if rpm else None, fpr=fpr, mpr=mpr, meta=meta)
        j['key'] = job_key(f, ss, dur, j['rpm'], fpr, mpr)
        jobs.append(j); return j

    if a.only in (None, 'matched'):
        for i, it in enumerate(spec):
            key = f"{i:02d}_{it['model']}_{it['vid']}"
            rr = rend[key]
            try: af = find_audio(it['ref'], it['vid'])
            except FileNotFoundError: continue
            meta = dict(key=key, item=it)
            add('matched-real', af, it['a0'], it['a1'], it['rpm'], it['fpr'], it['mpr'], meta)
            add('matched-model', os.path.join(ROOT, rr['file']), rr['a0'], rr['a1'], rr['modelRpm'], it['fpr'], it['mpr'],
                dict(meta, render={k: rr.get(k) for k in ('mode', 'modelRpm', 'targetRpm', 'engIdle', 'misfires', 'nan')}))
    if a.only in (None, 'real'):
        for s in segs:
            if s['grade'] != 'A' or s['t0'] is None or s['t1'] is None: continue
            try: af = find_audio(s['bike'], s['videoId'])
            except FileNotFoundError: continue
            fpr, mpr = fpr_mpr(s['bike'])
            meta = {k: s.get(k) for k in ('bike', 'videoId', 't0', 't1', 'condition', 'kind', 'rpm', 'rpmRange', 'exhaust', 'mic')}
            meta['cls'] = cls_of(s['condition'], s.get('kind'))
            add('real', af, s['t0'], s['t1'], s['rpm'], fpr, mpr, meta)
    if a.only in (None, 'cc'):
        for c in cc:
            meta = dict(c)
            add('cc-real', os.path.join(ROOT, c['recFile']), c['recT0'], c['recT1'], c['rpm'], 0.5, 0.5, meta)
            add('cc-model', os.path.join(ROOT, c['file']), 0.2, 4.8, c['meanRpm'], 0.5, 0.5, meta)
    if a.limit: jobs = jobs[:a.limit]
    order = list(reversed(jobs)) if a.reverse else jobs
    todo = sum(1 for j in jobs if not os.path.exists(os.path.join(CACHE, j['key'] + '.json')))
    print(f'{len(jobs)} jobs, {todo} not cached, {a.jobs} parallel', flush=True)

    done = [0]

    def work(j):
        r = run_job(j); done[0] += 1
        if done[0] % 10 == 0 or 'error' in r: print(f"{done[0]}/{len(jobs)} {j['tag']} {os.path.basename(j['file'])} {r.get('error', '')[:200]}", flush=True)
        return r

    with ThreadPoolExecutor(a.jobs) as ex:
        res = list(ex.map(work, order))
    for j, r in zip(order, res): j['psy'] = r
    if a.limit or a.only:
        print('partial run (--limit/--only): psy-gap.json not written'); return
    write_gap(jobs)


# ------------------------------------------------------------------ aggregation

# metric: (getter, scale 'lin'|'log', floor in that scale, label)
def _g(*path):
    def f(p):
        for k in path:
            if not isinstance(p, dict) or k not in p: return None
            p = p[k]
        return p
    return f


def _fixed_db(p):
    v = _g('grid', 'fixedPct')(p)
    return None if v is None else round(10 * math.log10(max(v, 0.01) / 100), 1)


METRICS = {
    'S': (_g('loud', 'S'), 'lin', 0.05, 'sharpness DIN 45692 [acum]'),
    'Rdw': (_g('rough', 'Rdw'), 'log', math.log(1.15), 'roughness Daniel-Weber [asper]'),
    'R418': (_g('rough', 'R418'), 'log', math.log(1.15), 'roughness ECMA-418-2 p90 [asper_HMS]'),
    'Fproxy': (_g('loud', 'Fproxy'), 'log', math.log(1.2), 'fluctuation proxy [vacil-like]'),
    'Ndyn': (_g('loud', 'Ndyn'), 'lin', 0.03, 'loudness dynamics N5/N50'),
    'z50': (_g('loud', 'z50'), 'lin', 0.3, 'loudness median Bark z50'),
    'TNR': (_g('tonal', 'TNRtot'), 'lin', 2.0, 'ECMA-418-1 total TNR [dB]'),
    'fixedDb': (_fixed_db, 'lin', 3.0, 'fixed narrow tones, power re 80-8k [dB]'),
    'nFixed': (_g('grid', 'nFixed'), 'lin', 1.0, 'fixed narrow tones [count]'),
    'wobble': (_g('grid', 'fcWobblePct'), 'lin', 0.3, 'rpm wobble, 1 s frames [%]'),
    'jitDet': (_g('cycle', 'jitDet'), 'lin', 0.3, 'period jitter, detrended [%]'),
    'eJit': (_g('cycle', 'eJit'), 'lin', 2.0, 'per-firing energy spread [%]'),
    'crest999': (_g('cycle', 'crest999'), 'lin', 0.7, 'crest p99.9 [dB]'),
}


def tr(v, scale):
    if v is None: return None
    if scale == 'log': return math.log(max(float(v), 1e-4))
    return float(v)


def itr(v, scale):
    return None if v is None else (math.exp(v) if scale == 'log' else v)


def tvd(a, b):
    if not a or not b: return None
    return round(0.5 * sum(abs(x - y) for x, y in zip(a, b)), 1)


def mean_share(lst):
    lst = [x for x in lst if x]
    if not lst: return None
    return [sum(v[i] for v in lst) / len(lst) for i in range(24)]


def pool_stats(rows):
    """rows: real segment jobs. Per metric: medians per video, then spread across videos."""
    byv = {}
    for r in rows: byv.setdefault(r['meta']['videoId'], []).append(r)
    st = {'nSeg': len(rows), 'nVideos': len(byv)}
    for m, (get, scale, floor, _l) in METRICS.items():
        vm = []
        for v, rr in byv.items():
            vals = [tr(get(x['psy']), scale) for x in rr]
            vals = [x for x in vals if x is not None]
            if vals: vm.append(statistics.median(vals))
        if not vm: continue
        d = dict(n=len(vm), med=statistics.median(vm), min=min(vm), max=max(vm))
        d['sd'] = statistics.stdev(vm) if len(vm) >= 2 else None
        st[m] = d
    # specific-loudness shape: pairwise TVD between video means
    shares = [mean_share([x['psy'].get('loud', {}).get('NshareBark') for x in rr]) for rr in byv.values()]
    shares = [s for s in shares if s]
    pw = [tvd(shares[i], shares[k]) for i in range(len(shares)) for k in range(i + 1, len(shares))]
    st['shareMean'] = mean_share(shares)
    st['tvdPairMed'] = statistics.median(pw) if pw else None
    return st


def pick_pool(real, it, bike):
    """Same bike + class; widen to class group; then the engine family. rpm +-30 % for non-idle."""
    kind = it['kind']
    rpm = it['rpm']

    def ok_rpm(r):
        if GROUP.get(kind) == 'idle': return True
        rr = r['meta'].get('rpm')
        return rr is not None and abs(rr / rpm - 1) <= 0.30
    tries = [('bike+class', lambda r: r['meta']['bike'] == bike and r['meta']['cls'] == kind),
             ('bike+group', lambda r: r['meta']['bike'] == bike and GROUP.get(r['meta']['cls']) == GROUP.get(kind)),
             ('family+group', lambda r: FAMILY.get(r['meta']['bike']) == FAMILY.get(bike) and GROUP.get(r['meta']['cls']) == GROUP.get(kind))]
    for name, f in tries:
        rows = [r for r in real if 'error' not in r['psy'] and f(r) and ok_rpm(r)]
        if len({r['meta']['videoId'] for r in rows}) >= 2: return name, rows
    return 'none', []


def compare(mp, rp, pool):
    out = {}
    for m, (get, scale, floor, _l) in METRICS.items():
        mv, rv = tr(get(mp), scale), tr(get(rp), scale)
        if mv is None: continue
        d = dict(model=round(itr(mv, scale), 3), real=None if rv is None else round(itr(rv, scale), 3))
        if rv is not None:
            d['d'] = round(mv - rv, 3)  # in the metric's scale (log = ln ratio)
        ps = pool.get(m) if pool else None
        if ps and ps['n'] >= 2:
            s = max(ps['sd'] or 0, floor)
            d['poolMed'] = round(itr(ps['med'], scale), 3)
            d['poolMin'] = round(itr(ps['min'], scale), 3); d['poolMax'] = round(itr(ps['max'], scale), 3)
            d['poolSd'] = round(ps['sd'], 3) if ps['sd'] is not None else None
            d['z'] = round((mv - ps['med']) / s, 2)
            d['inRange'] = (ps['min'] - floor) <= mv <= (ps['max'] + floor)
            d['sig'] = abs(d['z']) > 2 and (rv is None or abs(mv - rv) > floor) and not d['inRange']
        out[m] = d
    return out


def slim(p):
    if not isinstance(p, dict) or 'error' in p: return p
    q = json.loads(json.dumps(p))
    q.get('loud', {}).pop('Nspec24', None)
    return q


def write_gap(jobs):
    real = [j for j in jobs if j['tag'] == 'real']
    mreal = {j['meta']['key']: j for j in jobs if j['tag'] == 'matched-real'}
    mmod = {j['meta']['key']: j for j in jobs if j['tag'] == 'matched-model'}
    items = []
    for key, jr in mreal.items():
        it = jr['meta']['item']; jm = mmod.get(key)
        bike = it['ref']
        pname, prow = pick_pool(real, it, bike)
        pool = pool_stats(prow) if prow else None
        row = dict(key=key, bikeModel=it['model'], ref=bike, vid=it['vid'], kind=it['kind'], rpm=it['rpm'], grade=it['grade'],
                   cond=it['cond'], ex=it['ex'], lst=it['lst'], window=dict(ss=round(jr['ss'], 2), dur=round(jr['dur'], 2)),
                   real=slim(jr['psy']), model=slim(jm['psy']) if jm else None,
                   render=jm['meta'].get('render') if jm else None,
                   pool=dict(level=pname, nSeg=len(prow), nVideos=len({r['meta']['videoId'] for r in prow}),
                             videos=sorted({r['meta']['videoId'] for r in prow})))
        if pool:
            row['pool']['tvdPairMed'] = pool['tvdPairMed']
        if jm and 'error' not in jm['psy'] and 'error' not in jr['psy']:
            row['gap'] = compare(jm['psy'], jr['psy'], pool)
            ms = jm['psy'].get('loud', {}).get('NshareBark'); rs = jr['psy'].get('loud', {}).get('NshareBark')
            row['gap']['shapeTvd'] = dict(modelVsReal=tvd(ms, rs), modelVsPool=tvd(ms, pool['shareMean']) if pool else None,
                                         realPairMed=pool['tvdPairMed'] if pool else None)
            row['nSig'] = sum(1 for v in row['gap'].values() if isinstance(v, dict) and v.get('sig'))
        items.append(row)
    # per bike x class spread table (all grade-A real segments)
    spread = {}
    for r in real:
        if 'error' in r['psy']: continue
        spread.setdefault(r['meta']['bike'], {}).setdefault(r['meta']['cls'], []).append(r)
    spread_out = {}
    for b, d in spread.items():
        for c, rows in d.items():
            st = pool_stats(rows)
            spread_out.setdefault(b, {})[c] = {k: ({kk: (round(itr(vv, METRICS[k][1]), 3) if kk in ('med', 'min', 'max') and vv is not None else (round(vv, 3) if isinstance(vv, float) else vv))
                                                    for kk, vv in v.items()} if k in METRICS else v)
                                                for k, v in st.items() if k != 'shareMean'}
    ccrows = []
    ccr = [j for j in jobs if j['tag'] == 'cc-real']; ccm = [j for j in jobs if j['tag'] == 'cc-model']
    for jr in ccr:
        jm = next((m for m in ccm if m['meta']['bike'] == jr['meta']['bike'] and m['meta']['slug'] == jr['meta']['slug']), None)
        row = dict(bikeModel=jr['meta']['bike'], slug=jr['meta']['slug'], licence=jr['meta'].get('licence'), rpm=jr['meta']['rpm'],
                   ex=jr['meta']['ex'], listener=jr['meta']['listener'], real=slim(jr['psy']), model=slim(jm['psy']) if jm else None)
        if jm and 'error' not in jm['psy'] and 'error' not in jr['psy']:
            row['gap'] = compare(jm['psy'], jr['psy'], None)
        ccrows.append(row)
    realrows = [dict(bike=r['meta']['bike'], videoId=r['meta']['videoId'], t0=r['meta']['t0'], t1=r['meta']['t1'],
                     cls=r['meta']['cls'], condition=r['meta']['condition'], rpmHint=r['meta']['rpm'],
                     window=dict(ss=round(r['ss'], 2), dur=round(r['dur'], 2)), psy=slim(r['psy'])) for r in real]
    doc = dict(generated=__import__('datetime').date.today().isoformat(), version=VERSION,
               method=dict(batch=__doc__, metrics=__import__('psy_metrics').__doc__,
                           compare=('Per metric: d = model - real (matched window; log-scale metrics as ln ratio). Pool = grade-A '
                                    'segments of the same reference bike and condition class from DIFFERENT videos (widened to the '
                                    'class group idle / revs, then to the engine family, until >= 2 videos; rpm +-30 % for non-idle). '
                                    'Spread = SD of the per-video medians; z = (model - pool median) / max(SD, floor); sig = |z| > 2 '
                                    'and the model lies outside [pool min - floor, pool max + floor] and differs from the matched real '
                                    'by more than the floor. Floors (~JND): ' + ', '.join(f'{k} {v[2]:.3g}' + (' (ln)' if v[1] == 'log' else '') for k, v in METRICS.items())),
                           metricsLabel={k: v[3] for k, v in METRICS.items()}),
               items=items, spread=spread_out, cc=ccrows, realSegments=realrows)
    json.dump(doc, open(OUT, 'w'), indent=1)
    print('wrote', OUT, len(items), 'matched,', len(realrows), 'real segments,', len(ccrows), 'cc')


if __name__ == '__main__':
    main()
