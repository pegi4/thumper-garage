#!/usr/bin/env python3
"""Known-answer checks for psy_metrics.py (reference stimuli of the standards + our fixed-tone detector).
  systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0 tools/.psy-venv/bin/python -I \
    research/sounds/scripts/psy/psy_selftest.py [render.wav]
Prints one line per check with the expected value; exit code 1 if a check is outside its tolerance."""
import os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import psy_metrics as P  # noqa: E402
from mosqito.sq_metrics import loudness_zwtv, sharpness_din_from_loudness, roughness_dw  # noqa: E402

FS = P.FS
t = np.arange(int(2.0 * FS)) / FS
fail = 0


def check(name, got, lo, hi, note=''):
    global fail
    ok = lo <= got <= hi
    fail += not ok
    print(f"{'ok  ' if ok else 'FAIL'} {name}: {got:.3f} (expected {lo}..{hi}) {note}")


def pa(x, db):
    return x / np.sqrt(np.mean(x ** 2)) * P.P0 * 10 ** (db / 20)


# 1 kHz tone at 40 dB SPL = 1 sone (ISO 532-1 definition)
N, Ns, _b, tt = loudness_zwtv(pa(np.sin(2 * np.pi * 1000 * t), 40), FS)
check('loudness 1 kHz 40 dB [sone]', float(np.median(N[tt > 0.5])), 0.9, 1.1)
# DIN 45692 reference: narrow-band noise 1 kHz (920-1080 Hz) at 60 dB = 1 acum
rng = np.random.default_rng(1)
X = np.fft.rfft(rng.standard_normal(len(t))); f = np.fft.rfftfreq(len(t), 1 / FS)
X[(f < 920) | (f > 1080)] = 0
nb = pa(np.fft.irfft(X, len(t)), 60)
N, Ns, _b, tt = loudness_zwtv(nb, FS)
S = np.asarray(sharpness_din_from_loudness(N, Ns, 'din')); S = S[0] if S.ndim > 1 else S
check('sharpness NB noise 1 kHz 60 dB [acum]', float(np.median(S[tt > 0.5])), 0.9, 1.1)
# Daniel & Weber reference: 1 kHz tone 60 dB, 100 % AM at 70 Hz = 1 asper
am = pa((1 + np.sin(2 * np.pi * 70 * t)) * np.sin(2 * np.pi * 1000 * t), 60)
R = roughness_dw(am, FS, overlap=0)[0]
check('roughness 1 kHz AM 70 Hz 60 dB [asper]', float(np.mean(R)), 0.85, 1.15)
# chain: A-weighted normalisation is level-independent
x1 = P.chain(am); x2 = P.chain(am * 37.0)
check('chain level independence [max |diff| Pa]', float(np.max(np.abs(x1 - x2))), 0, 1e-9)

# fixed-tone detector on a render (default: an idle render of the YouTube index)
wav = sys.argv[1] if len(sys.argv) > 1 else 'build/yt-index-renders/12_xr650l_xT-QeX5lLBM.wav'
if os.path.exists(wav):
    x = P.load(wav, 3, 4)
    base = P.order_grid_block(P.chain(x), FS, 1690, 0.5)
    tone = 0.1 * np.std(x) * np.sin(2 * np.pi * 2345 * np.arange(len(x)) / FS)
    g = P.order_grid_block(P.chain(x + tone), FS, 1690, 0.5)
    hit = any(abs(tn['f'] - 2345) < 1.5 for tn in g['fixedTop'])
    check('fixed-tone detector finds an injected 2345 Hz line (-20 dB re signal RMS)', float(hit), 1, 1,
          f"(base {base['nFixed']} fixed, with tone {g['nFixed']})")
    weak = 0.03 * np.std(x) * np.sin(2 * np.pi * 2345 * np.arange(len(x)) / FS)
    g = P.order_grid_block(P.chain(x + weak), FS, 1690, 0.5)
    print(f"info -30 dB 2345 Hz line found as fixed: {any(abs(tn['f'] - 2345) < 1.5 for tn in g['fixedTop'])}")
cruise = 'build/yt-index-renders/22_dr650se_Iem3NHPksfI.wav'  # follow mode: rpm dead steady, sharp order lines
if os.path.exists(cruise):
    x = P.load(cruise, 2, 6)
    base = P.order_grid_block(P.chain(x), FS, 5246, 0.5)
    check('steady cruise render: no order line misread as fixed', float(base['nFixed']), 0, 0,
          f"({base['nOrderTones']} narrow order lines, wobble {base['fcWobblePct']} %)")
    foff = 28.5 * base['fcHz']  # exactly between two orders
    g = P.order_grid_block(P.chain(x + 0.1 * np.std(x) * np.sin(2 * np.pi * foff * np.arange(len(x)) / FS)), FS, 5246, 0.5)
    check(f'steady cruise render: a line between orders ({foff:.1f} Hz, -20 dB) is fixed',
          float(any(abs(tn['f'] - foff) < 1.5 for tn in g['fixedTop'])), 1, 1)
sys.exit(1 if fail else 0)
