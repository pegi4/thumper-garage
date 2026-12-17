# Recordings for the friends' bikes (freely licensed) - calibration set for the multi-cylinder and new single models

Collected 2026-12-17 (task `multicyl-sound`). Machine-readable index: `RECORDINGS-FRIENDS.json` (36 entries, schema
`thumper-recordings-friends/1`). Per-segment order analysis: `analysis/friends/<slug>.orders.json`. Scripts:
`scripts/orders_multicyl.py` (cycle-harmonic and engine-order analysis for N firings per cycle),
`scripts/scan_segments.py` (finds steady segments in long files), `scripts/peaks_segment.py` (spectral peak list).
All are numpy-only and are run as `python3 -I <script> <file> ...`. Downloads are in `raw/friends/<slug>/`, which is
gitignored.

Target bikes and the design that uses this set: `MULTI-CYLINDER-DESIGN.md`.

**No freely licensed recording of any of the four target bikes exists.** This covers the BMW F 900 XR/R (and F 750/850
GS), the Yamaha FZ6/FZ6 Fazer S1, the Aprilia SX/RX 125 4T, and the Husqvarna SM/TE 610 i.e. Sources searched on
2026-12-17: the Freesound HTML search (about 120 queries over model names, engine layouts and "125cc", "inline 4",
"parallel twin", "supermoto" and similar) and the Wikimedia Commons API (category "Sounds of motorcycles", plus a full-text
search for audio files). The bike agents searched the same sites the same day with the same result (see the per-bike
files named below). Everything here is a **proxy** or a **contrast**.

Relation codes:

| Code | Meaning |
|---|---|
| I4-600 | Inline-4 of about 600 cc with a flat-plane crank (the FZ6 class) |
| I4-600-family | R6, the FZ6's parent engine |
| T270 | Parallel twin with a 270° crank and 270/450 firing (the F 900 class) |
| T360 / T180 | Even-firing and 180° twins (contrast) |
| S125 | 4-stroke single of 125–155 cc |
| S-big | 4-stroke single of 400–660 cc |
| X | Contrast only |

## Licences and what may ship
- **CC0 / public domain**: use freely.
- **CC BY 3.0/4.0**: may ship, with credit. Credit the title and URL from the JSON and the uploader handle shown on the
  sound page. Handles are not copied into these files (no-personal-names rule). The URLs use the
  `freesound.org/s/<id>/` form.
- **CC BY-SA 3.0** (Commons ER-5): may ship. Derivatives of the file itself must be share-alike. Use it for analysis
  only.
- **CC BY-NC** (fs-146428, fs-760506, fs-653313/653314): **analysis only, never ship**.
- Freesound files are the public HQ previews (OGG, about 192 kbps, original sample rate). Lossless originals need a
  free login, which was not used.
- YouTube and other social clips: **links only**, never downloaded. They are listed in the per-bike files:
  - `research/husqvarna-sm610ie/sound-exhaust.json` (29 links)
  - `research/yamaha-fz6-fazer/MODELING-SHEET.md` §7
  - `research/aprilia-sx125/sound.json`

## 1. Yamaha FZ6 Fazer (inline-4, 1-2-4-3, flat-plane, 4-2-1)

| rel | slug (link) | bike / exhaust | licence | dur s, SR | analysed segment → result |
|---|---|---|---|---|---|
| I4-600-family | [fs-855305](https://freesound.org/s/855305/) | Yamaha YZF-R6, presumably stock; 61 min start, ride, stop | CC0 | 3676, 48k mono | Fast idle 1586 rpm (420–424 s): sub-firing orders **−18.3 dB**; 1514 rpm (460–464 s): −16.8 dB. Cruise 4966 rpm (2180–2184 s): **−10.7 dB**, k6 −12.5, k10 −15.3, k12 −8.2; 4471 rpm: −12.3 dB |
| I4-600 | [fs-211668](https://freesound.org/s/211668/) | Kawasaki ZX-6R, start and idle | CC0 | 16.9, 48k | Idle 1144 rpm: **−13.3 dB**; k6 −17.1, k14 −11.7 vs odd k −19…−36 (k ≡ 2 mod 4 dominant = branch/pair asymmetry) |
| I4-600 aftermarket | [Commons: Lextek XP13C on ZX-6R 2014](https://commons.wikimedia.org/wiki/File:Lextek_XP13C_Exhaust_Sound-_Kawasaki_ZX-6R_2014.ogg) | Kawasaki ZX-6R 2014, **Lextek XP13C slip-on**, close to the can, blips | CC BY 3.0 | 51.8, 44.1k | Idle 1658 / 1306 rpm: **−6.2 / −3.0 dB**. Centroid 610–670 Hz (stock ZX-6R 135 Hz) |
| I4-650 aftermarket | [fs-734195](https://freesound.org/s/734195/) | Suzuki Bandit 650 S, **LeoVince** (model not stated), restricted; wireless mic under the seat | CC0 | 3091, 48k mono | Idle 1404 rpm: −15.5 dB. Cruise result (odd k dominant) is **unreliable**: the uploader reports mic saturation, and the mic sits near the airbox |
| I4-600 | [fs-181161](https://freesound.org/s/181161/) | Honda Hornet 600, **binaural in the helmet** | CC0 | 141.7, 48k | Rider-preset reference (non-stationary, not order-analysed) |
| I4-600 | [fs-83155](https://freesound.org/s/83155/) | Honda Hornet 600, fast passes and pull-aways | CC0 | 533, 48k | Pass-by / high-rpm howl reference |
| I4-600 | [fs-428191](https://freesound.org/s/428191/) | ZX-6R burnout (limiter per tags) | CC0 | 32.8, 44.1k | Texture only; tyre noise; rpm octave-ambiguous |
| I4-big (contrast) | [fs-211667](https://freesound.org/s/211667/) | Suzuki Bandit 1250, start and idle | CC0 | 24.3, 48k | Idle 1168 rpm: **−23.8 dB** (cleanest I4 idle) |
| I4-big | [fs-361403](https://freesound.org/s/361403/) / [fs-361404](https://freesound.org/s/361404/) | Suzuki 1000 sports bike, track fly-by (limiter per tags) | CC0 | – | Not downloaded |
| I4-600? | [fs-146428](https://freesound.org/s/146428/) | "Yamaha Fazer 2 600" (FZS600 or FZ6 S2, unverified) | CC BY-NC 3.0 | – | Analysis only (listed by the FZ6 agent) |

**Inline-4 calibration targets (measured above).** Energy of the non-firing cycle harmonics (k not a multiple of 4)
relative to the firing harmonics:

| Condition | Value |
|---|---|
| Stock idle | −13 to −24 dB (ZX-6R −13.3, R6 −16.8/−18.3, Bandit 1250 −23.8) |
| Stock cruise, 4500–5000 rpm | −11 to −12 dB (R6) |
| Aftermarket slip-on, close mic | −3 to −6 dB (ZX-6R Lextek) |

In all clean stock cases the strongest non-firing orders are **k = 6, 10 and 14** (k ≡ 2 mod 4, i.e. engine orders 3, 5
and 7). They are stronger than the odd k. Physically this is a difference between the two halves of the firing sequence
(branch or pair asymmetry), not cylinder-to-cylinder noise (see `MULTI-CYLINDER-DESIGN.md` §4.3).

## 2. BMW F 900 XR (parallel twin, 90° crankpins, 270/450 firing, 2-into-1)

| rel | slug (link) | bike / exhaust | licence | result |
|---|---|---|---|---|
| T270 | [fs-825379](https://freesound.org/s/825379/) **(new)** | Royal Enfield Continental GT 650, presumably stock 2-into-2 | CC0 | Idle 1469 rpm: odd/even cycle-harmonic energy **−2.9 dB**; k5 −3.6, k6 0, k7 −6.8 dB |
| T270 | [fs-881965](https://freesound.org/s/881965/) | CFMOTO 450MT | CC BY 4.0 | odd/even +5.3 dB (bike agent) |
| T270 | [fs-544617](https://freesound.org/s/544617/) | Royal Enfield Interceptor 650, 96 kHz | CC0 | −1.6 dB (bike agent) |
| T270 | [fs-515105](https://freesound.org/s/515105/), [fs-515106](https://freesound.org/s/515106/) | Honda Africa Twin CRF1000L | CC0 | +1.0 / −9.3 dB (bike agent) |
| T270 | [fs-622420](https://freesound.org/s/622420/) | Triumph Bonneville Speedmaster, onboard | CC0 | wind-dominated |
| T360 contrast | [fs-641223](https://freesound.org/s/641223/), [fs-724080](https://freesound.org/s/724080/) (+724077/724078) | BMW F 800 GS (360°), the F 900's predecessor class | CC0 | −26.4 / −24.0 dB: "what the F 900 must NOT sound like" |
| T180 contrast | [fs-815139](https://freesound.org/s/815139/) **(new)** | Kawasaki Versys 650 (2007), 180° crank | CC0 | Line spacing 18.2 Hz. If that is the cycle (fast idle about 2190 rpm), then the k2 (−9.5 dB) and k6 (−21 dB) dips match the 180° comb. Octave not fully certain |
| T180? contrast | [Commons: Kawasaki ER-5](https://commons.wikimedia.org/wiki/File:Kawasaki_ER-5.oga) **(new)** | Kawasaki ER-5 1997, warm start | CC BY-SA 3.0 | Inconclusive (k2 −31 dB, but k6 0 dB) |
| X | [fs-429491](https://freesound.org/s/429491/) **(new)** | Yamaha MT-09 triple fly-by | CC0 | contrast only |
| X | [fs-463842](https://freesound.org/s/463842/) **(new)** | BMW R 1200 GS boxer (360° firing) | CC0 | contrast, not downloaded |

**270° calibration target.** The odd/even cycle-harmonic energy ratio of the five clean 270° idles is −9 to +5 dB
(median about −1.6 dB). 360° twins sit at −24 to −26 dB. The pulse-train prototype with F 900-like pipes gives +2.0 dB
(`synth-prototype/multicyl-results.json`).

## 3. Aprilia SX 125 (4T, single, DOHC 4V, liquid-cooled, 58 × 47 mm)

| rel | slug (link) | bike / exhaust | licence | notes |
|---|---|---|---|---|
| S125 | [fs-510227](https://freesound.org/s/510227/) **(new)** | Suzuki Gixxer 150 (2V air-cooled), close idle at 96 kHz, 2 min | CC0 | Cleanest small-single idle found; idle about 2076 rpm. Its mechanical noise is 2V/air-cooled, unlike the SX |
| S125 | [fs-499236](https://freesound.org/s/499236/) | Yamaha YBR125 long idle | CC0 | in `RECORDINGS.json` |
| S125 | [fs-156465](https://freesound.org/s/156465/), [fs-574325](https://freesound.org/s/574325/), [fs-575651](https://freesound.org/s/575651/) (no muffler), [fs-331895](https://freesound.org/s/331895/) | YBR125, Honda 125, XR125 open header, Rieju MRT 125 | CC BY 4.0 / CC0 | listed in `research/aprilia-sx125/sound.json` |
| S (4V liquid) | [fs-760506](https://freesound.org/s/760506/) | KTM Duke 200, custom exhaust: the closest engine type | CC BY-NC 4.0 | analysis only |

There is **no freely licensed recording of any liquid-cooled 4-valve 125 four-stroke** (KTM Duke/RC 125, Yamaha
YZF-R125/MT-125/WR125, Honda CB125R, Aprilia RS/Tuono 125, Derbi Senda 125 4T). Searched by name on 2026-12-17.

## 4. Husqvarna SM 610 i.e. (single, SOHC 4V, 98 × 76.4 mm, two exhaust ports into a Y)

| rel | slug (link) | bike / exhaust | licence | notes |
|---|---|---|---|---|
| S-big | [fs-368214](https://freesound.org/s/368214/) **(new)** | Yamaha MT-03 (XT660 engine: 660 cc liquid-cooled 4V single), pass-by, Tascam DR-40 XY | CC BY 3.0 | closest engine class found (9.8 s) |
| S-big | [fs-499265](https://freesound.org/s/499265/) | BMW F650GS (652 cc Rotax 4V single if 2000–07) | CC0 | in `RECORDINGS.json` |
| S-big | [fs-671044](https://freesound.org/s/671044/) | Suzuki DR-Z400S (4V liquid) | CC0 | in `RECORDINGS.json` |
| S-big (aftermarket) | [fs-361407](https://freesound.org/s/361407/) | Honda CRF250 + LeoVince, onboard | CC0 | in `RECORDINGS.json` |
| S-big (race) | [fs-192399](https://freesound.org/s/192399/) **(new)** | Yamaha YZ450F on an MX track (7.4 s) | CC BY 4.0 | texture only |
| S-big | [fs-653314](https://freesound.org/s/653314/) / [fs-653313](https://freesound.org/s/653313/) **(new)** | "BMW GS Adventure Series 650cc" (G 650 GS-class single, unverified), garage | CC BY-NC 4.0 | analysis only, not downloaded |
| S-big (mixed) | [fs-815156](https://freesound.org/s/815156/) | Supermoto championship field | CC0 | ambience |

## 5. Counts
- 36 entries in `RECORDINGS-FRIENDS.json`: 17 new in this task, and 19 that are already listed elsewhere and are
  summarised here.
- 15 files downloaded to `raw/friends/` (13 Freesound, 2 Commons), about 79 MB.
- 9 analysed (14 segments).
- Shippable: 33 of 36. The 3 non-shippable entries are BY-NC: fs-146428, fs-760506 and fs-653314. fs-653313 is also
  BY-NC; it is mentioned only inside the fs-653314 entry, not as its own entry.

## 6. Gaps and what would close them
- **An exact-model recording for each friend's bike.** The friend can record their own bike. Best setup:
  - Mono or XY recorder, 0.5 m from the outlet at 45° (ISO 5130-style), plus one rider-position take.
  - Warm idle 30 s, slow sweep to redline in neutral, 3 steady holds (3000 / 6000 / 9000 rpm for the FZ6).
  - Note the exhaust fitted and the odometer reading.
  - With the owner's CC0 release, these become the first "same-bike" calibration targets.
- **No liquid-cooled 4V 125 single, no 576 cc Husqvarna/KTM LC4-class idle, and no FZ6 S1 recording** anywhere under a
  free licence.
- **No freely licensed BMW/Akrapovič, Mivv, SC-Project, Two Brothers or GPR on-bike recordings.** The exhaust makers'
  own videos are standard YouTube licence: links only.
