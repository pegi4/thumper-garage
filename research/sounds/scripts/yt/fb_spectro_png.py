#!/usr/bin/env python3
"""Log-frequency spectrogram PNG (numpy + zlib only) with the tracked firing frequency overlaid.
usage: python3 -I spectro_png.py <audio> <analysis.json> <out_prefix> [--t0 s] [--t1 s] [--pps 4]
  rows: 40 Hz .. 8 kHz log axis (360 px); overlay: red dots = tracked firing freq (i4: 4 fc, t270: 2 fc = mean firing),
  green dots = cycle fc for t270. White tick rows at 100, 200, 500, 1k, 2k, 5k Hz; ticks every 5 s on the top rows.
  Images are split every 150 s."""
import sys, json, math, struct, zlib, subprocess
import numpy as np
SR = 24000

def png(path, rgb):
    h, w, _ = rgb.shape
    raw = b''.join(b'\x00' + rgb[i].tobytes() for i in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) +
                           chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))

def cmap(v):  # v in 0..1 -> RGB (black-blue-yellow-white-ish)
    r = np.clip(3 * v - 1.2, 0, 1); g = np.clip(2.2 * v - 0.6, 0, 1); b = np.clip(np.where(v < 0.5, 2 * v, 2 - 2.6 * v), 0, 1)
    return (np.stack([r, g, b], -1) * 255).astype(np.uint8)

def main():
    a = sys.argv[1:]; path, js, pre = a[0], a[1], a[2]
    t0 = 0; t1 = None; pps = 4
    i = 3
    while i < len(a):
        if a[i] == '--t0': t0 = float(a[i + 1]); i += 2
        elif a[i] == '--t1': t1 = float(a[i + 1]); i += 2
        elif a[i] == '--pps': pps = float(a[i + 1]); i += 2
        else: i += 1
    d = json.load(open(js)); lay = d['layout']
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    dur = len(x) / SR; t1 = min(t1 or dur, dur)
    H = int(SR / pps); N = 8192; w = np.hanning(N)
    fr = np.fft.rfftfreq(N, 1 / SR)
    rows = 360; fl = np.exp(np.linspace(math.log(8000), math.log(40), rows))
    idx = np.searchsorted(fr, fl)
    tt = np.arange(t0, t1, 1 / pps)
    cols = []
    for tc in tt:
        s = int(tc * SR - N / 2)
        seg = x[max(0, s): s + N]
        if len(seg) < N: seg = np.pad(seg, (0, N - len(seg)))
        P = 10 * np.log10(np.abs(np.fft.rfft(seg * w)) ** 2 + 1e-12)
        cols.append(P[idx])
    S = np.array(cols).T
    # whiten: subtract a running mean along frequency (~1/3 octave) per column, so harmonic lines pop out;
    # keep 35 % of the overall column level so loud/quiet passages stay distinguishable
    k = 15; ker = np.ones(k) / k
    env = np.apply_along_axis(lambda c: np.convolve(np.pad(c, (k // 2, k // 2), mode='edge'), ker, mode='valid'), 0, S)
    colL = np.percentile(S, 90, axis=0)
    Z = (S - env) + 0.35 * (colL - np.percentile(colL, 95))[None, :]
    lo, hi = -10.0, 18.0
    V = np.clip((Z - lo) / (hi - lo), 0, 1) ** 1.2
    img = cmap(V)
    for f in (100, 200, 500, 1000, 2000, 5000):
        r = int(np.argmin(np.abs(fl - f))); img[r, ::6] = 255
    ti = np.array(d['track']['t']); rpm = np.array(d['track']['rpm'], float)
    fc = rpm / 120.0
    def put(freq, color):
        for k, tc in enumerate(tt):
            j = np.searchsorted(ti, tc)
            if j >= len(ti): continue
            fv = freq[j]
            if 40 < fv < 8000:
                r = int(np.argmin(np.abs(fl - fv))); img[max(0, r - 1):r + 1, k] = color
    if lay == 'i4': put(fc * 4, (255, 0, 0))
    elif lay == 't270': put(fc * 2, (255, 0, 0)); put(fc, (0, 255, 0))
    else: put(fc, (255, 0, 0))
    for k, tc in enumerate(tt):
        if abs(tc / 5 - round(tc / 5)) < 0.5 / pps: img[:8 if round(tc) % 30 else 18, k] = (255, 255, 255)
    W = int(150 * pps)
    for p, c0 in enumerate(range(0, img.shape[1], W)):
        png(f'{pre}_{p}.png', np.ascontiguousarray(img[:, c0:c0 + W]))
        print(f'{pre}_{p}.png', t0 + c0 / pps, t0 + min(img.shape[1], c0 + W) / pps)

main()
