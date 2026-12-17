"""numpy-only engine-order analysis for 4-stroke twin recordings (no scipy on this machine).
For each file: decode (ffmpeg, mono, 16 kHz), pick the most stationary window of length W s
(min std of a 50 ms RMS envelope... and steady low-band peak), then search the 720-deg cycle frequency
fc in [fmin, fmax] Hz by a harmonic sum over k = 1..24 on a 0.1 Hz-resolution magnitude spectrum.
Reports: fc, rpm = 120*fc, level of cycle harmonics k = 1..16 (engine order = k/2) in dB re max,
and the odd/even energy ratio (odd k = half orders; strong for uneven-firing 270/450 twins,
weak for even-firing 360-deg twins and for singles k-odd are natural).
Usage: python3 -I twin_orders.py <audio> <out.json> [--win 4] [--fmin 7] [--fmax 60] [--seg t0:t1]"""
import sys, json, subprocess, math
import numpy as np
a = sys.argv[1:]; path, outp = a[0], a[1]
opt = {'--win': 4.0, '--fmin': 7.0, '--fmax': 60.0}; seg = None
i = 2
while i < len(a):
    if a[i] == '--seg': seg = tuple(map(float, a[i + 1].split(':'))); i += 2
    else: opt[a[i]] = float(a[i + 1]); i += 2
SR = 16000
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32).astype(float)
dur = len(x) / SR
W = int(opt['--win'] * SR)
if seg:
    s0 = int(seg[0] * SR); s1 = int(seg[1] * SR); best = (s0, s1)
else:
    hop = SR // 2; best = None; bestscore = 1e9
    env_frames = int(0.05 * SR)
    for s in range(0, max(1, len(x) - W), hop):
        w = x[s:s + W]
        if np.sqrt((w ** 2).mean()) < 1e-4: continue
        e = np.sqrt(np.convolve(w ** 2, np.ones(env_frames) / env_frames, 'valid')[::env_frames])
        score = e.std() / (e.mean() + 1e-12)
        if score < bestscore: bestscore = score; best = (s, s + W)
w = x[best[0]:best[1]] * np.hanning(best[1] - best[0])
N = 1 << int(math.ceil(math.log2(SR * 10)))  # 0.1 Hz bins
X = np.abs(np.fft.rfft(w, N)); f = np.fft.rfftfreq(N, 1 / SR)
def amp(fr, tol):
    m = (f > fr - tol) & (f < fr + tol)
    return X[m].max() if m.any() else 0.0
cands = np.arange(opt['--fmin'], opt['--fmax'], 0.05)
scores = []
for fc in cands:
    K = int(min(24, 1500 / fc))
    s = sum(math.log(amp(k * fc, 0.08 * fc) + 1e-9) for k in range(1, K + 1)) / K
    scores.append(s)
scores = np.array(scores); fc = float(cands[scores.argmax()])
# octave guard: prefer fc/2 if its odd harmonics carry real energy (uneven-firing twins)
h = [amp(k * fc, 0.08 * fc) for k in range(1, 17)]
ref = max(h); hdb = [round(20 * math.log10(v / ref + 1e-12), 1) for v in h]
odd = sum(v * v for k, v in enumerate(h, 1) if k % 2 == 1); even = sum(v * v for k, v in enumerate(h, 1) if k % 2 == 0)
out = {'file': path, 'durationS': round(dur, 2), 'segmentS': [round(best[0] / SR, 2), round(best[1] / SR, 2)],
       'cycleFreqHz': round(fc, 2), 'rpmIf4Stroke': round(120 * fc), 'cycleHarmonics_dB_k1_16': hdb,
       'oddEvenEnergyRatio_dB': round(10 * math.log10(odd / even), 1),
       'note': 'k = harmonic of the 720-deg cycle; engine order = k/2. A comb search can lock on 2*fc for even-firing engines; check rpm plausibility (idle ~1200-1400).'}
json.dump(out, open(outp, 'w'), indent=1); print(json.dumps(out))
