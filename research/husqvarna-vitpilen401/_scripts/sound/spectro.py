# numpy + PIL spectrogram (log-frequency 20 Hz–12 kHz, dB) of an audio file → PNG.  python3 -I spectro.py <audio> <out.png> [t0 t1]
import sys
import numpy as np
from PIL import Image
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from specnp import decode
p, o = sys.argv[1], sys.argv[2]
t0 = float(sys.argv[3]) if len(sys.argv) > 3 else None; t1 = float(sys.argv[4]) if len(sys.argv) > 4 else None
sr = 48000; x = decode(p, sr, t0, t1) if t0 is not None else decode(p, sr)
n = 8192; hop = 480; w = np.hanning(n); fr = np.fft.rfftfreq(n, 1 / sr)
H = 360; fy = np.exp(np.linspace(np.log(20), np.log(12000), H))
cols = []
for st in range(0, max(1, len(x) - n), hop):
    X = 20 * np.log10(np.abs(np.fft.rfft(x[st:st + n] * w)) + 1e-9)
    cols.append(np.interp(fy, fr, X))
S = np.array(cols).T[::-1]
mx = S.max(); S = np.clip((S - (mx - 70)) / 70, 0, 1)
img = (255 * S).astype(np.uint8)
Image.fromarray(img).resize((min(2400, img.shape[1] * 2), H * 2)).save(o)
print(o, img.shape, f'{len(x)/sr:.1f}s')
