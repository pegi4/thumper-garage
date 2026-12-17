# Compact review print of analysis JSONs: per-second rpm(2T)/q/level/centroid/speech/tones + segment lines.
# usage: python3 -I tomos_other_view.py <analysis json>...
import json, sys
for p in sys.argv[1:]:
    d = json.load(open(p))
    tl = d['timeline']; step = max(1, len(tl) // 90)
    print(f"=== {d['file']} dur={d['durationS']} absMax={d['absMax']} clip%={d['clipPctFile']}")
    line = []
    for r in tl[::step]:
        s, f0, q, lvl, cen, sp, tn, agc = r
        flag = ('S' if sp > 0.35 and q < 1.0 else '') + ('M' if tn >= 2 else '') + ('A' if agc else '')
        line.append(f"{s}:{int(f0*60/10)*10 if q>=1.0 else '-'}|{q:.1f}|{lvl:.0f}|{cen//100}{flag}")
    for i in range(0, len(line), 10): print('  ' + '  '.join(line[i:i+10]))
    for g in d['segments']:
        c = g['cycles'] or {}
        print(f"  SEG {g['t0']}-{g['t1']} {g['kind'][:4]} rpm{g['rpm2T']} q{g['q']} shr{g['shr_dB']} cen{g['centroidHz']} b{list(g['bands_dB_re_firing'].values())} cr{g['crest']} clip{g['clipPct']} sp{g['speechIdx']} tn{g['toneCount']} agc{g['agcSteps']} jit{c.get('periodJitterPct')} sh{c.get('firingEnergyShimmerPct')} dbl{c.get('doublePeriodPct')}")
