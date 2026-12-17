#!/usr/bin/env python3
"""Spectrogram PNG (numpy + stdlib zlib only) as a visual listen-proxy for YouTube reference audio.
usage: python3 -I yt_spectro_png.py <audio> <scan.json|-> <out.png> [t0 t1] [--fmax 1500] [--log]
Linear axis 0..fmax (default 1500 Hz: firing harmonics visible) or --log 30 Hz..11 kHz.
Overlay: orange dots = scan f0 track (conf > 1.5), dim orange = low confidence; cyan ticks = every 5 s
(long tick every 10 s); white ticks on the left = every 100 Hz (linear) / octave (log).
Audio decoded by ffmpeg only (untrusted data)."""
import json, math, struct, subprocess, sys, zlib
import numpy as np

SR = 24000


def decode(path, t0=None, t1=None):
    cmd = ['ffmpeg', '-v', 'error', '-nostdin']
    if t0 is not None: cmd += ['-ss', str(t0), '-t', str(t1 - t0)]
    cmd += ['-i', path, '-vn', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, dtype=np.float32).astype(np.float64)


def png(path, rgb):
    h, w, _ = rgb.shape
    raw = b''.join(b'\x00' + rgb[i].astype(np.uint8).tobytes() for i in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


def main():
    a = sys.argv[1:]
    src, scanp, out = a[0], a[1], a[2]
    rest = [v for v in a[3:]]
    fmax = 1500.0; log = '--log' in rest
    nper = None
    if '--fmax' in rest: fmax = float(rest[rest.index('--fmax') + 1])
    if '--nper' in rest: nper = int(rest[rest.index('--nper') + 1])
    skip = {i + 1 for i, v in enumerate(rest) if v in ('--fmax', '--nper')}
    nums = [float(v) for i, v in enumerate(rest) if i not in skip and v.replace('.', '', 1).isdigit()]
    t0, t1 = (nums[0], nums[1]) if len(nums) >= 2 else (None, None)
    x = decode(src, t0, t1); base = t0 or 0.0
    dur = len(x) / SR
    W = int(min(1800, max(400, dur * 25))); Hh = 420
    nper = nper or (4096 if not log else 2048)
    hop = max(1, int((len(x) - nper) / W))
    win = np.hanning(nper)
    cols = []
    for i in range(W):
        s = i * hop; fr = x[s:s + nper]
        if len(fr) < nper: fr = np.pad(fr, (0, nper - len(fr)))
        cols.append(np.abs(np.fft.rfft(fr * win)) ** 2)
    S = 10 * np.log10(np.array(cols).T + 1e-14)  # (freq, time)
    f = np.fft.rfftfreq(nper, 1 / SR)
    if log:
        fy = np.exp(np.linspace(math.log(11000), math.log(30), Hh))
    else:
        fy = np.linspace(fmax, 0, Hh)
    img = np.array([np.interp(fy, f, S[:, j]) for j in range(W)]).T
    vmax = np.percentile(img, 99.7); vmin = vmax - 60
    g = np.clip((img - vmin) / (vmax - vmin), 0, 1) ** 0.8 * 255
    rgb = np.stack([255 - g] * 3, -1)  # dark = loud on white
    def yof(fr):
        if log: return int(round((math.log(11000) - math.log(fr)) / (math.log(11000) - math.log(30)) * (Hh - 1)))
        return int(round((fmax - fr) / fmax * (Hh - 1)))
    # f ticks
    ticks = [30 * 2 ** k for k in range(9)] if log else list(np.arange(100, fmax, 100))
    for ft in ticks:
        y = yof(ft)
        if 0 <= y < Hh: rgb[y, :12] = (200, 0, 0) if (log or int(ft) % 500 == 0) else (120, 120, 120)
    # time ticks
    for ts in np.arange(math.ceil(base / 5) * 5, base + dur, 5):
        xx = int((ts - base) / dur * W)
        if 0 <= xx < W:
            L = 24 if int(round(ts)) % 10 == 0 else 10
            rgb[:L, xx] = (0, 150, 200); rgb[-L:, xx] = (0, 150, 200)
    if scanp != '-':
        doc = json.load(open(scanp))
        for fr in doc['frames']:
            if not (base <= fr['t'] <= base + dur): continue
            xx = int((fr['t'] - base) / dur * W)
            if fr['f0'] <= 0: continue
            for mult, col in ((1, (240, 110, 0)),):
                y = yof(fr['f0'] * mult)
                if 1 <= y < Hh - 1 and 0 <= xx < W:
                    c = col if fr['conf'] > 1.5 else (250, 200, 150)
                    rgb[y - 1:y + 2, max(0, xx - 1):xx + 2] = c
    png(out, rgb)
    print(out, W, 'px for', round(dur, 1), 's from', base)


if __name__ == '__main__':
    main()
