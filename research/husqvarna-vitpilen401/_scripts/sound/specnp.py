# numpy-only spectral helpers (scipy is not installed): Welch PSD, A-weighting in the frequency domain, tilt re 60-200 Hz,
# centroid 60 Hz-8 kHz, crest, harmonic contrast / SHR (analyse_2t.py definitions). python3 -I specnp.py '<json jobs>'
import sys, json, subprocess
import numpy as np
def decode(path, sr=48000, t0=None, t1=None):
    args = ['ffmpeg', '-v', 'error']
    if t0 is not None: args += ['-ss', str(t0), '-t', str(t1 - t0)]
    args += ['-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(args, capture_output=True).stdout, dtype=np.float32).astype(np.float64)
def welch(x, sr, nper):
    w = np.hanning(nper); step = nper // 2; acc = None; n = 0
    for st in range(0, len(x) - nper + 1, step):
        X = np.abs(np.fft.rfft(x[st:st + nper] * w)) ** 2
        acc = X if acc is None else acc + X; n += 1
    P = acc / n / (sr * (w ** 2).sum()); P[1:-1] *= 2
    return np.fft.rfftfreq(nper, 1 / sr), P
def aw_db(f):
    f2 = np.maximum(f, 1e-3) ** 2
    ra = 12194 ** 2 * f2 * f2 / ((f2 + 20.6 ** 2) * np.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))
    return 20 * np.log10(ra) + 2.0
EDGES = [(200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]
def analyse(x, sr=48000, f0=None):
    f, P = welch(x, sr, sr // 4); df = f[1] - f[0]
    bandE = lambda a, b: float(P[(f >= a) & (f < b)].sum()) + 1e-30
    m = (f >= 60) & (f <= 8000); cen = float((f[m] * P[m]).sum() / P[m].sum()); ref = bandE(60, 200)
    PA = P * 10 ** (aw_db(f) / 10)
    out = {'dB': round(10 * np.log10(P.sum() * df + 1e-30), 1), 'dBA': round(10 * np.log10(PA.sum() * df + 1e-30), 1),
           'crest': round(20 * np.log10(np.max(np.abs(x)) / np.sqrt(np.mean(x ** 2))), 1), 'cen': round(cen),
           'tilt': [round(10 * np.log10(bandE(lo, hi) / ref), 1) for lo, hi in EDGES]}
    if f0:
        win = int(0.5 * sr); w = np.hanning(win); nfft = 1 << 16; fr = np.fft.rfftfreq(nfft, 1 / sr); q, s = [], []
        for st in range(0, len(x) - win, win // 2):
            lm = 20 * np.log10(np.abs(np.fft.rfft(x[st:st + win] * w, nfft)) + 1e-12)
            best, bf = -1e9, f0
            for ff in np.linspace(0.97 * f0, 1.03 * f0, 61):
                v = lm[np.searchsorted(fr, np.arange(1, 11) * ff)].mean()
                if v > best: best, bf = v, ff
            K = np.arange(1, 11); k6 = np.arange(1, 7)
            q.append(lm[np.searchsorted(fr, K * bf)].mean() - lm[np.searchsorted(fr, (K - 0.5) * bf)].mean())
            s.append(lm[np.searchsorted(fr, (k6 - 0.5) * bf)].mean() - lm[np.searchsorted(fr, k6 * bf)].mean())
        out['q'] = round(float(np.median(q)), 1); out['shr'] = round(float(np.median(s)), 1)
    return out
def levels_vs_time(x, sr=48000, hop=0.1):
    n = int(hop * sr); f = np.fft.rfftfreq(n, 1 / sr); A = 10 ** (aw_db(f) / 10); out = []
    for st in range(0, len(x) - n + 1, n):
        X = np.abs(np.fft.rfft(x[st:st + n] * np.hanning(n))) ** 2
        out.append(10 * np.log10((X * A).sum() / n / n * 8 / 3 * 2 + 1e-30))
    return np.array(out)
if __name__ == '__main__':
    jobs = json.loads(sys.argv[1])
    for k, j in jobs.items():
        x = decode(j['path'], 48000, j.get('t0'), j.get('t1'))
        print(k.ljust(30), json.dumps(analyse(x, 48000, j.get('f0'))))
