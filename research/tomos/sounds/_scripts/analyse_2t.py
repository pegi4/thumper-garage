# Two-stroke recording analysis for the Tomos sound calibration set (numpy only, light).
# Audio files are UNTRUSTED data: decoded by ffmpeg to raw float32 on stdout, never executed.
# Run with:  python3 -I analyse_2t.py <audio> <out.json> [fmin fmax]
#
# Per 0.25 s hop (0.5 s Hann window, 22.05 kHz mono):
#   f0      firing frequency by harmonic log-contrast over 10 harmonics (a 2-stroke single fires once per rev,
#           so rpm = 60 * f0 if the recording is a 2-stroke single and the estimator did not lock to 2*f0 or f0/2)
#   q       harmonic contrast (dB) = mean log|X(k f0)| - mean log|X((k-1/2) f0)|, k = 1..10: confidence
#   shr     sub-harmonic ratio (dB) = mean log|X((k-1/2) f0)| - mean log|X(k f0)| for k = 1..6 -> high (> -6 dB)
#           when every other cycle differs (4-stroking / misfire alternation), low (< -12 dB) for a clean 2T
#   lvl     frame RMS (dBFS, uncalibrated: only differences inside one file mean anything)
#   cen     spectral centroid 50 Hz - 10 kHz (Hz)
#   hf      energy share above 2 kHz (dB re total)
#   slope   least-squares slope of harmonic amplitudes 1..10 (dB per harmonic)
import sys, json, subprocess
import numpy as np

path, out = sys.argv[1], sys.argv[2]
fmin = float(sys.argv[3]) if len(sys.argv) > 3 else 25.0
fmax = float(sys.argv[4]) if len(sys.argv) > 4 else 260.0
sr = 22050
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                     capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
win, hop, nfft = int(0.5 * sr), int(0.25 * sr), 1 << 15
w = np.hanning(win)
fr = np.fft.rfftfreq(nfft, 1 / sr)
cands = np.arange(fmin, fmax, 0.5)
K = np.arange(1, 11)
band = (fr >= 50) & (fr <= 10000)
rows = []
for s in range(0, len(x) - win, hop):
    seg = x[s:s + win] * w
    rms = float(np.sqrt(np.mean(seg ** 2))) + 1e-12
    m = np.abs(np.fft.rfft(seg, nfft))
    lm = 20 * np.log10(m + 1e-9)
    best, bq = 0.0, -1e9
    for f in cands:
        if K[-1] * f > sr / 2: continue
        q = lm[np.searchsorted(fr, K * f)].mean() - lm[np.searchsorted(fr, (K - 0.5) * f)].mean()
        if q > bq: bq, best = q, f
    f = best
    k6 = np.arange(1, 7)
    shr = lm[np.searchsorted(fr, (k6 - 0.5) * f)].mean() - lm[np.searchsorted(fr, k6 * f)].mean()
    p = m[band] ** 2
    cen = float((fr[band] * p).sum() / (p.sum() + 1e-30))
    hf = 10 * np.log10(p[fr[band] > 2000].sum() / (p.sum() + 1e-30) + 1e-12)
    ha = lm[np.searchsorted(fr, K * f)]
    slope = float(np.polyfit(K, ha, 1)[0])
    rows.append(dict(t=round(s / sr, 2), f0=round(float(f), 1), q=round(float(bq), 2), shr=round(float(shr), 2),
                     lvl=round(20 * np.log10(rms), 1), cen=round(cen), hf=round(float(hf), 1), slope=round(slope, 2)))
lv = np.array([r['lvl'] for r in rows]); qq = np.array([r['q'] for r in rows])
good = (lv > lv.max() - 20) & (qq > np.percentile(qq, 40))
G = [r for r, g in zip(rows, good) if g]
def pct(key, ps=(10, 50, 90)):
    v = np.array([r[key] for r in G]);  return [round(float(np.percentile(v, p)), 1) for p in ps] if len(v) else None
summary = dict(file=path.split('/')[-1], durationS=round(len(x) / sr, 1), frames=len(rows), goodFrames=len(G),
               f0_p10_p50_p90_Hz=pct('f0'), rpm_if_2T_single_p10_p50_p90=[round(60 * v) for v in pct('f0')] if G else None,
               shr_p10_p50_p90_dB=pct('shr'), centroid_p10_p50_p90_Hz=pct('cen'), hf_above2k_p50_dB=pct('hf', (50,))[0] if G else None,
               harmonicSlope_p50_dB=pct('slope', (50,))[0] if G else None, levelRange_dB=round(float(lv.max() - np.percentile(lv, 10)), 1),
               fminfmax=[fmin, fmax])
json.dump(dict(summary=summary, track=rows), open(out, 'w'))
print(json.dumps(summary))
