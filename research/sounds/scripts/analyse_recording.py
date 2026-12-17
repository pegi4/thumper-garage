#!/usr/bin/env python3
"""Analyse a real single-cylinder motorcycle recording -> calibration targets.

Usage (run from outside the raw dir, isolated mode):
  python3 -I analyse_recording.py <audio file> <out json> <out png> [--label slug]
         [--seg t0:t1[:name]] ...   (manual segments override automatic picking)
         [--fmin 6] [--fmax 140]    (firing-frequency search range, Hz)

Needs numpy, scipy, matplotlib; ffmpeg on PATH for decoding (any format).

What it measures (all per analysed segment):
  f0 = firing frequency = fundamental of the cycle. For a 4-stroke single rpm = 120*f0,
       (a 2-stroke single or a 360-deg twin would be rpm = 60*f0; both are reported).
  harmonicsSync_dB   level of firing harmonics 1..20 from the cycle-synchronous mean
                     (time-warped average of all cycles; jitter-free), dB re strongest.
  harmonicsSpectral_dB same from the long-window magnitude spectrum (peak within
                     +-0.25 f0 of k*f0), dB re strongest. Smears at high k if rpm drifts.
  spectralCentroidHz power-spectrum centroid 20 Hz .. min(16 kHz, Nyquist).
  pulse              mean cycle waveform (normalised to max |x| = 1, +-1 sd band) and
                     mean Hilbert envelope of the >150 Hz band, both on 128 phase bins.
                     Phase 0 = 25 % of a cycle before the detected pulse peak.
  jitterPct          std(period)/mean(period); jitterLocalPct = mean|P_i - P_i-1|/mean P.
  shimmerPct         std(per-cycle RMS)/mean.
  nhr_dB             noise-to-harmonic ratio = residual energy / periodic energy after
                     cycle-synchronous averaging (broadband and per band).
  nhrSpectral_dB_0_2k energy away from harmonic lines / energy on lines (+-0.15 f0), 30 Hz-2 kHz.
"""
import json, math, os, subprocess, sys
import numpy as np
from scipy import signal

def decode(path, max_sr=48000):
    pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries',
                         'stream=sample_rate,channels', '-of', 'json', path], capture_output=True, text=True)
    st = json.loads(pr.stdout)['streams'][0]
    sr0 = int(st['sample_rate']); ch = int(st['channels'])
    sr = min(sr0, max_sr)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    return x, sr, sr0, ch

# ---------------------------------------------------------------- f0 tracking
def whiten(mag, df, width_hz=40.0):
    n = max(3, int(width_hz / df) | 1)
    lm = np.log(mag + 1e-12)
    # running mean of log magnitude = smooth spectral envelope
    k = np.ones(n) / n
    env = np.convolve(lm, k, mode='same')
    return np.clip(lm - env, -3, 6)

def comb_matrix(cands, df, nb, fcap):
    """Sparse (ncand x nbins) linear-interp weights: mean(W at k f) - mean(W at (k-.5) f)."""
    from scipy import sparse
    rows, cols, vals = [], [], []
    for i, f in enumerate(cands):
        K = int(min(30, fcap / f))
        if K < 3: continue
        nrm = 1.0 / math.sqrt(10.0 * K)  # (mean on - mean off) * sqrt(K/10): t-like, fair across K
        for sign, ks in ((1.0, np.arange(1, K + 1)), (-1.0, np.arange(1, K + 1) - 0.5)):
            pos = ks * f / df; j = np.floor(pos).astype(int); a = pos - j
            ok = j + 1 < nb
            for jj, aa in zip(j[ok], a[ok]):
                rows += [i, i]; cols += [jj, jj + 1]; vals += [sign * (1 - aa) * nrm, sign * aa * nrm]
    return sparse.csr_matrix((vals, (rows, cols)), shape=(len(cands), nb))

def hf_envelope(x, sr, esr=2000):
    """Hilbert envelope of the 150 Hz-3 kHz band, resampled to esr. Each exhaust
    blow-down is a burst here, so its periodicity is the firing rate even when the
    pipe/muffler resonances dominate the raw spectrum."""
    hi = min(3000, 0.45 * sr)
    e = np.abs(signal.hilbert(band(x, sr, lo=150, hi=hi)))
    n = int(len(e) * esr / sr)
    return signal.resample_poly(e, esr, sr)[:n] if sr % 1 == 0 else np.interp(np.linspace(0, len(e) - 1, n), np.arange(len(e)), e)

def f0_track(x, sr, fmin=6.0, fmax=140.0, win_s=0.7, hop_s=0.1, fcap=1600.0, esr=2000):
    """Firing-frequency track. Score per candidate f = harmonic comb on the whitened
    audio spectrum + harmonic comb on the whitened HF-envelope spectrum; Viterbi path."""
    cands = np.exp(np.arange(math.log(fmin), math.log(fmax), 0.002))  # 0.2 % log grid
    N = int(win_s * sr); H = int(hop_s * sr)
    nfft = 1 << int(math.ceil(math.log2(N * 4))); w = np.hanning(N); df = sr / nfft
    nb = int(fcap / df) + 2
    A = comb_matrix(cands, df, nb, fcap)
    env = hf_envelope(x, sr, esr)
    Ne = int(win_s * esr); He = hop_s * esr
    nffte = 1 << int(math.ceil(math.log2(Ne * 4))); we = np.hanning(Ne); dfe = esr / nffte
    fcape = min(fcap, 0.45 * esr); nbe = int(fcape / dfe) + 2
    Ae = comb_matrix(cands, dfe, nbe, fcape)
    times, rms, SC = [], [], []
    for fi, s in enumerate(range(0, max(1, len(x) - N), H)):
        fr = x[s:s + N]
        if len(fr) < N: break
        rms.append(np.sqrt(np.mean(fr ** 2)) + 1e-12)
        spec = np.abs(np.fft.rfft(fr * w, nfft))[:nb]
        se = int(round(s * esr / sr)); fe = env[se:se + Ne]
        if len(fe) < Ne: fe = np.pad(fe, (0, Ne - len(fe)))
        espec = np.abs(np.fft.rfft((fe - fe.mean()) * we, nffte))[:nbe]
        SC.append(A @ whiten(spec, df) + Ae @ whiten(espec, dfe))
        times.append((s + N / 2) / sr)
    rms = np.array(rms); SC = np.array(SC)
    path = viterbi(SC, step=0.002, hop_s=hop_s)
    f0s = cands[path]; confs = SC[np.arange(len(path)), path]
    return np.array(times), f0s, confs, 20 * np.log10(rms)

def viterbi(SC, step, hop_s, lam=3.0, jump=1.5, maxrate=2.5):
    """Smooth f0 path: maximise sum(score) - lam*|dln f| ; transitions limited to
    |dln f| <= maxrate*hop (ln-units per second, 2.5/s ~ x12 per s) or a global jump costing `jump`."""
    F, C = SC.shape
    W = max(1, int(maxrate * hop_s / step))
    acc = SC[0].copy(); back = np.zeros((F, C), dtype=np.int32)
    offs = np.arange(-W, W + 1)
    for t in range(1, F):
        best = np.full(C, -np.inf); arg = np.zeros(C, dtype=np.int32)
        for o in offs:
            src = np.roll(acc, o) - lam * abs(o) * step
            if o > 0: src[:o] = -np.inf
            elif o < 0: src[o:] = -np.inf
            better = src > best
            best[better] = src[better]; arg[better] = (np.arange(C) - o)[better]
        g = int(np.argmax(acc)); gj = acc[g] - jump
        jm = gj > best
        best[jm] = gj; arg[jm] = g
        acc = best + SC[t]; back[t] = arg
    path = np.zeros(F, dtype=int); path[-1] = int(np.argmax(acc))
    for t in range(F - 1, 0, -1): path[t - 1] = back[t, path[t]]
    return path

def stable_runs(t, f0, conf, lvl, conf_min=1.2, tol=0.08, min_len_s=1.5, hop=0.1, max_gap=3):
    """Runs of voiced frames whose f0 stays within +-tol of the run median (gaps of
    up to max_gap unvoiced frames tolerated)."""
    ok = (conf > conf_min) & (lvl > lvl.max() - 35)
    runs = []; i = 0; n = len(t)
    while i < n:
        if not ok[i]: i += 1; continue
        j = i; gap = 0; k = i + 1; members = [i]
        while k < n:
            if not ok[k]:
                gap += 1
                if gap > max_gap: break
            else:
                med = np.median(f0[members])
                if abs(f0[k] - med) / med > tol: break
                members.append(k); j = k; gap = 0
            k += 1
        if (j - i + 1) * hop >= min_len_s:
            runs.append((i, j, float(np.median(f0[members]))))
        i = j + 1
    return runs

# ---------------------------------------------------------------- segment analysis
def refine_f0(seg, sr, f0):
    nfft = 1 << int(math.ceil(math.log2(len(seg) * 4)))
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), nfft)); df = sr / nfft
    best, bf = -1, f0
    for f in np.linspace(f0 * 0.97, f0 * 1.03, 241):
        ks = np.arange(1, 21)
        v = np.interp(ks * f / df, np.arange(len(spec)), spec).sum()
        if v > best: best, bf = v, f
    return bf, spec, df

def band(x, sr, lo=None, hi=None, order=4):
    if lo and hi: sos = signal.butter(order, [lo, hi], 'bandpass', fs=sr, output='sos')
    elif lo: sos = signal.butter(order, lo, 'highpass', fs=sr, output='sos')
    else: sos = signal.butter(order, hi, 'lowpass', fs=sr, output='sos')
    return signal.sosfiltfilt(sos, x)

def detect_cycles(seg, sr, f0):
    """One marker per firing. Candidates: peaks of the low-passed waveform (both
    polarities) and peaks of the smoothed HF (>150 Hz) envelope = blow-down burst.
    Keep the candidate with the most regular periods (robust MAD) x coverage."""
    P = sr / f0
    lp = band(seg, sr, hi=float(np.clip(3.5 * f0, 40, 400)))
    env = np.abs(signal.hilbert(band(seg, sr, lo=150, hi=min(4000, 0.45 * sr))))
    env = band(env, sr, hi=float(np.clip(2.5 * f0, 20, 250)))
    best = None
    for name, y in (('lp+', lp), ('lp-', -lp), ('hfenv', env)):
        pk, pr = signal.find_peaks(y, distance=int(0.7 * P), prominence=0.15 * np.std(y))
        if len(pk) < 5: continue
        d = np.diff(pk); valid = (d > 0.75 * P) & (d < 1.3 * P)
        if valid.sum() < 4: continue
        Pv = d[valid]; mad = 1.4826 * np.median(np.abs(Pv - np.median(Pv))) / np.median(Pv)
        cover = Pv.sum() / len(seg)
        sc = cover / (mad + 0.01)
        if best is None or sc > best[0]: best = (sc, pk, d, valid, name)
    if best is None:
        return np.array([0]), np.array([]), np.array([], bool), 'none'
    return best[1], best[2], best[3], best[4]

def cycle_matrix(xs, pk, d, valid, M):
    rows = []
    for i in np.where(valid)[0]:
        a = pk[i] - 0.25 * d[i]; b = a + d[i]
        if a < 0 or b >= len(xs[0]) - 1: continue
        tt = np.linspace(a, b, M, endpoint=False)
        rows.append([np.interp(tt, np.arange(len(x)), x) for x in xs])
    if not rows: return None
    return np.array(rows)  # (ncyc, nsig, M)

def nhr_db(C):
    mean = C.mean(axis=0); res = C - mean
    return 10 * math.log10((res ** 2).sum() / max((mean ** 2).sum() * len(C), 1e-20))

def analyse_segment(x, sr, t0, t1, f0_guess, name):
    seg = x[int(t0 * sr):int(t1 * sr)]
    seg = seg - seg.mean()
    f0, spec, df = refine_f0(seg, sr, f0_guess)
    out = dict(name=name, t0=round(t0, 2), t1=round(t1, 2), f0Hz=round(f0, 3),
               rpmIf4StrokeSingle=round(120 * f0), rpmIf2StrokeOr360Twin=round(60 * f0),
               levelDbfsRms=round(20 * math.log10(np.sqrt(np.mean(seg ** 2)) + 1e-12), 1))
    # spectral harmonics
    hs = []
    for k in range(1, 21):
        lo, hi = int((k - 0.25) * f0 / df), int((k + 0.25) * f0 / df) + 1
        hs.append(spec[lo:hi].max() if hi < len(spec) else 1e-12)
    hs = np.array(hs); out['harmonicsSpectral_dB'] = [round(v, 1) for v in 20 * np.log10(hs / hs.max())]
    # sub-harmonic (octave) check: level at (k-0.5) f0 vs k f0, k=1..10
    sub = [spec[int((k - 0.5) * f0 / df - 0.1 * f0 / df):int((k - 0.5) * f0 / df + 0.1 * f0 / df) + 1].max() for k in range(1, 11)]
    out['subharmonicRatio_dB'] = round(20 * math.log10(np.mean(sub) / np.mean(hs[:10])), 1)
    out['octaveCheck'] = ('ok' if out['subharmonicRatio_dB'] < -6 else
                          'AMBIGUOUS: energy between harmonics; true firing f0 may be f0/2')
    # centroid
    p = spec ** 2; fr = np.arange(len(p)) * df
    m = (fr >= 20) & (fr <= min(16000, sr / 2))
    cen = float((fr[m] * p[m]).sum() / p[m].sum())
    out['spectralCentroidHz'] = round(cen, 1); out['centroidOverF0'] = round(cen / f0, 1)
    # band energy split
    def bandE(a, b):
        mm = (fr >= a) & (fr < b); return p[mm].sum()
    tot = bandE(20, min(16000, sr / 2))
    out['bandEnergyPct'] = {k: round(100 * bandE(a, b) / tot, 1) for k, (a, b) in
                            {'20_200': (20, 200), '200_1k': (200, 1000), '1k_4k': (1000, 4000), '4k_16k': (4000, 16000)}.items()}
    # spectral NHR 30 Hz - 2 kHz
    mm = (fr >= 30) & (fr <= 2000)
    ph = ((fr / f0) % 1.0); onl = (np.minimum(ph, 1 - ph) * f0 <= 0.15 * f0)
    out['nhrSpectral_dB_0_2k'] = round(10 * math.log10(p[mm & ~onl].sum() / p[mm & onl].sum()), 1)
    # cycles
    pk, d, valid, pol = detect_cycles(seg, sr, f0)
    out['nCycles'] = int(valid.sum()); out['validCycleFrac'] = round(float(valid.mean()) if len(valid) else 0, 2)
    if valid.sum() >= 4:
        P = d[valid].astype(float)
        out['periodMeanMs'] = round(1000 * P.mean() / sr, 2)
        out['jitterPct'] = round(100 * P.std() / P.mean(), 2)
        out['jitterRobustPct'] = round(100 * 1.4826 * np.median(np.abs(P - np.median(P))) / np.median(P), 2)
        out['cycleMarker'] = pol
        ci = np.where(valid)[0].astype(float)
        if len(P) >= 6:
            fit = np.polyval(np.polyfit(ci, P, 2), ci)
            out['jitterDetrendedPct'] = round(100 * (P - fit).std() / P.mean(), 2)
        dd = np.abs(np.diff(d))[valid[1:] & valid[:-1]]
        out['jitterLocalPct'] = round(100 * dd.mean() / P.mean(), 2) if len(dd) else None
        out['jitterLocalMedianPct'] = round(100 * np.median(dd) / P.mean(), 2) if len(dd) else None
        M = int(round(np.median(P)))
        hp = band(seg, sr, lo=150)
        env = np.abs(signal.hilbert(hp)); env = band(env, sr, hi=min(400, 0.45 * sr))
        sigs = [seg, band(seg, sr, hi=500), band(seg, sr, lo=500, hi=2000),
                band(seg, sr, lo=2000, hi=min(8000, 0.45 * sr)), env]
        C = cycle_matrix(sigs, pk, d, valid, M)
        if C is not None and len(C) >= 4:
            out['nhr_dB'] = {k: round(nhr_db(C[:, i, :]), 1) for i, k in
                             enumerate(['broadband', 'lt500', '500_2k', '2k_8k'])}
            cyc_rms = np.sqrt((C[:, 0, :] ** 2).mean(axis=1))
            out['shimmerPct'] = round(100 * cyc_rms.std() / cyc_rms.mean(), 1)
            mw = C[:, 0, :].mean(axis=0); sd = C[:, 0, :].std(axis=0); me = C[:, 4, :].mean(axis=0)
            hsync = np.abs(np.fft.rfft(mw))[1:21]
            out['harmonicsSync_dB'] = [round(v, 1) for v in 20 * np.log10(hsync / hsync.max() + 1e-9)]
            sc = np.max(np.abs(mw)) or 1
            idx = np.linspace(0, M - 1, 128).astype(int)
            me_n = me / (me.max() or 1)
            out['pulse'] = dict(
                phase0='25% of a cycle before the detected cycle marker', marker=pol,
                meanWave128=[round(v, 3) for v in (mw / sc)[idx]],
                sdWave128=[round(v, 3) for v in (sd / sc)[idx]],
                envHF128=[round(v, 3) for v in me_n[idx]],
                envDuty50=round(float((me_n > 0.5).mean()), 3),
                crestFactor=round(float(np.max(np.abs(mw)) / np.sqrt(np.mean(mw ** 2))), 2),
                posNegPeakRatio=round(float(mw.max() / max(-mw.min(), 1e-12)), 2))
            out['_plot'] = dict(mw=mw / sc, sd=sd / sc, env=me_n)
    out['_spec'] = (fr, p)
    return out

# ---------------------------------------------------------------- main
def main():
    a = sys.argv[1:]
    src, oj, op = a[0], a[1], a[2]
    label = os.path.basename(src); segs_manual = []; fmin, fmax = 6.0, 140.0
    i = 3
    while i < len(a):
        if a[i] == '--label': label = a[i + 1]; i += 2
        elif a[i] == '--seg': segs_manual.append(a[i + 1]); i += 2
        elif a[i] == '--fmin': fmin = float(a[i + 1]); i += 2
        elif a[i] == '--fmax': fmax = float(a[i + 1]); i += 2
        else: raise SystemExit('bad arg ' + a[i])
    x, sr, sr0, ch = decode(src)
    dur = len(x) / sr
    hop = 0.1 if dur < 150 else 0.2
    t, f0, conf, lvl = f0_track(x, sr, fmin, fmax, hop_s=hop)
    voiced = (conf > 1.2) & (lvl > lvl.max() - 35)
    segs = []
    if segs_manual:
        for s in segs_manual:
            parts = s.split(':'); t0, t1 = float(parts[0]), float(parts[1])
            nm = parts[2] if len(parts) > 2 else 'manual'
            m = (t >= t0) & (t <= t1) & voiced
            fg = float(np.median(f0[m])) if m.any() else float(np.median(f0[(t >= t0) & (t <= t1)]))
            segs.append((t0, t1, fg, nm))
    else:
        runs = stable_runs(t, f0, conf, lvl, hop=hop)
        cand = []
        for (i0, j0, fm) in runs:
            L = (j0 - i0 + 1) * hop
            tc = (t[i0] + t[j0]) / 2; span = min(L + 0.9, 4.0)
            cand.append(dict(fm=fm, L=L, t0=max(0, tc - span / 2), t1=min(dur, tc + span / 2)))
        picks = []
        if cand:
            picks.append(('lowest-f0', min(cand, key=lambda c: c['fm'])))
            picks.append(('longest-stable', max(cand, key=lambda c: c['L'])))
            picks.append(('highest-f0', max(cand, key=lambda c: c['fm'])))
        for nm, c in picks:
            dup = False
            for s_ in segs:
                ov = min(s_[1], c['t1']) - max(s_[0], c['t0'])
                if ov > 0.5 * (c['t1'] - c['t0']):
                    dup = True; segs[segs.index(s_)] = (s_[0], s_[1], s_[2], s_[3] + '+' + nm)
            if not dup: segs.append((c['t0'], c['t1'], c['fm'], nm))
        if not segs and voiced.any():
            k = int(np.argmax(np.where(voiced, lvl, -999)))
            segs.append((max(0, t[k] - 1.0), min(dur, t[k] + 1.0), float(f0[k]), 'loudest (no stable run)'))
    results = [analyse_segment(x, sr, s0, s1, fg, nm) for (s0, s1, fg, nm) in segs]
    # whole-file stats
    vf = f0[voiced]
    doc = dict(label=label, file=os.path.basename(src), durationS=round(dur, 2), sampleRateOriginal=sr0,
               sampleRateAnalysed=sr, channelsOriginal=ch,
               method='scripts/analyse_recording.py; firing f0 by whitened harmonic-comb (on minus half-harmonic) over 1 s Hann windows; see docstring',
               f0Summary=dict(voicedFrac=round(float(voiced.mean()), 2),
                              f0MinHz=round(float(vf.min()), 2) if len(vf) else None,
                              f0MedianHz=round(float(np.median(vf)), 2) if len(vf) else None,
                              f0MaxHz=round(float(vf.max()), 2) if len(vf) else None,
                              rpm4sMin=round(120 * float(vf.min())) if len(vf) else None,
                              rpm4sMax=round(120 * float(vf.max())) if len(vf) else None),
               f0Track=dict(hopS=hop, t=[round(v, 2) for v in t], f0Hz=[round(v, 2) for v in f0],
                            conf=[round(v, 2) for v in conf], levelDb=[round(v, 1) for v in lvl]),
               segments=[{k: v for k, v in r.items() if not k.startswith('_')} for r in results])
    with open(oj, 'w') as fh: json.dump(doc, fh, indent=1)
    plot(op, label, x, sr, t, f0, voiced, results, doc)

def plot(op, label, x, sr, t, f0, voiced, results, doc):
    import matplotlib; matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    C1, C2, C3 = '#257de0', '#f47230', '#00b894'
    TXT, TXT2, GRID = '#191919', '#666666', '#e6e6e6'
    plt.rcParams.update({'font.size': 9, 'axes.edgecolor': '#bbbbbb', 'axes.labelcolor': TXT2,
                         'xtick.color': TXT2, 'ytick.color': TXT2, 'axes.titlecolor': TXT,
                         'axes.spines.top': False, 'axes.spines.right': False})
    fig = plt.figure(figsize=(13, 9.5), dpi=100)
    gs = fig.add_gridspec(3, 2, height_ratios=[1.15, 1, 1])
    # 1 spectrogram + f0
    ax = fig.add_subplot(gs[0, :])
    nper = int(0.25 * sr)
    fS, tS, S = signal.spectrogram(x, sr, nperseg=nper, noverlap=int(nper * 0.8), nfft=1 << int(math.ceil(math.log2(nper * 2))))
    m = fS <= 600
    SdB = 10 * np.log10(S[m] + 1e-14)
    ax.pcolormesh(tS, fS[m], SdB, shading='auto', cmap='Greys', vmin=SdB.max() - 70, vmax=SdB.max())
    ax.plot(t[voiced], f0[voiced], '.', color=C2, ms=3, label='firing f0 (track)')
    for r in results:
        ax.axvspan(r['t0'], r['t1'], color=C1, alpha=0.15)
        ax.text(r['t0'], 580, r['name'], color=TXT, fontsize=8, va='top')
    ax.set_ylim(0, 600); ax.set_ylabel('Hz'); ax.set_xlabel('time (s)')
    fs = doc['f0Summary']
    ax.set_title(f"{label}  |  firing f0 {fs['f0MinHz']}-{fs['f0MaxHz']} Hz  ->  {fs['rpm4sMin']}-{fs['rpm4sMax']} rpm if 4-stroke single  (spectrogram 0-600 Hz; shaded = analysed segments)", loc='left')
    ax.legend(loc='upper right', frameon=False)
    main = results[0] if results else None
    for r in results:
        if 'longest' in r['name']: main = r
    if main is None:
        fig.savefig(op); return
    # 2 harmonic envelope
    ax = fig.add_subplot(gs[1, 0])
    k = np.arange(1, 21)
    if 'harmonicsSync_dB' in main:
        ax.bar(k - 0.2, np.array(main['harmonicsSync_dB']) + 60, 0.38, bottom=-60, color=C1, label='cycle-synchronous mean')
    ax.bar(k + 0.2, np.array(main['harmonicsSpectral_dB']) + 60, 0.38, bottom=-60, color=C2, label='long-window spectrum')
    ax.set_ylim(-60, 2); ax.set_xticks(k); ax.set_xlabel('firing harmonic k'); ax.set_ylabel('dB re strongest')
    ax.grid(axis='y', color=GRID); ax.set_axisbelow(True)
    ax.set_title(f"harmonic envelope: '{main['name']}' {main['t0']}-{main['t1']} s, f0 {main['f0Hz']} Hz", loc='left', fontsize=8.5)
    ax.legend(frameon=False, loc='upper right')
    # 3 pulse shape
    ax = fig.add_subplot(gs[1, 1])
    if '_plot' in main:
        pp = main['_plot']; ph = np.linspace(0, 1, len(pp['mw']), endpoint=False)
        ax.fill_between(ph, pp['mw'] - pp['sd'], pp['mw'] + pp['sd'], color=C1, alpha=0.18, lw=0, label='mean +-1 sd')
        ax.plot(ph, pp['mw'], color=C1, lw=2, label='mean cycle waveform')
        ax.plot(ph, pp['env'], color=C2, lw=2, label='HF (>150 Hz) envelope')
        ax.set_title(f"pulse over one firing cycle ({main['nCycles']} cyc, marker {main.get('cycleMarker')}; jitter robust {main.get('jitterRobustPct')} % (sd {main.get('jitterPct')} %), shimmer {main.get('shimmerPct')} %)", loc='left', fontsize=8.5)
        ax.legend(frameon=False, loc='lower right', fontsize=8)
    ax.set_xlabel('cycle phase'); ax.set_ylabel('normalised amplitude'); ax.grid(color=GRID); ax.set_axisbelow(True)
    # 4 segment spectra
    ax = fig.add_subplot(gs[2, :])
    cols = [C1, C2, C3]
    for r, c in zip(results, cols):
        fr, p = r['_spec']
        mm = (fr > 5) & (fr < 3000)
        pdB = 10 * np.log10(p[mm] + 1e-20)
        sm = np.convolve(pdB, np.ones(5) / 5, mode='same')
        ax.plot(fr[mm], sm - sm.max(), color=c, lw=1.2,
                label=f"{r['name']} f0 {r['f0Hz']} Hz, centroid {r['spectralCentroidHz']:.0f} Hz, NHR {r.get('nhr_dB', {}).get('broadband')} dB")
    ax.set_xscale('log'); ax.set_xlim(5, 3000); ax.set_ylim(-80, 3)
    ax.set_xlabel('Hz (log)'); ax.set_ylabel('dB re peak'); ax.grid(color=GRID, which='both'); ax.set_axisbelow(True)
    ax.set_title('segment power spectra (smoothed; dB re each segment peak)', loc='left'); ax.legend(frameon=False, fontsize=8, loc='upper right')
    fig.tight_layout(); fig.savefig(op); plt.close(fig)

if __name__ == '__main__':
    main()
