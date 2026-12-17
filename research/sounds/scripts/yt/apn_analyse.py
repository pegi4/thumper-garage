#!/usr/bin/env python3
"""YouTube reference-audio analysis for small two-stroke singles (Tomos APN 4/6/7 family), numpy only.

Audio files are UNTRUSTED data: they are only decoded by ffmpeg to raw float32 on stdout; nothing in them is
executed. Run in isolated mode from outside research/sounds/yt-raw/:

  python3 -I apn_analyse.py scan <audio> <out.json> [--strokes 2] [--fmin 20] [--fmax 230]
      frame track (hop 0.1 s): level, firing f0 (Viterbi-smoothed harmonic comb on the whitened spectrum plus the
      whitened spectrum of the 150 Hz-3 kHz Hilbert envelope), rpm, comb confidence q, sub-harmonic ratio, centroid,
      and quality indicators (speech-like spectral-shape flux, persistent off-harmonic tones = music proxy,
      low-frequency non-harmonic energy = wind proxy, clipping). Prints a compact 0.5 s table.
  python3 -I apn_analyse.py seg <audio> <out.json> t0:t1[:label] ... [--strokes 2]
      per-segment metrics (see analyse_segment()).

rpm = 60*f0 for a 2-stroke single (one firing per revolution); 120*f0 for a 4-stroke single (--strokes 4).
All levels are dB re full scale of a lossy (Opus/AAC) YouTube stream with unknown mic, gain and AGC: only
differences INSIDE one file are meaningful, and band ratios only roughly (phone mics roll off below ~80-150 Hz).
"""
import sys, json, math, subprocess
import numpy as np

SR = 24000
TONE_THR = 1.5  # whitened log-magnitude (nepers) above the 30 Hz running mean, ~13 dB

# ------------------------------------------------------------------ io / dsp helpers
def decode(path, sr=SR, t0=None, t1=None):
    cmd = ['ffmpeg', '-v', 'error']
    if t0 is not None:
        cmd += ['-ss', str(t0), '-t', str(t1 - t0)]
    cmd += ['-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-']
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)

def fftfilt(x, sr, lo=None, hi=None, tw=0.15):
    """Zero-phase FFT band filter with raised-cosine transition (relative width tw)."""
    n = len(x); N = 1 << int(math.ceil(math.log2(max(n, 2))))
    X = np.fft.rfft(x, N); f = np.fft.rfftfreq(N, 1 / sr); g = np.ones_like(f)
    if lo:
        a, b = lo * (1 - tw), lo * (1 + tw)
        g *= np.clip((f - a) / (b - a), 0, 1) ** 1
        g = np.where(f < a, 0, g)
    if hi:
        a, b = hi * (1 - tw), hi * (1 + tw)
        g *= np.clip((b - f) / (b - a), 0, 1)
    return np.fft.irfft(X * g, N)[:n]

def envelope(x):
    n = len(x); N = 1 << int(math.ceil(math.log2(max(n, 2))))
    X = np.fft.fft(x, N); h = np.zeros(N); h[0] = 1; h[1:N // 2] = 2; h[N // 2] = 1
    return np.abs(np.fft.ifft(X * h)[:n])

def movavg(x, n):
    n = max(1, int(n))
    if n == 1: return x
    c = np.cumsum(np.concatenate([[0.0], x]))
    y = (c[n:] - c[:-n]) / n
    pad = n // 2
    return np.concatenate([np.full(pad, y[0]), y, np.full(len(x) - len(y) - pad, y[-1])])

def whiten(mag, df, width_hz=40.0):
    n = max(3, int(width_hz / df) | 1)
    lm = np.log(mag + 1e-12)
    env = np.convolve(lm, np.ones(n) / n, mode='same')
    return np.clip(lm - env, -3, 6)

def comb_matrix(cands, df, nb, fcap, kmax=30):
    """Dense (ncand x nbins) weights: mean(whitened at k f) - mean(whitened at (k-1/2) f), k-normalised."""
    A = np.zeros((len(cands), nb))
    for i, f in enumerate(cands):
        K = int(min(kmax, fcap / f))
        if K < 3: continue
        nrm = 1.0 / math.sqrt(10.0 * K)
        for sign, ks in ((1.0, np.arange(1, K + 1)), (-1.0, np.arange(1, K + 1) - 0.5)):
            pos = ks * f / df; j = np.floor(pos).astype(int); a = pos - j
            ok = j + 1 < nb
            np.add.at(A[i], j[ok], sign * (1 - a[ok]) * nrm)
            np.add.at(A[i], j[ok] + 1, sign * a[ok] * nrm)
    return A

def viterbi(SC, step, hop_s, lam=3.0, jump=1.5, maxrate=4.0):
    F, C = SC.shape
    W = max(1, int(maxrate * hop_s / step))
    acc = SC[0].copy(); back = np.zeros((F, C), dtype=np.int32)
    idx = np.arange(C)
    for t in range(1, F):
        best = np.full(C, -np.inf); arg = np.zeros(C, dtype=np.int32)
        for o in range(-W, W + 1):
            src = np.roll(acc, o) - lam * abs(o) * step
            if o > 0: src[:o] = -np.inf
            elif o < 0: src[o:] = -np.inf
            bt = src > best
            best[bt] = src[bt]; arg[bt] = (idx - o)[bt]
        g = int(np.argmax(acc)); gj = acc[g] - jump
        jm = gj > best; best[jm] = gj; arg[jm] = g
        acc = best + SC[t]; back[t] = arg
    path = np.zeros(F, dtype=int); path[-1] = int(np.argmax(acc))
    for t in range(F - 1, 0, -1): path[t - 1] = back[t, path[t]]
    return path

THIRD_OCT = [(lo, lo * 2 ** (1 / 3)) for lo in 250 * 2 ** (np.arange(0, 12) / 3)]  # 250 Hz .. ~4 kHz

# ------------------------------------------------------------------ scan
def scan(path, out, fmin=20.0, fmax=230.0, strokes=2, win_s=0.4, hop_s=0.1):
    x = decode(path); x = x - x.mean()
    dur = len(x) / SR
    clipFrac = float(np.mean(np.abs(x) >= 0.98)) if len(x) else 0.0
    peakAbs = float(np.max(np.abs(x))) if len(x) else 0.0
    step = 0.004
    cands = np.exp(np.arange(math.log(fmin), math.log(fmax), step))
    N = int(win_s * SR); H = int(hop_s * SR)
    nfft = 1 << int(math.ceil(math.log2(N * 4))); w = np.hanning(N); df = SR / nfft
    fcap = 2400.0; nb = int(fcap / df) + 2
    A = comb_matrix(cands, df, nb, fcap)
    esr = 2000
    env = envelope(fftfilt(x, SR, 150, 3000))
    env = env[::SR // esr][:int(len(x) * esr / SR)]
    Ne = int(win_s * esr); nffte = 1 << int(math.ceil(math.log2(Ne * 4))); we = np.hanning(Ne); dfe = esr / nffte
    fcape = 0.45 * esr; nbe = int(fcape / dfe) + 2
    Ae = comb_matrix(cands, dfe, nbe, fcape)
    fr = np.fft.rfftfreq(nfft, 1 / SR)
    bandm = (fr >= 50) & (fr <= 10000)
    toi = [((fr >= lo) & (fr < hi)) for lo, hi in THIRD_OCT]
    rows, SC, specs = [], [], []
    for s in range(0, max(1, len(x) - N), H):
        seg = x[s:s + N]
        if len(seg) < N: break
        rms = math.sqrt(float(np.mean(seg ** 2))) + 1e-12
        m = np.abs(np.fft.rfft(seg * w, nfft))
        se = int(s * esr / SR); fe = env[se:se + Ne]
        if len(fe) < Ne: fe = np.pad(fe, (0, Ne - len(fe)))
        em = np.abs(np.fft.rfft((fe - fe.mean()) * we, nffte))[:nbe]
        SC.append(A @ whiten(m[:nb], df) + Ae @ whiten(em, dfe))
        p = m ** 2
        cen = float((fr[bandm] * p[bandm]).sum() / (p[bandm].sum() + 1e-30))
        shape = np.array([10 * math.log10(p[t].sum() + 1e-20) for t in toi])
        specs.append(m)
        rows.append(dict(t=round((s + N / 2) / SR, 2), lvl=round(20 * math.log10(rms), 1), cen=round(cen), shape=shape))
    SC = np.array(SC)
    pth = viterbi(SC, step, hop_s)
    f0 = cands[pth]; q = SC[np.arange(len(pth)), pth]
    # per-frame derived indicators
    for i, r in enumerate(rows):
        m = specs[i]; f = f0[i]; lm = 20 * np.log10(m + 1e-9)
        k6 = np.arange(1, 7)
        r['f0'] = round(float(f), 1); r['q'] = round(float(q[i]), 2)
        j2 = int(np.argmin(np.abs(cands - 2 * f))); jh = int(np.argmin(np.abs(cands - f / 2)))
        r['q2x'] = round(float(SC[i, j2]), 2) if 2 * f <= cands[-1] else None
        r['qhalf'] = round(float(SC[i, jh]), 2) if f / 2 >= cands[0] else None
        r['rpm'] = int(round(f * (60 if strokes == 2 else 120)))
        r['shr'] = round(float(lm[np.searchsorted(fr, (k6 - 0.5) * f)].mean() - lm[np.searchsorted(fr, k6 * f)].mean()), 1)
        # low-frequency non-harmonic energy (wind proxy): 20-200 Hz off-line / on-line
        lf = (fr >= 20) & (fr <= 200); ph = (fr / f) % 1.0; onl = np.minimum(ph, 1 - ph) * f <= max(3.0, 0.12 * f)
        p = m ** 2
        r['lfNhr'] = round(10 * math.log10((p[lf & ~onl].sum() + 1e-20) / (p[lf & onl].sum() + 1e-20)), 1)
        # persistent-tone candidates: whitened peaks 150-4000 Hz that are NOT near k*f0 or (k-1/2)*f0
        wm = whiten(m[:int(4000 / df)], df, 30.0); ff = fr[:len(wm)]
        pk = np.where((wm[1:-1] > TONE_THR) & (wm[1:-1] >= wm[:-2]) & (wm[1:-1] >= wm[2:]))[0] + 1
        pk = pk[ff[pk] >= 150]
        hh = ff[pk] / (f / 2); dist = np.abs(hh - np.round(hh)) * (f / 2)
        off = pk[dist > np.maximum(4.0, 0.01 * ff[pk])]
        r['tones'] = [int(round(v / 2.0)) * 2 for v in ff[off]]
    # shape flux (speech proxy): frame-to-frame change of level-normalised 1/3-octave shape (250 Hz-4 kHz)
    sh = np.array([r['shape'] - r['shape'].mean() for r in rows])
    flux = np.r_[0, np.sqrt(np.mean(np.diff(sh, axis=0) ** 2, axis=1))]
    for i, r in enumerate(rows):
        r['flux'] = round(float(flux[i]), 2); del r['shape']
    # music proxy per 2 s window: tones (2 Hz bins) present in >= 60 % of frames while not explained by f0
    T = len(rows); wnd = int(2.0 / hop_s)
    for i, r in enumerate(rows):
        a, b = max(0, i - wnd // 2), min(T, i + wnd // 2)
        cnt = {}
        for rr in rows[a:b]:
            for v in set(rr['tones']): cnt[v] = cnt.get(v, 0) + 1
        r['music'] = sum(1 for v, c in cnt.items() if c >= 0.6 * (b - a))
    for r in rows: del r['tones']
    lv = np.array([r['lvl'] for r in rows])
    # AGC proxy: adjacent-frame level jumps > 4 dB while f0 moves < 3 %
    jumps = [rows[i]['t'] for i in range(1, T) if abs(lv[i] - lv[i - 1]) > 4 and abs(f0[i] / f0[i - 1] - 1) < 0.03]
    summary = dict(file=path.split('/')[-1], durationS=round(dur, 1), strokes=strokes, clipFracPct=round(100 * clipFrac, 3),
                   peakAbs=round(peakAbs, 3), levelJumpsSteadyF0=len(jumps), levelJumpTimes=jumps[:40],
                   fminfmax=[fmin, fmax])
    json.dump(dict(summary=summary, track=rows), open(out, 'w'))
    print(json.dumps(summary))
    print(' t     lvl   f0     rpm    q    q2x  qhalf shr   cen   flux lfNhr mus')
    for r in rows[::5]:
        print(f"{r['t']:6.1f} {r['lvl']:6.1f} {r['f0']:6.1f} {r['rpm']:6d} {r['q']:5.2f} {(r['q2x'] if r['q2x'] is not None else 0):5.2f} {(r['qhalf'] if r['qhalf'] is not None else 0):5.2f} {r['shr']:5.1f} {r['cen']:5d} {r['flux']:5.2f} {r['lfNhr']:5.1f} {r['music']:3d}")

# ------------------------------------------------------------------ segment metrics
BANDS = [(60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]

def f0_track_segment(x, f_guess_lo, f_guess_hi, hop_s=0.05, win_s=0.3):
    """Short-hop f0 track restricted to [lo, hi] (from the scan) for cycle prediction."""
    step = 0.003
    cands = np.exp(np.arange(math.log(f_guess_lo), math.log(f_guess_hi), step))
    N = int(win_s * SR); H = int(hop_s * SR); nfft = 1 << int(math.ceil(math.log2(N * 4))); df = SR / nfft
    nb = int(2400 / df) + 2; A = comb_matrix(cands, df, nb, 2400.0); w = np.hanning(N)
    SC, tt = [], []
    for s in range(0, max(1, len(x) - N), H):
        seg = x[s:s + N]
        if len(seg) < N: break
        SC.append(A @ whiten(np.abs(np.fft.rfft(seg * w, nfft))[:nb], df)); tt.append((s + N / 2) / SR)
    if not SC: return np.array([0.0]), np.array([np.sqrt(f_guess_lo * f_guess_hi)])
    pth = viterbi(np.array(SC), step, hop_s, maxrate=6.0)
    return np.array(tt), cands[pth]

def _ncc_scan(y, T, start, S):
    """Normalised cross-correlation of template T against y[start-S : start+S+len(T)]; returns (best offset, ncc)."""
    L = len(T); a = max(0, start - S); b = min(len(y), start + S + L)
    reg = y[a:b]
    if len(reg) < L + 1: return 0, 0.0
    c = np.correlate(reg, T, 'valid')
    e = np.cumsum(np.r_[0.0, reg ** 2]); en = np.sqrt(np.maximum(e[L:] - e[:-L], 1e-20))
    r = c / (en * (np.linalg.norm(T) + 1e-20))
    j = int(np.argmax(r)); return a + j - start, float(r[j])

def cycle_metrics(seg, tt, ftr, fmed):
    """Firing-by-firing metrics. Initial marks = integer crossings of the phase integrated from the f0 track
    (offset chosen to sit on the HF-envelope maxima); each mark is then refined by normalised cross-correlation
    with the mean cycle (template, 3 iterations, search +-25 % of a period). Cycles whose NCC < 0.5 are treated
    as unreliable for timing. Period jitter = std of (period / track period) after removing a 9-cycle moving
    average (so rpm changes are not counted)."""
    out = {}
    n = len(seg)
    fs = np.interp(np.arange(n) / SR, tt, ftr)
    ph = np.cumsum(fs) / SR
    hp = fftfilt(seg, SR, 150, 4000); env = envelope(hp)
    y = fftfilt(seg, SR, max(20.0, 0.5 * float(np.min(ftr))), 3000)
    best = None
    for off in np.linspace(0, 1, 24, endpoint=False):
        idx = np.searchsorted(ph, np.arange(math.ceil(ph[0] - off), math.floor(ph[-1] - off)) + off)
        idx = idx[(idx > 0) & (idx < n)]
        if len(idx) < 8: return out
        v = float(np.mean(movavg(env, SR / fmed / 8)[idx]))
        if best is None or v > best[0]: best = (v, idx)
    grid = best[1]
    Pg = np.r_[np.diff(grid), np.diff(grid)[-1]].astype(float)
    L = int(0.8 * SR / float(np.percentile(ftr, 90))); pre = L // 4
    marks = grid.copy(); ncc = np.zeros(len(grid))
    for it in range(3):
        use = [i for i, m in enumerate(marks) if m - pre >= 0 and m - pre + L <= n and (it == 0 or ncc[i] > 0.5)]
        if len(use) < 8:
            use = [i for i, m in enumerate(marks) if m - pre >= 0 and m - pre + L <= n]
        if len(use) < 8: return out
        W = np.array([y[marks[i] - pre:marks[i] - pre + L] for i in use])
        T = (W / (np.linalg.norm(W, axis=1, keepdims=True) + 1e-20)).mean(axis=0)
        # sequential re-tracking: predict each firing from the previous refined mark and the median of the last
        # reliable periods (falls back to the f0 track), search +-25 % of a period, keep the NCC maximum
        nm, nc = [], []
        start = int(grid[0])
        while start - pre - int(0.3 * SR / fmed) < 0: start += int(SR / fmed)
        o, r = _ncc_scan(y, T, start - pre, int(0.5 * SR / fmed)); m = start + o
        hist = []
        while True:
            nm.append(m); nc.append(r)
            Ptr = SR / float(np.interp(m / SR, tt, ftr))
            P = float(np.median(hist[-5:])) if len(hist) >= 3 else Ptr
            if abs(P / Ptr - 1) > 0.2: P = Ptr
            g = int(m + P); S = int(0.25 * P)
            if g - pre - S < 0 or g - pre + L + S > n: break
            o, r = _ncc_scan(y, T, g - pre, S); m2 = g + o
            if r > 0.5: hist.append(m2 - m)
            m = m2
        marks = np.array(nm); ncc = np.array(nc)
    ok = ncc > 0.5
    out['nCycles'] = int(len(marks)); out['cycleNccP50'] = round(float(np.median(ncc)), 2)
    out['reliableCycleFracPct'] = round(100 * float(ok.mean()), 1)
    d = np.diff(marks).astype(float); pr = SR / np.interp(marks[:-1] / SR, tt, ftr)
    pair = ok[1:] & ok[:-1]
    rel = d / movavg(d, 9)  # period relative to its own 9-cycle moving average (rpm changes removed)
    if pair.sum() >= 8:
        dt = rel - 1.0
        v = dt[pair]
        out['periodJitterPct'] = round(100 * 1.4826 * float(np.median(np.abs(v - np.median(v)))), 2)  # robust (MAD) std
        out['periodJitterStdPct'] = round(100 * float(np.std(v)), 2)
        dd = np.abs(np.diff(d)); pp = pair[1:] & pair[:-1]
        out['periodJitterLocalPct'] = round(100 * float(np.mean(dd[pp]) / np.mean(d[pair])), 2) if pp.sum() >= 4 else None
    # per-firing energy between consecutive refined marks (all cycles: weak or missing firings matter here)
    eh = np.array([float(np.mean(hp[a:b] ** 2)) for a, b in zip(marks[:-1], marks[1:])]) + 1e-20
    eb = np.array([float(np.mean(y[a:b] ** 2)) for a, b in zip(marks[:-1], marks[1:])]) + 1e-20
    rh = eh / movavg(eh, 9); rb = eb / movavg(eb, 9)
    out['firingEnergyJitterPct_hf'] = round(100 * float(np.std(rh)), 1)
    out['firingEnergyJitterPct_lowband'] = round(100 * float(np.std(rb)), 1)
    ra = np.sqrt(eb) / movavg(np.sqrt(eb), 9)
    out['firingRmsJitterPct_lowband'] = round(100 * 1.4826 * float(np.median(np.abs(ra - np.median(ra)))), 1)  # robust
    edm = rb - rb.mean()
    out['firingEnergyLag1Corr'] = round(float(np.sum(edm[1:] * edm[:-1]) / (np.sum(edm ** 2) + 1e-30)), 2)
    out['weakFiringFracPct'] = round(100 * float(np.mean(rb < 0.35)), 1)
    # alternation index: mean |E_i - (E_{i-1}+E_{i+1})/2| / mean E  (period-2 "4-stroking" pattern -> large)
    if len(rb) > 4:
        out['alternationIndex'] = round(float(np.mean(np.abs(rb[1:-1] - 0.5 * (rb[:-2] + rb[2:])))), 3)
    # mean HF envelope shape over reliable cycles, 64 phase bins starting 25 % of a period before the mark
    Mb = 64; rows = []
    for i in range(len(marks) - 1):
        if not ok[i]: continue
        Pi = marks[i + 1] - marks[i]; a = marks[i] - 0.25 * Pi
        if a < 0 or a + Pi >= n - 1: continue
        tq = np.linspace(a, a + Pi, Mb, endpoint=False)
        rows.append(np.interp(tq, np.arange(n), env))
    if len(rows) >= 6:
        rows = np.array(rows); rows /= (rows.mean(axis=1, keepdims=True) + 1e-20)
        ms = rows.mean(axis=0); base = float(np.percentile(ms, 10)); pk = int(np.argmax(ms)); top = float(ms[pk])
        nm = (ms - base) / (top - base + 1e-12)
        rise = pk - next((j for j in range(pk, -1, -1) if nm[j] < 0.1), 0)
        fall = next((j for j in range(pk, Mb) if nm[j] < 1 / math.e), Mb) - pk
        out['envShape'] = dict(riseFracCycle=round(rise / Mb, 3), decayFracCycle_1e=round(fall / Mb, 3),
                               riseMs=round(1000 * rise / Mb / fmed, 2), decayMs_1e=round(1000 * fall / Mb / fmed, 2),
                               dutyAbove50Pct=round(100 * float(np.mean(nm > 0.5)), 1),
                               peakToFloorDb=round(20 * math.log10(top / max(base, 1e-9)), 1),
                               envCycleStdPct=round(100 * float(np.mean(rows.std(axis=0)) / np.mean(rows)), 1),
                               mean64=[round(float(v), 3) for v in ms / ms.max()])
    cr = [20 * math.log10(np.max(np.abs(seg[a:b])) / (math.sqrt(np.mean(seg[a:b] ** 2)) + 1e-12))
          for a, b in zip(marks[:-1], marks[1:]) if b > a]
    out['cycleCrestDb_p50'] = round(float(np.median(cr)), 1)
    return out

def analyse_segment(x, t0, t1, label, flo, fhi, strokes):
    seg = x[int(t0 * SR):int(t1 * SR)].copy(); seg -= seg.mean()
    out = dict(label=label, t0=t0, t1=t1)
    tt, ftr = f0_track_segment(seg, flo, fhi)
    fmed = float(np.median(ftr)); mult = 60 if strokes == 2 else 120
    out['f0Hz_p10_p50_p90'] = [round(float(np.percentile(ftr, p)), 1) for p in (10, 50, 90)]
    out['rpm_p10_p50_p90'] = [int(round(mult * float(np.percentile(ftr, p)))) for p in (10, 50, 90)]
    out['f0Trend'] = round(float(ftr[-1] / ftr[0]), 2) if len(ftr) > 2 else 1.0
    out['levelDbfs'] = round(20 * math.log10(math.sqrt(float(np.mean(seg ** 2))) + 1e-12), 1)
    out['clipFracPct'] = round(100 * float(np.mean(np.abs(seg) >= 0.98)), 3)
    out['crestFactorDb'] = round(20 * math.log10(float(np.max(np.abs(seg))) / (math.sqrt(float(np.mean(seg ** 2))) + 1e-12)), 1)
    # long-window spectrum (Welch 8192)
    Nw = 8192; h = np.hanning(Nw); P = np.zeros(Nw // 2 + 1); c = 0
    for s in range(0, len(seg) - Nw, Nw // 2):
        P += np.abs(np.fft.rfft(seg[s:s + Nw] * h)) ** 2; c += 1
    P /= max(c, 1); fr = np.fft.rfftfreq(Nw, 1 / SR)
    def bp(a, b): return float(P[(fr >= a) & (fr < b)].sum()) + 1e-30
    fire = bp(0.5 * fmed, 3.5 * fmed)
    out['firingBandHz'] = [round(0.5 * fmed), round(3.5 * fmed)]
    out['bands_dB_re_firing'] = {f'{a}-{b}': round(10 * math.log10(bp(a, b) / fire), 1) for a, b in BANDS}
    m = (fr >= 50) & (fr <= 10000)
    out['centroidHz'] = int(round(float((fr[m] * P[m]).sum() / P[m].sum())))
    out['centroidOverF0'] = round(out['centroidHz'] / fmed, 1)
    out['hfShareAbove2k_dB'] = round(10 * math.log10(bp(2000, 11000) / bp(50, 11000)), 1)
    # harmonic levels and SHR from a steady sub-window if the f0 is steady, else from the whole segment de-chirped
    steady = (np.percentile(ftr, 90) / max(np.percentile(ftr, 10), 1e-6)) < 1.06
    if steady:
        n2 = 1 << int(math.ceil(math.log2(len(seg) * 2))); M = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n2)); d2 = SR / n2
        def lvl_at(f, tol): a, b = int((f - tol) / d2), int((f + tol) / d2) + 1; return float(M[max(a, 0):b].max()) if b < len(M) else 1e-12
        hs = np.array([lvl_at(k * fmed, 0.2 * fmed) for k in range(1, 13)])
        sub = np.array([lvl_at((k - 0.5) * fmed, 0.1 * fmed) for k in range(1, 7)])
        out['harmonics_dB_re_max'] = [round(float(v), 1) for v in 20 * np.log10(hs / hs.max())]
        out['shr_dB'] = round(float(20 * np.log10(sub.mean() / hs[:6].mean())), 1)
        out['strongestHarmonic'] = int(np.argmax(hs)) + 1
    # ---- cycle segmentation: phase grid from the f0 track, then template matching (normalised cross-correlation)
    out.update(cycle_metrics(seg, tt, ftr, fmed))
    # quality indicators over the segment
    nf = int(0.04 * SR); fl = []; prev = None
    for s in range(0, len(seg) - nf, nf):
        sp = np.abs(np.fft.rfft(seg[s:s + nf] * np.hanning(nf))) ** 2; f2 = np.fft.rfftfreq(nf, 1 / SR)
        sh = np.array([10 * math.log10(sp[(f2 >= lo) & (f2 < hi)].sum() + 1e-20) for lo, hi in THIRD_OCT]); sh -= sh.mean()
        if prev is not None: fl.append(math.sqrt(float(np.mean((sh - prev) ** 2))))
        prev = sh
    out['shapeFlux40ms_p50'] = round(float(np.median(fl)), 2) if fl else None
    lf = (fr >= 20) & (fr <= 200); ph = (fr / fmed) % 1.0; onl = np.minimum(ph, 1 - ph) * fmed <= max(3.0, 0.12 * fmed)
    out['lfNhr_dB'] = round(10 * math.log10((P[lf & ~onl].sum() + 1e-20) / (P[lf & onl].sum() + 1e-20)), 1) if steady else None
    out['steadyF0'] = bool(steady)
    return out

FMIN, FMAX = 20.0, 230.0

def seg_mode(path, out, specs, strokes, scanfile=None):
    x = decode(path); x -= x.mean()
    track = None
    if scanfile:
        track = json.load(open(scanfile))['track']
    res = []
    for sp in specs:
        parts = sp.split(':'); t0, t1 = float(parts[0]), float(parts[1]); label = parts[2] if len(parts) > 2 else ''
        if track:
            fs = [r['f0'] for r in track if t0 <= r['t'] <= t1] or [60.0]
            flo, fhi = max(15.0, 0.75 * min(fs)), min(300.0, 1.3 * max(fs))
        else:
            flo, fhi = FMIN, FMAX
        r = analyse_segment(x, t0, t1, label, flo, fhi, strokes)
        res.append(r)
        brief = {k: r.get(k) for k in ('label', 't0', 't1', 'rpm_p10_p50_p90', 'centroidHz', 'shr_dB', 'periodJitterPct',
                                       'firingEnergyJitterPct_lowband', 'firingEnergyLag1Corr', 'weakFiringFracPct', 'cycleNccP50', 'reliableCycleFracPct', 'alternationIndex', 'periodJitterLocalPct', 'periodJitterStdPct', 'firingRmsJitterPct_lowband', 'crestFactorDb',
                                       'shapeFlux40ms_p50', 'lfNhr_dB', 'clipFracPct')}
        brief['bands'] = list(r['bands_dB_re_firing'].values())
        brief['env'] = {k: v for k, v in r.get('envShape', {}).items() if k != 'mean64'}
        print(json.dumps(brief))
    json.dump(dict(file=path.split('/')[-1], strokes=strokes, segments=res), open(out, 'w'))

if __name__ == '__main__':
    a = sys.argv[1:]
    def opt(name, default):
        if name in a:
            i = a.index(name); v = a[i + 1]; del a[i:i + 2]; return v
        return default
    strokes = int(opt('--strokes', 2)); fmin = float(opt('--fmin', 20)); fmax = float(opt('--fmax', 230)); scanf = opt('--scan', None)
    if a[0] == 'scan':
        scan(a[1], a[2], fmin, fmax, strokes)
    elif a[0] == 'seg':
        FMIN, FMAX = fmin, fmax
        seg_mode(a[1], a[2], a[3:], strokes, scanf)
