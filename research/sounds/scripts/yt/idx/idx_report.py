#!/usr/bin/env python3
"""Generate the data sections of research/sounds/RECORDINGS-YT.md (library index + model gap tables) from
research/sounds/yt/*.json (via idx_collect.py output) and research/sounds/yt/analysis/model-gap.json. Metadata only.
  python3 -I idx_report.py <segs.json> <model-gap.json> <out-fragment.md> <ranking.json>"""
import json, sys
from collections import Counter, OrderedDict

segs_f, gap_f, out_f, rank_f = sys.argv[1:5]
rows = json.load(open(segs_f)); gap = json.load(open(gap_f))['items']

MODEL_OF = OrderedDict([
    ('tomos-apn6', 'tomos_apn6'), ('tomos-apn4', '(none; APN 4/4MS/7 siblings of tomos_apn6)'), ('tomos-a35', 'tomos_a35'),
    ('tomos-a3', '(none; A3 = predecessor of tomos_a35)'), ('tomos-colibri', '(none)'), ('tomos-alpino', '(none)'),
    ('tomos-racers', 'tomos_d7 (proxy: D6 / GP 50 / BT 50)'), ('xr650r', 'xr650r'), ('xr650l', 'xr650l'), ('nx650', 'nx650'),
    ('xt600', 'xt600'), ('dr650se', 'dr650se'), ('fz6', 'fz6'), ('f900xr', 'f900xr'), ('sx125', 'sx125'), ('sm610', 'sm610'),
    ('vit401', 'vit401g1 / vit401g2')])


def clean(s, n):
    s = ' '.join(str(s or '').replace('|', '/').replace('`', "'").split())
    return s if len(s) <= n else s[:n - 1] + '…'


def fmt_rpm(r):
    try: return str(int(round(float(r))))
    except (TypeError, ValueError): return '–'


L = []
L.append('## 2. Library index\n')
L.append('Per bike: the kept videos, then the grade-A segments (video time in seconds; rpm = median of the firing track). '
         'Exhaust and mic text is condensed from the per-bike JSON; the JSON has the full notes, metrics and the B / C segments.\n')
for b, mdl in MODEL_OF.items():
    R = [r for r in rows if r['bike'] == b]
    if not R: continue
    vids = OrderedDict()
    for r in R: vids.setdefault(r['videoId'], r)
    c = Counter(r['grade'] for r in R)
    L.append(f"### {b}  →  model `{mdl}`\n")
    L.append(f"{len(vids)} videos, {len(R)} segments (A {c['A']}, B {c['B']}, C {c['C']}). Metadata + metrics: `research/sounds/yt/{b}.json`; audio (local only): `research/sounds/yt-raw/{b}/`.\n")
    L.append('| video | uploaded | dur s | exhaust / mods | mic |')
    L.append('|---|---|---|---|---|')
    for v, r in vids.items():
        ud = str(r['uploadDate'] or '')
        ud = f"{ud[:4]}-{ud[4:6]}-{ud[6:]}" if len(ud) == 8 and ud.isdigit() else ud
        L.append(f"| [`{v}`]({r['url']}) {clean(r['title'], 60)} | {ud} | {fmt_rpm(r['durationS'])} | {clean(r['exhaust'], 70)} | {clean(r['mic'], 55)} |")
    A = [r for r in R if r['grade'] == 'A']
    if A:
        # at most 10, spread over videos and conditions
        seen, pick = Counter(), []
        for r in A:
            k = (r['videoId'], clean(r['condition'], 18))
            if seen[k] >= 1 or seen[r['videoId']] >= 3: continue
            seen[k] += 1; seen[r['videoId']] += 1; pick.append(r)
        pick = pick[:10]
        L.append(f"\nGrade-A segments ({len(A)} total, {len(pick)} shown):\n")
        L.append('| video | t0–t1 s | condition | rpm | exhaust | mic |')
        L.append('|---|---|---|---|---|---|')
        for r in pick:
            L.append(f"| `{r['videoId']}` | {r['t0']}–{r['t1']} | {clean(r['condition'], 45)} | {fmt_rpm(r['rpm'])} | {clean(r['exhaust'], 40)} | {clean(r['mic'], 35)} |")
    L.append('')

# ── gap tables ──
HFMIC = {'Iem3NHPksfI': 'recorder with almost no HF (2–8 kHz −44 dB)', 'QkYVAYPkr8k': 'recorder with HF strongly damped (4–8 kHz −40 dB)',
         'ioVuzwkp48Q': 'camera with a hard limiter'}
bybike = OrderedDict()
for g in gap:
    it = g['item']
    w = 1.0
    if it['grade'] == 'B': w *= 0.6
    if it['lst'] in ('rider', 'onboard'): w *= 0.6
    if str(it.get('exNote', '')).startswith('PROXY'): w *= 0.6
    if it['vid'] in HFMIC: w *= 0.5
    g['weight'] = round(w, 2)
    bybike.setdefault(it['model'], []).append(g)

rank = []
for m, G in bybike.items():
    G2 = [g for g in G if 'gap' in g]
    sw = sum(g['weight'] for g in G2)
    sc = sum(g['weight'] * g['gap']['score'] for g in G2) / sw
    def wm(f):
        v = [(g['weight'], f(g)) for g in G2 if f(g) is not None]
        return round(sum(a * b for a, b in v) / sum(a for a, _ in v), 2) if v else None
    rank.append(dict(model=m, score=round(sc, 1), n=len(G2), wSum=round(sw, 2), conf=('low' if sw < 1.0 or (max(g['gap']['score'] for g in G2) - min(g['gap']['score'] for g in G2)) > 20 else 'medium' if sw < 2.0 else 'ok'),
                     tilt200=wm(lambda g: g['gap']['tiltRms200']), centOct200=wm(lambda g: g['gap']['centOct200']), centAbs=wm(lambda g: abs(g['gap']['centOct200'])),
                     dJit=wm(lambda g: g['gap'].get('d_jitDet')), dEJit=wm(lambda g: None if g['gap'].get('d_eJit') is None else max(-30.0, min(30.0, g['gap']['d_eJit']))),
                     dCrest=wm(lambda g: g['gap'].get('d_crest999')),
                     spread=round(max(g['gap']['score'] for g in G2) - min(g['gap']['score'] for g in G2), 1)))
rank.sort(key=lambda r: -r['score'])
json.dump(dict(weights='w = 1; ×0.6 grade B; ×0.6 rider/onboard listener; ×0.6 proxy bike; ×0.5 known HF-damped/limited recorder',
               ranking=rank), open(rank_f, 'w'), indent=1)

G = []
G.append('### 4.2 Ranking (most off first)\n')
G.append('| # | model | segs (Σw) | confidence | score | tilt ≥200 Hz rms dB | |Δ centroid ≥200 Hz| oct (signed mean) | Δ period jitter (pp) | Δ firing-energy jitter (pp) | Δ crest 99.9 % (dB) | score spread |')
G.append('|---|---|---|---|---|---|---|---|---|---|---|')
for i, r in enumerate(rank, 1):
    G.append(f"| {i} | `{r['model']}` | {r['n']} ({r['wSum']}) | {r['conf']} | **{r['score']}** | {r['tilt200']} | {r['centAbs']:.2f} ({r['centOct200']:+.2f}) | {r['dJit']:+.1f} | {r['dEJit']:+.1f} | {r['dCrest']:+.1f} | {r['spread']} |")
G.append('')
G.append('### 4.3 Per-segment gap tables\n')
G.append('Columns: real / model. `rpm` measured by the same comb on both (model idle = free-running, its own idle). '
         'Δ bands = model − real, each band re the 200–8000 Hz total (200–500, 0.5–1k, 1–2k, 2–4k, 4–8k). '
         '`LF` = 60–200 Hz re 200–8000 Hz (mic-dependent, not scored). jit = detrended period jitter %, eJit = per-firing HF energy spread %, '
         'crest = 99.9th-percentile |x| / RMS dB. w = ranking weight.\n')
for m, GG in bybike.items():
    G.append(f"#### `{m}`\n")
    G.append('| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |')
    G.append('|---|---|---|---|---|---|---|---|---|---|---|')
    for g in GG:
        it = g['item']
        if 'gap' not in g:
            G.append(f"| `{it['vid']}` {it['a0']}–{it['a1']} | {clean(it['cond'], 40)} | – | error: {clean(g.get('error'), 80)} |||||||"); continue
        r, mo, gg = g['real'], g['model'], g['gap']
        db = ' '.join(f"{v:+.0f}" for v in gg['dBandsRe200'].values())
        mic = HFMIC.get(it['vid'], '')
        G.append(f"| `{it['vid']}` {it['a0']}–{it['a1']} ({it['grade']}) | {clean(it['cond'], 40)} · {clean(it['exNote'], 50)} · → `{it['lst']}`{(' · ' + mic) if mic else ''} | {g['weight']} | "
                 f"{r['rpm']} / {mo['rpm']} | {r['centroid200Hz']} / {mo['centroid200Hz']} | {db} | {r['lfRe200']:+.0f} / {mo['lfRe200']:+.0f} | "
                 f"{r.get('jitDet', '–')} / {mo.get('jitDet', '–')} | {r.get('eJit', '–')} / {mo.get('eJit', '–')} | {r['crest999']} / {mo['crest999']} | {gg['score']} |")
    G.append('')
open(out_f, 'w').write('\n'.join(L) + '\n<!-- GAP -->\n' + '\n'.join(G) + '\n')
for r in rank: print(r)
