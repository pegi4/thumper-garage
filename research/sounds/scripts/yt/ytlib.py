"""Numpy-only helpers for analysing YouTube reference audio (research/sounds/yt-raw/**).

The downloaded files are UNTRUSTED DATA: they are only ever decoded by ffmpeg into raw
float32 PCM on a pipe; nothing in them is executed or parsed by Python. Run every script
of this folder with `python3 -I` from outside the yt-raw folder.

Contents
  decode(path, sr, t0, t1, ch)  ffmpeg -> float64 (mono mix or native channels)
  fband(x, sr, lo, hi)          zero-phase FFT band-pass (cosine-tapered edges)
  analytic_env(x)               |hilbert(x)| via FFT
  f0_track(x, sr, ...)          firing-frequency track: whitened harmonic comb on the audio
                                spectrum + on the HF-envelope spectrum, Viterbi-smoothed
                                (numpy port of research/sounds/scripts/analyse_recording.py)
  frame_features(...)           per-frame quality proxies: speech syllabic modulation,
                                off-harmonic tonal peaks (music), level, band shares
  segment_metrics(...)          detailed metrics for one picked segment (see docstring)
"""
import json, math, subprocess
import numpy as np

# ------------------------------------------------------------------ decode
def probe(path):
    pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries',
                         'stream=sample_rate,channels,codec_name', '-show_entries', 'format=duration',
                         '-of', 'json', path], capture_output=True, text=True)
    d = json.loads(pr.stdout)
    st = d['streams'][0]
    return dict(sr=int(st['sample_rate']), ch=int(st['channels']), codec=st.get('codec_name'),
                dur=float(d['format']['duration']))

def decode(path, sr=24000, t0=None, t1=None, ch=1):
    cmd = ['ffmpeg', '-v', 'error']
    if t0 is not None: cmd += ['-ss', str(t0)]
    if t1 is not None: cmd += ['-t', str(t1 - (t0 or 0))]
    cmd += ['-i', path, '-vn', '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-']
    raw = subprocess.run(cmd, capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    if ch > 1: x = x[: len(x) // ch * ch].reshape(-1, ch)
    return x

# ------------------------------------------------------------------ filters
def fband(x, sr, lo=None, hi=None, taper=0.15):
    n = len(x); N = 1 << int(math.ceil(math.log2(max(n, 2))))
    X = np.fft.rfft(x, N); f = np.fft.rfftfreq(N, 1 / sr); g = np.ones_like(f)
    if lo:
        w = max(lo * taper, 1.0)
        g *= 0.5 - 0.5 * np.cos(np.pi * np.clip((f - (lo - w)) / (2 * w), 0, 1))
    if hi:
        w = max(hi * taper, 1.0)
        g *= 0.5 + 0.5 * np.cos(np.pi * np.clip((f - (hi - w)) / (2 * w), 0, 1))
    return np.fft.irfft(X * g, N)[:n]

def analytic_env(x):
    n = len(x); N = 1 << int(math.ceil(math.log2(max(n, 2))))
    X = np.fft.fft(x, N); h = np.zeros(N); h[0] = 1; h[1:N // 2] = 2; h[N // 2] = 1
    return np.abs(np.fft.ifft(X * h)[:n])

def resample_lin(x, sr, sr2):
    n = int(len(x) * sr2 / sr)
    return np.interp(np.arange(n) * sr / sr2, np.arange(len(x)), x)

def find_peaks(y, distance, prominence):
    """Local maxima separated by >= distance samples (greedy by height) with
    height above the min of the surrounding +-distance window >= prominence."""
    d = int(max(1, distance))
    cand = np.where((y[1:-1] > y[:-2]) & (y[1:-1] >= y[2:]))[0] + 1
    if len(cand) == 0: return cand
    order = cand[np.argsort(-y[cand])]; taken = np.zeros(len(y), bool); keep = []
    for i in order:
        a, b = max(0, i - d), min(len(y), i + d + 1)
        if taken[a:b].any(): continue
        if y[i] - y[a:b].min() < prominence: continue
        keep.append(i); taken[i] = True
    return np.array(sorted(keep), dtype=int)

# ------------------------------------------------------------------ f0 tracking
def whiten(mag, df, width_hz=40.0):
    n = max(3, int(width_hz / df) | 1)
    lm = np.log(mag + 1e-12)
    env = np.convolve(lm, np.ones(n) / n, mode='same')
    return np.clip(lm - env, -3, 6)

def comb_index(cands, df, nb, fcap, kmax=30):
    """For each candidate: positions of k f (on) and (k-.5) f (off), as float bin indices,
    padded with -1. Score = (mean on - mean off) * sqrt(K/10)."""
    K = np.minimum(kmax, np.floor(fcap / cands)).astype(int)
    ks = np.arange(1, kmax + 1)
    on = cands[:, None] * ks[None, :] / df; off = cands[:, None] * (ks[None, :] - 0.5) / df
    valid = (ks[None, :] <= K[:, None]) & (on < nb - 2)
    return on, off, valid, K

def comb_score(W, on, off, valid, K):
    idx = np.arange(len(W))
    von = np.interp(on, idx, W); voff = np.interp(off, idx, W)
    s = ((von - voff) * valid).sum(1)
    Kv = np.maximum(valid.sum(1), 1)
    sc = s / Kv * np.sqrt(Kv / 10.0)
    sc[K < 3] = -9
    return sc

def viterbi(SC, step, hop_s, lam=3.0, jump=1.5, maxrate=2.5):
    F, C = SC.shape
    W = max(1, int(maxrate * hop_s / step))
    acc = SC[0].copy(); back = np.zeros((F, C), dtype=np.int32)
    for t in range(1, F):
        best = np.full(C, -np.inf); arg = np.zeros(C, dtype=np.int32)
        for o in range(-W, W + 1):
            src = np.roll(acc, o) - lam * abs(o) * step
            if o > 0: src[:o] = -np.inf
            elif o < 0: src[o:] = -np.inf
            better = src > best
            best[better] = src[better]; arg[better] = (np.arange(C) - o)[better]
        g = int(np.argmax(acc)); gj = acc[g] - jump
        jm = gj > best; best[jm] = gj; arg[jm] = g
        acc = best + SC[t]; back[t] = arg
    path = np.zeros(F, dtype=int); path[-1] = int(np.argmax(acc))
    for t in range(F - 1, 0, -1): path[t - 1] = back[t, path[t]]
    return path

def f0_track(x, sr, fmin=8.0, fmax=110.0, win_s=0.7, hop_s=0.1, fcap=1600.0, esr=2000):
    cands = np.exp(np.arange(math.log(fmin), math.log(fmax), 0.002))
    N = int(win_s * sr); H = int(hop_s * sr)
    nfft = 1 << int(math.ceil(math.log2(N * 4))); w = np.hanning(N); df = sr / nfft
    nb = int(fcap / df) + 2
    on, off, valid, K = comb_index(cands, df, nb, fcap)
    env = analytic_env(fband(x, sr, 150, min(3000, 0.45 * sr)))
    env = resample_lin(fband(env, sr, None, 0.4 * esr), sr, esr)
    Ne = int(win_s * esr); nffte = 1 << int(math.ceil(math.log2(Ne * 4))); we = np.hanning(Ne); dfe = esr / nffte
    fcape = min(fcap, 0.45 * esr); nbe = int(fcape / dfe) + 2
    one, offe, valide, Ke = comb_index(cands, dfe, nbe, fcape)
    times, rms, SC = [], [], []
    for s in range(0, max(1, len(x) - N), H):
        fr = x[s:s + N]
        if len(fr) < N: break
        rms.append(np.sqrt(np.mean(fr ** 2)) + 1e-12)
        spec = np.abs(np.fft.rfft(fr * w, nfft))[:nb]
        se = int(round(s * esr / sr)); fe = env[se:se + Ne]
        if len(fe) < Ne: fe = np.pad(fe, (0, Ne - len(fe)))
        espec = np.abs(np.fft.rfft((fe - fe.mean()) * we, nffte))[:nbe]
        SC.append(comb_score(whiten(spec, df), on, off, valid, K) + comb_score(whiten(espec, dfe), one, offe, valide, Ke))
        times.append((s + N / 2) / sr)
    SC = np.array(SC); rms = np.array(rms)
    path = viterbi(SC, step=0.002, hop_s=hop_s)
    return np.array(times), cands[path], SC[np.arange(len(path)), path], 20 * np.log10(rms)

# ------------------------------------------------------------------ quality proxies
SPEECH_LO, SPEECH_HI = 300.0, 3400.0

def frame_features(x, sr, t, f0, win_s=2.0):
    """Per f0-frame quality proxies on a win_s window centred on each frame time.
    smi:        syllabic modulation index of the 300-3400 Hz envelope = power in 2.5-7 Hz /
                power in 0.5-30 Hz of the envelope modulation spectrum (speech ~0.35-0.6,
                engine at steady rpm < 0.2; rpm changes raise it a little).
    offHarm:    count of strong tonal peaks (> 14 dB above the local median, 120-3000 Hz)
                farther than 0.22 f0 from every firing harmonic (music / whine / wind tones).
    hfShare_dB: 2-8 kHz energy re total 40 Hz - 8 kHz.
    sbShare_dB: speech band energy re total."""
    esr = 100
    env = analytic_env(fband(x, sr, SPEECH_LO, SPEECH_HI))
    env = resample_lin(fband(env, sr, None, 40), sr, esr)
    out = []
    Nw = int(win_s * sr); nfft = 1 << int(math.ceil(math.log2(Nw * 2)))
    fr = np.fft.rfftfreq(nfft, 1 / sr); hann = np.hanning(Nw)
    Ne = int(win_s * esr); nffe = 1 << int(math.ceil(math.log2(Ne * 8))); fe = np.fft.rfftfreq(nffe, 1 / esr)
    m_syl = (fe >= 2.5) & (fe <= 7); m_all = (fe >= 0.5) & (fe <= 30)
    m_tot = (fr >= 40) & (fr <= min(8000, sr / 2)); m_hf = (fr >= 2000) & (fr <= min(8000, sr / 2))
    m_sb = (fr >= SPEECH_LO) & (fr <= SPEECH_HI); m_tone = (fr >= 120) & (fr <= 3000)
    df = fr[1]
    for ti, fi in zip(t, f0):
        a = int((ti - win_s / 2) * sr); a = max(0, min(a, len(x) - Nw))
        seg = x[a:a + Nw]
        if len(seg) < Nw: out.append(dict(smi=None, offHarm=None, hfShare_dB=None, sbShare_dB=None)); continue
        P = np.abs(np.fft.rfft((seg - seg.mean()) * hann, nfft)) ** 2
        tot = P[m_tot].sum() + 1e-30
        ea = int((ti - win_s / 2) * esr); ea = max(0, min(ea, len(env) - Ne)); es = env[ea:ea + Ne]
        M = np.abs(np.fft.rfft((es - es.mean()) * np.hanning(len(es)), nffe)) ** 2
        smi = M[m_syl].sum() / (M[m_all].sum() + 1e-30)
        L = 10 * np.log10(P + 1e-30)
        nmed = max(5, int(25 / df) | 1)
        med = np.convolve(L, np.ones(nmed) / nmed, mode='same')
        pk = np.where(m_tone[1:-1] & (L[1:-1] > L[:-2]) & (L[1:-1] >= L[2:]) & (L[1:-1] - med[1:-1] > 14))[0] + 1
        if fi > 0:
            ph = fr[pk] / fi; dist = np.abs(ph - np.round(ph)) * fi
            offc = int((dist > 0.22 * fi).sum())
        else: offc = len(pk)
        out.append(dict(smi=round(float(smi), 3), offHarm=offc,
                        hfShare_dB=round(10 * math.log10(P[m_hf].sum() / tot + 1e-30), 1),
                        sbShare_dB=round(10 * math.log10(P[m_sb].sum() / tot + 1e-30), 1)))
    return out

def clip_stats(xs):
    """xs: (n, ch) native-rate decode. Fraction of samples at/over 0 dBFS (|x|>=0.999) and
    within 0.1 dB of the segment peak (flat-top proxy), and the peak in dBFS."""
    a = np.abs(xs); pk = float(a.max()) + 1e-12
    return dict(peak_dBFS=round(20 * math.log10(pk), 2),
                overFS_pct=round(100 * float((a >= 0.999).mean()), 4),
                nearPeak_pct=round(100 * float((a >= pk * 0.9886).mean()), 4))

def agc_stats(x, sr):
    """Gain-pumping proxy: 50 ms RMS -> per 0.5 s block 10th percentile ('floor') and
    median; report max |jump| of the floor between adjacent blocks and std of block medians."""
    n = int(0.05 * sr); m = len(x) // n
    if m < 20: return None
    r = 20 * np.log10(np.sqrt((x[:m * n].reshape(m, n) ** 2).mean(1)) + 1e-9)
    b = 10; nb = m // b
    if nb < 3: return None
    rb = r[:nb * b].reshape(nb, b)
    floor = np.percentile(rb, 10, axis=1); med = np.median(rb, axis=1)
    return dict(floorJumpMax_dB=round(float(np.abs(np.diff(floor)).max()), 1),
                blockMedianSd_dB=round(float(med.std()), 1))

# ------------------------------------------------------------------ segment metrics
BANDS = [(60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]

def refine_f0(seg, sr, f0):
    nfft = 1 << int(math.ceil(math.log2(len(seg) * 4)))
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), nfft)); df = sr / nfft
    best, bf = -1, f0; ks = np.arange(1, 21); idx = np.arange(len(spec))
    for f in np.linspace(f0 * 0.97, f0 * 1.03, 241):
        v = np.interp(ks * f / df, idx, spec).sum()
        if v > best: best, bf = v, f
    return bf, spec, df

def detect_cycles(seg, sr, f0):
    P = sr / f0
    lp = fband(seg, sr, None, float(np.clip(3.5 * f0, 40, 400)))
    env = analytic_env(fband(seg, sr, 150, min(4000, 0.45 * sr)))
    env = fband(env, sr, None, float(np.clip(2.5 * f0, 20, 250)))
    best = None
    for name, y in (('lp+', lp), ('lp-', -lp), ('hfenv', env)):
        pk = find_peaks(y, 0.7 * P, 0.15 * np.std(y))
        if len(pk) < 5: continue
        d = np.diff(pk); valid = (d > 0.75 * P) & (d < 1.3 * P)
        if valid.sum() < 4: continue
        Pv = d[valid]; mad = 1.4826 * np.median(np.abs(Pv - np.median(Pv))) / np.median(Pv)
        sc = (Pv.sum() / len(seg)) / (mad + 0.01)
        if best is None or sc > best[0]: best = (sc, pk, d, valid, name)
    if best is None: return None
    return best[1:]

def segment_metrics(path, t0, t1, f0_guess, sr=24000, stroke=4, cyl=1):
    """Metrics of [t0, t1] of one file.
    firing f0 -> rpm: 4-stroke single rpm = 120 f0; 2-stroke single 60 f0.
    bandsRelFiring_dB: band energy (60-200 ... 4-8k) minus energy of the firing band
      [0.75 f0, 4.5 f0] (harmonics 1-4 of the firing frequency). bandsRelTotal_dB too.
    harmonics_dB: firing harmonics 1..12 re strongest (long-window spectrum).
    jitter: period sd/mean (raw and detrended), local |dP|; shimmer: per-cycle RMS sd/mean;
    energyJitterPct: sd/mean of per-cycle >150 Hz envelope energy (blow-down strength);
    crest: segment crest factor (peak/RMS), mean-cycle crest, HF-envelope duty above 50 %."""
    seg = decode(path, sr, t0, t1); seg = seg - seg.mean()
    f0, spec, df = refine_f0(seg, sr, f0_guess)
    p = spec ** 2; fr = np.arange(len(p)) * df
    def E(a, b): return p[(fr >= a) & (fr < b)].sum() + 1e-30
    fire = E(0.75 * f0, 4.5 * f0); tot = E(20, 8000)
    out = dict(t0=round(t0, 2), t1=round(t1, 2), f0Hz=round(f0, 2), rpm=int(round(120 * f0 / (2 if stroke == 2 else 1) / cyl)),
               level_dBFS=round(20 * math.log10(np.sqrt(np.mean(seg ** 2)) + 1e-12), 1),
               firingBandHz=[round(0.75 * f0, 1), round(4.5 * f0, 1)],
               bandsRelFiring_dB={f'{a}_{b}': round(10 * math.log10(E(a, b) / fire), 1) for a, b in BANDS},
               bandsRelTotal_dB={f'{a}_{b}': round(10 * math.log10(E(a, b) / tot), 1) for a, b in BANDS})
    out['below60Share_dB'] = round(10 * math.log10(E(20, 60) / tot), 1)
    hs = []
    for k in range(1, 13):
        m = (fr >= (k - 0.25) * f0) & (fr <= (k + 0.25) * f0); hs.append(spec[m].max() if m.any() else 1e-12)
    hs = np.array(hs); out['harmonics_dB'] = [round(v, 1) for v in 20 * np.log10(hs / hs.max())]
    sub = []
    for k in range(1, 9):
        m = (fr >= (k - 0.6) * f0) & (fr <= (k - 0.4) * f0); sub.append(spec[m].max() if m.any() else 1e-12)
    out['halfOrder_dB'] = round(20 * math.log10(np.mean(sub) / np.mean(hs[:8])), 1)
    cen_m = (fr >= 20) & (fr <= 8000)
    out['centroidHz'] = round(float((fr[cen_m] * p[cen_m]).sum() / p[cen_m].sum()), 0)
    out['crest'] = round(float(np.abs(seg).max() / (np.sqrt(np.mean(seg ** 2)) + 1e-12)), 2)
    cy = detect_cycles(seg, sr, f0)
    if cy is not None:
        pk, d, valid, marker = cy
        P = d[valid].astype(float)
        out['nCycles'] = int(valid.sum()); out['validCycleFrac'] = round(float(valid.mean()), 2); out['cycleMarker'] = marker
        out['jitterPct'] = round(100 * P.std() / P.mean(), 2)
        ci = np.where(valid)[0].astype(float)
        if len(P) >= 6:
            fit = np.polyval(np.polyfit(ci, P, 2), ci)
            out['jitterDetrendedPct'] = round(100 * (P - fit).std() / P.mean(), 2)
        dd = np.abs(np.diff(d))[valid[1:] & valid[:-1]]
        out['jitterLocalPct'] = round(100 * float(dd.mean()) / P.mean(), 2) if len(dd) else None
        hp = fband(seg, sr, 150, None); envh = analytic_env(hp)
        e_c, r_c, crest_c = [], [], []
        for i in np.where(valid)[0]:
            a = int(pk[i] - 0.25 * d[i]); b = a + int(d[i])
            if a < 0 or b > len(seg): continue
            e_c.append(float((envh[a:b] ** 2).sum())); w = seg[a:b]
            r_c.append(float(np.sqrt((w ** 2).mean()))); crest_c.append(float(np.abs(w).max() / (np.sqrt((w ** 2).mean()) + 1e-12)))
        if len(e_c) >= 4:
            e_c = np.array(e_c); r_c = np.array(r_c)
            out['shimmerPct'] = round(100 * r_c.std() / r_c.mean(), 1)
            out['energyJitterPct'] = round(100 * e_c.std() / e_c.mean(), 1)
            out['cycleCrestMean'] = round(float(np.mean(crest_c)), 2)
            # mean HF envelope over one cycle -> duty above half max (blow-down burst width)
            M = int(np.median(P)); rows = []
            for i in np.where(valid)[0]:
                a = pk[i] - 0.25 * d[i]
                if a < 0 or a + d[i] >= len(seg) - 1: continue
                rows.append(np.interp(np.linspace(a, a + d[i], 64, endpoint=False), np.arange(len(envh)), envh))
            me = np.mean(rows, 0); me = me / (me.max() + 1e-12)
            out['hfEnvDuty50'] = round(float((me > 0.5).mean()), 3)
            out['hfEnvPeakToMean'] = round(float(1 / (me.mean() + 1e-12)), 2)
    # quality
    xs = decode(path, probe(path)['sr'], t0, t1, ch=probe(path)['ch'])
    out['clip'] = clip_stats(xs if xs.ndim == 2 else xs[:, None])
    out['agc'] = agc_stats(seg, sr)
    return out
