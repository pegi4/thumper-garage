#!/usr/bin/env python3
"""YouTube reference-audio analysis (numpy only, data-only decode via ffmpeg).

usage: python3 -I fb_analyse.py <audio> <layout> <out.json> [--seg t0:t1:label ...] [--auto]
  layout: i4   inline-4 flat-plane 1-2-4-3 (4 evenly spaced firings / 720 deg)
                 f_fire = rpm/30, cycle fc = rpm/120
          t270 parallel twin 270/450 (2 uneven firings / 720 deg)
                 mean firing 2fc = rpm/60, cycle fc = rpm/120; fundamental of the signal = fc
          s4   4-stroke single (rpm = 120 f)    s2  2-stroke single (rpm = 60 f)

Everything is measured on a mono downmix at SR = 24 kHz (YouTube audio is lossy: opus/AAC; HF > ~16 kHz
is gone, and the encoder adds a noise floor about 60-70 dB under peak).

Outputs per file:
  frames  (hop 0.25 s): t, dBFS, rpm, rpmConf, speech, clip, music, flags
  auto segments (stationary idle / steady / rev up / rev down) with quality grade
  per segment metrics:
    rpm (median, p10, p90, slope rpm/s), confidence
    bands_dB: 60-200, 200-500, 500-1k, 1-2k, 2-4k, 4-8k Hz, energy in dB re the firing band
              (firing band = +-25 % around the mean firing frequency)
    orders: cycle harmonics k=1..16 dB re strongest (fc = rpm/120), non-firing energy ratio
            (i4: k not multiple of 4; t270: odd k vs even k), from the most stationary 2-3 s inside the segment
    jitter: firing-interval jitter % (peaks of the 150-3000 Hz envelope, rpm-normalised, detrended),
            per-firing energy jitter % (std/mean of per-firing envelope energy)
            t270 also: energy ratio of the 270-deg vs 450-deg firing (alternation, dB)
    crest_dB (broadband 60 Hz-8 kHz), envelope peak/mean of the cycle-synchronous mean envelope,
    spectral centroid Hz, flatness
    quality: speechFrac, clipPct, musicScore, windNoise (energy <60 Hz re 60-200 Hz), agcSuspect
"""
import json, math, subprocess, sys
import numpy as np

SR = 24000

def decode(path, crop=None):
    cc = ['-ss', str(crop[0]), '-to', str(crop[1])] if crop else []
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin'] + cc + ['-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    x = x[: len(x) // 2 * 2].reshape(-1, 2)
    return x

def bandpass_fft(x, lo, hi, sr=SR, chunk=SR * 30, pad=SR):
    """Zero-phase brick-ish band-pass with raised-cosine edges, chunked overlap-save."""
    out = np.zeros_like(x)
    n = len(x)
    for s in range(0, n, chunk):
        a = max(0, s - pad); b = min(n, s + chunk + pad)
        seg = x[a:b]
        N = 1 << int(math.ceil(math.log2(len(seg) + 1)))
        X = np.fft.rfft(seg, N); f = np.fft.rfftfreq(N, 1 / sr)
        g = np.ones_like(f)
        w_lo = max(lo * 0.15, 5.0); w_hi = hi * 0.1
        g[f < lo - w_lo] = 0; m = (f >= lo - w_lo) & (f < lo); g[m] = 0.5 - 0.5 * np.cos(np.pi * (f[m] - (lo - w_lo)) / w_lo)
        g[f > hi + w_hi] = 0; m = (f > hi) & (f <= hi + w_hi); g[m] = 0.5 + 0.5 * np.cos(np.pi * (f[m] - hi) / w_hi)
        y = np.fft.irfft(X * g, N)[: len(seg)]
        out[s:min(n, s + chunk)] = y[s - a: s - a + min(n, s + chunk) - s]
    return out

def envelope(x, sr=SR, chunk=SR * 30, pad=SR // 2):
    """|analytic signal| via FFT, chunked."""
    out = np.zeros_like(x); n = len(x)
    for s in range(0, n, chunk):
        a = max(0, s - pad); b = min(n, s + chunk + pad)
        seg = x[a:b]; N = len(seg)
        X = np.fft.fft(seg); h = np.zeros(N); h[0] = 1
        if N % 2 == 0: h[N // 2] = 1; h[1:N // 2] = 2
        else: h[1:(N + 1) // 2] = 2
        y = np.abs(np.fft.ifft(X * h))
        out[s:min(n, s + chunk)] = y[s - a: s - a + min(n, s + chunk) - s]
    return out

# ------------------------------------------------------------------ fundamental tracking
def make_comb(cands, df, nb, fcap, kmax, off='half'):
    """off='half': penalty at (k-0.5) f (classic sub-octave guard). off='quarter': penalty at (k-0.25) f and
    (k-0.75) f, for the inline-4 firing frequency inside a hint range narrower than an octave: there the (k-0.5) f
    positions are the k = 2 mod 4 cycle orders, which are strong on real I4s (-6...-13 dB) and must not be penalised."""
    M = np.zeros((len(cands), nb), dtype=np.float32)
    for i, f in enumerate(cands):
        K = int(min(kmax, fcap / f))
        if K < 3: continue
        nrm = 1.0 / math.sqrt(K)
        if off == 'quarter':
            sets = ((1.0, np.arange(1, K + 1)), (-0.5, np.arange(1, K + 1) - 0.25), (-0.5, np.arange(1, K + 1) - 0.75))
        else:
            sets = ((1.0, np.arange(1, K + 1)), (-1.0, np.arange(1, K + 1) - 0.5))
        for sign, ks in sets:
            pos = ks * f / df; j = np.floor(pos).astype(int); a = pos - j
            ok = j + 1 < nb
            np.add.at(M[i], j[ok], sign * (1 - a[ok]) * nrm)
            np.add.at(M[i], j[ok] + 1, sign * a[ok] * nrm)
    return M

def whiten(L, width_bins):
    k = np.ones(width_bins) / width_bins
    env = np.apply_along_axis(lambda r: np.convolve(r, k, mode='same'), 1, L)
    return np.clip(L - env, -3, 6)

def track(x, fmin, fmax, hop=0.25, win=0.6, fcap=2500.0, kmax=24, prefer_low=0.0, octave_fix=False, off='half'):
    """Viterbi path over a log-frequency grid of comb scores (audio spectrum + envelope spectrum)."""
    N = int(win * SR); H = int(hop * SR); NF = 1 << int(math.ceil(math.log2(N * 2)))
    nfr = max(1, (len(x) - N) // H + 1)
    df = SR / NF; nb_cap = int(min(fcap * 1.05, SR / 2) / df) + 2
    cands = np.exp(np.arange(math.log(fmin), math.log(fmax), 0.004))
    C = make_comb(cands, df, nb_cap, fcap, kmax, off)
    # envelope signal (150-3000 Hz), decimated to 2400 Hz
    ev = envelope(bandpass_fft(x, 150, 3000)); ESR = 2400; ev = ev[:: SR // ESR]
    NE = int(win * ESR); HE = int(hop * ESR); NFE = 1 << int(math.ceil(math.log2(NE * 4)))
    dfe = ESR / NFE; nbe = int(min(fcap, ESR / 2 - 1) / dfe) + 2
    CE = make_comb(cands, dfe, nbe, min(fcap, 1100), 12, off)
    w = np.hanning(N).astype(np.float32); we = np.hanning(NE)
    S = np.zeros((nfr, len(cands)), dtype=np.float32)
    lev = np.zeros(nfr)
    B = 256
    for s0 in range(0, nfr, B):
        idx = np.arange(s0, min(nfr, s0 + B))
        fr = np.stack([x[i * H: i * H + N] for i in idx]) * w
        lev[idx] = 10 * np.log10(np.mean(fr ** 2, axis=1) + 1e-12)
        L = np.log(np.abs(np.fft.rfft(fr, NF, axis=1))[:, :nb_cap] + 1e-9).astype(np.float32)
        Wt = whiten(L, max(3, int(40 / df) | 1))
        S[idx] = Wt @ C.T
        fe = []
        for i in idx:
            seg = ev[i * HE: i * HE + NE]
            if len(seg) < NE: seg = np.pad(seg, (0, NE - len(seg)))
            fe.append((seg - seg.mean()) * we)
        Le = np.log(np.abs(np.fft.rfft(np.array(fe), NFE, axis=1))[:, :nbe] + 1e-9).astype(np.float32)
        We = whiten(Le, max(3, int(20 / dfe) | 1))
        S[idx] += 0.7 * (We @ CE.T)
    # octave check: discourage sub-octave picks when the double has a similar score
    # (the comb with the half-offset penalty already does most of this)
    if prefer_low:
        S += prefer_low * np.log(cands / cands[0])[None, :].astype(np.float32)
    # Viterbi, transition cost ~ |dlog f| / hop
    lc = np.log(cands)
    nc = len(cands); band = 60
    cost = np.full(nc, 0.0); back = np.zeros((nfr, nc), dtype=np.int32)
    pen = 18.0  # per unit log-frequency per step
    D = np.zeros(nc)
    D[:] = S[0]
    for t in range(1, nfr):
        newD = np.full(nc, -1e18)
        for d in range(-band, band + 1):
            src = np.arange(nc) - d
            ok = (src >= 0) & (src < nc)
            val = np.full(nc, -1e18)
            val[ok] = D[src[ok]] - pen * abs(d) * 0.004
            better = val > newD
            newD[better] = val[better]; back[t][better] = src[better]
        # allow resets (gear change / clip cut): global max minus a big penalty
        j = int(np.argmax(D)); reset = D[j] - 3.0
        r = reset > newD
        newD[r] = reset; back[t][r] = j
        D = newD + S[t]
    path = np.zeros(nfr, dtype=int); path[-1] = int(np.argmax(D))
    for t in range(nfr - 1, 0, -1): path[t - 1] = back[t][path[t]]
    f = cands[path]
    sc = S[np.arange(nfr), path]
    # confidence: path score vs median score of the frame (robust z)
    med = np.median(S, axis=1); mad = np.median(np.abs(S - med[:, None]), axis=1) + 1e-6
    conf = (sc - med) / (1.4826 * mad)
    tt = (np.arange(nfr) * H + N / 2) / SR
    if octave_fix:
        f = octave_correct(x, tt, f, N, NF)
    return tt, f, conf, lev

def octave_correct(x, tt, f, N, NF):
    """Inline-4: the tracker may lock to the 720-deg cycle (f/4) or f/2 when non-firing orders are strong, or to 2f.
    Per frame test firing candidates F = m*f (m in 4,2,1,0.5); keep the LARGEST m whose comb explains the energy:
    mean power on k*F (k=1..6) over mean power on (k-0.5)*F >= 6 dB. Median-filtered over 2 s."""
    w = np.hanning(N); fr_ = np.fft.rfftfreq(NF, 1 / SR); ms = []
    for i, tc in enumerate(tt):
        a = int(tc * SR - N / 2); seg = x[a:a + N]
        if len(seg) < N: ms.append(1.0); continue
        P = np.abs(np.fft.rfft(seg * w, NF)) ** 2
        def pw(fr):
            j = int(round(fr / (fr_[1] - fr_[0]))); return P[max(0, j - 2): j + 3].max() if j + 3 < len(P) else 0.0
        pick = 1.0
        for m in (4.0, 2.0, 1.0, 0.5):
            F = m * f[i]
            if F > 520 or F < 28: continue
            K = int(min(6, 3000 / F))
            on = np.mean([pw(k * F) for k in range(1, K + 1)]); off = np.mean([pw((k - 0.5) * F) for k in range(1, K + 1)])
            if 10 * np.log10(on / (off + 1e-20) + 1e-20) >= 3.0: pick = m; break
        ms.append(pick)
    ms = np.array(ms); lm = np.log2(ms)
    k = 9; pad = np.pad(lm, (k // 2, k // 2), mode='edge')
    lm = np.array([np.median(pad[i:i + k]) for i in range(len(lm))])
    return f * 2 ** np.round(lm)

# ------------------------------------------------------------------ quality features
def frame_features(x, xs, hop=0.25, win=0.5):
    N = int(win * SR); H = int(hop * SR); nfr = max(1, (len(x) - N) // H + 1)
    NF = 1 << int(math.ceil(math.log2(N)))
    f = np.fft.rfftfreq(NF, 1 / SR)
    w = np.hanning(N)
    edges = [(20, 60), (60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (300, 3400)]
    out = []
    # speech: 3-7 Hz modulation of the 300-3400 band envelope (computed on 2 s windows)
    sb = bandpass_fft(x, 300, 3400); se = envelope(sb)[:: SR // 200]  # 200 Hz envelope
    absmax = np.max(np.abs(xs), axis=1)
    for i in range(nfr):
        fr = x[i * H: i * H + N]
        P = np.abs(np.fft.rfft(fr * w, NF)) ** 2
        bands = [10 * np.log10(P[(f >= a) & (f < b)].sum() + 1e-20) for a, b in edges]
        c = i * H + N // 2
        # 2 s envelope window
        e0 = max(0, c // (SR // 200) - 200); e = se[e0: e0 + 400]
        if len(e) > 100:
            e = np.log(e + 1e-9); e = e - np.convolve(e, np.ones(81) / 81, mode='same')
            E = np.abs(np.fft.rfft(e * np.hanning(len(e)), 1024)) ** 2; fe = np.fft.rfftfreq(1024, 1 / 200)
            sp = E[(fe >= 3) & (fe < 7)].sum() / (E[(fe >= 1) & (fe < 40)].sum() + 1e-12)
        else: sp = 0.0
        am = absmax[i * H: i * H + N]
        clip = float(np.mean(am > 0.985)) * 100
        pk = 20 * np.log10(am.max() + 1e-12)
        rms = 10 * np.log10(np.mean(fr ** 2) + 1e-12)
        Pm = P[(f > 60) & (f < 8000)]
        flat = float(np.exp(np.mean(np.log(Pm + 1e-20))) / (np.mean(Pm) + 1e-20))
        cent = float((f * P)[(f > 20) & (f < 10000)].sum() / (P[(f > 20) & (f < 10000)].sum() + 1e-20))
        out.append(dict(bands=bands, speechMod=float(sp), clipPct=clip, peak_dBFS=pk, rms_dBFS=rms, flat=flat, cent=cent))
    return out

def tonal_offcomb(x, t0, t1, ffire, fc):
    """Share of prominent narrow spectral peaks (150-4000 Hz) NOT on the cycle comb k*fc (|df| > 0.12 fc
    and > 2.5 Hz). Engines put everything on k*fc; music / whistles / tonal noise do not."""
    seg = x[int(t0 * SR): int(t1 * SR)]
    if len(seg) < SR: return None
    seg = seg[: SR * 4] if len(seg) > SR * 4 else seg
    NF = 1 << int(math.ceil(math.log2(len(seg) * 2)))
    P = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), NF)); f = np.fft.rfftfreq(NF, 1 / SR)
    L = 20 * np.log10(P + 1e-12)
    m = (f > 150) & (f < 4000); idx = np.where(m)[0]
    k = int(20 / (f[1] - f[0])) | 1
    med = np.convolve(L, np.ones(k) / k, mode='same')
    pk = [i for i in idx[1:-1] if L[i] > L[i - 1] and L[i] >= L[i + 1] and L[i] - med[i] > 14]
    if not pk: return 0.0
    on = 0.0; tot = 0.0
    for i in pk:
        r = f[i] / fc; d = abs(r - round(r)) * fc
        wgt = 10 ** ((L[i] - med[i]) / 10)
        tot += wgt
        if d < max(2.5, 0.12 * fc): on += wgt
    return float(1 - on / tot)

# ------------------------------------------------------------------ segment metrics
def orders(x, t0, t1, fc_guess, nfire, win=2.5):
    """Cycle harmonics on the most stationary 'win' seconds of [t0,t1]."""
    seg = x[int(t0 * SR): int(t1 * SR)]
    W = int(min(win, (t1 - t0)) * SR)
    if W < SR: return None
    best = (0, W); bs = 1e9; hop = SR // 4; ef = int(0.05 * SR)
    for s in range(0, max(1, len(seg) - W + 1), hop):
        w = seg[s:s + W]; e = np.sqrt(np.convolve(w ** 2, np.ones(ef) / ef, 'valid')[::ef])
        sc = e.std() / (e.mean() + 1e-12)
        if sc < bs: bs = sc; best = (s, s + W)
    w = seg[best[0]:best[1]]; w = (w - w.mean()) * np.hanning(len(w))
    NF = 1 << int(math.ceil(math.log2(SR * 20)))
    X = np.abs(np.fft.rfft(w, NF)); f = np.fft.rfftfreq(NF, 1 / SR)
    ff0 = fc_guess * nfire
    def amp(fr, tol):
        m = (f > fr - tol) & (f < fr + tol); return X[m].max() if m.any() else 0.0
    best_ff, bsc = ff0, -1e9
    for ff in np.arange(ff0 * 0.94, ff0 * 1.06, ff0 * 0.0005):
        K = int(min(8, 3000 / ff)); s = sum(math.log(amp(k * ff, 0.012 * ff * k ** 0.5) + 1e-9) for k in range(1, K + 1)) / K
        if s > bsc: bsc = s; best_ff = ff
    fc = best_ff / nfire
    K = 4 * nfire if nfire >= 4 else 16
    h = np.array([amp(k * fc, 0.03 * fc) for k in range(1, K + 1)])
    fl = np.array([np.median(X[(f > k * fc - 0.5 * fc) & (f < k * fc + 0.5 * fc)]) for k in range(1, K + 1)])
    ref = h.max()
    hdb = [round(20 * math.log10(v / ref + 1e-12), 1) for v in h]
    snr = [round(20 * math.log10(v / (q + 1e-12)), 1) for v, q in zip(h, fl)]
    ks = np.arange(1, K + 1)
    e = h ** 2
    res = dict(window=[round(t0 + best[0] / SR, 2), round(t0 + best[1] / SR, 2)], fc=round(fc, 3),
               rpm=round(fc * 120), cycleHarm_dB=hdb, snr_dB=snr)
    if nfire == 4:
        fire = ks % 4 == 0; res['nonFiring_dB'] = round(10 * math.log10(e[~fire].sum() / e[fire].sum()), 1)
        res['k2mod4_dB'] = round(10 * math.log10(e[ks % 4 == 2].sum() / e[fire].sum()), 1)
        res['oddk_dB'] = round(10 * math.log10(e[ks % 2 == 1].sum() / e[fire].sum()), 1)
    elif nfire == 2:
        res['oddEven_dB'] = round(10 * math.log10(e[ks % 2 == 1].sum() / e[ks % 2 == 0].sum()), 1)
    return res

def cycle_metrics(x, t, fc_track, t0, t1, nfire, offsets):
    """Firing-locked envelope metrics. Phase = integral of fc. For each firing slot (offsets in cycle
    fractions) find the envelope peak in a +-0.4-slot window around the expected position; interval jitter from
    those peak times, energy jitter from slot energies."""
    i0 = int(t0 * SR); i1 = int(t1 * SR)
    seg = x[i0:i1]
    if len(seg) < SR: return None
    ESR = 4000
    ev = envelope(bandpass_fft(seg, 150, 3000))
    ev = np.convolve(ev, np.ones(SR // 2000) / (SR // 2000), mode='same')[:: SR // ESR]
    te = t0 + np.arange(len(ev)) / ESR
    fct = np.interp(te, t, fc_track)
    ph = np.cumsum(fct) / ESR  # cycles
    # align phase so that slot 0 sits on the strongest mean envelope position
    nb = 64; bins = ((ph % 1) * nb).astype(int)
    mean_env = np.bincount(bins, weights=ev, minlength=nb) / np.maximum(1, np.bincount(bins, minlength=nb))
    # fold template using offsets: choose shift maximising sum over firing slots
    best_s, bv = 0, -1
    for s in range(nb):
        v = sum(mean_env[(s + int(round(o * nb))) % nb] for o in offsets)
        if v > bv: bv = v; best_s = s
    ph = ph - best_s / nb
    ncyc = int(math.floor(ph[-1])) - 1
    peaks = []; energies = []; slot_e = [[] for _ in offsets]
    slots = []
    for c in range(0, ncyc):
        for j, o in enumerate(offsets):
            slots.append((c + o, j))
    slen = 1.0 / nfire
    for centre, j in slots:
        lo = np.searchsorted(ph, centre - 0.4 * slen); hi = np.searchsorted(ph, centre + 0.4 * slen)
        if hi - lo < 4 or hi >= len(ev): continue
        k = lo + int(np.argmax(ev[lo:hi]))
        # parabolic refinement
        if lo < k < hi - 1:
            a, b, c2 = ev[k - 1], ev[k], ev[k + 1]; d = a - 2 * b + c2
            dk = 0.5 * (a - c2) / d if d < 0 else 0.0
        else: dk = 0.0
        tp = (k + dk) / ESR
        e = float(np.sum(ev[lo:hi] ** 2))
        peaks.append((centre, tp, j)); energies.append(e); slot_e[j].append(e)
    if len(peaks) < 12: return None
    pc = np.array([p[0] for p in peaks]); pt = np.array([p[1] for p in peaks])
    # timing deviation from the phase model, in cycle fractions -> % of the mean firing interval
    model_t = np.interp(pc, ph, np.arange(len(ph)) / ESR)
    dev = pt - model_t
    dev = dev - np.convolve(dev, np.ones(9) / 9, mode='same')  # remove slow drift of the phase model
    fint = 1.0 / (np.interp(model_t + t0, t, fc_track) * nfire)
    rel = dev[4:-4] / fint[4:-4]
    jit = float(np.std(rel) * 100) if len(dev) > 12 else None
    jitR = float(1.4826 * np.median(np.abs(rel - np.median(rel))) * 100) if len(dev) > 12 else None
    E = np.array(energies)
    Ed = E / np.convolve(E, np.ones(9) / 9, mode='same')
    ejit = float(np.std(Ed[4:-4]) * 100)
    # mean firing-locked envelope -> peak/mean (transient sharpness)
    mean_env = np.bincount(((ph % 1) * nb).astype(int) % nb, weights=ev, minlength=nb) / np.maximum(1, np.bincount(((ph % 1) * nb).astype(int) % nb, minlength=nb))
    res = dict(cycles=ncyc, intervalJitterPct=round(jit, 2) if jit is not None else None,
               intervalJitterRobustPct=round(jitR, 2) if jitR is not None else None,
               firingEnergyJitterPct=round(ejit, 1),
               envPeakToMean=round(float(mean_env.max() / mean_env.mean()), 2),
               envModDepth=round(float((mean_env.max() - mean_env.min()) / (mean_env.max() + mean_env.min())), 3))
    if len(offsets) == 2:
        a = np.mean(slot_e[0]); b = np.mean(slot_e[1])
        res['slotEnergy_dB_0vs1'] = round(10 * math.log10(a / b), 2)
    if len(offsets) == 4:
        m = [np.mean(s) for s in slot_e]
        res['slotEnergy_dB'] = [round(10 * math.log10(v / max(m)), 2) for v in m]
    return res

def seg_metrics(x, t, fc, conf, ff_all, t0, t1, layout, feats, hop):
    m = (t >= t0) & (t <= t1)
    nfire = {'i4': 4, 't270': 2, 's4': 1, 's2': 1}[layout]
    rmul = {'i4': 120, 't270': 120, 's4': 120, 's2': 60}[layout]
    rpm = fc[m] * rmul
    res = dict(t0=round(t0, 2), t1=round(t1, 2))
    if m.sum() < 2: return res
    res['rpm'] = dict(median=int(np.median(rpm)), p10=int(np.percentile(rpm, 10)), p90=int(np.percentile(rpm, 90)),
                      slope_rpm_s=int(np.polyfit(t[m], rpm, 1)[0]) if m.sum() > 3 else 0,
                      conf=round(float(np.median(conf[m])), 2))
    # band levels re firing band (+-25 % around the mean firing frequency) on the whole segment
    seg = x[int(t0 * SR): int(t1 * SR)]
    NF = 1 << int(math.ceil(math.log2(SR)))
    # Welch
    W = SR // 2; hopw = W // 2; acc = None; n = 0
    wn = np.hanning(W)
    for s in range(0, len(seg) - W, hopw):
        P = np.abs(np.fft.rfft(seg[s:s + W] * wn, NF)) ** 2
        acc = P if acc is None else acc + P; n += 1
    if acc is None: return res
    acc /= n; f = np.fft.rfftfreq(NF, 1 / SR)
    ffm = float(np.median(fc[m])) * nfire
    fire = acc[(f >= ffm * 0.75) & (f <= ffm * 1.25)].sum()
    bands = {}
    for a, b in [(60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]:
        bands[f'{a}-{b}'] = round(10 * math.log10(acc[(f >= a) & (f < b)].sum() / (fire + 1e-20) + 1e-20), 1)
    res['firingHz'] = round(ffm, 1)
    res['bands_dB_re_firing'] = bands
    totb = acc[(f >= 60) & (f < 8000)].sum()
    res['bands_dB_re_total'] = {k: round(10 * math.log10(acc[(f >= a) & (f < b)].sum() / (totb + 1e-20) + 1e-20), 1)
                                for k, (a, b) in zip(bands.keys(), [(60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)])}
    res['firingBand_dB_re_total'] = round(10 * math.log10(fire / (totb + 1e-20) + 1e-20), 1)
    tot = acc[(f >= 20) & (f < 10000)]
    res['centroidHz'] = int((f[(f >= 20) & (f < 10000)] * tot).sum() / tot.sum())
    bb = bandpass_fft(seg, 60, 8000)
    res['crest_dB'] = round(20 * math.log10(np.abs(bb).max() / (np.sqrt(np.mean(bb ** 2)) + 1e-12)), 1)
    res['level_dBFS'] = round(10 * math.log10(np.mean(seg ** 2) + 1e-12), 1)
    if layout == 'i4': offs = [0, 0.25, 0.5, 0.75]
    elif layout == 't270': offs = [0, 0.375]  # 270 deg / 720 deg
    else: offs = [0]
    try:
        cm = cycle_metrics(x, t, fc, t0, t1, len(offs), offs)
        if cm: res['cycle'] = cm
    except Exception as e:
        res['cycle_err'] = str(e)[:80]
    # stationary-ish: orders
    rr = rpm
    if (t1 - t0) >= 1.5 and (np.percentile(rr, 90) - np.percentile(rr, 10)) < 0.08 * np.median(rr):
        o = orders(x, t0, t1, float(np.median(fc[m])), nfire if nfire > 1 else 1)
        if o: res['orders'] = o
    # quality
    fm = [feats[i] for i in range(len(feats)) if t0 <= (i * hop + 0.25) <= t1]
    if fm:
        res['quality'] = dict(
            speechMod=round(float(np.median([q['speechMod'] for q in fm])), 3),
            clipPct=round(float(np.mean([q['clipPct'] for q in fm])), 3),
            peak_dBFS=round(float(max(q['peak_dBFS'] for q in fm)), 1),
            wind_dB=round(float(np.median([q['bands'][0] - q['bands'][1] for q in fm])), 1),
            levelRange_dB=round(float(np.percentile([q['rms_dBFS'] for q in fm], 95) - np.percentile([q['rms_dBFS'] for q in fm], 5)), 1))
        tc = tonal_offcomb(x, t0, t1, ffm, float(np.median(fc[m])))
        if tc is not None: res['quality']['tonalOffComb'] = round(tc, 2)
    return res

def auto_segments(t, rpm, conf, lev, idle_max, min_len=1.5):
    """Label frames: idle / steady / up / down / unk; merge runs."""
    n = len(t); lab = []
    dr = np.gradient(np.convolve(rpm, np.ones(5) / 5, mode='same'), t)
    for i in range(n):
        if conf[i] < 2.0 or lev[i] < -60: lab.append('unk'); continue
        if dr[i] > 400: lab.append('up')
        elif dr[i] < -400: lab.append('down')
        elif rpm[i] < idle_max: lab.append('idle')
        else: lab.append('steady')
    segs = []; s = 0
    for i in range(1, n + 1):
        if i == n or lab[i] != lab[s]:
            if lab[s] != 'unk' and t[i - 1] - t[s] >= (min_len if lab[s] in ('idle', 'steady') else 0.75):
                segs.append((float(t[s]), float(t[i - 1]), lab[s]))
            s = i
    return segs, lab

def main():
    a = sys.argv[1:]
    path, layout, outp = a[0], a[1], a[2]
    segs_manual = []; i = 3; frange = None; idle_max = 1700
    while i < len(a):
        if a[i] == '--seg':
            p = a[i + 1].split(':', 2); segs_manual.append((float(p[0]), float(p[1]), p[2] if len(p) > 2 else 'manual')); i += 2
        elif a[i] == '--frange':
            frange = tuple(map(float, a[i + 1].split(':'))); i += 2
        elif a[i] == '--idlemax':
            idle_max = float(a[i + 1]); i += 2
        else: i += 1
    xs = decode(path); x = xs.mean(axis=1)
    dur = len(x) / SR
    # track the CYCLE fundamental fc for twins/singles; for the I4 track the firing frequency (4 fc)
    if layout == 'i4':
        lo, hi = frange or (30.0, 480.0)
        t, ff, conf, lev = track(x, lo, hi, kmax=16, octave_fix=True)
        fc = ff / 4
    elif layout == 't270':
        lo, hi = frange or (7.0, 85.0)
        t, ff, conf, lev = track(x, lo, hi, kmax=40)
        fc = ff
    else:
        lo, hi = frange or (6.0, 140.0)
        t, ff, conf, lev = track(x, lo, hi, kmax=30)
        fc = ff
    rmul = 60 if layout == 's2' else 120
    rpm = fc * rmul
    hop = 0.25
    feats = frame_features(x, xs, hop=hop)
    # stereo correlation (mono-ish phone mic vs real stereo)
    c = np.corrcoef(xs[:, 0], xs[:, 1])[0, 1] if xs[:, 0].std() > 0 and xs[:, 1].std() > 0 else 1.0
    auto, lab = auto_segments(t, rpm, conf, lev, idle_max)
    out = dict(file=path.split('/')[-1], layout=layout, durationS=round(dur, 2), stereoCorr=round(float(c), 3),
               globalPeak_dBFS=round(float(20 * math.log10(np.abs(xs).max() + 1e-12)), 2),
               globalClipPct=round(float(np.mean(np.abs(xs) > 0.985) * 100), 3),
               track=dict(t=[round(v, 2) for v in t[::2]], rpm=[int(v) for v in rpm[::2]],
                          conf=[round(float(v), 1) for v in conf[::2]], dBFS=[round(float(v), 1) for v in lev[::2]],
                          lab=lab[::2]),
               frames=dict(speechMod=[round(q['speechMod'], 2) for q in feats[::2]],
                           clipPct=[round(q['clipPct'], 2) for q in feats[::2]],
                           cent=[int(q['cent']) for q in feats[::2]]),
               auto=[dict(t0=round(s[0], 2), t1=round(s[1], 2), kind=s[2]) for s in auto])
    segs = segs_manual if segs_manual else [(s[0], s[1], s[2]) for s in auto]
    out['segments'] = []
    for t0, t1, l in segs:
        r = seg_metrics(x, t, fc, conf, ff, t0, t1, layout, feats, hop); r['label'] = l
        out['segments'].append(r)
    json.dump(out, open(outp, 'w'), indent=1)
    # short text summary
    print(f"{out['file']} dur {dur:.1f}s stereoCorr {c:.2f} peak {out['globalPeak_dBFS']} clip% {out['globalClipPct']}")
    for r in out['segments']:
        q = r.get('quality', {}); rp = r.get('rpm', {})
        o = r.get('orders', {}); cy = r.get('cycle', {})
        extra = ''
        if o: extra += f" ord:rpm{o['rpm']} nf{o.get('nonFiring_dB', o.get('oddEven_dB'))}"
        print(f"  {r['label']:>8} {r['t0']:7.2f}-{r['t1']:7.2f} rpm {rp.get('median')} [{rp.get('p10')},{rp.get('p90')}] c{rp.get('conf')} "
              f"lvl {r.get('level_dBFS')} cent {r.get('centroidHz')} crest {r.get('crest_dB')} sp {q.get('speechMod')} clip {q.get('clipPct')} "
              f"wind {q.get('wind_dB')} toff {q.get('tonalOffComb')} jit {cy.get('intervalJitterPct')}/{cy.get('intervalJitterRobustPct')} ejit {cy.get('firingEnergyJitterPct')}{extra}")

if __name__ == '__main__':
    main()
