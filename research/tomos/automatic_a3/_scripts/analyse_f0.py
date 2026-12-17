"""Light f0 track of a 2-stroke single recording (8 kHz mono s16le raw).
A 2-stroke single fires once per revolution, so the firing frequency f0 = rpm / 60.
Method: per 0.25 s frame, harmonic-sum (5 harmonics) over f0 candidates 40-170 Hz on the
magnitude spectrum; reports frames whose RMS is within 12 dB of the loudest frame.
usage: python3 -I analyse_f0.py file.raw
"""
import sys
import json
import numpy as np

x = np.fromfile(sys.argv[1], dtype="<i2").astype(np.float64) / 32768
sr, hop, win = 8000, 1000, 4000
w = np.hanning(win)
rows = []
cands = np.arange(40.0, 170.0, 0.5)
for s in range(0, len(x) - win, hop):
    fr = x[s:s + win] * w
    rms = float(np.sqrt(np.mean(fr ** 2)))
    sp = np.abs(np.fft.rfft(fr, 4 * win))
    f = np.fft.rfftfreq(4 * win, 1 / sr)
    df = f[1]
    score = [sum(sp[int(round(h * c / df))] / h ** 0.3 for h in range(1, 6)) for c in cands]
    c = float(cands[int(np.argmax(score))])
    rows.append((s / sr, rms, c))
mx = max(r[1] for r in rows)
loud = [r for r in rows if 20 * np.log10(r[1] / mx + 1e-12) > -12]
f0s = np.array([r[2] for r in loud])
print(json.dumps({"file": sys.argv[1], "framesLoud": len(loud),
                  "f0_p10_p50_p90_Hz": [round(float(np.percentile(f0s, p)), 1) for p in (10, 50, 90)],
                  "rpm_if_2stroke_p10_p50_p90": [round(float(np.percentile(f0s, p)) * 60) for p in (10, 50, 90)],
                  "track": [[round(t, 2), round(20 * np.log10(r / mx + 1e-12), 1), c] for t, r, c in loud]}, indent=None))
