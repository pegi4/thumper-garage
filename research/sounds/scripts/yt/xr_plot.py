#!/usr/bin/env python3
"""Overview plot of one YouTube reference file for segment picking (XR650R / XR650L task).
Audio is untrusted DATA: decoded only by ffmpeg to raw float32; run with python -I from outside yt-raw.
Needs numpy + matplotlib (e.g. build/scratch-archive/physical-engine/venv).

  xr_plot.py <audio> <out.png> <scan.json> [<scan2.json> ...] [--t0 a --t1 b]

Panels: spectrogram 0-600 Hz with the scanned firing f0 (x1, x2), spectrogram 0-8 kHz (log f),
level + rpm, quality flags (speech pitchy / syllabic modulation / off-comb tonal / LF wind).
"""
import json, math, subprocess, sys
import numpy as np


def decode(path, sr, ss=None, dur=None):
    pre = (['-ss', str(ss)] if ss is not None else []) + (['-t', str(dur)] if dur is not None else [])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin'] + pre + ['-i', path, '-vn', '-ac', '1', '-ar', str(sr),
                          '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def stft_db(x, sr, nper, hop, fmax):
    w = np.hanning(nper); n = max(1, (len(x) - nper) // hop)
    nf = 1 << int(math.ceil(math.log2(nper)))
    f = np.fft.rfftfreq(nf, 1 / sr); m = f <= fmax
    S = np.empty((m.sum(), n), np.float32)
    for i in range(n):
        S[:, i] = 10 * np.log10(np.abs(np.fft.rfft(x[i * hop:i * hop + nper] * w, nf)[m]) ** 2 + 1e-14)
    t = (np.arange(n) * hop + nper / 2) / sr
    return t, f[m], S


def main():
    a = sys.argv[1:]
    src, out = a[0], a[1]
    t0 = float(a[a.index('--t0') + 1]) if '--t0' in a else None
    t1 = float(a[a.index('--t1') + 1]) if '--t1' in a else None
    scans = [p for p in a[2:] if p.endswith('.json')]
    frames = []
    for p in scans:
        frames += json.load(open(p))['frames']
    frames.sort(key=lambda q: q['t'])
    sr = 16000
    x = decode(src, sr, t0, None if t1 is None else t1 - (t0 or 0))
    T0 = t0 or 0.0
    if t0 is not None:
        frames = [q for q in frames if t0 <= q['t'] <= (t1 or 1e9)]
    import matplotlib; matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    dur = len(x) / sr
    fig, ax = plt.subplots(4, 1, figsize=(max(12, min(40, dur / 6)), 11), sharex=True,
                           gridspec_kw=dict(height_ratios=[2.2, 1.6, 1, 1]))
    nper = int(0.25 * sr); hop = max(int(0.05 * sr), int(dur * sr / 3000))
    t, f, S = stft_db(x, sr, nper, hop, 600)
    ax[0].pcolormesh(t + T0, f, S, shading='auto', cmap='magma', vmin=S.max() - 65, vmax=S.max())
    ft = np.array([q['t'] for q in frames]); f0 = np.array([q['f0'] for q in frames])
    cf = np.array([q['conf'] for q in frames])
    ok = cf > 1.2
    ax[0].plot(ft[ok], f0[ok], '.', color='cyan', ms=2)
    ax[0].plot(ft[ok], 2 * f0[ok], '.', color='lime', ms=1)
    ax[0].set_ylim(0, 600); ax[0].set_ylabel('Hz')
    ax[0].set_title(f"{src.split('/')[-1]}  cyan = scanned firing f0 (conf>1.2), lime = 2 f0", loc='left')
    nper2 = int(0.04 * sr); hop2 = max(int(0.02 * sr), int(dur * sr / 4000))
    t2, f2, S2 = stft_db(x, sr, nper2, hop2, 8000)
    keep = f2 >= 40
    ax[1].pcolormesh(t2 + T0, f2[keep], S2[keep], shading='auto', cmap='magma', vmin=S2.max() - 70, vmax=S2.max())
    ax[1].set_yscale('log'); ax[1].set_ylim(40, 8000); ax[1].set_ylabel('Hz (log)')
    lv = np.array([q['lvl'] for q in frames]); rpm = np.array([q['rpm'] for q in frames])
    ax[2].plot(ft, lv, color='k', lw=0.8); ax[2].set_ylabel('level dBFS')
    a2 = ax[2].twinx(); a2.plot(ft[ok], rpm[ok], '.', color='tab:blue', ms=2); a2.set_ylabel('rpm (120 f0)', color='tab:blue')
    a2.set_ylim(0, 9000)
    g = lambda k: np.array([np.nan if q[k] is None else q[k] for q in frames])
    ax[3].plot(ft, g('speechPitchy'), color='tab:red', lw=0.8, label='speech pitchy')
    ax[3].plot(ft, g('syllabicMod'), color='tab:orange', lw=0.8, label='syllabic mod')
    ax[3].plot(ft, np.clip((g('offCombTonal_dB') + 20) / 40, 0, 1), color='tab:green', lw=0.8, label='off-comb tonal (-20..+20 dB)')
    ax[3].plot(ft, np.clip((g('windLF_dB') + 30) / 40, 0, 1), color='tab:purple', lw=0.8, label='LF wind (-30..+10 dB)')
    ax[3].set_ylim(0, 1.05); ax[3].legend(fontsize=7, ncol=4, loc='upper left'); ax[3].set_xlabel('s')
    for axx in ax:
        axx.grid(alpha=0.25)
    ax[3].set_xticks(np.arange(int(T0), int(T0 + dur) + 1, 5 if dur < 200 else 10), minor=True)
    fig.tight_layout(); fig.savefig(out, dpi=70); plt.close(fig)


if __name__ == '__main__':
    main()
