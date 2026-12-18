"""Two cheap checks behind research/sounds/AI-LISTEN-BASELINE.md (ai-listen-baseline, 2026-12-18).

Runs on the clips tools/ai-listen.mjs prepared (render and real side through the SAME chain: mono, 50 Hz high-pass,
16 kHz, -23 LUFS, <= 8 s), so no YouTube audio is decoded here.

  systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0 \
    tools/.psy-venv/bin/python -I research/sounds/scripts/ai-listen/baseline_extra.py \
    build/ai-listen/baseline-spec/clips research/sounds/yt/analysis/psy-gap.json \
    research/sounds/yt/analysis/ai-listen-baseline-metrics.json

1. bankLines: spectral peaks (Welch, ~1 Hz bins) within +-45 Hz of the shared 4-stroke modal-bank frequencies in
   src/audio/physical/model.js (head 2350/3420/4780/6150 Hz, clutch basket 1180/1760/2630/3720 Hz) that stand
   >= 10 dB above the median of +-1/6 octave. Width = -6 dB width in Hz. In follow-mode (steady rpm) renders a 3 Hz
   wide hit is usually just an engine order, so only the free-running idles prove a FIXED line (wide, 15-90 Hz,
   and at the same frequency for bikes at different rpm).
2. hfLock: how periodic the loudness envelope is. Band 2-6 kHz (and 0.5-2 kHz) -> Hilbert envelope -> 300 Hz
   low-pass; share of the envelope variance (0.5 Hz .. 6.5 f_fire) that sits on firing harmonics k*f_fire
   (k = 1..6, +-max(0.6 Hz, 2 %)). 1 = every firing identical (machine), ~0 = envelope not locked to firing.
   contrast = std/mean of the envelope. f_fire from psy-gap.json (real window / model render).
"""
import sys, os, json, glob
import numpy as np, soundfile as sf
from scipy.signal import welch, butter, sosfiltfilt, hilbert

BANK = {'clutch': [1180, 1760, 2630, 3720], 'head': [2350, 3420, 4780, 6150]}


def bank_lines(x, sr):
    nper = min(len(x) // 3, sr)
    fr, P = welch(x, sr, nperseg=nper, noverlap=nper // 2)
    L = 10 * np.log10(P + 1e-20)
    df = fr[1] - fr[0]
    out = []
    for grp, fl in BANK.items():
        for f0 in fl:
            best = None
            for i in np.where((fr > f0 - 45) & (fr < f0 + 45))[0]:
                if not (L[i] >= L[i - 1] and L[i] >= L[i + 1]):
                    continue
                sel = (fr >= fr[i] * 2 ** (-1 / 6)) & (fr <= fr[i] * 2 ** (1 / 6))
                prom = L[i] - np.median(L[sel])
                if prom < 10:
                    continue
                j = i
                while j > 0 and L[j] > L[i] - 6: j -= 1
                k = i
                while k < len(fr) - 1 and L[k] > L[i] - 6: k += 1
                c = {'bank': grp, 'nominalHz': f0, 'f': round(float(fr[i]), 1), 'promDb': round(float(prom), 1), 'widthHz': round(float((k - j) * df), 1)}
                if best is None or c['promDb'] > best['promDb']:
                    best = c
            if best:
                out.append(best)
    return out


def env_lock(x, sr, f0, lo, hi):
    e = np.abs(hilbert(sosfiltfilt(butter(4, [lo, hi], 'bandpass', fs=sr, output='sos'), x)))
    e = sosfiltfilt(butter(4, 300, 'low', fs=sr, output='sos'), e)[::16]
    fs2 = sr / 16
    ez = e - e.mean()
    n = min(len(ez), int(fs2 * 4))
    fr, P = welch(ez, fs2, nperseg=n, noverlap=n // 2)
    top = min(6.5 * f0, 200)
    tot = P[(fr > 0.5) & (fr < top)].sum()
    lock = 0.0
    for k in range(1, 7):
        fk = k * f0
        if fk > top: break
        w = max(0.6, 0.02 * fk)
        lock += P[(fr > fk - w) & (fr < fk + w)].sum()
    return {'lock': round(float(lock / tot), 3), 'contrast': round(float(e.std() / e.mean()), 3)}


def main():
    clips, psy, out = sys.argv[1:4]
    items = {it['key']: it for it in json.load(open(psy))['items']}
    res = {'generated': '2026-12-18', 'clips': clips, 'items': {}}
    for key, it in sorted(items.items()):
        r = {}
        for role, side in (('real', 'real'), ('render', 'model')):
            p = os.path.join(clips, f'{key}__{role}.wav')
            if not os.path.exists(p):
                continue
            x, sr = sf.read(p)
            if x.ndim > 1: x = x.mean(1)
            f0 = it[side]['cycle'].get('fFireHz')
            d = {'durS': round(len(x) / sr, 2), 'fFireHz': f0}
            if len(x) >= 2.5 * sr:
                d['bankLines'] = bank_lines(x, sr)
            if f0:
                d['hfLock'] = env_lock(x, sr, f0, 2000, 6000)
                d['midLock'] = env_lock(x, sr, f0, 500, 2000)
            r[role] = d
        if r:
            r['kind'] = it['kind']; r['renderMode'] = it['render'].get('mode')
            res['items'][key] = r
    json.dump(res, open(out, 'w'), indent=1)
    for key, r in res['items'].items():
        def s(d):
            if not d: return '-'
            bl = d.get('bankLines')
            wide = [b for b in (bl or []) if b['widthHz'] >= 10]
            return f"lines {len(bl) if bl is not None else '-'} (wide {len(wide)}) hfLock {d.get('hfLock', {}).get('lock', '-')}"
        print(key[:26].ljust(26), r['kind'].ljust(8), 'REAL', s(r.get('real')).ljust(32), 'RENDER', s(r.get('render')))


if __name__ == '__main__':
    main()
