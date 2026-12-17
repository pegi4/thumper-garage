#!/usr/bin/env python3
"""numpy-only analysis of YouTube reference audio of 4-stroke singles (NX650, XT600, ...).
Audio files are untrusted DATA: decoded only by ffmpeg into raw float32; run with python3 -I
from outside research/sounds/yt-raw/.  No scipy / matplotlib needed (the system python has numpy only).

  scan <audio> <out.json> [--fmin 7] [--fmax 110]
      0.1 s frame timeline: firing f0 (Viterbi over a whitened harmonic comb on the audio spectrum
      + the >150 Hz envelope spectrum, port of ../analyse_recording.py), comb confidence, level,
      band levels, speech / music / wind / AGC flags; whole-file clipping stats.  Prints a 1 s summary.
  seg <audio> <out.json> t0:t1:condition [...] [--f0 hint per seg as t0:t1:cond:f0]
      per-segment calibration metrics (see seg_metrics()).

Assumptions: 4-stroke single -> rpm = 120 * f_fire (NX650 RD02/RD08 = single, RFVC 4-valve with two
exhaust ports but ONE firing per 720 deg; XT600 2KF/3TB/XT600E = single, 4-valve).
"""
import json, math, subprocess, sys
import numpy as np

SR = 24000
BANDS = [(60, 200), (200, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000)]
BNAMES = ['60_200', '200_500', '500_1k', '1k_2k', '2k_4k', '4k_8k']


def decode(path, sr=SR):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', path, '-vn', '-ac', '1', '-ar', str(sr),
                          '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def clip_stats(path):
    """Clipping on the native-rate decode: fraction of samples within 0.5 % of the file peak and runs
    of >= 3 such consecutive samples (lossy codecs smear true clipping, so both are reported)."""
    x = decode(path, 48000)
    a = np.abs(x); pk = float(a.max()) if len(a) else 0.0
    near = a >= 0.995 * pk
    d = np.diff(np.concatenate([[0], near.astype(np.int8), [0]]))
    st, en = np.where(d == 1)[0], np.where(d == -1)[0]
    runs = int(((en - st) >= 3).sum())
    return dict(peakDbfs=round(20 * math.log10(pk + 1e-12), 2), nearPeakPct=round(100 * float(near.mean()), 4),
                plateauRuns3=runs, plateauRunsPerMin=round(runs / (len(x) / 48000 / 60 + 1e-9), 1),
                over099Pct=round(100 * float((a >= 0.99).mean()), 4))


def fft_band(x, sr, lo=None, hi=None, edge=0.15):
    """Zero-phase FFT band-pass with raised-cosine edges (edge = fraction of the corner freq)."""
    n = len(x); nf = 1 << int(math.ceil(math.log2(n + 1)))
    X = np.fft.rfft(x, nf); f = np.fft.rfftfreq(nf, 1 / sr); g = np.ones_like(f)
    if lo:
        w = lo * edge; g *= np.clip((f - (lo - w)) / (2 * w), 0, 1)
    if hi:
        w = hi * edge; g *= np.clip(((hi + w) - f) / (2 * w), 0, 1)
    return np.fft.irfft(X * g, nf)[:n]


def envelope(x):
    n = len(x); nf = 1 << int(math.ceil(math.log2(n + 1)))
    X = np.fft.fft(x, nf); h = np.zeros(nf); h[0] = 1; h[1:nf // 2] = 2; h[nf // 2] = 1
    return np.abs(np.fft.ifft(X * h)[:n])


def whiten(mag, df, width_hz=40.0):
    n = max(3, int(width_hz / df) | 1)
    lm = np.log(mag + 1e-12)
    env = np.convolve(lm, np.ones(n) / n, mode='same')
    return np.clip(lm - env, -3, 6)


def comb_scores(W, df, cands, fcap):
    """mean(W at k f) - mean(W at (k-.5) f), k = 1..K(f), scaled sqrt(K/10) (as analyse_recording.py)."""
    out = np.zeros(len(cands)); idx = np.arange(len(W))
    for K in range(3, 31):
        sel = np.where(np.minimum(30, (fcap / cands).astype(int)) == K)[0]
        if not len(sel): continue
        ks = np.arange(1, K + 1)
        on = np.interp(np.outer(cands[sel], ks) / df, idx, W).sum(1)
        off = np.interp(np.outer(cands[sel], ks - 0.5) / df, idx, W).sum(1)
        out[sel] = (on - off) / math.sqrt(10.0 * K)
    return out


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
            b = src > best; best[b] = src[b]; arg[b] = (np.arange(C) - o)[b]
        g = int(np.argmax(acc)); jm = (acc[g] - jump) > best
        best[jm] = acc[g] - jump; arg[jm] = g
        acc = best + SC[t]; back[t] = arg
    path = np.zeros(F, dtype=int); path[-1] = int(np.argmax(acc))
    for t in range(F - 1, 0, -1): path[t - 1] = back[t, path[t]]
    return path


def band_db(P, f, lo, hi):
    m = (f >= lo) & (f < hi)
    return 10 * math.log10(P[m].sum() + 1e-20)


def firing_db(P, f, f0, kmax=4):
    m = np.zeros(len(f), bool)
    for k in range(1, kmax + 1):
        m |= np.abs(f - k * f0) <= 0.25 * f0
    return 10 * math.log10(P[m].sum() + 1e-20)


def speech_music_frames(x, sr, hop=0.1):
    """Per 0.1 s: (a) 'pitchy' = short-term (40 ms) normalised autocorr peak of the 250-3500 Hz band
    in the 90-330 Hz voice-pitch lag range and its frame-to-frame pitch glide (speech glides, pipe
    resonances do not); (b) syllabic modulation = share of the 300-3400 Hz envelope modulation
    spectrum in 2.5-7 Hz (1.6 s windows).  Engines modulate at f_fire (>= 8 Hz) or slowly (< 1 Hz)."""
    y = fft_band(x, sr, 250, 3500)
    N = int(0.04 * sr); H = int(0.02 * sr)
    lmin, lmax = int(sr / 330), int(sr / 90)
    nf = 1 << int(math.ceil(math.log2(2 * N)))
    n = (len(y) - N) // H
    if n <= 0: return np.zeros(0), np.zeros(0), np.zeros(0)
    fr = np.lib.stride_tricks.sliding_window_view(y, N)[::H][:n] * np.hanning(N)
    S = np.fft.rfft(fr, nf, axis=1); ac = np.fft.irfft(np.abs(S) ** 2, nf, axis=1)[:, :lmax + 1]
    ac = ac / (ac[:, :1] + 1e-12)
    seg = ac[:, lmin:lmax + 1]; li = np.argmax(seg, 1); r = seg[np.arange(n), li]
    pitch = sr / (li + lmin)
    glide = np.abs(np.diff(np.log(pitch), prepend=np.log(pitch[0])))
    voiced = r > 0.45
    speechy_f = voiced & (glide > 0.004) & (glide < 0.08)
    # syllabic modulation
    env = np.sqrt(np.convolve(fft_band(x, sr, 300, 3400) ** 2, np.ones(int(0.01 * sr)) / int(0.01 * sr), 'same'))[::int(0.01 * sr)]
    le = np.log(env + 1e-9)
    Wn = 160; Hn = int(hop * 100); nm = max(0, (len(le) - Wn) // Hn)
    ff = np.fft.rfftfreq(Wn * 2, 0.01)
    mods = []
    for i in range(nm):
        s = le[i * Hn:i * Hn + Wn]; s = (s - s.mean()) * np.hanning(Wn)
        M = np.abs(np.fft.rfft(s, Wn * 2)) ** 2
        mods.append(M[(ff >= 2.5) & (ff <= 7)].sum() / (M[(ff >= 0.7) & (ff <= 45)].sum() + 1e-12))
    mods = np.array(mods)
    # aggregate pitchy to hop grid
    per = int(round(hop / 0.02)); m = len(speechy_f) // per
    sp = speechy_f[:m * per].reshape(m, per).mean(1); vr = voiced[:m * per].reshape(m, per).mean(1)
    return sp, vr, mods


def scan(path, out, fmin=7.0, fmax=110.0):
    x = decode(path); dur = len(x) / SR
    hop = 0.1; win = 0.7; N = int(win * SR); H = int(hop * SR)
    nfft = 1 << int(math.ceil(math.log2(4 * N))); df = SR / nfft; w = np.hanning(N)
    fcap = 1600.0; nb = int(fcap / df) + 2
    cands = np.exp(np.arange(math.log(fmin), math.log(fmax), 0.002))
    esr = 2000; env = envelope(fft_band(x, SR, 150, 3000)); env = env[::SR // esr]
    Ne = int(win * esr); nffte = 1 << int(math.ceil(math.log2(4 * Ne))); dfe = esr / nffte; we = np.hanning(Ne)
    nbe = int(min(fcap, 0.45 * esr) / dfe) + 2
    rows = []; SC = []
    starts = list(range(0, max(1, len(x) - N), H))
    for s in starts:
        fr = x[s:s + N]
        if len(fr) < N: break
        X = np.abs(np.fft.rfft(fr * w, nfft)); P = X ** 2
        if s == 0: fall = np.arange(len(P)) * df; n3k = int(3001 / df) + 1
        bandE = [P[(fall >= a) & (fall < b)].sum() for a, b in BANDS]
        se = s // (SR // esr); fe = env[se:se + Ne]
        if len(fe) < Ne: fe = np.pad(fe, (0, Ne - len(fe)))
        E = np.abs(np.fft.rfft((fe - fe.mean()) * we, nffte))[:nbe]
        SC.append(comb_scores(whiten(X[:nb], df), df, cands, fcap) + comb_scores(whiten(E, dfe), dfe, cands, min(fcap, 0.45 * esr)))
        lv = 10 * math.log10(P.sum() / (nfft * (w ** 2).sum()) * 2 + 1e-20)  # Parseval; dBFS rms of the Hann-weighted frame
        rows.append(dict(t=round((s + N / 2) / SR, 2), lvl=lv, P=P[:n3k].astype(np.float32), bandE=bandE))
    SC = np.array(SC); vpath = viterbi(SC, 0.002, hop)
    f0 = cands[vpath]; conf = SC[np.arange(len(vpath)), vpath]
    sp, vr, mods = speech_music_frames(x, SR, hop)
    frames = []
    for i, r in enumerate(rows):
        P = r['P'].astype(np.float64); f = fall[:len(P)]; F0 = f0[i]
        fir = firing_db(P, f, F0)
        bands = [round(10 * math.log10(e + 1e-20) - fir, 1) for e in r['bandE']]
        # off-comb tonal energy 100-3000 Hz (music / whine / other engines): spectral peaks > 12 dB
        # above the local median that lie farther than 0.2 f0 from any firing harmonic
        m = (f >= 100) & (f <= 3000); Pm = P[m]; fm = f[m]
        lp = 10 * np.log10(Pm + 1e-20); k = 151
        med = np.array([np.median(lp[max(0, j - k // 2):j + k // 2 + 1]) for j in range(0, len(lp), 25)])
        med = np.interp(np.arange(len(lp)), np.arange(0, len(lp), 25), med)
        pk = (lp > med + 12) & (lp >= np.roll(lp, 1)) & (lp >= np.roll(lp, -1))
        ph = (fm / F0) % 1.0; off = np.minimum(ph, 1 - ph) * F0 > 0.2 * F0
        offE = Pm[pk & off].sum(); onE = Pm[pk & ~off].sum()
        # wind / handling rumble: energy 20-60 Hz off the comb relative to firing band
        ml = (f >= 20) & (f < 60); phl = (f[ml] / F0) % 1.0
        offl = np.minimum(phl, 1 - phl) * F0 > 0.25 * F0
        wind = 10 * math.log10(P[ml][offl].sum() + 1e-20) - fir
        j = min(i, len(sp) - 1) if len(sp) else -1
        jm = min(max(0, i - 8), len(mods) - 1) if len(mods) else -1
        frames.append(dict(t=r['t'], f0=round(float(F0), 2), rpm=int(round(120 * F0)), conf=round(float(conf[i]), 2),
                           lvl=round(r['lvl'], 1), bandsReFiring=bands,
                           offCombTonal_dB=round(max(-40.0, min(40.0, 10 * math.log10((offE + 1e-20) / (onE + 1e-20)))), 1),
                           windLF_dB=round(wind, 1),
                           speechPitchy=round(float(sp[j]), 2) if j >= 0 else None,
                           voicedFrac=round(float(vr[j]), 2) if j >= 0 else None,
                           syllabicMod=round(float(mods[jm]), 2) if jm >= 0 else None))
    # AGC proxy: 50 ms level steps
    # 0.25 s windows (> 2 firing periods even at idle) so firing-to-firing variation is not counted
    L = int(0.25 * SR); nL = len(x) // L
    lv50 = 10 * np.log10((x[:nL * L].reshape(nL, L) ** 2).mean(1) + 1e-20)
    dlv = np.abs(np.diff(lv50))
    doc = dict(file=path.split('/')[-1], durationS=round(dur, 2), analysisSr=SR, hopS=hop, fRange=[fmin, fmax],
               clipping=clip_stats(path),
               agc=dict(levelStep250ms_p95_dB=round(float(np.percentile(dlv, 95)), 2),
                        levelStep250ms_p99_dB=round(float(np.percentile(dlv, 99)), 2)),
               bandNames=BNAMES, frames=frames)
    json.dump(doc, open(out, 'w'))
    # 1 s summary
    print(f"# {doc['file']} dur {dur:.1f}s clip {doc['clipping']} agc {doc['agc']}")
    print(" t   rpm(med)  conf  lvl  bands re firing [60-200,200-500,.5-1k,1-2k,2-4k,4-8k]  offTon wind pitchy syl")
    for s0 in range(0, int(dur)):
        fr = [q for q in frames if s0 <= q['t'] < s0 + 1]
        if not fr: continue
        g = lambda k: np.median([q[k] for q in fr if q[k] is not None]) if any(q[k] is not None for q in fr) else float('nan')
        bm = np.median(np.array([q['bandsReFiring'] for q in fr]), 0)
        print(f"{s0:3d} {int(g('rpm')):6d} {g('conf'):5.2f} {g('lvl'):6.1f}  {' '.join(f'{v:6.1f}' for v in bm)}  {g('offCombTonal_dB'):6.1f} {g('windLF_dB'):6.1f} {g('speechPitchy'):5.2f} {g('syllabicMod'):4.2f}")


def refine_f0(seg, sr, f0):
    nfft = 1 << int(math.ceil(math.log2(len(seg) * 2)))
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), nfft)); df = sr / nfft
    fs = np.linspace(f0 * 0.96, f0 * 1.04, 321); ks = np.arange(1, 16)
    v = np.interp(np.outer(fs, ks) / df, np.arange(len(spec)), spec).sum(1)
    return float(fs[np.argmax(v)]), spec, df


def detect_cycles(seg, sr, f0):
    """One marker per firing from the smoothed >150 Hz envelope (blow-down burst) or the low-passed
    waveform (both polarities); keep the most regular candidate (as analyse_recording.py)."""
    P = sr / f0
    lp = fft_band(seg, sr, hi=float(np.clip(3.5 * f0, 40, 400)))
    env = fft_band(envelope(fft_band(seg, sr, 150, 4000)), sr, hi=float(np.clip(2.5 * f0, 20, 250)))
    best = None
    for name, y in (('hfenv', env), ('lp+', lp), ('lp-', -lp)):
        dist = int(0.7 * P)
        # greedy peak picking with min distance
        cand = np.where((y[1:-1] > y[:-2]) & (y[1:-1] >= y[2:]) & (y[1:-1] > np.median(y) + 0.15 * np.std(y)))[0] + 1
        order = cand[np.argsort(-y[cand])]; taken = np.zeros(len(y), bool); pk = []
        for c in order:
            if not taken[max(0, c - dist):c + dist].any():
                pk.append(c); taken[c] = True
        pk = np.sort(np.array(pk, int))
        if len(pk) < 6: continue
        d = np.diff(pk); valid = (d > 0.75 * P) & (d < 1.3 * P)
        if valid.sum() < 5: continue
        Pv = d[valid]; mad = 1.4826 * np.median(np.abs(Pv - np.median(Pv))) / np.median(Pv)
        sc = (Pv.sum() / len(seg)) / (mad + 0.01)
        if best is None or sc > best[0]: best = (sc, pk, d, valid, name)
    return best


def seg_metrics(x, sr, t0, t1, cond, f0hint=None):
    seg = x[int(t0 * sr):int(t1 * sr)]; seg = seg - seg.mean()
    out = dict(t0=t0, t1=t1, condition=cond)
    # coarse f0 by comb over the segment if no hint
    if f0hint is None:
        cands = np.exp(np.arange(math.log(7), math.log(110), 0.002))
        nfft = 1 << int(math.ceil(math.log2(len(seg) * 2))); df = sr / nfft
        X = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), nfft))[:int(1600 / df) + 2]
        f0hint = float(cands[np.argmax(comb_scores(whiten(X, df), df, cands, 1600.0))])
    f0, spec, df = refine_f0(seg, sr, f0hint)
    P = spec ** 2; f = np.arange(len(P)) * df
    out.update(f0Hz=round(f0, 2), rpm=int(round(120 * f0)), levelDbfs=round(10 * math.log10(np.mean(seg ** 2) + 1e-20), 1))
    # f0 drift inside the segment (1 s sub-windows)
    sub = []
    for a in np.arange(0, len(seg) / sr - 0.99, 0.5):
        s = seg[int(a * sr):int((a + 1.0) * sr)]
        if len(s) > 0.9 * sr: sub.append(refine_f0(s, sr, f0)[0])
    if len(sub) >= 2: out['rpmRange1s'] = [int(120 * min(sub)), int(120 * max(sub))]
    # cross-check: period of the >150 Hz envelope (blow-down bursts) by autocorrelation, 7..110 Hz
    esr = 2000; ev = envelope(fft_band(seg, sr, 150, 3000))[::sr // esr]; ev = ev - ev.mean()
    nfe = 1 << int(math.ceil(math.log2(2 * len(ev)))); ac = np.fft.irfft(np.abs(np.fft.rfft(ev, nfe)) ** 2, nfe)[:len(ev)]
    ac = ac / (ac[0] + 1e-20); lo, hi = int(esr / 110), min(int(esr / 7), len(ac) - 1)
    lag = lo + int(np.argmax(ac[lo:hi])); fenv = esr / lag
    # prefer the shortest lag whose peak is >= 85 % of the best (avoids 2x-period picks)
    for L in range(lo, lag):
        if ac[L] >= 0.85 * ac[lag] and ac[L] >= ac[L - 1] and ac[L] >= ac[L + 1]: fenv = esr / L; break
    out['f0EnvAutocorrHz'] = round(fenv, 2); out['envAutocorrPeak'] = round(float(ac[int(round(esr / fenv))]), 2)
    rat = f0 / fenv
    out['f0Agreement'] = 'ok' if abs(rat - 1) < 0.04 else f'comb/env ratio {rat:.2f}'
    sat = np.abs(seg) >= 0.9
    out['samplesAbove0p9FsPct'] = round(100 * float(sat.mean()), 3)
    fir = firing_db(P, f, f0)
    tot = 10 * math.log10(P[(f >= 20) & (f < 11000)].sum() + 1e-20)
    out['bandsReFiring_dB'] = {n: round(band_db(P, f, a, b) - fir, 1) for n, (a, b) in zip(BNAMES, BANDS)}
    out['bandsReTotal_dB'] = {n: round(band_db(P, f, a, b) - tot, 1) for n, (a, b) in zip(BNAMES, BANDS)}
    out['firingBandReTotal_dB'] = round(fir - tot, 1)
    hs = []
    for k in range(1, 13):
        m = np.abs(f - k * f0) <= 0.25 * f0; hs.append(P[m].max() if m.any() else 1e-20)
    hs = np.array(hs); out['harmonics1to12_dB'] = [round(v, 1) for v in 10 * np.log10(hs / hs.max())]
    subh = [P[np.abs(f - (k - 0.5) * f0) <= 0.1 * f0].max() for k in range(1, 11)]
    out['halfOrderRatio_dB'] = round(10 * math.log10(np.mean(subh) / np.mean(hs[:10])), 1)
    m = (f >= 20) & (f <= 11000)
    out['centroidHz'] = round(float((f[m] * P[m]).sum() / P[m].sum()), 0)
    mm = (f >= 30) & (f <= 2000); ph = (f / f0) % 1.0; onl = np.minimum(ph, 1 - ph) <= 0.15
    out['nhrSpectral_dB_0_2k'] = round(10 * math.log10(P[mm & ~onl].sum() / P[mm & onl].sum()), 1)
    out['crestFactor_dB'] = round(20 * math.log10(np.abs(seg).max() / (np.sqrt(np.mean(seg ** 2)) + 1e-12)), 1)
    cy = detect_cycles(seg, sr, f0)
    if cy is not None:
        _, pk, d, valid, name = cy
        Pv = d[valid].astype(float)
        out['nCycles'] = int(valid.sum()); out['cycleMarker'] = name
        out['periodJitterPct'] = round(100 * Pv.std() / Pv.mean(), 2)
        out['periodJitterRobustPct'] = round(100 * 1.4826 * np.median(np.abs(Pv - np.median(Pv))) / np.median(Pv), 2)
        if len(Pv) >= 6:
            ci = np.arange(len(Pv)); fit = np.polyval(np.polyfit(ci, Pv, 2), ci)
            out['periodJitterDetrendedPct'] = round(100 * (Pv - fit).std() / Pv.mean(), 2)
        dd = np.abs(np.diff(d))[valid[1:] & valid[:-1]]
        if len(dd): out['periodJitterLocalPct'] = round(100 * float(dd.mean()) / Pv.mean(), 2)
        hp = fft_band(seg, sr, lo=150); en = []
        lpb = fft_band(seg, sr, hi=500)
        en_lp = []; M = int(np.median(Pv)); pulses = []
        envhf = fft_band(envelope(hp), sr, hi=min(400.0, 8 * f0))
        for i in np.where(valid)[0]:
            a = int(pk[i] - 0.25 * d[i]); b = a + d[i]
            if a < 0 or b > len(seg): continue
            en.append(np.sqrt(np.mean(hp[a:b] ** 2))); en_lp.append(np.sqrt(np.mean(lpb[a:b] ** 2)))
            pulses.append(np.interp(np.linspace(a, b, 64, endpoint=False), np.arange(len(envhf)), envhf))
        if len(en) >= 5:
            en = np.array(en); en_lp = np.array(en_lp)
            out['firingEnergyJitterHFPct'] = round(100 * en.std() / en.mean(), 1)
            out['firingEnergyJitterLFPct'] = round(100 * en_lp.std() / en_lp.mean(), 1)
            out['firingEnergyLag1Corr'] = round(float(np.corrcoef(en[:-1], en[1:])[0, 1]), 2)
            if len(en) >= 15:  # remove slow level drift (mic / distance / throttle): ratio to 9-cycle moving mean
                k9 = np.ones(9) / 9; ma = np.convolve(en, k9, 'same'); ml = np.convolve(en_lp, k9, 'same')
                ok = slice(4, len(en) - 4)
                out['firingEnergyJitterHFDetrendedPct'] = round(100 * float((en[ok] / ma[ok]).std()), 1)
                out['firingEnergyJitterLFDetrendedPct'] = round(100 * float((en_lp[ok] / ml[ok]).std()), 1)
            pm = np.mean(pulses, 0); pm = pm / (pm.max() + 1e-12); im = int(np.argmax(pm))
            rise = np.where(pm[:im + 1] < 0.1 + 0.0)[0]
            r10 = rise[-1] if len(rise) else 0
            r90 = np.where(pm[:im + 1] >= 0.9)[0][0]
            dec = np.where(pm[im:] < 0.5)[0]
            out['hfPulse'] = dict(duty50=round(float((pm > 0.5).mean()), 2),
                                  rise10to90_cyc=round((r90 - r10) / 64, 3),
                                  decayTo50_cyc=round((dec[0] if len(dec) else 64 - im) / 64, 3),
                                  peakToMean=round(float(pm.max() / pm.mean()), 2),
                                  mean64=[round(v, 2) for v in pm[::4]])
    return out


def track(x, sr, fmin, fmax, win=0.3, hop=0.05, fcap=2000.0):
    """Short-window firing-f0 track for transients (blips, pulls, ride-bys): same comb + Viterbi
    as scan() with a 0.3 s window so a fast rev is not smeared."""
    N = int(win * sr); H = int(hop * sr); nfft = 1 << int(math.ceil(math.log2(4 * N))); df = sr / nfft
    w = np.hanning(N); nb = int(fcap / df) + 2
    cands = np.exp(np.arange(math.log(fmin), math.log(fmax), 0.002))
    esr = 2000; env = envelope(fft_band(x, sr, 150, 3000))[::sr // esr]
    Ne = int(win * esr); nffte = 1 << int(math.ceil(math.log2(4 * Ne))); dfe = esr / nffte; we = np.hanning(Ne)
    nbe = int(min(fcap, 0.45 * esr) / dfe) + 2
    SC, T, L = [], [], []
    for s in range(0, max(1, len(x) - N), H):
        fr = x[s:s + N]
        if len(fr) < N: break
        X = np.abs(np.fft.rfft(fr * w, nfft))[:nb]
        se = s // (sr // esr); fe = env[se:se + Ne]
        if len(fe) < Ne: fe = np.pad(fe, (0, Ne - len(fe)))
        E = np.abs(np.fft.rfft((fe - fe.mean()) * we, nffte))[:nbe]
        SC.append(comb_scores(whiten(X, df, 60.0), df, cands, fcap) + comb_scores(whiten(E, dfe, 60.0), dfe, cands, min(fcap, 0.45 * esr)))
        T.append((s + N / 2) / sr); L.append(10 * math.log10(np.mean(fr ** 2) + 1e-20))
    SC = np.array(SC); vp = viterbi(SC, 0.002, hop, maxrate=6.0)
    return np.array(T), cands[vp], SC[np.arange(len(vp)), vp], np.array(L)


def transient_metrics(x, sr, t0, t1, cond, fmin=8.0, fmax=120.0):
    seg = x[int(t0 * sr):int(t1 * sr)]
    T, F, C, L = track(seg, sr, fmin, fmax)
    rpm = 120 * F; ok = C > 1.0
    out = dict(t0=t0, t1=t1, condition=cond, method='short-window track 0.3 s / 0.05 s hop; frames with comb conf > 1.0')
    if ok.sum() < 5:
        out['note'] = 'track unreliable'; return out
    r = rpm[ok]; tt = T[ok] + t0
    out.update(rpmMin=int(np.percentile(r, 3)), rpmMax=int(np.percentile(r, 98)), rpmMedian=int(np.median(r)),
               tAtMax=round(float(tt[np.argmax(np.where(r <= np.percentile(r, 98), r, 0))]), 2), trackedFrac=round(float(ok.mean()), 2),
               levelRangeDb=round(float(np.percentile(L, 97) - np.percentile(L, 5)), 1))
    # slopes on the smoothed track (rpm/s), 0.2 s differences
    rs = np.convolve(rpm, np.ones(3) / 3, 'same'); d = (rs[4:] - rs[:-4]) / (4 * 0.05); okd = ok[4:] & ok[:-4]
    if okd.sum() > 3:
        dd = d[okd]
        out['riseRate_rpm_s_p90'] = int(np.percentile(dd, 90)); out['fallRate_rpm_s_p10'] = int(np.percentile(dd, 10))
    out['track'] = [[round(float(a + t0), 2), int(b), round(float(c), 1)] for a, b, c in zip(T[::2], rpm[::2], C[::2])]
    return out


def main():
    a = sys.argv[1:]
    if a[0] == 'scan':
        fmin, fmax = 7.0, 110.0
        if '--fmin' in a: fmin = float(a[a.index('--fmin') + 1])
        if '--fmax' in a: fmax = float(a[a.index('--fmax') + 1])
        scan(a[1], a[2], fmin, fmax)
    elif a[0] == 'trans':
        x = decode(a[1]); res = []
        for s_ in a[3:]:
            p = s_.split(':')
            fmin = float(p[3]) if len(p) > 3 else 8.0; fmax = float(p[4]) if len(p) > 4 else 120.0
            r = transient_metrics(x, SR, float(p[0]), float(p[1]), p[2], fmin, fmax); res.append(r)
            print(json.dumps({k: v for k, v in r.items() if k != 'track'}))
        json.dump(res, open(a[2], 'w'), indent=1)
    elif a[0] == 'seg':
        x = decode(a[1]); res = []
        for s in a[3:]:
            p = s.split(':'); hint = float(p[3]) if len(p) > 3 and p[3] else None
            r = seg_metrics(x, SR, float(p[0]), float(p[1]), p[2], hint); res.append(r)
            print(json.dumps({k: v for k, v in r.items() if k != 'hfPulse'}))
        json.dump(res, open(a[2], 'w'), indent=1)


if __name__ == '__main__':
    main()
