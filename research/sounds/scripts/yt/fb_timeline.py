# compact timeline from yt_analyse json: one row per STEP s
import json, sys
d = json.load(open(sys.argv[1])); step = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
tr = d['track']; fr = d['frames']
print(d['file'], d['durationS'], 'stereoCorr', d['stereoCorr'], 'peak', d['globalPeak_dBFS'], 'clip%', d['globalClipPct'])
n = len(tr['t']); k = max(1, int(round(step / 0.5)))
row = []
for i in range(0, n, k):
    j = min(i, len(fr['speechMod']) - 1)
    row.append(f"{tr['t'][i]:6.1f} {tr['dBFS'][i]:6.1f} {tr['rpm'][i]:6d} c{tr['conf'][i]:4.1f} {tr['lab'][i][:2]} sp{fr['speechMod'][j]:.2f} cl{fr['clipPct'][j]:.1f} ce{fr['cent'][j]:5d}")
for i in range(0, len(row), 3):
    print(' | '.join(row[i:i + 3]))
