# numpy-only firing-rate track of a recording (harmonic sieve over 0.5 s Hann frames, 4-stroke single: f_fire = rpm/120)
#   python3 -I f0track.py <audio> [fmin fmax] [hop]
import sys, json
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from specnp import decode
def track(x, sr, fmin=10, fmax=110, hop=0.25, win=0.5):
    n = int(win * sr); w = np.hanning(n); nfft = 1 << 17; fr = np.fft.rfftfreq(nfft, 1 / sr); out = []
    cand = np.exp(np.linspace(np.log(fmin), np.log(fmax), 600))
    for st in range(0, len(x) - n, int(hop * sr)):
        seg = x[st:st + n]; rms = float(np.sqrt(np.mean(seg ** 2)) + 1e-12)
        X = np.abs(np.fft.rfft(seg * w, nfft)); lm = np.log(X + 1e-9)
        best, bf = -1e9, 0
        for f in cand:
            K = np.arange(1, 13); K = K[K * f < 3000]
            on = lm[np.searchsorted(fr, K * f)].mean(); off = lm[np.searchsorted(fr, (K - 0.5) * f)].mean()
            # penalise octave errors: odd-half probes
            sc = on - off
            if sc > best: best, bf = sc, f
        out.append({'t': round(st / sr, 2), 'f0': round(float(bf), 2), 'rpm': int(bf * 120), 'q': round(float(best), 2), 'dBFS': round(20 * np.log10(rms), 1)})
    return out
if __name__ == '__main__':
    p = sys.argv[1]; fmin = float(sys.argv[2]) if len(sys.argv) > 2 else 10; fmax = float(sys.argv[3]) if len(sys.argv) > 3 else 110
    hop = float(sys.argv[4]) if len(sys.argv) > 4 else 0.25
    x = decode(p, 48000)
    for r in track(x, 48000, fmin, fmax, hop): print(json.dumps(r))
