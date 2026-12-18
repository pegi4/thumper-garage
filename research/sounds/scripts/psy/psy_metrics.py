#!/usr/bin/env python3
"""Deterministic psychoacoustic metrics for one audio segment (model render or reference recording).

Run with the dedicated venv (MoSQITo 1.2.1, Apache-2.0; see research/sounds/PSY-METRICS.md §1):
  systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0 \
    tools/.psy-venv/bin/python -I research/sounds/scripts/psy/psy_metrics.py <audio> [--ss S] [--dur S]
        [--rpm RPM --fpr F --mpr M] [--quick] [--out result.json]

Audio files are read by soundfile (WAV/FLAC) or decoded by ffmpeg (anything else, e.g. the local-only YouTube
webm/mp4 files, which are untrusted data: only ffmpeg touches them, nothing is executed from their directory).

Matched chain (identical for renders and recordings, so only the SHAPE of the sound is compared, never the
uncalibrated recording level):
  mono 48 kHz -> 2nd-order Butterworth high-pass 50 Hz -> 4th-order low-pass 15 kHz (AAC/Opus band edge)
  -> scaled to REF_DBA = 75 dB(A) SPL (A-weighted RMS, 20 uPa reference) and treated as Pa, free field.

Metrics (all from the chained signal unless noted):
  loudness     Zwicker time-varying loudness, ISO 532-1:2017 (mosqito loudness_zwtv): N5, N10, N50, N95, Nmean
               [sone], Ndyn = N5/N50, specific loudness time-mean on 24 one-Bark bands (sone/Bark) and its share
               (% of total), z50 = Bark at which the cumulative specific loudness reaches 50 %.
  sharpness    DIN 45692 weighting from the same N(t), N'(t) (mosqito sharpness_din_from_loudness): S median, S5,
               S mean [acum].
  roughness    Daniel & Weber 1997 (mosqito roughness_dw, 200 ms frames): Rdw mean/median [asper], specific
               roughness peak Bark; ECMA-418-2 (2nd ed.) hearing-model roughness (mosqito roughness_ecma):
               R418 = 90th percentile of R(t) [asper_HMS], computed on 1.5 s blocks (memory) (skipped with --quick).
  fluctuation  NOT in MoSQITo 1.2.1 and not standardised there.  Fproxy = 0.008 * sum_z dL_z / (fm_z/4 + 4/fm_z)
               (Fastl & Zwicker eq. 10.2 shape) with dL_z = (10/0.23) log10(N'_p95 / N'_p5) per Bark band (a
               loudness-derived masking-depth proxy, capped at 30 dB) and fm_z = the strongest 0.5-20 Hz modulation
               of that band.  Uncalibrated "vacil-like" number: compare model vs real only.
  tonality     ECMA-418-1 (3rd ed.) tone-to-noise ratio and prominence ratio for a stationary signal (mosqito
               tnr_ecma_st / pr_ecma_st, all detected tones): total TNR, total PR, top tones (f, TNR, prominent).
               ECMA-418-2 (Sottek hearing-model) tonality is not in MoSQITo 1.2.1.
  order grid   (needs rpm + mpr) our own fixed-line test. Everything periodic with the engine cycle lies on the
               grid k * fc (fc = cycle frequency = rpm * mpr / 60, refined on the segment itself) and moves with the
               revs.  Narrow peaks of the Welch PSD (-6 dB width <= 3 Hz,    >= 8 dB above the median of +-1/6
               octave, 80-8000 Hz) are classified with the measured rpm wobble w (std of 1 s fc estimates / fc):
               'fixed'  if f * w > 4 Hz (an order line there would wander by more than 4 Hz, so a <= 3 Hz peak does
                        not follow the revs) or, when the grid is steady and resolvable, |k - round k| >= 0.3;
               'order'  if steady and |k - round k| < 0.15; else 'ambiguous'.
               Welch PSD: 1 s Hann frames, 75 % overlap (1 Hz bins, width test <= 3 bins); segments < 3 s are
               skipped (too few frames: periodogram noise peaks would pass the prominence test).
               Fixed narrow tones = ringing that does not follow the revs (high-Q resonance excited by noise /
               cycle-to-cycle variation, or an external whine).  fixedPct = power in fixed-tone bins re the 80-8000 Hz
               power [%]; fixedMaxPromDb = prominence of the strongest; fixedTop lists them.
  band/cycle   research/sounds/scripts/yt/idx/idx_measure.measure() on the UNCHAINED signal at 24 kHz (same code
               path as research/sounds/yt/analysis/model-gap.json): rpm, band tilt, centroid, crest, crest999,
               jitDet / jitLoc (period jitter %), eJit (per-firing energy spread %).
"""
import argparse, json, math, os, subprocess, sys, warnings
import numpy as np
from scipy import signal as sps

warnings.filterwarnings('ignore')
os.environ.setdefault('MPLBACKEND', 'Agg')  # mosqito imports matplotlib.pyplot at import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'yt', 'idx'))  # our own scripts only
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'yt'))

VERSION = 'psy-1'
GRID_VERSION = 'grid-4'  # order-grid / fixed-tone block (re-run alone with --grid-only)
FS = 48000
REF_DBA = 75.0
HP_HZ, LP_HZ = 50.0, 15000.0
P0 = 2e-5


# ---------------------------------------------------------------- audio in

def load(path, ss=None, dur=None, fs=FS):
    """Mono float64 at fs.  WAV/FLAC via soundfile, everything else via ffmpeg (decode only)."""
    ext = os.path.splitext(path)[1].lower()
    if ext in ('.wav', '.flac'):
        import soundfile as sf
        info = sf.info(path)
        a = int(round((ss or 0) * info.samplerate))
        b = None if dur is None else a + int(round(dur * info.samplerate))
        x, sr = sf.read(path, start=a, stop=b, dtype='float64', always_2d=True)
        x = x.mean(1)
        if sr != fs:
            g = math.gcd(int(sr), fs)
            x = sps.resample_poly(x, fs // g, int(sr) // g)
        return x
    pre = (['-ss', str(ss)] if ss is not None else []) + (['-t', str(dur)] if dur is not None else [])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin'] + pre + ['-i', path, '-vn', '-ac', '1', '-ar', str(fs),
                          '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def a_weight_sos(fs=FS):
    """IEC 61672 A-weighting as an SOS filter (bilinear transform of the analogue prototype)."""
    f1, f2, f3, f4 = 20.598997, 107.65265, 737.86223, 12194.217
    z = [0, 0, 0, 0]
    p = [-2 * np.pi * f1, -2 * np.pi * f1, -2 * np.pi * f4, -2 * np.pi * f4, -2 * np.pi * f2, -2 * np.pi * f3]
    k = (2 * np.pi * f4) ** 2 * 10 ** (1.9997 / 20)
    zd, pd, kd = sps.bilinear_zpk(z, p, k, fs)
    return sps.zpk2sos(zd, pd, kd)


_AW = None


def chain(x, fs=FS, ref_dba=REF_DBA):
    """Matched band-limit + A-weighted level normalisation -> Pa."""
    global _AW
    x = x - np.mean(x)
    x = sps.sosfilt(sps.butter(2, HP_HZ, 'highpass', fs=fs, output='sos'), x)
    x = sps.sosfiltfilt(sps.butter(4, LP_HZ, 'lowpass', fs=fs, output='sos'), x)
    if _AW is None: _AW = a_weight_sos(fs)
    xa = sps.sosfilt(_AW, x)
    rms_a = math.sqrt(float(np.mean(xa[int(0.1 * fs):] ** 2))) + 1e-30
    return x * (P0 * 10 ** (ref_dba / 20) / rms_a)


# ---------------------------------------------------------------- metrics

def _r(v, n=3):
    if v is None: return None
    v = np.asarray(v, float).ravel()
    if v.size == 0: return None
    v = float(v[0])
    return None if not math.isfinite(v) else round(v, n)


def loudness_block(x, fs):
    from mosqito.sq_metrics import loudness_zwtv, sharpness_din_from_loudness
    N, Ns, bark, t = loudness_zwtv(x, fs, field_type='free')
    keep = t >= 0.2  # skip the filter start-up
    N, Ns, t = N[keep], Ns[:, keep], t[keep]
    S = np.asarray(sharpness_din_from_loudness(N, Ns, weighting='din'))
    if S.ndim > 1: S = S[0]
    S = S.astype(float)
    # 24 one-Bark bands (bark axis is 0.1 .. 24.0 in 0.1 steps; sone/Bark * 0.1 Bark per bin)
    Nb = np.zeros((24, Ns.shape[1]))
    for z in range(24):
        m = (bark > z) & (bark <= z + 1 + 1e-9)
        Nb[z] = Ns[m].sum(0) * 0.1
    nbm = Nb.mean(1)
    share = 100 * nbm / (nbm.sum() + 1e-30)
    cum = np.cumsum(nbm) / (nbm.sum() + 1e-30)
    z50 = float(np.interp(0.5, cum, np.arange(1, 25)))
    # fluctuation proxy (see header)
    dt = float(np.median(np.diff(t))) if len(t) > 2 else 0.002
    fsl = 1.0 / dt
    F = 0.0; fms = []
    for z in range(24):
        e = Nb[z]
        if e.mean() <= 0.01 * Nb.sum(0).mean(): continue  # bands below 1 % of the total loudness
        p95, p5 = np.percentile(e, 95), np.percentile(e, 5)
        dL = min(30.0, (10 / 0.23) * math.log10((p95 + 1e-9) / (p5 + 1e-9)))
        ee = (e - e.mean()) * np.hanning(len(e))
        nfft = 1 << int(math.ceil(math.log2(len(ee) * 4)))
        M = np.abs(np.fft.rfft(ee, nfft)); fm_ax = np.arange(len(M)) * fsl / nfft
        sel = (fm_ax >= 0.5) & (fm_ax <= 20)
        if not sel.any(): continue
        fm = float(fm_ax[sel][np.argmax(M[sel])]); fms.append(fm)
        F += dL / (fm / 4 + 4 / fm)
    F *= 0.008
    return dict(
        N5=_r(np.percentile(N, 95)), N10=_r(np.percentile(N, 90)), N50=_r(np.percentile(N, 50)),
        N95=_r(np.percentile(N, 5)), Nmean=_r(N.mean()), Ndyn=_r(np.percentile(N, 95) / (np.percentile(N, 50) + 1e-9)),
        Nspec24=[_r(v, 4) for v in nbm], NshareBark=[_r(v, 2) for v in share], z50=_r(z50, 2),
        S=_r(np.median(S)), S5=_r(np.percentile(S, 95)), Smean=_r(S.mean()),
        Fproxy=_r(F, 4), FmodHz=_r(np.median(fms) if fms else None, 2))


def roughness_block(x, fs, quick=False):
    from mosqito.sq_metrics import roughness_dw
    R, Rs, bark, _t = roughness_dw(x, fs, overlap=0.0)
    R = np.asarray(R, float); Rs = np.asarray(Rs, float)
    out = dict(Rdw=_r(R.mean()), RdwMed=_r(np.median(R)), RdwPeakBark=_r(bark[int(np.argmax(Rs.mean(1)))], 1))
    if not quick:
        from mosqito.sq_metrics import roughness_ecma
        # mosqito's ECMA-418-2 roughness needs ~0.45 GB per second of signal: run it on 1.5 s blocks (each block
        # skips its own first 0.3 s, as the standard does) and take the 90th percentile of the pooled R(t)
        try:
            n = int(1.5 * fs); pooled = []
            for a in range(0, max(1, len(x) - n + 1), n):
                r = roughness_ecma(x[a:a + n], fs)
                Rt, tt = np.asarray(r[1], float), np.asarray(r[4], float)
                pooled.append(Rt[tt >= 0.3] if len(tt) == len(Rt) else Rt)
            pooled = np.concatenate(pooled)
            out['R418'] = _r(np.percentile(pooled, 90))
        except Exception as e:  # noqa: BLE001
            out['R418err'] = str(e)[:120]
    return out


def tonality_block(x, fs, fc=None, ntop=5):
    from mosqito.sq_metrics import tnr_ecma_st, pr_ecma_st
    out = {}
    try:
        t_tnr, tnr, prom, fr = tnr_ecma_st(x, fs, prominence=False)
        tnr = np.atleast_1d(np.asarray(tnr, float)); prom = np.atleast_1d(np.asarray(prom, bool)); fr = np.atleast_1d(np.asarray(fr, float))
        o = np.argsort(-tnr)[:ntop]
        tones = []
        for i in o:
            d = dict(f=_r(fr[i], 1), tnr=_r(tnr[i], 1), prominent=bool(prom[i]))
            if fc: d['order'] = _r(fr[i] / fc, 2)
            tones.append(d)
        out.update(TNRtot=_r(t_tnr, 1), nTonesTNR=int(len(tnr)), nProminentTNR=int(np.sum(prom)), tonesTNR=tones)
    except Exception as e:  # noqa: BLE001
        out['TNRerr'] = str(e)[:120]
    try:
        t_pr, pr, prom2, _fr2 = pr_ecma_st(x, fs, prominence=False)
        out.update(PRtot=_r(t_pr, 1), nProminentPR=int(np.sum(np.atleast_1d(prom2))))
    except Exception as e:  # noqa: BLE001
        out['PRerr'] = str(e)[:120]
    return out


def refine_fc(x, fs, fc0, fmax=1500.0, span=0.012, n=1201):
    """Cycle frequency refined on the whitened full-segment spectrum (harmonic sum up to fmax)."""
    nfft = 1 << int(math.ceil(math.log2(len(x) * 2)))
    X = np.abs(np.fft.rfft(x * np.hanning(len(x)), nfft)); df = fs / nfft
    L = np.log(X + 1e-12)
    w = max(3, int(round(min(40.0, 2 * fc0) / df)))
    from scipy.ndimage import uniform_filter1d
    W = np.maximum(0, L - uniform_filter1d(L, 2 * w + 1))
    cands = fc0 * np.linspace(1 - span, 1 + span, n)
    K = max(4, int(fmax // fc0))
    ks = np.arange(1, K + 1)
    v = np.interp(np.outer(cands, ks) / df, np.arange(len(W)), W).sum(1)
    return float(cands[int(np.argmax(v))])


def fc_wobble(x, fs, fc, frame=1.0, hop=0.5):
    """Relative std of the per-frame cycle frequency (1 s frames), for the grid-resolvability test."""
    n = int(frame * fs); h = int(hop * fs); est = []
    for a in range(0, len(x) - n + 1, h):
        try: est.append(refine_fc(x[a:a + n], fs, fc, fmax=min(800.0, 40 * fc), span=0.05, n=201))
        except Exception: pass  # noqa: E722
    if len(est) < 3: return None
    est = np.array(est)
    return float(np.std(est) / np.mean(est))


def classify_line(fp, fc, wob, df=1.0):
    """'fixed' / 'order' / 'ambiguous' for a narrow line at fp (see header)."""
    k = fp / fc; dk = abs(k - round(k))
    smearHz = fp * (wob if wob is not None else 0.0)  # std of an order line's frequency over the segment
    if smearHz > 4.0:
        cls = 'fixed'  # an order line here would wander by > 4 Hz (std) with the revs; this peak is <= 3 Hz wide
    elif fc >= 4 * df and smearHz < 0.15 * fc:
        cls = 'order' if dk < 0.15 else ('fixed' if dk >= 0.3 else 'ambiguous')
    else:
        cls = 'ambiguous'
    return cls, k, dk, smearHz


def order_grid_block(x, fs, rpm, mpr):
    if len(x) < 3 * fs:  # < 9 Welch frames: single-periodogram noise peaks would pass the 10 dB test
        return dict(version=GRID_VERSION, skipped='segment < 3 s')
    fc0 = rpm * mpr / 60.0
    fc = refine_fc(x, fs, fc0)
    wob = fc_wobble(x, fs, fc)
    f, P = sps.welch(x, fs, window='hann', nperseg=int(fs), noverlap=int(0.75 * fs), detrend='constant')
    band = (f >= 80) & (f <= 8000)
    Ptot = P[band].sum() + 1e-30
    LdB = 10 * np.log10(P + 1e-30)
    df = f[1] - f[0]
    idx = np.where(band)[0]
    tones = []
    for i in idx[1:-1]:
        if not (LdB[i] > LdB[i - 1] and LdB[i] >= LdB[i + 1]): continue
        half = max(15.0, f[i] * (2 ** (1 / 12) - 1) * 2)  # +-1/6 octave
        a, b = np.searchsorted(f, f[i] - half), np.searchsorted(f, f[i] + half)
        bg = np.median(LdB[a:b])
        prom = LdB[i] - bg
        if prom < 8: continue
        # narrow: -6 dB width <= 3 bins (1 Hz bins, Hann: a stationary sine is 1-3 bins wide at -6 dB)
        lo = i
        while lo > 0 and LdB[lo] > LdB[i] - 6 and i - lo <= 6: lo -= 1
        hi = i
        while hi < len(LdB) - 1 and LdB[hi] > LdB[i] - 6 and hi - i <= 6: hi += 1
        width = (hi - lo - 1) * df
        if width > 3 * df + 1e-9: continue
        # parabolic peak frequency
        y0, y1, y2 = LdB[i - 1], LdB[i], LdB[i + 1]
        den = y0 - 2 * y1 + y2
        fp = f[i] + (0.5 * (y0 - y2) / den * df if den != 0 else 0)
        cls, k, dk, smearHz = classify_line(fp, fc, wob, df)
        pw = P[max(0, i - 2):i + 3].sum()
        tones.append(dict(f=round(float(fp), 1), promDb=round(float(prom), 1), order=round(float(k), 2),
                          dOrder=round(float(dk), 2), smearHz=round(float(smearHz), 2), cls=cls, pct=100 * float(pw) / Ptot))
    off = [t for t in tones if t['cls'] == 'fixed']
    off.sort(key=lambda t: -t['promDb'])
    ords = [t for t in tones if t['cls'] == 'order']
    return dict(version=GRID_VERSION, fcHz=_r(fc, 4), rpmGrid=_r(fc * 60 / mpr, 1), fcWobblePct=_r(100 * wob, 3) if wob is not None else None,
                nNarrow=len(tones), nOrderTones=len(ords), nFixed=len(off),
                nAmbiguous=sum(1 for t in tones if t['cls'] == 'ambiguous'),
                fixedPct=_r(sum(t['pct'] for t in off), 4),
                fixedMaxPromDb=_r(off[0]['promDb'], 1) if off else 0.0,
                fixedTop=[{k: (round(v, 4) if k == 'pct' else v) for k, v in t.items()} for t in off[:6]])


def band_cycle_block(x48, rpm, fpr, mpr):
    from idx_measure import measure  # research/sounds/scripts/yt/idx (numpy only)
    g = math.gcd(48000, 24000)
    x24 = sps.resample_poly(x48, 24000 // g, 48000 // g)
    m = measure(x24, rpm * fpr / 60, fpr, mpr, 0.05)
    keep = ('rpm', 'fFireHz', 'centroidHz', 'centroid200Hz', 'bandsRe200', 'lfRe200', 'bandsReTotal', 'crest', 'crest999',
            'nCycles', 'marker', 'jitDet', 'jitLoc', 'eJit')
    return {k: m[k] for k in keep if k in m}


def analyse(x, fs=FS, rpm=None, fpr=None, mpr=None, quick=False):
    """x: raw mono signal at fs (any gain). Returns the full metric dict."""
    if fs != FS:
        g = math.gcd(int(fs), FS); x = sps.resample_poly(x, FS // g, int(fs) // g)
    out = dict(version=VERSION, durS=round(len(x) / FS, 3),
               levelDbfs=round(10 * math.log10(float(np.mean((x - x.mean()) ** 2)) + 1e-20), 1))
    if rpm and fpr and mpr:
        try:
            bc = band_cycle_block(x, rpm, fpr, mpr); out['cycle'] = bc
            rpm = bc.get('rpm') or rpm
        except Exception as e:  # noqa: BLE001
            out['cycleErr'] = str(e)[:160]
    xc = chain(x)
    out['loud'] = loudness_block(xc, FS)
    out['rough'] = roughness_block(xc, FS, quick)
    fc = rpm * mpr / 60 if (rpm and mpr) else None
    out['tonal'] = tonality_block(xc, FS, fc)
    if rpm and mpr: grid_into(out, xc, rpm, mpr)
    return out


def grid_into(out, xc, rpm, mpr):
    out.pop('gridErr', None)
    try:
        g = order_grid_block(xc, FS, rpm, mpr); out['grid'] = g
        if 'fcHz' not in g: return
        wob = (g['fcWobblePct'] or 0) / 100
        for t in out.get('tonal', {}).get('tonesTNR', []):  # same fixed-vs-order test for the ECMA-418-1 tones
            c, k, dk, _sm = classify_line(t['f'], g['fcHz'], wob)
            t['order'] = _r(k, 2); t['cls'] = c
    except Exception as e:  # noqa: BLE001
        out['gridErr'] = str(e)[:160]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('audio'); ap.add_argument('--ss', type=float); ap.add_argument('--dur', type=float)
    ap.add_argument('--rpm', type=float); ap.add_argument('--fpr', type=float); ap.add_argument('--mpr', type=float)
    ap.add_argument('--quick', action='store_true'); ap.add_argument('--out')
    ap.add_argument('--grid-only', action='store_true', help='recompute only the order-grid block of an existing --out file')
    a = ap.parse_args()
    x = load(a.audio, a.ss, a.dur)
    if a.grid_only:
        r = json.load(open(a.out))
        rpm = (r.get('cycle') or {}).get('rpm') or a.rpm
        if rpm and a.mpr: grid_into(r, chain(x), rpm, a.mpr)
        with open(a.out + '.tmp', 'w') as fh: json.dump(r, fh, indent=1)
        os.replace(a.out + '.tmp', a.out)
        return
    r = analyse(x, FS, a.rpm, a.fpr, a.mpr, a.quick)
    r['file'] = a.audio; r['ss'] = a.ss; r['dur'] = a.dur
    s = json.dumps(r, indent=1)
    if a.out:
        with open(a.out + '.tmp', 'w') as fh: fh.write(s)
        os.replace(a.out + '.tmp', a.out)
    print(s)


if __name__ == '__main__':
    main()
