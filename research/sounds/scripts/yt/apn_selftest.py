#!/usr/bin/env python3
"""Self-test for apn_analyse.py cycle metrics: writes a synthetic 2-stroke-like pulse train with KNOWN period jitter and
per-firing amplitude jitter (+ noise) as 16-bit WAV, then the caller runs `apn_analyse.py seg` on it.
usage: python3 -I apn_selftest.py <out.wav> <f0_start> <f0_end> <period_jitter_pct> <amp_jitter_pct> <snr_db> [alt]"""
import sys, wave, numpy as np
out, f0a, f0b, pj, aj, snr = sys.argv[1], *map(float, sys.argv[2:7]); alt = len(sys.argv) > 7
SR = 24000; dur = 8.0; rng = np.random.default_rng(1)
x = np.zeros(int(SR * dur) + SR); t = 0.0; i = 0
k = np.arange(int(0.03 * SR)) / SR
burst = np.exp(-k / 0.002) * np.sin(2 * np.pi * 420 * k) + 0.5 * np.exp(-k / 0.0008) * np.sin(2 * np.pi * 1700 * k) + 0.6 * np.exp(-k / 0.006) * np.sin(2 * np.pi * 95 * k)
while t < dur:
    f0 = f0a + (f0b - f0a) * t / dur
    a = 1 + aj / 100 * rng.standard_normal()
    if alt and i % 2: a *= 0.3
    s = int(t * SR); x[s:s + len(burst)] += a * burst
    t += (1 / f0) * (1 + pj / 100 * rng.standard_normal()); i += 1
x = x[:int(SR * dur)]
x += rng.standard_normal(len(x)) * np.sqrt(np.mean(x ** 2)) * 10 ** (-snr / 20)
x = 0.5 * x / np.max(np.abs(x))
w = wave.open(out, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((x * 32767).astype('<i2').tobytes()); w.close()
