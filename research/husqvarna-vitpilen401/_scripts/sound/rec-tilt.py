# Spectral shape of reference recordings in fixed windows (numpy-only; specnp.analyse: tilt re 60–200 Hz for
# 0.2–0.5 / 0.5–1 / 1–2 / 2–4 / 4–8 kHz, centroid 60 Hz–8 kHz, harmonic contrast q / sub-harmonic ratio at f0).
#   python3 -I rec-tilt.py            → JSON lines, one per window
import sys, json
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from specnp import decode, analyse
R = __file__.rsplit('/_scripts', 1)[0].rsplit('/', 1)[0] + '/'   # research/
WINDOWS = [
    # name, file, t0, t1, f0 (Hz), what
    ('drz400s-idle', 'sounds/raw/fs-671044-suzuki-drz400s-start-pass/671044-hq.ogg', 10.0, 20.0, 14.6, 'Suzuki DR-Z400S 398 cc 90x62.6 DOHC 4V liquid, stock can, close idle 1750 rpm (CC0)'),
    ('drz400s-idle2', 'sounds/raw/fs-671044-suzuki-drz400s-start-pass/671044-hq.ogg', 38.0, 43.5, 14.2, 'same, 2nd idle 1700 rpm'),
    ('drz400s-blips', 'sounds/raw/fs-671044-suzuki-drz400s-start-pass/671044-hq.ogg', 24.0, 28.0, None, 'same, free-rev blips 2500-5300 rpm'),
    ('crf250-leovince-idle', 'sounds/raw/fs-361407-honda-crf250-leovince-onboard/361407-hq.ogg', 9.85, 13.85, 18.5, 'Honda CRF250 + LeoVince, onboard (backpack) idle 2220 rpm (CC0)'),
    ('yz450f-9000', 'sounds/raw/friends/fs-192399-yamaha-yz450f-jumping/192399-hq.ogg', 2.2, 3.1, 75.0, 'Yamaha YZ450F race can, pass on MX track ~9000 rpm (CC BY 4.0)'),
    ('250f-x2-11500', 'husqvarna-vitpilen401/raw/sound/fs-192389-honda-250f-x2-passing/192389-hq.ogg', 1.2, 2.1, 96.0, 'two Honda 250F 4T passing ~11,500 rpm (CC BY 4.0)'),
    ('xl250s-idle', 'sounds/raw/fs-202809-honda-xl250s-kickstart-rev/202809-hq.ogg', None, None, None, 'Honda XL250S idle (CC0) — air-cooled 2V contrast'),
]
for name, f, t0, t1, f0, what in WINDOWS:
    try:
        if t0 is None: continue
        x = decode(R + f, 48000, t0, t1)
        r = analyse(x, 48000, f0)
        r = {k: (float(v) if hasattr(v, 'item') else ([float(u) for u in v] if isinstance(v, list) else v)) for k, v in r.items()}
        print(json.dumps({'name': name, 'what': what, 't': [t0, t1], 'f0': f0, **r}))
    except Exception as e:
        print(json.dumps({'name': name, 'err': str(e)}))
