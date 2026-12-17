# Husqvarna Vitpilen 401: recordings used for the sound model

Searched on 2026-12-17: Freesound (text search: vitpilen, svartpilen, husqvarna, ktm, duke, 390, rc390, lc4c, 373cc, 399cc)
and Wikimedia Commons (search was partly rate-limited, "cirrussearch-too-busy"; the KTM / Husqvarna motorcycle
categories hold no audio). **No freely licensed recording of a 373 cc or 399 cc LC4c engine (Vitpilen, Svartpilen,
Duke 390, RC 390) was found.** The Freesound KTM Duke 200 recording (sound 760506) is CC BY-NC, so it was not
downloaded. YouTube and social-media audio was not downloaded (project rule). The 27 links in
`sound-exhaust.json → recordings` are for listening only.

Downloads are stored in `raw/sound/` (gitignored). They were decoded as audio only (ffmpeg → numpy, `python3 -I`).

| folder | source | licence | content | used? |
|---|---|---|---|---|
| `raw/sound/fs-460254-ktm-bike-engine/460254-hq.ogg` | https://freesound.org/s/460254/ "KTM Bike Engine Sound" | CC BY 3.0 | 5 s; model unknown (India, probably a Duke 200/390); no stable harmonic comb | no: f0 cannot be tracked, model unknown |
| `raw/sound/fs-852827-ktm-bike-pass-morning/852827-hq.ogg` | https://freesound.org/s/852827/ KTM pass in the morning | CC BY 4.0 | 109 s, a KTM passing; birdsong covers 2–8 kHz | no: birds dominate the tilt bands |
| `raw/sound/fs-192389-honda-250f-x2-passing/192389-hq.ogg` | https://freesound.org/s/192389/ two Honda 250F passing | CC BY 4.0 | two 4-stroke 250 MX singles passing at ≈ 11,500 rpm | yes: a high-rpm proxy for the spectral tilt (window 1.2–2.1 s) |

The authors' names are on the Freesound pages. Attribution is required for CC BY if any of these files is ever
redistributed. None of them is redistributed here.

## Proxy recordings already in the house collection (`research/sounds/raw/…`, see `research/sounds/RECORDINGS-FRIENDS.md`)

These were used only for the spectral SHAPE, never for level:

- Suzuki DR-Z400S (398 cc, 90 × 62.6 mm, DOHC 4V, liquid-cooled, stock can), Freesound 671044, CC0. Close idle at
  1750 rpm (10–20 s and 38–43.5 s) and free-rev blips (24–28 s). This is the closest engine to the LC4c 373/399:
  same bore class, same valve train, similar idle.
- Honda CRF250 with a LeoVince can, onboard (backpack) idle at 2220 rpm, Freesound 361407, CC0. Proxy for a
  LeoVince slip-on at idle.
- Yamaha YZ450F race can passing on an MX track at ≈ 9000 rpm, Freesound 192399, CC BY 4.0. Proxy for an open can
  at high rpm.

## Level data (the numbers the model is calibrated to)

The levels come from published figures, not from recordings:

- RDW type-approval stationary noise: Gen 1 82 dB(A) @ 4500 rpm (85 on approval *00, 2018–19), Gen 2 93 dB(A) @ 4250.
- LeoVince's own stationary figures for its 2020–23 Gen 1 slip-ons @ 4500 rpm: GP One 85.5 / 88.5 (killer in / out),
  LV-10 96.8, LV-10 Titanium 93.0, LV-10 Carbon 96.8.

Sources are in `sound-exhaust.json` and `SOURCES.md`.
