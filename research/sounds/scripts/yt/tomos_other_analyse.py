#!/usr/bin/env python3
"""Two-stroke single YouTube reference analysis (tomos-other set). LOCAL MEASUREMENT ONLY.

usage: python -I tomos_other_analyse.py <audio> <out.json> [--fmin 25] [--fmax 300]
Audio is UNTRUSTED data: decoded by ffmpeg to raw float32 on stdout, never executed.
Needs numpy + scipy. Run from outside the yt-raw dir, wrapped in a MemoryMax scope.

Assumption: Tomos engines are 2-stroke singles -> one firing per revolution, rpm = 60*f0.
(4-stroking at light load / idle = one firing every 2 revs: the firing track then reads
half the shaft rate; flagged by `doublePeriodPct` and SHR.)

Per 0.5 s Hann frame, 0.1 s hop, 22.05 kHz mono:
  f0      firing frequency: log-contrast harmonic comb (k*f on, (k-1/2)*f off) on the whitened
          spectrum + the same comb on the spectrum of the 150-3000 Hz Hilbert envelope; Viterbi path
  q       comb score at f0 (confidence; ~>1.5 clear engine, <0.8 noise/other)
  shr     sub-harmonic ratio dB (mean log|X((k-1/2)f0)| - mean log|X(k f0)|, k=1..6)
  bands   power in 60-200, 200-500, 500-1k, 1-2k, 2-4k, 4-8k Hz, dB re the FIRING BAND
          (= power within +-12 % of k*f0, k = 1..3)
  quality per 1 s: speech modulation index (3-7 Hz modulation of the 300-3400 Hz envelope,
          only meaningful where q is low), persistent non-harmonic tones (music), AGC level
          steps (>= 6 dB in <= 0.3 s with f0 and centroid unchanged), LF rumble flatness (wind)
Segments: voiced runs split by f0 slope (steady / rising / falling), >= 0.8 s.
Per segment: rpm p10/p50/p90, rpm rate (rpm/s, end minus start), bands, centroid, crest factor, clipping %,
  cycle-to-cycle (period jitter %, local jitter %, per-firing energy jitter dB = robust sd of the
  per-firing envelope energy about a 9-firing running median, % double periods), mean pulse
  envelope rise/decay (fraction of a cycle).
"""
import json, math, subprocess, sys
import numpy as np
from scipy import signal, sparse

SR = 22050
HOP_S, WIN_S = 0.1, 0.5
MAXRATE = 3.0
if '--fast' in sys.argv:  # racers: short frames + fast rev slope allowed (blips of 4k->15k rpm in 0.3 s)
    HOP_S, WIN_S, MAXRATE = 0.05, 0.25, 8.0
BANDS = [(60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]
BAND_NAMES = ['60-200', '200-500', '500-1k', '1-2k', '2-4k', '4-8k']


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def bp(x, lo, hi, order=4):
    sos = signal.butter(order, [lo, min(hi, 0.45 * SR)], btype='band', fs=SR, output='sos')
    return signal.sosfiltfilt(sos, x)


def whiten(lm, df, width_hz=40.0):
    n = max(3, int(width_hz / df) | 1)
    env = np.convolve(lm, np.ones(n) / n, mode='same')
    return np.clip(lm - env, -3, 6)


def comb_matrix(cands, df, nb, fcap, kmax=24):
    rows, cols, vals = [], [], []
    for i, f in enumerate(cands):
        K = int(min(kmax, fcap / f))
        if K < 3:
            continue
        nrm = 1.0 / math.sqrt(10.0 * K)
        for sign, ks in ((1.0, np.arange(1, K + 1)), (-1.0, np.arange(1, K + 1) - 0.5)):
            pos = ks * f / df
            j = np.floor(pos).astype(int)
            a = pos - j
            ok = j + 1 < nb
            for jj, aa in zip(j[ok], a[ok]):
                rows += [i, i]; cols += [jj, jj + 1]; vals += [sign * (1 - aa) * nrm, sign * aa * nrm]
    return sparse.csr_matrix((vals, (rows, cols)), shape=(len(cands), nb))


def viterbi(SC, step, hop_s, lam=2.0, jump=2.0, maxrate=3.0):
    F, C = SC.shape
    W = max(1, int(maxrate * hop_s / step))
    acc = SC[0].copy()
    back = np.zeros((F, C), dtype=np.int32)
    idx = np.arange(C)
    for t in range(1, F):
        best = np.full(C, -np.inf); arg = np.zeros(C, dtype=np.int32)
        for o in range(-W, W + 1):
            src = np.roll(acc, o) - lam * abs(o) * step
            if o > 0: src[:o] = -np.inf
            elif o < 0: src[o:] = -np.inf
            b = src > best
            best[b] = src[b]; arg[b] = (idx - o)[b]
        g = int(np.argmax(acc)); gj = acc[g] - jump
        jm = gj > best
        best[jm] = gj; arg[jm] = g
        acc = best + SC[t]; back[t] = arg
    path = np.zeros(F, dtype=int); path[-1] = int(np.argmax(acc))
    for t in range(F - 1, 0, -1):
        path[t - 1] = back[t, path[t]]
    return path


def frames_analysis(x, fmin, fmax):
    N = int(WIN_S * SR); H = int(HOP_S * SR)
    nfft = 1 << 14; df = SR / nfft; w = np.hanning(N)
    fr = np.arange(nfft // 2 + 1) * df
    cands = np.exp(np.arange(math.log(fmin), math.log(fmax), 0.002))
    fcap = 2400.0; nb = int(fcap / df) + 2
    A = comb_matrix(cands, df, nb, fcap)
    # HF envelope (firing bursts)
    esr = 2000
    env = np.abs(signal.hilbert(bp(x, 150, 3000)))
    env = signal.resample_poly(env, esr, SR)
    Ne = int(WIN_S * esr); He = HOP_S * esr
    nffte = 1 << 12; dfe = esr / nffte; we = np.hanning(Ne)
    fcape = 0.45 * esr; nbe = int(fcape / dfe) + 2
    Ae = comb_matrix(cands, dfe, nbe, fcape, kmax=12)
    bmask = [(fr >= lo) & (fr < hi) for lo, hi in BANDS]
    cmask = (fr >= 50) & (fr <= 10000)
    out = {k: [] for k in ('t', 'lvl', 'cen', 'bands', 'pw')}
    SC = []
    nfr = max(0, (len(x) - N) // H)
    for i in range(nfr):
        s = i * H
        seg = x[s:s + N]
        rms = math.sqrt(float(np.mean(seg ** 2))) + 1e-12
        X = np.abs(np.fft.rfft(seg * w, nfft))
        P = X ** 2
        lm = np.log(X + 1e-9)
        se = int(round(s * esr / SR)); fe = env[se:se + Ne]
        if len(fe) < Ne: fe = np.pad(fe, (0, Ne - len(fe)))
        E = np.abs(np.fft.rfft((fe - fe.mean()) * we, nffte))[:nbe]
        SC.append(A @ whiten(lm[:nb], df) + 0.7 * (Ae @ whiten(np.log(E + 1e-9), dfe)))
        out['t'].append((s + N / 2) / SR)
        out['lvl'].append(20 * math.log10(rms))
        out['cen'].append(float((P[cmask] * fr[cmask]).sum() / (P[cmask].sum() + 1e-20)))
        out['bands'].append([float(P[m].sum()) for m in bmask])
        out['pw'].append(P)  # kept transiently for firing band / shr / tones
    SC = np.array(SC)
    path = viterbi(SC, 0.002, HOP_S, maxrate=MAXRATE)
    f0 = cands[path]; q = SC[np.arange(len(path)), path]
    # per-frame firing band, SHR
    fb, shr = [], []
    for P, f in zip(out['pw'], f0):
        lmag = 10 * np.log10(P + 1e-20)
        e = 0.0
        for k in (1, 2, 3):
            m = (fr >= k * f * 0.88) & (fr <= k * f * 1.12)
            e += P[m].sum()
        fb.append(e)
        ks = np.arange(1, 7)
        on = lmag[np.clip(np.round(ks * f / df).astype(int), 0, len(lmag) - 1)].mean()
        off = lmag[np.clip(np.round((ks - 0.5) * f / df).astype(int), 0, len(lmag) - 1)].mean()
        shr.append(off - on)
    pw = out.pop('pw')
    return dict(t=np.array(out['t']), lvl=np.array(out['lvl']), cen=np.array(out['cen']),
                bands=np.array(out['bands']), f0=f0, q=q, fb=np.array(fb), shr=np.array(shr)), pw, fr


def quality_per_second(x, fa, pw, fr):
    """Per 1 s block: speech modulation index, non-harmonic persistent tones, AGC steps, LF flatness."""
    T = len(x) / SR
    nb = int(T)
    # speech: 300-3400 Hz envelope, modulation 3-7 Hz vs 0.5-20 Hz
    e = np.abs(signal.hilbert(bp(x, 300, 3400)))
    e = signal.resample_poly(e, 100, SR)  # 100 Hz envelope
    sp = []
    for b in range(nb):
        seg = e[max(0, b * 100 - 100): b * 100 + 200]  # 3 s context
        if len(seg) < 200: sp.append(0.0); continue
        seg = np.log(np.maximum(seg, 0) + 1e-6); seg = seg - seg.mean()
        S = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), 1024)) ** 2
        f = np.fft.rfftfreq(1024, 0.01)
        sp.append(float(S[(f >= 3) & (f <= 7)].sum() / (S[(f >= 0.5) & (f <= 20)].sum() + 1e-12)))
    # persistent tones not on k*f0: peaks that stay within 1 bin for >= 2 s
    t = fa['t']; f0 = fa['f0']
    df = fr[1] - fr[0]
    lo, hi = int(150 / df), int(4000 / df)
    peaks_per_frame = []
    for P in pw:
        lm = 10 * np.log10(P[lo:hi] + 1e-20)
        base = np.convolve(lm, np.ones(61) / 61, mode='same')
        pk, _ = signal.find_peaks(lm - base, height=15, distance=5)
        peaks_per_frame.append(set((pk + lo).tolist()))
    tones = np.zeros(nb)
    for b in range(nb):
        idx = np.where((t >= b - 0.5) & (t < b + 1.5))[0]
        if len(idx) < 15: continue
        common = set.intersection(*[peaks_per_frame[i] | {p + 1 for p in peaks_per_frame[i]} | {p - 1 for p in peaks_per_frame[i]} for i in idx[::3]])
        fmed = np.median(f0[idx])
        n = 0
        for c in common:
            fc = c * df; k = round(fc / fmed)
            if k < 1 or abs(fc - k * fmed) > 0.04 * fc:  # not a firing harmonic
                n += 1
        tones[b] = n
    # AGC steps
    lvl = fa['lvl']; cen = fa['cen']
    agc = np.zeros(nb)
    for i in range(3, len(t)):
        d = lvl[i] - lvl[i - 3]
        if abs(d) >= 6 and abs(math.log(f0[i] / f0[i - 3])) < 0.03 and abs(math.log((cen[i] + 1) / (cen[i - 3] + 1))) < 0.1:
            b = int(t[i])
            if b < nb: agc[b] += 1
    # LF flatness 20-120 Hz (wind rumble = flat broadband, engine = lines)
    lf = np.zeros(nb)
    m = (fr >= 20) & (fr <= 120)
    flat = np.array([float(np.exp(np.mean(np.log(P[m] + 1e-20))) / (np.mean(P[m]) + 1e-20)) for P in pw])
    lfshare = np.array([float(P[m].sum() / (P[(fr >= 20) & (fr <= 8000)].sum() + 1e-20)) for P in pw])
    for b in range(nb):
        idx = (t >= b) & (t < b + 1)
        if idx.any(): lf[b] = float(np.median(flat[idx] * (lfshare[idx] > 0.3)))
    return dict(speech=np.array(sp), tones=tones, agc=agc, windflat=lf)


def segments(fa, min_len=0.8):
    t, f0, q, lvl = fa['t'], fa['f0'], fa['q'], fa['lvl']
    voiced = (q > max(1.0, np.percentile(q, 30))) & (lvl > lvl.max() - 30)
    lf = signal.medfilt(np.log(f0), 5)
    slope = np.gradient(lf, HOP_S)
    slope = np.convolve(slope, np.ones(5) / 5, mode='same')
    lab = np.where(~voiced, 'x', np.where(slope > 0.25, 'r', np.where(slope < -0.25, 'f', 's')))
    # morphological cleanup: fill 1-2 frame gaps
    lab = list(lab)
    for i in range(1, len(lab) - 1):
        if lab[i - 1] == lab[i + 1] != lab[i]: lab[i] = lab[i - 1]
    segs = []; i = 0
    while i < len(lab):
        j = i
        while j + 1 < len(lab) and lab[j + 1] == lab[i]: j += 1
        if lab[i] != 'x' and (j - i + 1) * HOP_S >= (min_len if lab[i] == 's' else 0.5):
            segs.append((i, j, lab[i]))
        i = j + 1
    # merge same-kind neighbours separated by <= 0.6 s with similar f0
    merged = []
    for s in segs:
        if merged:
            pi, pj, pl = merged[-1]
            if pl == s[2] and (s[0] - pj) * HOP_S <= 0.6 and abs(math.log(np.median(f0[s[0]:s[1] + 1]) / np.median(f0[pi:pj + 1]))) < 0.1:
                merged[-1] = (pi, s[1], pl); continue
        merged.append(s)
    return merged


def cycle_metrics(x, t0, t1, f0_lo, f0_hi, tt, ff):
    a, b = int(t0 * SR), int(t1 * SR)
    seg = x[a:b]
    if len(seg) < SR * 0.4: return None
    env = np.abs(signal.hilbert(bp(seg, 150, 3000)))
    lp = signal.butter(2, min(0.45 * SR, max(4 * f0_hi, 200)), fs=SR, output='sos')
    env = signal.sosfiltfilt(lp, env)
    pk, _ = signal.find_peaks(env, distance=max(1, int(0.6 * SR / f0_hi)), prominence=0.15 * np.percentile(env, 90))
    if len(pk) < 8: return None
    tp = t0 + pk / SR
    P = np.diff(tp)
    fexp = np.interp(tp[:-1], tt, ff)
    r = P * fexp  # period in units of expected period (1.0 = one firing per expected cycle)
    dbl = float(np.mean((r > 1.7) & (r < 2.3)) * 100)
    good = (r > 0.7) & (r < 1.3)
    rg = r[good]
    if len(rg) < 6: return dict(nPulses=int(len(pk)), doublePeriodPct=round(dbl, 1))
    jit = float(np.std(rg) / np.mean(rg) * 100)
    loc = float(np.mean(np.abs(np.diff(rg))) / np.mean(rg) * 100)
    en = np.array([np.sum(env[pk[i]:pk[i + 1]] ** 2) / max(1, pk[i + 1] - pk[i]) for i in range(len(pk) - 1)])[good]
    le = 10 * np.log10(en + 1e-20)
    trend = signal.medfilt(le, 9) if len(le) >= 9 else np.full_like(le, np.median(le))
    dev = le - trend
    shim = float(1.4826 * np.median(np.abs(dev - np.median(dev))))  # robust sd of per-firing energy, dB
    # mean pulse envelope on 64 phase bins (peak at bin 16)
    prof = []
    for i in range(len(pk) - 1):
        if not (0.7 < r[i] < 1.3): continue
        L = pk[i + 1] - pk[i]; s0 = pk[i] - L // 4
        if s0 < 0 or s0 + L > len(env): continue
        c = env[s0:s0 + L]
        prof.append(np.interp(np.linspace(0, L - 1, 64), np.arange(L), c) / (c.max() + 1e-12))
    rise = decay = pmr = None
    if prof:
        m = np.mean(prof, 0)
        pkb = int(np.argmax(m)); mn = m.min(); rng = m[pkb] - mn + 1e-12
        pre = m[:pkb + 1]
        i10 = np.where(pre <= mn + 0.1 * rng)[0]; i90 = np.where(pre >= mn + 0.9 * rng)[0]
        if len(i10) and len(i90): rise = round(float((i90[0] - i10[-1]) / 64), 3)
        post = m[pkb:]
        i30 = np.where(post <= mn + 0.3 * rng)[0]
        decay = round(float(i30[0] / 64), 3) if len(i30) else None
        pmr = round(float(m.max() / m.mean()), 2)
    return dict(nPulses=int(len(pk)), periodJitterPct=round(jit, 2), localJitterPct=round(loc, 2),
                firingEnergyJitter_dB=round(shim, 2), doublePeriodPct=round(dbl, 1),
                pulseRiseFrac=rise, pulseDecayTo30Frac=decay, pulsePeakToMean=pmr)


def main():
    path, outp = sys.argv[1], sys.argv[2]
    fmin = float(sys.argv[sys.argv.index('--fmin') + 1]) if '--fmin' in sys.argv else 25.0
    fmax = float(sys.argv[sys.argv.index('--fmax') + 1]) if '--fmax' in sys.argv else 300.0
    x = decode(path)
    absmax = float(np.max(np.abs(x))) if len(x) else 0.0
    fa, pw, fr = frames_analysis(x, fmin, fmax)
    qa = quality_per_second(x, fa, pw, fr)
    del pw
    xh = signal.sosfiltfilt(signal.butter(2, 40, 'high', fs=SR, output='sos'), x)
    segs = []
    for i, j, lab in segments(fa):
        t0, t1 = float(fa['t'][i] - HOP_S / 2), float(fa['t'][j] + HOP_S / 2)
        sl = slice(i, j + 1)
        f = fa['f0'][sl]
        if np.median(f) < fmin * 1.05 or np.median(f) > fmax * 0.95:
            continue  # tracker parked on a range limit: not a firing track
        fbm = float(np.mean(fa['fb'][sl])) + 1e-20
        bands = {n: round(10 * math.log10(float(np.mean(fa['bands'][sl, k])) / fbm + 1e-20), 1) for k, n in enumerate(BAND_NAMES)}
        a, b = int(t0 * SR), int(t1 * SR)
        xs = xh[a:b]
        rms = float(np.sqrt(np.mean(xs ** 2))) + 1e-12
        clip = float(np.mean(np.abs(x[a:b]) >= 0.98 * max(absmax, 1e-9)) * 100) if absmax >= 0.97 else 0.0
        bs = list(range(int(t0), min(int(math.ceil(t1)), len(qa['speech']))))
        cm = cycle_metrics(x, t0, t1, float(f.min()), float(f.max()), fa['t'], fa['f0'])
        segs.append(dict(
            t0=round(t0, 1), t1=round(t1, 1), kind={'s': 'steady', 'r': 'rising', 'f': 'falling'}[lab],
            f0Hz=[round(float(np.percentile(f, p)), 1) for p in (10, 50, 90)],
            rpm2T=[int(round(60 * float(np.percentile(f, p)), -1)) for p in (10, 50, 90)],
            rpmRatePerS=int(round(60 * (float(np.median(f[-3:])) - float(np.median(f[:3]))) / max(t1 - t0 - 0.3, 0.2), -1)),
            q=round(float(np.median(fa['q'][sl])), 2), shr_dB=round(float(np.median(fa['shr'][sl])), 1),
            lvl_dBFS=round(float(np.median(fa['lvl'][sl])), 1), centroidHz=int(np.median(fa['cen'][sl])),
            bands_dB_re_firing=bands, crest=round(float(np.max(np.abs(xs)) / rms), 2),
            crest999=round(float(np.percentile(np.abs(xs), 99.9) / rms), 2), clipPct=round(clip, 3),
            speechIdx=round(float(np.mean(qa['speech'][bs])) if bs else 0.0, 3),
            toneCount=round(float(np.mean(qa['tones'][bs])) if bs else 0.0, 1),
            agcSteps=int(np.sum(qa['agc'][bs])) if bs else 0,
            windFlat=round(float(np.mean(qa['windflat'][bs])) if bs else 0.0, 3),
            cycles=cm))
    # coarse 1 s timeline for manual review
    tl = []
    for b in range(len(qa['speech'])):
        m = (fa['t'] >= b) & (fa['t'] < b + 1)
        if not m.any(): continue
        tl.append([b, round(float(np.median(fa['f0'][m])), 1), round(float(np.median(fa['q'][m])), 2),
                   round(float(np.median(fa['lvl'][m])), 1), int(np.median(fa['cen'][m])),
                   round(float(qa['speech'][b]), 2), int(qa['tones'][b]), int(qa['agc'][b])])
    res = dict(file=path.split('/')[-1], durationS=round(len(x) / SR, 1), absMax=round(absmax, 4),
               clipPctFile=round(float(np.mean(np.abs(x) >= 0.98 * absmax) * 100), 3) if absmax >= 0.97 else 0.0,
               assumptions='2-stroke single: rpm = 60 * f0 (firing rate); f0 range %g-%g Hz' % (fmin, fmax),
               segments=segs, timelineCols=['s', 'f0', 'q', 'lvl', 'cen', 'speech', 'tones', 'agc'], timeline=tl)
    json.dump(res, open(outp, 'w'), indent=1)


if __name__ == '__main__':
    main()
