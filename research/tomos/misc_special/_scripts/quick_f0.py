# Quick firing-frequency track (numpy only) for short recordings. Audio is untrusted data:
# decoded by ffmpeg to raw float, never executed. usage: python3 -I quick_f0.py <audio> [fmin fmax]
import sys, subprocess, json
import numpy as np
path = sys.argv[1]; fmin = float(sys.argv[2]) if len(sys.argv) > 2 else 15; fmax = float(sys.argv[3]) if len(sys.argv) > 3 else 320
sr = 16000
raw = subprocess.run(['ffmpeg','-v','error','-i',path,'-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32).astype(float)
win = int(sr*0.5); hop = int(sr*0.25); n = 1 << 15
fr = np.fft.rfftfreq(n, 1/sr)
res = []
for s in range(0, len(x)-win, hop):
    seg = x[s:s+win] * np.hanning(win)
    rms = float(np.sqrt(np.mean(seg**2)))
    m = np.abs(np.fft.rfft(seg, n))
    lm = np.log(m + 1e-9)
    cands = np.arange(fmin, fmax, 0.5)
    sc = []
    for f in cands:
        ks = np.arange(1, 9)
        idx = np.searchsorted(fr, ks*f)
        off = np.searchsorted(fr, (ks-0.5)*f)
        sc.append(lm[idx].mean() - lm[off].mean())
    sc = np.array(sc); i = int(sc.argmax())
    res.append((s/sr, float(cands[i]), float(sc[i]), rms))
t, f, q, r = map(np.array, zip(*res))
good = q > np.percentile(q, 40)
print(json.dumps({'file': path.split('/')[-1], 'durationS': round(len(x)/sr,1), 'windows': len(res),
   'f0_p10_p50_p90_Hz': [round(float(np.percentile(f[good],p)),1) for p in (10,50,90)],
   'f0_max_good_Hz': round(float(f[good].max()),1),
   'rpm_if_2stroke_single_p10_p50_p90': [round(60*float(np.percentile(f[good],p))) for p in (10,50,90)],
   'track': [[round(a,2), round(b,1), round(c,2)] for a,b,c,_ in res][::4]}))
