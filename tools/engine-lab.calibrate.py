#!/usr/bin/env python3
"""Microphone-robust spectral shape of a segment (helper of tools/engine-lab.calibrate.mjs).

  python3 -I tools/engine-lab.calibrate.py <audio file> <t0> <t1>   -> JSON on stdout

The proxy recordings were made with small-capsule recorders, shotgun mics and phones whose low-frequency
response is unknown (most have little below 45-80 Hz), so the analyser's 20 Hz-16 kHz centroid mostly measures the
microphone. This helper only looks above 60 Hz:
  cen60      power centroid 60 Hz - 8 kHz
  tilt_dB    band levels re the 60-200 Hz band: [200-500, 500-1k, 1-2k, 2-4k, 4-8k] Hz
Decoding uses ffmpeg exactly like research/sounds/scripts/analyse_recording.py (the file is only read as data).
"""
import json, subprocess, sys
import numpy as np
from scipy import signal


def decode(path, sr=48000):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64), sr


def main():
    path, t0, t1 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    x, sr = decode(path)
    seg = x[int(t0 * sr):int(t1 * sr)]
    f, p = signal.welch(seg, sr, window='hann', nperseg=sr // 2, noverlap=sr // 4)
    def bandE(a, b):
        m = (f >= a) & (f < b)
        return float(p[m].sum()) + 1e-30
    m = (f >= 60) & (f <= 8000)
    cen = float((f[m] * p[m]).sum() / (p[m].sum() + 1e-30))
    ref = bandE(60, 200)
    edges = [(200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]
    tilt = [round(10 * np.log10(bandE(a, b) / ref), 1) for a, b in edges]
    print(json.dumps({'cen60': round(cen, 1), 'tilt_dB': tilt}))


main()
