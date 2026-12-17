"""Octave-band levels of recording segments (numpy only; audio decoded by ffmpeg, data only).
usage: python3 -I bands_segment.py <audio> t0:t1 [t0:t1 ...]
Bands (Hz): 60-125 125-250 250-500 500-1k 1-2k 2-4k 4-8k 8-11k. Welch, Hann 8192 @ 24 kHz, 50 % overlap; levels in dB re
full scale (band power of the mono mix). Prints one JSON line: {"edges": [...], "rows": [{"seg": [t0, t1], "bands": [...]}]}.
Companion of tools/engine-lab.calibrate-fz6.mjs (fz6-cruise-tone 2026-12-17)."""
import sys, subprocess, math, json
import numpy as np
SR = 24000
EDGES = [60, 125, 250, 500, 1000, 2000, 4000, 8000, 11000]
def load(path, t0, t1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t0), '-t', str(t1 - t0), '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(float)
def bands(x):
    x = x - x.mean(); N = 8192; h = np.hanning(N); hp = (h * h).sum()
    P = np.zeros(N // 2 + 1); c = 0
    for s in range(0, len(x) - N, N // 2):
        P += np.abs(np.fft.rfft(x[s:s + N] * h)) ** 2; c += 1
    P /= max(1, c) * hp * N / 2; f = np.fft.rfftfreq(N, 1 / SR)
    return [round(10 * math.log10(P[(f >= lo) & (f < hi)].sum() + 1e-30), 2) for lo, hi in zip(EDGES[:-1], EDGES[1:])]
path = sys.argv[1]; rows = []
for s in sys.argv[2:]:
    t0, t1 = map(float, s.split(':'))
    rows.append({'seg': [t0, t1], 'bands': bands(load(path, t0, t1))})
print(json.dumps({'edges': EDGES, 'rows': rows}))
