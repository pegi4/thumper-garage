# list prominent spectral peaks (Welch, 2 s windows) of an audio segment: python3 -I peaks.py <audio> t0 t1 [fmax]
import sys, subprocess, numpy as np
p, t0, t1 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]); fmax = float(sys.argv[4]) if len(sys.argv) > 4 else 1500
SR = 24000
raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-ss', str(t0), '-to', str(t1), '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32).astype(float)
W = 2 * SR; NF = 1 << 17; acc = 0; n = 0
for s in range(0, len(x) - W, W // 2):
    acc = acc + np.abs(np.fft.rfft(x[s:s + W] * np.hanning(W), NF)) ** 2; n += 1
f = np.fft.rfftfreq(NF, 1 / SR); L = 10 * np.log10(acc / n + 1e-20)
k = int(15 / (f[1] - f[0])) | 1; med = np.convolve(L, np.ones(k) / k, 'same')
m = (f > 15) & (f < fmax); idx = np.where(m)[0]
pk = [i for i in idx[1:-1] if L[i] > L[i - 1] and L[i] >= L[i + 1] and L[i] - med[i] > 6]
pk = sorted(pk, key=lambda i: -L[i])[:20]
top = max(L[i] for i in pk) if pk else 0
print(' '.join(f'{f[i]:.1f}({L[i]-top:.0f}/{L[i]-med[i]:.0f})' for i in sorted(pk)))
