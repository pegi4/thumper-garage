# RECORDINGS-YT — YouTube reference library (local measurement only) and model-vs-real gap

Generated 2026-12-17. Index of the YouTube reference recordings collected for sound calibration, plus a first
model-vs-real gap measurement at matched operating points for every bike that has a physical model.

## 1. Licence and handling (read first)

- **Source:** public YouTube videos. The copyright stays with the uploaders. We store **audio only**, use it **only for local
  measurement** (spectra, rpm, firing texture, cycle variability), and **never commit, ship, publish or copy it into `public/`**.
  No sample, loop, impulse response or excerpt from these files may go into the game or the sample library.
- **Audio:** `research/sounds/yt-raw/<bike-id>/<videoId>.<ext>`, gitignored (`.gitignore`: `research/sounds/yt-raw/`) and left out of
  `tools/publish-public.sh` (commit 9450847). About 314 MB on fado.
- **Metadata (committable, no audio):** `research/sounds/yt/<bike-id>.json`. Each file holds the URL, title, channel, upload date,
  duration, exhaust and mods, mic position, and graded segments with metrics. The model-gap results are in
  `research/sounds/yt/analysis/model-gap.json` and `model-gap-ranking.json`.
- **Downloads:** yt-dlp audio only, `--sleep-requests 1 --sleep-interval 2`, sequential. No cookies, logins or bot-check bypasses.
  YouTube never asked for sign-in or a bot check. A few downloads returned HTTP 403 and worked on one polite retry.
- **Untrusted data:** the files are decoded only by ffmpeg into raw float. The analysis scripts run as `python3 -I` from
  `research/sounds/scripts/yt/`, outside the audio folder.
- **Grades:** A = clean and usable as a calibration target; B = usable with a stated caveat (wind, distance, autolevel, unknown
  exhaust); C = context only. Nobody listened to these files. Grades and labels come from measurement proxies (speech-band
  modulation, off-comb tonal lines for music, clipping %, AGC jumps, wind below 60 Hz) and from the title and description.
- **rpm rule:** 4-stroke single rpm = 120 × firing frequency (one firing per 720°; the NX650 / XR650R / SM 610 twin exhaust ports
  do not change this). 2-stroke rpm = 60 × f. FZ6 (inline 4, 1-2-4-3) rpm = 30 × firing frequency. F 900 XR (270° twin)
  rpm = 120 × the 720° cycle frequency.

### Library at a glance

| bike-id (JSON) | model | videos | segments | A / B / C | strongest material |
|---|---|---|---|---|---|
| tomos-apn6 | `tomos_apn6` | 10 | 41 | 15 / 25 / 1 | 1984 stock POV full-throttle pulls (`Bt_Sy7ssfyk`); MF Power vs original A/B idle (`iUGm-vXl2qs`); dyno sweeps with SL 50 / SLC 50 (`rKGcTWPoIcY`), Laser / MF Power (`lE24ojNPZzY`) |
| tomos-apn4 | – (APN 4 / 4MS / 7) | 10 | 27 | 3 / 18 / 6 | APN 4MS idle (`Ybs_4xH9sYs`), APN 7 idle (`fWGVwiKjYZY`) |
| tomos-a35 | `tomos_a35` | 9 | 104 | 18 / 68 / 18 | POV ride with steady 4.2–7.1k and a stopped idle (`E8IJI4zEjWg`); Tomoshop stand tests: Tecno Bullet at 7.8k (`5TbN_C8WEWg`), Tecnigas Next R at 8.56k (`XASealpqva8`); A35 without exhaust (`PwnBE58KBPs`) |
| tomos-a3 | – (A35 predecessor) | 10 | 143 | 23 / 114 / 6 | tuned A3 GoPro full-throttle pulls 4.1k→8.8k (`HwS6QT6DyJI`); Homoet chamber (`zGCFxol-hYg`); Lipnik (`6BhICcrmgz8`) |
| tomos-colibri | – | 8 | 60 | 10 / 40 / 10 | 15 SLC idle + riding (`JA38g9NANig`); idle + held revs (`Docss4AKO7o`) |
| tomos-alpino | – | 8 | 175 | 7 / 77 / 91 | Lipnik + sport filter steady 6.1–6.4k (`Zt4DQ8mXW6s`); stock 2001 idle + cruise (`vaiipaqHn7U`) |
| tomos-racers | `tomos_d7` (proxy) | 6 | 47 | 12 / 27 / 8 | GP 50 at Grobnik on the pipe 11.6–15.6k (`vVZm9WnL18g`); BT 50 home-made chamber 7.5–8.4k (`aa75H49PIoM`); BT 50 fly-by (`2TaASBIymPE`). No D7 footage exists. |
| xr650r | `xr650r` | 12 | 54 | 5 / 34 / 15 | uncorked stock idle (`_tcog5tEbO8`); FMF PowerCore 4 idle (`j-rxTEuFPAg`) |
| xr650l | `xr650l` | 12 (13 files) | 77 | 20 / 31 / 26 | stock vs Yoshimura RS-2 idle on one rig (`bbxQ4EIdm38`); 15 min POV cruise 3.2–5.7k (`MCF5o5VCPpU`) |
| nx650 | `nx650` | 10 | 37 | 4 / 27 / 6 | '93 RD02 stock idle (`2LFxktvqsMU`); same-phone stock / Arrow with / without dB-killer (Borja F.G.) |
| xt600 | `xt600` | 10 | 53 | 9 / 33 / 11 | Zoom H1 onboard full throttle in top gear (GPR) (`pOEN5Uor5o0`); stock with dB-killer out, onboard cruise (`RSQBp-xp6Ng`) |
| dr650se | `dr650se` | 11 | 81 | 21 / 40 / 20 | studio-mic same-rig comparison: stock / MSR ± dB-killer / LeoVince X3 (`3hKxjx4oe6Y`); Yoshimura onboard cruise (`Iem3NHPksfI`); 2024 stock fly-bys (`UoUWak3zspI`) |
| fz6 | `fz6` | 10 | 40 | 5 / 21 / 14 | stock idles (`QElXFgsRcfs`, `YcOuDcIP-ZY`); full throttle in top gear at 12,160 rpm (`Ayq75K48VTw`, B, wind); dyno stock vs Dominator (`0zu0pyAZ_9c`) |
| f900xr | `f900xr` | 11 | 45 | 15 / 24 / 6 | stock → MIVV X-M1 with the same mic position (`Yk_tY9xAJIo`); stock POV (`LrRiIiyiqG4`); Schaaf 16 min raw onboard (`W8pa_L_U8-c`) |
| sx125 | `sx125` | 10 | 54 | 6 / 30 / 18 | E5 stock idle 21 s (`v-cU2pkKtvI`); E5+ (`jsFnQNocTMQ`); stock / Arrow with / without dB-killer (`iubEu3GuDgg`) |
| sm610 | `sm610` | 10 | 36 | 2 / 20 / 14 | gutted stock can (`rjnHMStPhV8`); onboards (`lmOe86DhWKg`, `QZwOb0tAw7I`); LeoVince dyno |
| vit401 | `vit401g1` / `vit401g2` | 10 | 53 | 12 / 25 / 16 | ThatBikeSound Gen 1 stock (`KDbdERH9aGY`); stock / no muffler / LV-10 Ti (`Lf8hbVh5pbo`); Gen 2 Schaaf onboard (`QkYVAYPkr8k`) |

Totals: 167 videos (168 files), 1127 analysed segments, 187 of them grade A. 38 segments were rendered and scored against the model (§4).

## 2. Library index

Per bike: the kept videos, then the grade-A segments (video time in seconds; rpm = median of the firing track). Exhaust and mic text is condensed from the per-bike JSON; the JSON has the full notes, metrics and the B / C segments.

### tomos-apn6  →  model `tomos_apn6`

10 videos, 41 segments (A 15, B 25, C 1). Metadata + metrics: `research/sounds/yt/tomos-apn6.json`; audio (local only): `research/sounds/yt-raw/tomos-apn6/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`JH3B3QIavpo`](https://www.youtube.com/watch?v=JH3B3QIavpo) Tomos APN-6 original 1982. | 2025-01-27 | 25 | stock (title: "original"; not otherwise stated) | handheld, near the bike (inferred) |
| [`ygjoeflnCi8`](https://www.youtube.com/watch?v=ygjoeflnCi8) Tomos APN 6 - Standard | 2012-04-02 | 34 | stock ("Standard") | handheld, close (inferred) |
| [`Bt_Sy7ssfyk`](https://www.youtube.com/watch?v=Bt_Sy7ssfyk) Tomos APN 6 1984 POV Drive | 2021-08-24 | 221 | not stated; engine stock per description (Bing 12, 38 mm piston, stan… | onboard POV camera on the rider (title "POV Drive") |
| [`hV2FabhQuY8`](https://www.youtube.com/watch?v=hV2FabhQuY8) Tomos Apn 6 Cold start | 2021-12-14 | 119 | not stated (assumed stock) | handheld, near the bike (inferred) |
| [`iUGm-vXl2qs`](https://www.youtube.com/watch?v=iUGm-vXl2qs) Tomos Apn6 MF Power vs Original Exhaust | 2019-01-20 | 50 | A/B: MF Power vs original exhaust (title). First half assumed MF Powe… | handheld, similar position in both halves (inferred) |
| [`rKGcTWPoIcY`](https://www.youtube.com/watch?v=rKGcTWPoIcY) ORIGINAL TOMOS APN 6 APN 4 + SLC 50 IZPUH / SL 50 IZPUH - D… | 2021-01-22 | 100 | Tomos SL 50 and SLC 50 exhausts on an original APN engine (bent heade… | dyno room, fixed mic/camera near the bike (inferred) |
| [`lE24ojNPZzY`](https://www.youtube.com/watch?v=lE24ojNPZzY) TOMOS APN 50cc LASER in MF POWER AUSPUH IZPUH TUNING, DYNO … | 2021-02-25 | 107 | Laser and MF Power (model 1) exhausts; order not stated, assumed Lase… | dyno room, fixed mic (inferred) |
| [`7wLEWqYh78w`](https://www.youtube.com/watch?v=7wLEWqYh78w) Tomos APN 6 Mf Power Exhaust Revving | 2020-04-01 | 34 | MF Power exhaust | handheld close to the tailpipe (inferred: very high ce… |
| [`pcpYtgGuOcA`](https://www.youtube.com/watch?v=pcpYtgGuOcA) Tomos APN 6 TOP SPEED - Gilardoni 74 + JJ systems tuning ex… | 2024-09-01 | 55 | JJ systems tuning exhaust (expansion chamber) matched to ports; Italk… | onboard (camera on the bike / rider), at speed (inferr… |
| [`Dv_l3DuCbLs`](https://www.youtube.com/watch?v=Dv_l3DuCbLs) Tomos Apn6 (sound) | 2019-03-07 | 45 | not stated | handheld, rider rides away from the camera (inferred: … |

Grade-A segments (15 total, 10 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `Bt_Sy7ssfyk` | 99.0–121.5 | wot-pull | 6025 | not stated; engine stock per descriptio… | onboard POV camera on the rider (t… |
| `Bt_Sy7ssfyk` | 104.0–118.0 | wot-steady | 6044 | not stated; engine stock per descriptio… | onboard POV camera on the rider (t… |
| `hV2FabhQuY8` | 88.5–99.5 | idle | 1906 | not stated (assumed stock) | handheld, near the bike (inferred) |
| `iUGm-vXl2qs` | 17.3–25.0 | idle | 1755 | A/B: MF Power vs original exhaust (titl… | handheld, similar position in both… |
| `rKGcTWPoIcY` | 10.6–20.5 | wot-pull | 6768 | Tomos SL 50 and SLC 50 exhausts on an o… | dyno room, fixed mic/camera near t… |
| `lE24ojNPZzY` | 72.2–91.0 | wot-pull | 5526 | Laser and MF Power (model 1) exhausts; … | dyno room, fixed mic (inferred) |
| `7wLEWqYh78w` | 6.0–9.6 | fastidle | 2577 | MF Power exhaust | handheld close to the tailpipe (in… |
| `pcpYtgGuOcA` | 3.5–13.9 | wot-pull | 8308 | JJ systems tuning exhaust (expansion ch… | onboard (camera on the bike / ride… |
| `pcpYtgGuOcA` | 22.4–34.4 | wot-steady | 9870 | JJ systems tuning exhaust (expansion ch… | onboard (camera on the bike / ride… |
| `Dv_l3DuCbLs` | 10.5–17.5 | rev | 4320 | not stated | handheld, rider rides away from th… |

### tomos-apn4  →  model `(none; APN 4/4MS/7 siblings of tomos_apn6)`

10 videos, 27 segments (A 3, B 18, C 6). Metadata + metrics: `research/sounds/yt/tomos-apn4.json`; audio (local only): `research/sounds/yt-raw/tomos-apn4/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`Nbd_mPxnQrY`](https://www.youtube.com/watch?v=Nbd_mPxnQrY) Tomos apn4 1981 cold start | 2012-04-09 | 30 | not stated; rebuilt engine with L 39.5 mm (oversize) piston | very close, overloaded (inferred) |
| [`9RMF4w830Y8`](https://www.youtube.com/watch?v=9RMF4w830Y8) Tomos Colibri APN 4 1975 | 2021-01-30 | 54 | not stated (club restoration, probably original) | handheld, close (inferred, bright: centroid 3.4-5 kHz) |
| [`CBCJLKcPJtI`](https://www.youtube.com/watch?v=CBCJLKcPJtI) Tomos APN4 L. 1977 | 2024-02-23 | 16 | not stated | handheld (inferred) |
| [`4G75SBbTH5Y`](https://www.youtube.com/watch?v=4G75SBbTH5Y) Tomos apn4 zvuk | 2017-10-04 | 54 | not stated | distant or covered mic (inferred: centroid 220-400 Hz,… |
| [`Ybs_4xH9sYs`](https://www.youtube.com/watch?v=Ybs_4xH9sYs) tomos apn 4ms | 2017-05-11 | 23 | not stated | handheld; moves closer after 16 s (inferred) |
| [`IPMNb8Tz0DY`](https://www.youtube.com/watch?v=IPMNb8Tz0DY) Tomos Apn 4 sound (Dellorto karburator & Laser auspuh) | 2012-06-04 | 103 | Laser exhaust + Dell'Orto carburettor (title) | handheld, close (inferred) |
| [`NfqaaA2tv3E`](https://www.youtube.com/watch?v=NfqaaA2tv3E) Tomos apn 4 SL T15 auspuh | 2019-01-31 | 80 | Tomos 15 SL ("T15 SL") silencer on a welded APN header; uploader says… | handheld; close to the tailpipe after 54 s (inferred: … |
| [`-kkn2iNqyz4`](https://www.youtube.com/watch?v=-kkn2iNqyz4) Tomos APN 4 Master Racing Exhaust System | 2017-07-17 | 68 | Master Racing exhaust | very close, loud (inferred) |
| [`x5J927Fq-rE`](https://www.youtube.com/watch?v=x5J927Fq-rE) tomos apn 7 sound | 2012-11-21 | 55 | not stated | handheld, close (inferred) |
| [`fWGVwiKjYZY`](https://www.youtube.com/watch?v=fWGVwiKjYZY) Tomos APN7 | 2023-04-16 | 63 | not stated | handheld, close (inferred) |

Grade-A segments (3 total, 2 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `Ybs_4xH9sYs` | 0.0–15.5 | idle | 2199 | not stated | handheld; moves closer after 16 s … |
| `fWGVwiKjYZY` | 0.0–38.5 | idle | 3095 | not stated | handheld, close (inferred) |

### tomos-a35  →  model `tomos_a35`

9 videos, 104 segments (A 18, B 68, C 18). Metadata + metrics: `research/sounds/yt/tomos-a35.json`; audio (local only): `research/sounds/yt-raw/tomos-a35/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`5TbN_C8WEWg`](https://www.youtube.com/watch?v=5TbN_C8WEWg) Tecno Bullet voor Tomos A35/A3 (65cc test) / TOMOSHOP | 2024-04-09 | 51 | aftermarket Tecno Bullet (blank) | shop camera near the tailpipe, stationary on stand |
| [`E8IJI4zEjWg`](https://www.youtube.com/watch?v=E8IJI4zEjWg) Tomos A35 [RAW SOUND] [TOP SPEED] | 2024-09-14 | 115 | not stated (bright 1-2 kHz band, probably aftermarket) | rider POV camera (helmet/chest), onboard; wind in the … |
| [`PwnBE58KBPs`](https://www.youtube.com/watch?v=PwnBE58KBPs) Hoe klinkt Tomos zonder uitlaat? | 2017-05-01 | 62 | NONE (exhaust removed: 'how does a Tomos sound without an exhaust') | camera close to the open exhaust port, stationary; Dut… |
| [`XASealpqva8`](https://www.youtube.com/watch?v=XASealpqva8) Tecnigas Next R voor TOMOS A3 / A35 / TOMOSHOP | 2024-03-14 | 51 | aftermarket Tecnigas Next R (blank) | shop camera near the tailpipe, stationary on stand |
| [`YBws2wYf2pk`](https://www.youtube.com/watch?v=YBws2wYf2pk) Tomos Streetmate 45 ride everything original except the Tec… | 2009-09-14 | 68 | aftermarket Tecno (model not stated) | onboard camera |
| [`mTfkdSSZQfM`](https://www.youtube.com/watch?v=mTfkdSSZQfM) Tomos Automatic A35- 65ccm Airsal kit | 2007-12-09 | 41 | aftermarket MF Power (expansion-type) | handheld camera near the bike (2007 upload) |
| [`avih0v5YWgs`](https://www.youtube.com/watch?v=avih0v5YWgs) Tomos Flexer top speed | 2016-08-12 | 89 | not stated (assumed stock) | onboard, phone/camera in wind (centroid ~450 Hz, const… |
| [`pxVqUuprVDs`](https://www.youtube.com/watch?v=pxVqUuprVDs) Tomos Flexer Cold Start | 2012-05-31 | 62 | stock (not stated otherwise) | camera at some distance (centroid ~250-480 Hz) |
| [`w3UyoCkuOBs`](https://www.youtube.com/watch?v=w3UyoCkuOBs) Tomos A35 all original sound | 2023-07-15 | 28 | stock (original silencer) | handheld phone/camera near the bike, stationary |

Grade-A segments (18 total, 9 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `5TbN_C8WEWg` | 32.5–34.2 | idle | 2060 | aftermarket Tecno Bullet (blank) | shop camera near the tailpipe, sta… |
| `5TbN_C8WEWg` | 41.9–50.3 | held revs (no load) ~7.8k | 7800 | aftermarket Tecno Bullet (blank) | shop camera near the tailpipe, sta… |
| `E8IJI4zEjWg` | 7.0–8.5 | idle / roll-on at low rpm | 2030 | not stated (bright 1-2 kHz band, probab… | rider POV camera (helmet/chest), o… |
| `E8IJI4zEjWg` | 10.9–21.1 | steady cruise / constant throttle | 4360 | not stated (bright 1-2 kHz band, probab… | rider POV camera (helmet/chest), o… |
| `E8IJI4zEjWg` | 107.0–109.2 | idle (stopped, after the run) | 2400 | not stated (bright 1-2 kHz band, probab… | rider POV camera (helmet/chest), o… |
| `PwnBE58KBPs` | 36.3–41.9 | held revs (no load) | 5170 | NONE (exhaust removed: 'how does a Tomo… | camera close to the open exhaust p… |
| `XASealpqva8` | 46.4–50.3 | held revs (no load) | 8560 | aftermarket Tecnigas Next R (blank) | shop camera near the tailpipe, sta… |
| `YBws2wYf2pk` | 0.2–3.3 | idle | 1830 | aftermarket Tecno (model not stated) | onboard camera |
| `mTfkdSSZQfM` | 5.6–10.0 | idle | 1980 | aftermarket MF Power (expansion-type) | handheld camera near the bike (200… |

### tomos-a3  →  model `(none; A3 = predecessor of tomos_a35)`

10 videos, 143 segments (A 23, B 114, C 6). Metadata + metrics: `research/sounds/yt/tomos-a3.json`; audio (local only): `research/sounds/yt-raw/tomos-a3/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`-CH7v90rz2U`](https://www.youtube.com/watch?v=-CH7v90rz2U) tomos automatik a3 zvuk | 2013-01-15 | 83 | aftermarket: silencer from a mini-cross ('prigusivac od mini crossa') | camera near the bike, stationary |
| [`6BhICcrmgz8`](https://www.youtube.com/watch?v=6BhICcrmgz8) Tomos A3 Automatic Lipnik exhaust | 2017-08-28 | 108 | aftermarket Lipnik (Slovenian sport exhaust) | camera near the bike, stationary; later part (88-107 s… |
| [`HwS6QT6DyJI`](https://www.youtube.com/watch?v=HwS6QT6DyJI) Tomos Automatic A3 tuned test | 2020-12-10 | 100 | aftermarket 'no name' (desc: 'Auspuh no name'; tags 'master auspuh') | GoPro onboard |
| [`ll8KEKhETMw`](https://www.youtube.com/watch?v=ll8KEKhETMw) tomos automatik zvuk | 2012-10-13 | 70 | aftermarket 'race replica' | camera near the bike, stationary |
| [`n8DRxLxSRMA`](https://www.youtube.com/watch?v=n8DRxLxSRMA) tomos automatic sound | 2010-05-08 | 60 | not stated | camera near the bike (2010; 4-8 kHz band reduced by th… |
| [`wlAlygUzDu8`](https://www.youtube.com/watch?v=wlAlygUzDu8) Tomos Automatic A3s zvuk/sound | 2014-03-14 | 20 | not stated | phone near the bike, stationary |
| [`zGCFxol-hYg`](https://www.youtube.com/watch?v=zGCFxol-hYg) TOMOS A3 S1 49cc 1978 with HOMOET Exhaust top speed 60+ | 2026-11-08 | 245 | aftermarket Homoet (expansion-type) | onboard camera, strong wind (tracker parked at its flo… |
| [`KVqybnl07f8`](https://www.youtube.com/watch?v=KVqybnl07f8) Tomos A3 Snor | 2010-09-04 | 55 | not stated | onboard / riding camera (2010) |
| [`eP3jFwWI5os`](https://www.youtube.com/watch?v=eP3jFwWI5os) Tomos A3 Airsal 70cc dellorto 15/15 | 2020-10-19 | 16 | not stated | phone near the bike, stationary |
| [`m96TUFH8ZRQ`](https://www.youtube.com/watch?v=m96TUFH8ZRQ) Tomos Automatic A3 Globoki zvok | 2007-10-14 | 46 | stock ('najglobji zvok na original avspuhu' = deepest sound on the or… | handheld camera, 2007 upload (4-8 kHz band cut by the … |

Grade-A segments (23 total, 10 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `-CH7v90rz2U` | 0.2–10.5 | idle | 2090 | aftermarket: silencer from a mini-cross… | camera near the bike, stationary |
| `-CH7v90rz2U` | 20.4–23.4 | held revs (no load) | 3190 | aftermarket: silencer from a mini-cross… | camera near the bike, stationary |
| `-CH7v90rz2U` | 53.0–54.0 | free-rev blip | 2980 | aftermarket: silencer from a mini-cross… | camera near the bike, stationary |
| `6BhICcrmgz8` | 18.4–19.9 | held revs (no load) | 2900 | aftermarket Lipnik (Slovenian sport exh… | camera near the bike, stationary; … |
| `6BhICcrmgz8` | 60.1–60.9 | rev-down / overrun | 2050 | aftermarket Lipnik (Slovenian sport exh… | camera near the bike, stationary; … |
| `HwS6QT6DyJI` | 11.5–22.1 | WOT pull 4.1k -> 8.3k | 6390 | aftermarket 'no name' (desc: 'Auspuh no… | GoPro onboard |
| `HwS6QT6DyJI` | 22.9–28.2 | WOT top of the pull ~8.7k | 8770 | aftermarket 'no name' (desc: 'Auspuh no… | GoPro onboard |
| `HwS6QT6DyJI` | 29.9–37.2 | steady cruise / constant throttle | 7220 | aftermarket 'no name' (desc: 'Auspuh no… | GoPro onboard |
| `ll8KEKhETMw` | 35.2–39.0 | held revs (no load) | 3390 | aftermarket 'race replica' | camera near the bike, stationary |
| `n8DRxLxSRMA` | 12.7–14.5 | idle | 2430 | not stated | camera near the bike (2010; 4-8 kH… |

### tomos-colibri  →  model `(none)`

8 videos, 60 segments (A 10, B 40, C 10). Metadata + metrics: `research/sounds/yt/tomos-colibri.json`; audio (local only): `research/sounds/yt-raw/tomos-colibri/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`-PeczZUgk9U`](https://www.youtube.com/watch?v=-PeczZUgk9U) Tomos Colibri Sound | 2013-07-08 | 69 | not stated | phone, stationary; talking/laughing at the start |
| [`Docss4AKO7o`](https://www.youtube.com/watch?v=Docss4AKO7o) Tomos colibri *zvuk motora* | 2018-04-30 | 29 | not stated | phone close to the bike, stationary |
| [`JA38g9NANig`](https://www.youtube.com/watch?v=JA38g9NANig) Tomos T15 SLC test | 2012-10-22 | 69 | not stated | camera, stationary start then riding (2012) |
| [`6XxnsLtxj88`](https://www.youtube.com/watch?v=6XxnsLtxj88) Tomos Colibri 1991 master exhaust | 2008-06-02 | 34 | aftermarket 'Master' exhaust | phone, stationary; 16-24 s very loud (handling/wind) |
| [`9cZ0tmNCU5o`](https://www.youtube.com/watch?v=9cZ0tmNCU5o) Tomos T12 Sound | 2016-02-08 | 40 | not stated (probably stock fishtail silencer) | phone, stationary |
| [`LY0hPGId48s`](https://www.youtube.com/watch?v=LY0hPGId48s) Tomos 14 TL-rad motora | 2017-08-05 | 68 | stock (restoration shop) | camera near the engine, stationary |
| [`WoXLpcwvA60`](https://www.youtube.com/watch?v=WoXLpcwvA60) Tomos 15 SLC top speed | 2018-10-21 | 58 | not stated | onboard phone/camera, wind (200-500 Hz band dominates) |
| [`hKNl5dXnQ1Y`](https://www.youtube.com/watch?v=hKNl5dXnQ1Y) Kako radi Tomos T12 posle dugog dugog stajanja 67 Godiste | 2022-11-19 | 77 | not stated (probably stock) | phone, stationary |

Grade-A segments (10 total, 6 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `-PeczZUgk9U` | 43.1–45.4 | idle | 1690 | not stated | phone, stationary; talking/laughin… |
| `Docss4AKO7o` | 9.5–12.9 | idle | 1790 | not stated | phone close to the bike, stationary |
| `Docss4AKO7o` | 12.9–14.3 | free-rev blip | 2930 | not stated | phone close to the bike, stationary |
| `Docss4AKO7o` | 14.9–20.6 | held revs (no load) | 4050 | not stated | phone close to the bike, stationary |
| `JA38g9NANig` | 2.7–5.3 | idle | 2680 | not stated | camera, stationary start then ridi… |
| `JA38g9NANig` | 13.3–16.2 | steady (held revs or cruise) | 3380 | not stated | camera, stationary start then ridi… |

### tomos-alpino  →  model `(none)`

8 videos, 175 segments (A 7, B 77, C 91). Metadata + metrics: `research/sounds/yt/tomos-alpino.json`; audio (local only): `research/sounds/yt-raw/tomos-alpino/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`Zt4DQ8mXW6s`](https://www.youtube.com/watch?v=Zt4DQ8mXW6s) Tomos apn 6 alpino | 2010-06-14 | 66 | aftermarket Lipnik (tags) | onboard camera |
| [`vaiipaqHn7U`](https://www.youtube.com/watch?v=vaiipaqHn7U) A Day With 2 Stroke 50cc Moped - TOMOS APN-6 Alpino | 2023-09-06 | 432 | stock (not stated otherwise; rarely-ridden original bike) | handheld + bike-mounted camera, vlog with some talking |
| [`RChP9HdwJMY`](https://www.youtube.com/watch?v=RChP9HdwJMY) Tomos apn 6s alpino 👍🏍🔥 | 2023-12-11 | 48 | not stated | phone, stationary |
| [`uA-6bDMFUnE`](https://www.youtube.com/watch?v=uA-6bDMFUnE) APN 6S Alpino | 2020-07-12 | 22 | not stated (desc 'E08-054 on APN 6S moped': part number, meaning unkn… | phone, stationary |
| [`2fQ8A09xIFk`](https://www.youtube.com/watch?v=2fQ8A09xIFk) Tomos alpino 45 part 2 | 2015-11-01 | 545 | not stated | bike/helmet camera off-road in mud, heavy wind |
| [`6V7n28-dekE`](https://www.youtube.com/watch?v=6V7n28-dekE) Tomos Alpino | 2012-12-29 | 123 | aftermarket Lamo Junior ('lamo junior, grobo nastavljen') | phone, near clipping level (very loud, centroid 3.2 kH… |
| [`E5T2rv8qbjc`](https://www.youtube.com/watch?v=E5T2rv8qbjc) Tomos alpino/gillardoni 75cc | 2025-07-23 | 63 | not stated | phone, stationary |
| [`Z_tEH6eLmMc`](https://www.youtube.com/watch?v=Z_tEH6eLmMc) APN alpino 3 | 2008-04-07 | 68 | not stated | onboard (2008) |

Grade-A segments (7 total, 5 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `Zt4DQ8mXW6s` | 15.7–17.3 | idle / roll-on at low rpm | 2140 | aftermarket Lipnik (tags) | onboard camera |
| `Zt4DQ8mXW6s` | 33.1–34.0 | WOT pull in gear | 2910 | aftermarket Lipnik (tags) | onboard camera |
| `Zt4DQ8mXW6s` | 37.6–39.6 | steady cruise / constant throttle | 6430 | aftermarket Lipnik (tags) | onboard camera |
| `vaiipaqHn7U` | 152.5–154.1 | idle (stationary) | 2760 | stock (not stated otherwise; rarely-rid… | handheld + bike-mounted camera, vl… |
| `vaiipaqHn7U` | 325.7–338.8 | steady cruise ~6.4k | 6460 | stock (not stated otherwise; rarely-rid… | handheld + bike-mounted camera, vl… |

### tomos-racers  →  model `tomos_d7 (proxy: D6 / GP 50 / BT 50)`

6 videos, 47 segments (A 12, B 27, C 8). Metadata + metrics: `research/sounds/yt/tomos-racers.json`; audio (local only): `research/sounds/yt-raw/tomos-racers/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`2TaASBIymPE`](https://www.youtube.com/watch?v=2TaASBIymPE) Tomos BT50(Backo Gradiste) Fly-By | 2010-10-03 | 15 | not stated (racing chamber by the sound) | trackside / roadside, fly-by |
| [`aa75H49PIoM`](https://www.youtube.com/watch?v=aa75H49PIoM) Tomos bt 50 tuned | 2011-03-15 | 54 | home-made expansion chamber ('home made exhaust (not good)') | camera near the bike; stationary then riding |
| [`vVZm9WnL18g`](https://www.youtube.com/watch?v=vVZm9WnL18g) Tomos 50cc GP pure sound | 2016-08-24 | 63 | racing expansion chamber | trackside camera, passes and pit |
| [`5Z2XVBeMgEU`](https://www.youtube.com/watch?v=5Z2XVBeMgEU) Tomos GP 50 Replica - small, colorful, loud, irresistible (… | 2021-12-03 | 85 | racing expansion chamber | pit / trackside camera with crowd |
| [`kJ7qBatPs1I`](https://www.youtube.com/watch?v=kJ7qBatPs1I) Tomos D6 50cc test | 2013-10-11 | 12 | racing expansion chamber | camera, test run (2013) |
| [`eGeGHVgyohM`](https://www.youtube.com/watch?v=eGeGHVgyohM) Tomos BT 50 n | 2013-01-12 | 42 | not stated | phone (2013) |

Grade-A segments (12 total, 4 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `2TaASBIymPE` | 4.6–6.0 | fly-by, approaching (Doppler-raised) | 10730 | not stated (racing chamber by the sound) | trackside / roadside, fly-by |
| `2TaASBIymPE` | 9.1–10.1 | fly-by, receding (Doppler-lowered) | 9560 | not stated (racing chamber by the sound) | trackside / roadside, fly-by |
| `aa75H49PIoM` | 21.9–23.9 | steady (held revs or cruise) | 8370 | home-made expansion chamber ('home made… | camera near the bike; stationary t… |
| `vVZm9WnL18g` | 7.9–9.5 | steady (held revs or cruise) | 15510 | racing expansion chamber | trackside camera, passes and pit |

### xr650r  →  model `xr650r`

12 videos, 54 segments (A 5, B 34, C 15). Metadata + metrics: `research/sounds/yt/xr650r.json`; audio (local only): `research/sounds/yt-raw/xr650r/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`_tcog5tEbO8`](https://www.youtube.com/watch?v=_tcog5tEbO8) xr650r UnCorked Stock Exhaust | 2016-03-19 | 25 | stock silencer, uncorked (US insert removed + snorkel/restrictor out … | handheld camera close to the rear / silencer outlet si… |
| [`ZkOG_EUUGZs`](https://www.youtube.com/watch?v=ZkOG_EUUGZs) xr650r UnCorked xrsOnly Slip On exhaust | 2016-03-19 | 30 | XR's Only slip-on silencer | handheld camera at the rear, same as _tcog5tEbO8 |
| [`MqazPrSxRjw`](https://www.youtube.com/watch?v=MqazPrSxRjw) Honda XR650R - Stock exhaust sound check | 2021-10-25 | 174 | stock silencer on a custom exhaust manifold (head pipe) | phone/camera a few metres away (low level, about -26 d… |
| [`b2JBvojvcXU`](https://www.youtube.com/watch?v=b2JBvojvcXU) 2002 Honda xr650r cold start and idle. | 2019-03-02 | 172 | presumably stock (2002 bike with about 20 h, original tyres/chain); U… | phone/camera near the bike, moderate distance |
| [`j-rxTEuFPAg`](https://www.youtube.com/watch?v=j-rxTEuFPAg) FMF PowerCore 4 full exhaust Honda XR650R | 2021-08-08 | 60 | FMF PowerCore 4 full system (header + PowerCore 4 slip-on) | close to the silencer (channel "Motor Pure Sound RAW",… |
| [`CfeqCxGgKKE`](https://www.youtube.com/watch?v=CfeqCxGgKKE) AKRAPOVIC SOUND HONDA XR 650 R | 2013-09-19 | 80 | Akrapovic full system ("scarico completo akrapovic"), Dall'Ara XR650R | camera near the rear, recording hot (about -10 dBFS RM… |
| [`l0DJ2hCdWs8`](https://www.youtube.com/watch?v=l0DJ2hCdWs8) XR650R white brothers e series exhaust | 2017-11-26 | 115 | White Brothers E-Series silencer (description: emblem changed to Two … | phone close to the bike, hot level |
| [`WE5m6-e7BSA`](https://www.youtube.com/watch?v=WE5m6-e7BSA) XR650R with FMF Powercore exhaust vs Stock | 2026-10-05 | 145 | stock vs FMF PowerCore 4 with spark arrestor (title/description); whi… | phone near the silencer; phone AGC/limiter (RMS about … |
| [`3y-jHLyUpNo`](https://www.youtube.com/watch?v=3y-jHLyUpNo) Honda XR650R Exhaust Comparison | 2010-10-25 | 109 | uncorked XR650R + UNI filter: stock muffler tip, HRC tip, FMF Q4, FMF… | camera at the rear, same placement throughout |
| [`GgErXaK3gzc`](https://www.youtube.com/watch?v=GgErXaK3gzc) Honda XR650R - Stock exhaust rumble | 2019-08-25 | 74 | stock exhaust (title) | camera at the roadside/yard while the bike revs and ri… |
| [`ioVuzwkp48Q`](https://www.youtube.com/watch?v=ioVuzwkp48Q) 2002 XR650R Uncorked Acceleration | 2022-10-12 | 170 | stock silencer, uncorked (title) | onboard camera (on bike or rider); strong limiter (lev… |
| [`B-ubVS5ESBU`](https://www.youtube.com/watch?v=B-ubVS5ESBU) XR650R WOT Flyby | 2009-02-20 | 12 | stock silencer, fully uncorked | camera at the roadside, distant, wind on the mic; audi… |

Grade-A segments (5 total, 5 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `_tcog5tEbO8` | 10.8–15.0 | idle (warm) | 1810 | stock silencer, uncorked (US insert rem… | handheld camera close to the rear … |
| `MqazPrSxRjw` | 38.0–45.5 | fast idle (choke) | 2909 | stock silencer on a custom exhaust mani… | phone/camera a few metres away (lo… |
| `MqazPrSxRjw` | 99.5–107.5 | idle (warm) | 1511 | stock silencer on a custom exhaust mani… | phone/camera a few metres away (lo… |
| `b2JBvojvcXU` | 55.0–72.0 | idle (cold, choke off) | 1346 | presumably stock (2002 bike with about … | phone/camera near the bike, modera… |
| `j-rxTEuFPAg` | 0.3–9.3 | idle (warm) | 1998 | FMF PowerCore 4 full system (header + P… | close to the silencer (channel "Mo… |

### xr650l  →  model `xr650l`

12 videos, 77 segments (A 20, B 31, C 26). Metadata + metrics: `research/sounds/yt/xr650l.json`; audio (local only): `research/sounds/yt-raw/xr650l/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`MHDtdxqfHkw`](https://www.youtube.com/watch?v=MHDtdxqfHkw) XR650L Drive-by with Stock Exhaust | 2018-07-10 | 50 | stock | camera at the roadside for three drive-bys, then near … |
| [`HpA2FWnLTFE`](https://www.youtube.com/watch?v=HpA2FWnLTFE) 2006 Honda XR650L Stock Exhaust | 2009-02-19 | 60 | stock (2006) | 2009 camera close to the bike; weak low end (HF bands … |
| [`xT-QeX5lLBM`](https://www.youtube.com/watch?v=xT-QeX5lLBM) 2020 XR650L STOCK MUFFLER | 2020-06-15 | 65 | stock muffler (2020) | phone near the rear |
| [`QlwK8Xgq-84`](https://www.youtube.com/watch?v=QlwK8Xgq-84) XR650L stock muffler sound w/ without baffle | 2015-05-21 | 89 | stock muffler with baffle IN (1-18 s) and baffle OUT (59-71 s) (narra… | phone close to the outlet |
| [`bbxQ4EIdm38`](https://www.youtube.com/watch?v=bbxQ4EIdm38) 2023 XR650L Yoshi RS 2 Slip On, Before and After | 2024-02-19 | 252 | stock muffler (59-86 s) vs Yoshimura RS-2 slip-on (121-154 s) | camera at the rear next to a dB meter, same placement … |
| [`cqNEOoqPBOw`](https://www.youtube.com/watch?v=cqNEOoqPBOw) XR650L with XR's Only Stainless Silencer, with and without … | 2009-04-14 | 93 | XR's Only stainless silencer, quiet-core insert in and out (order not… | 2009 digital camera near the rear; audio band-limited … |
| [`i5UJRS7e_Ok`](https://www.youtube.com/watch?v=i5UJRS7e_Ok) XR650L Supertrapp IDS2 Exhaust Sounds | 2016-09-24 | 71 | SuperTrapp IDS2 (disc count not stated) | camera at the roadside for the fly-by, then near the b… |
| [`MCF5o5VCPpU`](https://www.youtube.com/watch?v=MCF5o5VCPpU) Honda XR650L POV Ride at Dusk / Pure Exhaust Sound - No Mus… | 2026-01-03 | 897 | not stated (no mods listed; presumed stock) | rider POV action camera (Insta360 Ace Pro 2), no music… |
| [`AdTdjOHckcw`](https://www.youtube.com/watch?v=AdTdjOHckcw) XR650L Exhaust Comparison - Big Gun vs FMF vs DG | 2019-02-17 | 896 | DG slip-on (narration: "one of the cheapest" DG pipe; ProCycle lists … | separate audio recorder velcroed under the seat on the… |
| [`b32YbLF-JFs`](https://www.youtube.com/watch?v=b32YbLF-JFs) XR650L / Before and After Comparison (Uncorked) *Best with … | 2024-07-18 | 377 | before: stock; after: Lexx MXe slip-on | on-bike / rider camera on trail; audio normalised clos… |
| [`ebk3wwBly68`](https://www.youtube.com/watch?v=ebk3wwBly68) Honda XR650L FMF Q4 Exhaust Install and Sounds | 2025-10-06 | 702 | FMF Q4 slip-on (spark arrestor) | camera on a tripod for ride-bys and idle, then onboard |
| [`VAPFgkHJWzg`](https://www.youtube.com/watch?v=VAPFgkHJWzg) Honda XR650L/XR650R Exhaust Sound🔥Big Gun,CZR,DG,FMF,LeoVin… | 2024-12-22 | 469 | compilation of 17 exhaust clips (see condition per segment) | mixed: clips taken from other videos, each loudness-no… |

Grade-A segments (20 total, 10 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `xT-QeX5lLBM` | 16.0–50.5 | idle (cold start then idle) | 1703 | stock muffler (2020) | phone near the rear |
| `xT-QeX5lLBM` | 41.5–49.5 | idle (steadiest 8 s) | 1690 | stock muffler (2020) | phone near the rear |
| `bbxQ4EIdm38` | 59.5–70.0 | idle (stock muffler) | 1258 | stock muffler (59-86 s) vs Yoshimura RS… | camera at the rear next to a dB me… |
| `bbxQ4EIdm38` | 126.0–137.0 | idle (Yoshimura RS-2) | 1321 | stock muffler (59-86 s) vs Yoshimura RS… | camera at the rear next to a dB me… |
| `i5UJRS7e_Ok` | 3.5–8.5 | ride-by WOT ~6000 rpm (approach) | 6007 | SuperTrapp IDS2 (disc count not stated) | camera at the roadside for the fly… |
| `i5UJRS7e_Ok` | 54.0–66.0 | idle (warm) | 1793 | SuperTrapp IDS2 (disc count not stated) | camera at the roadside for the fly… |
| `MCF5o5VCPpU` | 61.0–69.0 | onboard steady cruise ~5700 | 5707 | not stated (no mods listed; presumed st… | rider POV action camera (Insta360 … |
| `MCF5o5VCPpU` | 149.0–157.0 | onboard cruise ~4600 | 4755 | not stated (no mods listed; presumed st… | rider POV action camera (Insta360 … |
| `MCF5o5VCPpU` | 380.5–388.5 | onboard cruise ~3400 | 3368 | not stated (no mods listed; presumed st… | rider POV action camera (Insta360 … |
| `AdTdjOHckcw` | 558.0–564.0 | onboard steady cruise ~3400 (stock muffler) | 3397 | stock muffler (video 441-605 s), then c… | same under-seat recorder |

### nx650  →  model `nx650`

10 videos, 37 segments (A 4, B 27, C 6). Metadata + metrics: `research/sounds/yt/nx650.json`; audio (local only): `research/sounds/yt-raw/nx650/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`2LFxktvqsMU`](https://www.youtube.com/watch?v=2LFxktvqsMU) Honda Dominator '93 rd02 - the sound of the exhaust pipes a… | 2014-04-12 | 142 | stock 2-into-2, both OEM silencers | hand-held camera at the rear, ~1 m (exhaust side), sta… |
| [`6rLUSoyuYtM`](https://www.youtube.com/watch?v=6rLUSoyuYtM) Honda nx 650 Dominator stock exhaust | 2016-05-28 | 68 | stock 2-into-2 (title/description: stock exhaust) | phone, near the silencers, stationary, evening |
| [`Cjz5XyHzDkY`](https://www.youtube.com/watch?v=Cjz5XyHzDkY) NX650 Dominator - stock exhaust | 2020-09-04 | 59 | stock (title) | phone/camera at the roadside; bike idles in front, rid… |
| [`0DieiOyDQQ4`](https://www.youtube.com/watch?v=0DieiOyDQQ4) Honda nx 650 Dominator - Escapes de origen | 2017-02-25 | 16 | stock twin silencers ("escapes de origen") | phone ~0.5 m behind the silencers, hot level |
| [`9ZP0j3to5Ug`](https://www.youtube.com/watch?v=9ZP0j3to5Ug) Honda nx 650 Dominator - Arrow Paris Dakar with db killer. | 2017-04-29 | 56 | Arrow Paris-Dakar replica slip-on WITH dB-killer (catalogue nx650-arr… | phone ~0.5 m behind the can, hot level |
| [`nxD_mwzuvrc`](https://www.youtube.com/watch?v=nxD_mwzuvrc) Honda nx 650 Dominator - Arrow paris dakar - NO DBK | 2017-02-25 | 60 | Arrow Paris-Dakar replica WITHOUT dB-killer | phone ~0.5 m behind the can, hot level |
| [`HGtV-td-TAA`](https://www.youtube.com/watch?v=HGtV-td-TAA) Honda NX 650 Dominator - Original Exhaust vs GPR Furore Nero | 2020-03-01 | 52 | stock dual silencers (5-28 s) then GPR Furore Nero single can (30-51 … | phone, rear, stationary; same position both halves (as… |
| [`3jntaMsto4s`](https://www.youtube.com/watch?v=3jntaMsto4s) Honda Dominator NX 650 Original Sound | 2009-03-28 | 79 | stock RD08 | press video, camera mic at the rear (distance unknown) |
| [`56HLEfRBaNA`](https://www.youtube.com/watch?v=56HLEfRBaNA) NX650 Dominator lithium battery cold start | 2025-10-21 | 59 | stock (assumed, not stated) | camera near the engine/left side, stationary, cold wea… |
| [`sxUaRSjhSIg`](https://www.youtube.com/watch?v=sxUaRSjhSIg) Dominator NX 650 Beschleunigung von 0 auf 180 Km/h - Didlpo… | 2015-01-10 | 34 | not stated | onboard camera |

Grade-A segments (4 total, 3 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `2LFxktvqsMU` | 88–122 | idle-warm | 1266 | stock 2-into-2, both OEM silencers | hand-held camera at the rear, ~1 m… |
| `6rLUSoyuYtM` | 14–29 | idle-warm | 1329 | stock 2-into-2 (title/description: stoc… | phone, near the silencers, station… |
| `Cjz5XyHzDkY` | 36–43 | idle-warm | 1544 | stock (title) | phone/camera at the roadside; bike… |

### xt600  →  model `xt600`

10 videos, 53 segments (A 9, B 33, C 11). Metadata + metrics: `research/sounds/yt/xt600.json`; audio (local only): `research/sounds/yt-raw/xt600/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`pOEN5Uor5o0`](https://www.youtube.com/watch?v=pOEN5Uor5o0) Yamaha XT 600 Topspeed / Autobahn / HQ Sound | 2018-05-22 | 237 | GPR Trevale slip-on (aftermarket) | Zoom H1 recorder (autolevel) on the bike, onboard; Xia… |
| [`RSQBp-xp6Ng`](https://www.youtube.com/watch?v=RSQBp-xp6Ng) Yamaha XT600 1986 sound x stock muffler x no dbkiller | 2021-02-22 | 159 | stock silencer, dB-killer OUT | iPhone 7 mounted near the rear/silencer, onboard (GoPr… |
| [`8OoTZF_GsF8`](https://www.youtube.com/watch?v=8OoTZF_GsF8) Yamaha XT 600E sound ORIGINAL/RP exhaust | 2015-05-25 | 118 | part 1 (10-63 s): ORIGINAL silencer; part 2 (68-117 s): "RP" aftermar… | camera at the rear, stationary; level/position looks s… |
| [`epQrT2zHmAg`](https://www.youtube.com/watch?v=epQrT2zHmAg) 1994 Yamaha XT 600 dual sport cold start Exhaust Sound | 2021-09-10 | 24 | not stated (looks stock in the tags: none) | phone near the silencer, stationary |
| [`uE5DWLC43dE`](https://www.youtube.com/watch?v=uE5DWLC43dE) Yamaha XT600 2KF first start since rebuild | 2015-06-29 | 216 | not stated (restored bike) | camera beside the bike on a stand |
| [`KrUUWpMox_I`](https://www.youtube.com/watch?v=KrUUWpMox_I) Yamaha XT 600 2kf 1989 - Start & Sound | 2018-02-23 | 79 | not stated (appears stock) | camera, stationary, distance unknown |
| [`g09pxZOidDQ`](https://www.youtube.com/watch?v=g09pxZOidDQ) Yamaha XT 600 2KF Sebring Sound | 2016-04-07 | 85 | Sebring silencer (catalogue xt600-sebring-enduro) | phone, stationary; second clip from the roadside |
| [`LCawH4JXpqs`](https://www.youtube.com/watch?v=LCawH4JXpqs) XT 600 E Sebring Sound | 2015-06-22 | 106 | Sebring stainless silencer + stainless "Leistungskruemmer" header | camera, stationary, near the rear |
| [`rEbn0hJm9Ts`](https://www.youtube.com/watch?v=rEbn0hJm9Ts) Yamaha XT600Z Tenere (3AJ) 1989 Engine Sound | 2016-01-09 | 41 | not stated | close to the engine (mechanical noise dominates) |
| [`NcieGpkcwd8`](https://www.youtube.com/watch?v=NcieGpkcwd8) XT 600 Marving | 2015-09-03 | 64 | Marving silencer + abp stainless header (catalogue xt600-marving-amac… | phone very close, overloaded |

Grade-A segments (9 total, 7 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `pOEN5Uor5o0` | 63–95 | wot-top-gear-slow-climb | 6459 | GPR Trevale slip-on (aftermarket) | Zoom H1 recorder (autolevel) on th… |
| `pOEN5Uor5o0` | 101–108 | wot-top-gear | 5998 | GPR Trevale slip-on (aftermarket) | Zoom H1 recorder (autolevel) on th… |
| `pOEN5Uor5o0` | 200–205 | cruise-steady | 2944 | GPR Trevale slip-on (aftermarket) | Zoom H1 recorder (autolevel) on th… |
| `RSQBp-xp6Ng` | 101–109 | cruise-steady | 2816 | stock silencer, dB-killer OUT | iPhone 7 mounted near the rear/sil… |
| `8OoTZF_GsF8` | 12–19 | cold-fast-idle-part1-stock | 2321 | part 1 (10-63 s): ORIGINAL silencer; pa… | camera at the rear, stationary; le… |
| `8OoTZF_GsF8` | 68–108 | idle-part2-RP | 1709 | part 1 (10-63 s): ORIGINAL silencer; pa… | camera at the rear, stationary; le… |
| `epQrT2zHmAg` | 18–23.5 | cold-fast-idle | 2116 | not stated (looks stock in the tags: no… | phone near the silencer, stationary |

### dr650se  →  model `dr650se`

11 videos, 81 segments (A 21, B 40, C 20). Metadata + metrics: `research/sounds/yt/dr650se.json`; audio (local only): `research/sounds/yt-raw/dr650se/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`UoUWak3zspI`](https://www.youtube.com/watch?v=UoUWak3zspI) 2024 Suzuki DR650 stock exhaust sound mini fly-bys with som… | 2024-08-23 | 238 | stock (2024 US-spec OEM silencer, "stock emissions exhaust") | GoPro Hero12 at roadside (camera internal mics, auto g… |
| [`ho1nKaK6N1U`](https://www.youtube.com/watch?v=ho1nKaK6N1U) DOMINATOR vs STOCK SILENCER SOUND TEST SUZUKI DR650 SE | 2021-05-28 | 242 | A/B test: stock silencer vs Dominator slip-on with dB-killer (which h… | camera at rear/side of the parked bike for the static … |
| [`Ut7IpM5Gi6M`](https://www.youtube.com/watch?v=Ut7IpM5Gi6M) 🔥DR650 Leo Vince X3 vs Stock Exhaust / Real Sound Test | 2025-09-29 | 159 | A/B: stock vs LeoVince X3 slip-on; order not determinable from audio … | rider/camera onboard + some static; narration over par… |
| [`3hKxjx4oe6Y`](https://www.youtube.com/watch?v=3hKxjx4oe6Y) Suzuki DR 650 HQ Soundcheck with Stock, LeoVince x3 and MSR… | 2017-10-12 | 117 | same bike, same mics, back-to-back: Suzuki stock silencer; MSR stainl… | AKG C3000 + AKG C1000 condensers -> Focusrite Scarlett… |
| [`Y9mbZYPGmVw`](https://www.youtube.com/watch?v=Y9mbZYPGmVw) 2022 Suzuki DR650S Dyno Test | 2022-03-13 | 95 | stock (2022 DR650S, magazine dyno test, OEM exhaust) | dyno cell, camera mic; loudness looks normalised/limit… |
| [`uU7hbebHmi8`](https://www.youtube.com/watch?v=uU7hbebHmi8) Suzuki DR650SE DG V2 Slip On Exhaust Before & After Install… | 2016-06-30 | 60 | before/after: stock silencer, then DG V2 slip-on | Rode VideoMic Pro on a DSLR (Canon 7D II), static, beh… |
| [`cVi7zTTWZSY`](https://www.youtube.com/watch?v=cVi7zTTWZSY) FMF Q4 on DR 650 | 2010-01-31 | 183 | FMF Q4 slip-on with stock header pipe | handheld camera near the silencer, static bike; 2010 u… |
| [`xiMf0QVgK9k`](https://www.youtube.com/watch?v=xiMf0QVgK9k) Suzuki DR650 Akrapovic Soundcheck&FlyBy | 2016-05-20 | 126 | Akrapovic slip-on (model not stated; probably a universal/other-model… | static camera at roadside; bike does fly-bys and a rev… |
| [`oomYZTm1yAI`](https://www.youtube.com/watch?v=oomYZTm1yAI) Suzuki DR650 stock muffler vs Delkevic slip-on | 2019-04-25 | 122 | before/after: stock silencer (0-55 s), Delkevic tri-oval 320 mm stain… | handheld phone/camera walking around the bike, narrati… |
| [`Iem3NHPksfI`](https://www.youtube.com/watch?v=Iem3NHPksfI) Suzuki DR650: Ride With Me - Engine Sound Only | 2023-11-19 | 752 | Yoshimura slip-on (model not stated; RS-2 is the current DR650 Yoshim… | onboard, dedicated audio recorder (technique credited … |
| [`6M9dlQNoI7c`](https://www.youtube.com/watch?v=6M9dlQNoI7c) Suzuki DR 650 Big Gun Exhaust EVO R Slip On | 2017-04-17 | 23 | Big Gun EVO R slip-on, part 09-5652 (maker promo clip) | maker promo, static; first ~5 s may carry a sting/musi… |

Grade-A segments (21 total, 10 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `UoUWak3zspI` | 13.0–24.0 | pass-by under throttle then roll-off (approa… | 2743 | stock (2024 US-spec OEM silencer, "stoc… | GoPro Hero12 at roadside (camera i… |
| `UoUWak3zspI` | 56.0–62.0 | pass-by | 3555 | stock (2024 US-spec OEM silencer, "stoc… | GoPro Hero12 at roadside (camera i… |
| `UoUWak3zspI` | 91.0–95.0 | idle near camera (warm) | 1429 | stock (2024 US-spec OEM silencer, "stoc… | GoPro Hero12 at roadside (camera i… |
| `3hKxjx4oe6Y` | 38.5–43.5 | idle, STOCK silencer (Holeshot header) | 1303 | same bike, same mics, back-to-back: Suz… | AKG C3000 + AKG C1000 condensers -… |
| `3hKxjx4oe6Y` | 67.5–70.8 | idle, MSR with dB-killer | 1380 | same bike, same mics, back-to-back: Suz… | AKG C3000 + AKG C1000 condensers -… |
| `3hKxjx4oe6Y` | 71.0–74.8 | idle, MSR round WITHOUT dB-killer | 1359 | same bike, same mics, back-to-back: Suz… | AKG C3000 + AKG C1000 condensers -… |
| `uU7hbebHmi8` | 6.5–38.0 | idle, STOCK silencer (before) | 1307 | before/after: stock silencer, then DG V… | Rode VideoMic Pro on a DSLR (Canon… |
| `uU7hbebHmi8` | 41.5–49.3 | idle, DG V2 (after) | 1485 | before/after: stock silencer, then DG V… | Rode VideoMic Pro on a DSLR (Canon… |
| `uU7hbebHmi8` | 56.0–58.8 | idle, DG V2 | 1431 | before/after: stock silencer, then DG V… | Rode VideoMic Pro on a DSLR (Canon… |
| `xiMf0QVgK9k` | 38.5–55.0 | pass-by | 4632 | Akrapovic slip-on (model not stated; pr… | static camera at roadside; bike do… |

### fz6  →  model `fz6`

10 videos, 40 segments (A 5, B 21, C 14). Metadata + metrics: `research/sounds/yt/fz6.json`; audio (local only): `research/sounds/yt-raw/fz6/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`jUVrbHEXX7k`](https://www.youtube.com/watch?v=jUVrbHEXX7k) FZ6 Stock Exhaust | 2007-08-15 | 46 | stock (title) | phone/camera at the rear, mono, close |
| [`u5vcFoKoTls`](https://www.youtube.com/watch?v=u5vcFoKoTls) Yamaha Fz6 with stock exhaust | 2013-04-13 | 44 | stock (desc: "this video is before the change when I put the sport ex… | camera, stereo, near the tail |
| [`PbC2Vk2IgJM`](https://www.youtube.com/watch?v=PbC2Vk2IgJM) Yamaha FZ6 - Stock exhaust vs LeoVince SBK | 2015-06-18 | 83 | A: stock (title order, unverified); B: LeoVince SBK slip-on (title or… | camera; clip A far/thin (centroid ~1 kHz), clip B clos… |
| [`QElXFgsRcfs`](https://www.youtube.com/watch?v=QElXFgsRcfs) FZ6 Fazer - Stock Exhaust vs LeoVince SBK Alu | 2011-04-30 | 152 | stock vs LeoVince SBK Alu (clip assignment unverified) | camera |
| [`YcOuDcIP-ZY`](https://www.youtube.com/watch?v=YcOuDcIP-ZY) FZ6 warm idle, adjusted | 2012-09-08 | 11 | presumably stock (not stated) | camera, mono |
| [`Ayq75K48VTw`](https://www.youtube.com/watch?v=Ayq75K48VTw) Yamaha Fz6 Fazer разгон до упора + Fly by. Acceleration to … | 2014-04-21 | 157 | stock (desc: "stock Fazer on 92 octane") | onboard camera, wind-exposed |
| [`0zu0pyAZ_9c`](https://www.youtube.com/watch?v=0zu0pyAZ_9c) Yamaha FZ6 600 Fazer 💥 Dyno test🔥 Pure Sound 🔊 Stock vs. Do… | 2021-06-14 | 124 | stock vs Dominator slip-on (S1-specific Dominator links in desc); pul… | dyno room, close |
| [`QEooLECQTAo`](https://www.youtube.com/watch?v=QEooLECQTAo) FZ6 Fazer - 1st. start of season | 2013-03-01 | 89 | Two Brothers (desc: "Sound by Two Brothers") | camera close, clips at start |
| [`9mupW2B7TIY`](https://www.youtube.com/watch?v=9mupW2B7TIY) FZ6 Two Brothers titanium, with baffles & FZ1 OEM Exhaust | 2009-11-29 | 33 | Two Brothers titanium slip-on WITH baffles; title also mentions FZ1 O… | camera |
| [`pyaINPi4wJw`](https://www.youtube.com/watch?v=pyaINPi4wJw) 2004 Yamaha FZ6 Akrapovič exhaust | 2018-02-11 | 55 | Akrapovic (title; model not stated) | phone |

Grade-A segments (5 total, 4 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `QElXFgsRcfs` | 133.5–139.0 | idle | 1251 | stock vs LeoVince SBK Alu (clip assignm… | camera |
| `YcOuDcIP-ZY` | 1.0–9.6 | warm idle | 1316 | presumably stock (not stated) | camera, mono |
| `Ayq75K48VTw` | 124.0–131.0 | idle after run | 1375 | stock (desc: "stock Fazer on 92 octane") | onboard camera, wind-exposed |
| `9mupW2B7TIY` | 11.0–19.0 | idle | 1440 | Two Brothers titanium slip-on WITH baff… | camera |

### f900xr  →  model `f900xr`

11 videos, 45 segments (A 15, B 24, C 6). Metadata + metrics: `research/sounds/yt/f900xr.json`; audio (local only): `research/sounds/yt-raw/f900xr/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`bqGoPVKIeKU`](https://www.youtube.com/watch?v=bqGoPVKIeKU) BMW F900XR / Exhaust Sound with standard muffler | 2020-03-21 | 43 | stock (title) | camera, two clips at different distances |
| [`Yk_tY9xAJIo`](https://www.youtube.com/watch?v=Yk_tY9xAJIo) BMW F900XR Stock Exhaust vs MIVV X-M1 Titanium | 2023-01-25 | 95 | stock (13-41 s) then MIVV X-M1 titanium slip-on, dB-killer in (57-95 … | camera at the rear, same position both clips (levels m… |
| [`bLHTurpPa0A`](https://www.youtube.com/watch?v=bLHTurpPa0A) Sound BMW F900xr | 2020-01-23 | 39 | stock (dealer, new bike) | camera |
| [`NOEoWewHY_Y`](https://www.youtube.com/watch?v=NOEoWewHY_Y) 2025 BMW F 900 XR VS. Triumph Tiger Sport 800 - Engine Nois… | 2025-03-19 | 217 | stock (2025 F 900 XR, dealer bike) | camera, presenter nearby |
| [`XlCh_dzF2fs`](https://www.youtube.com/watch?v=XlCh_dzF2fs) BMW F900XR akrapovic titanium exhaust system sound | 2021-07-17 | 28 | Akrapovic titanium (title; slip-on presumably) | camera close to the can |
| [`7aHEDUtJDTs`](https://www.youtube.com/watch?v=7aHEDUtJDTs) BMW F900 XR Blackstorm -Triple Black Akrapovic Slip-On Soun… | 2022-05-28 | 109 | Akrapovic slip-on, black (title/desc) | camera, moved closer after ~65 s |
| [`ipAsuCf-uj8`](https://www.youtube.com/watch?v=ipAsuCf-uj8) REMUS Exhaust BMW F900R/XR / Official Sound Video | 2021-03-18 | 76 | REMUS NXT slip-on (official REMUS video) | production video, ride-bys/onboard mix |
| [`eAtdgn4TQDY`](https://www.youtube.com/watch?v=eAtdgn4TQDY) REMUS pro BMW F900R XR | 2022-01-09 | 94 | REMUS (distributor video; presumably NXT slip-on) | production video |
| [`KqEOzpGanCs`](https://www.youtube.com/watch?v=KqEOzpGanCs) BMW F900R 💥 Dyno & Flames 🔥 Pure Sound 🔊 Stock vs. Dominato… | 2021-04-21 | 126 | F 900 R MY2020: stock (8-16 s), Dominator HPS slip-on (16-33 s), Domi… | dyno room, close |
| [`W8pa_L_U8-c`](https://www.youtube.com/watch?v=W8pa_L_U8-c) BMW F 900 XR sound [RAW Onboard] | 2020-02-02 | 963 | stock (desc: "all stock ... stock exhaust") | onboard (Schaaf RAW Onboard, rider-position mics) |
| [`LrRiIiyiqG4`](https://www.youtube.com/watch?v=LrRiIiyiqG4) BMW F900XR 2025 / POV Sunset Mountain Ride [RAW SOUND - No … | 2026-09-28 | 464 | stock (desc: "pure stock exhaust and engine raw sound") | onboard POV |

Grade-A segments (15 total, 10 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `Yk_tY9xAJIo` | 17.0–31.0 | cold fast idle | 1971 | stock (13-41 s) then MIVV X-M1 titanium… | camera at the rear, same position … |
| `Yk_tY9xAJIo` | 38.0–41.0 | idle after rev | 1449 | stock (13-41 s) then MIVV X-M1 titanium… | camera at the rear, same position … |
| `Yk_tY9xAJIo` | 59.0–72.0 | fast idle | 2019 | stock (13-41 s) then MIVV X-M1 titanium… | camera at the rear, same position … |
| `bLHTurpPa0A` | 9.0–23.5 | fast idle | 1955 | stock (dealer, new bike) | camera |
| `XlCh_dzF2fs` | 4.5–17.5 | idle | 1231 | Akrapovic titanium (title; slip-on pres… | camera close to the can |
| `7aHEDUtJDTs` | 37.0–41.5 | first start, flare | 2016 | Akrapovic slip-on, black (title/desc) | camera, moved closer after ~65 s |
| `7aHEDUtJDTs` | 50.0–64.0 | idle | 1236 | Akrapovic slip-on, black (title/desc) | camera, moved closer after ~65 s |
| `ipAsuCf-uj8` | 62.0–66.5 | idle | 1256 | REMUS NXT slip-on (official REMUS video) | production video, ride-bys/onboard… |
| `LrRiIiyiqG4` | 453.3–456.8 | steady riding | 3688 | stock (desc: "pure stock exhaust and en… | onboard POV |
| `LrRiIiyiqG4` | 98.3–103.8 | pull | 3817 | stock (desc: "pure stock exhaust and en… | onboard POV |

### sx125  →  model `sx125`

10 videos, 54 segments (A 6, B 30, C 18). Metadata + metrics: `research/sounds/yt/sx125.json`; audio (local only): `research/sounds/yt-raw/sx125/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`Qm9jxR9VsS0`](https://www.youtube.com/watch?v=Qm9jxR9VsS0) Aprilia SX 125 2018/ (Original) Soundcheck | 2018-08-14 | 16 | stock (title: 'Original') | phone, near the rear of the bike (walk-around soundche… |
| [`v-cU2pkKtvI`](https://www.youtube.com/watch?v=v-cU2pkKtvI) Aprilia SX 125 2021 Sound | 2021-05-28 | 100 | stock ('the original sound') | phone at the rear/side, stationary |
| [`efP2Un9lKqM`](https://www.youtube.com/watch?v=efP2Un9lKqM) 2021 Aprilia Sx 125 Soundcheck Euro 5 | 2021-03-31 | 21 | stock (title 'Soundcheck Euro 5'; no mods stated) | phone, stationary |
| [`iubEu3GuDgg`](https://www.youtube.com/watch?v=iubEu3GuDgg) Aprilia SX125 2020 4-stroke ARROW vs Stock exhaust (Compari… | 2021-06-14 | 73 | 0:00 stock / 0:22 Arrow Thunder slip-on (alu, 52509AK) with dB-killer… | phone, stationary at the exhaust side; same position f… |
| [`fQ6UmDsad7g`](https://www.youtube.com/watch?v=fQ6UmDsad7g) Aprilia SX 125 2021 Arrow Thunder Exhaust / comparison Stoc… | 2022-05-15 | 301 | chapters: 0:06 stock / 1:00 Arrow Thunder slip-on with dB-killer / 2:… | camera/phone; stationary for revs + ride-by, then onbo… |
| [`BqazEeoZsVs`](https://www.youtube.com/watch?v=BqazEeoZsVs) Aprilia SX 125 RAW Sound // Arrow Thunder // No Windnoise /… | 2021-08-16 | 537 | Arrow Thunder slip-on WITHOUT dB-killer + Arrow racing header (= full… | phone in the rider's backpack (description) |
| [`RjgmMhoYvQ0`](https://www.youtube.com/watch?v=RjgmMhoYvQ0) Aprilia SX 125 2021 Euro 5 - Exhaust / Auspuff GPR Furore E… | 2022-06-08 | 79 | GPR Furore EVO4 Nero slip-on (homologated, catalysed) | phone, two positions: farther (5-20 s) and close to th… |
| [`-yt-vytuFN8`](https://www.youtube.com/watch?v=-yt-vytuFN8) Aprilia SX 125 (2019) Fake Akrapovič VS Original EXHAUST SO… | 2020-01-25 | 101 | clip A (16-42 s, quiet, bright) and clip B (66-99 s, ~12 dB louder, d… | phone; distance not stated, probably differs between c… |
| [`AJCVz79MoAo`](https://www.youtube.com/watch?v=AJCVz79MoAo) APRILIA SX 125 2023 FIGHTING A MOUNTAIN // 4K 60 FPS // RAW… | 2023-10-22 | 801 | stock (title 'STOCK EXHAUST') | action camera (DJI Osmo Action 3) on the rider, 'no wi… |
| [`jsFnQNocTMQ`](https://www.youtube.com/watch?v=jsFnQNocTMQ) MY NEW 2025 APRILIA SX 125 / WALK AROUND AND SOUND | 2026-11-14 | 172 | stock (new shorter E5+ silencer) | phone, walk-around (owner talking 0-81 s) |

Grade-A segments (6 total, 6 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `v-cU2pkKtvI` | 32.1–53.4 | idle-warm | 2063 | stock ('the original sound') | phone at the rear/side, stationary |
| `v-cU2pkKtvI` | 15.8–20.4 | idle-after-start | 2261 | stock ('the original sound') | phone at the rear/side, stationary |
| `iubEu3GuDgg` | 27.5–30.0 | idle-arrow-dbk | 2102 | 0:00 stock / 0:22 Arrow Thunder slip-on… | phone, stationary at the exhaust s… |
| `RjgmMhoYvQ0` | 5.8–10.4 | idle-gpr | 2221 | GPR Furore EVO4 Nero slip-on (homologat… | phone, two positions: farther (5-2… |
| `RjgmMhoYvQ0` | 40.5–43.9 | idle-gpr-close | 2408 | GPR Furore EVO4 Nero slip-on (homologat… | phone, two positions: farther (5-2… |
| `jsFnQNocTMQ` | 151.8–162.7 | idle-warm | 1933 | stock (new shorter E5+ silencer) | phone, walk-around (owner talking … |

### sm610  →  model `sm610`

10 videos, 36 segments (A 2, B 20, C 14). Metadata + metrics: `research/sounds/yt/sm610.json`; audio (local only): `research/sounds/yt-raw/sm610/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`u-fuxHA2DPw`](https://www.youtube.com/watch?v=u-fuxHA2DPw) Husqvarna sm 610 i.e Exhaust SOUND and acceleration | 2016-08-13 | 156 | stock (description: 'original exhaust', 'completamente originale') | phone, near the bike, then following/standing while th… |
| [`lmOe86DhWKg`](https://www.youtube.com/watch?v=lmOe86DhWKg) Husqvarna SM610ie test drive | 2023-09-27 | 60 | not stated | onboard camera/phone |
| [`QZwOb0tAw7I`](https://www.youtube.com/watch?v=QZwOb0tAw7I) Test Full Gass Husqvarna SM610IE | 2015-07-03 | 97 | not stated; same owner (therealjack93) posted the gutted ('svuotato')… | onboard (camera/phone) |
| [`Pwvq5igtvao`](https://www.youtube.com/watch?v=Pwvq5igtvao) Husky SM610ie dyno run | 2011-12-12 | 27 | LeoVince full system, O2 sensor plugged (lean) | phone in the dyno room |
| [`Gr_69H1h5sQ`](https://www.youtube.com/watch?v=Gr_69H1h5sQ) Husqvarna Sm 610 ie preparata scarico Arrow full titanio | 2011-05-27 | 29 | Arrow full titanium system | phone, stationary |
| [`BMEsvki5xbw`](https://www.youtube.com/watch?v=BMEsvki5xbw) Husqvarna SM 610 ie Soundcheck Quat-D Titan exhaust *SOUND* | 2015-09-05 | 41 | Quat-D titanium | phone/camera near the road, bike riding past and revvi… |
| [`mJH_QwrO6p0`](https://www.youtube.com/watch?v=mJH_QwrO6p0) Husqvarna Sm610ie flame Akrapovic | 2018-12-07 | 24 | Akrapovic (flames on overrun) | phone, close |
| [`i7YlcYjSg1M`](https://www.youtube.com/watch?v=i7YlcYjSg1M) Husqvarna SM 610 i.e. Mivv (con db-killer) | 2009-10-28 | 68 | Mivv aluminium slip-on WITH dB-killer ('at idle the sound equals the … | phone, stationary near the silencer |
| [`rjnHMStPhV8`](https://www.youtube.com/watch?v=rjnHMStPhV8) Husqvarna SM610IE Original Exaust Emptied / 2K15 / | 2015-03-12 | 67 | stock silencer gutted ('scarico originale modificato/svuotato') | phone, stationary |
| [`TjUQqMFt5vc`](https://www.youtube.com/watch?v=TjUQqMFt5vc) Sound husqvarna 610ie sm | 2014-12-14 | 142 | not stated | phone, stationary, distance changes |

Grade-A segments (2 total, 2 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `rjnHMStPhV8` | 58.8–65.3 | idle | 1703 | stock silencer gutted ('scarico origina… | phone, stationary |
| `rjnHMStPhV8` | 6.2–10.1 | free-rev-rise | 1855 | stock silencer gutted ('scarico origina… | phone, stationary |

### vit401  →  model `vit401g1 / vit401g2`

10 videos, 53 segments (A 12, B 25, C 16). Metadata + metrics: `research/sounds/yt/vit401.json`; audio (local only): `research/sounds/yt-raw/vit401/`.

| video | uploaded | dur s | exhaust / mods | mic |
|---|---|---|---|---|
| [`KDbdERH9aGY`](https://www.youtube.com/watch?v=KDbdERH9aGY) Husqvarna Vitpilen 401 (2018-ON) Start & Idle / Engine Soun… | 2019-06-09 | 71 | stock | ThatBikeSound: professional recorder at a fixed distan… |
| [`eikOIJErs6E`](https://www.youtube.com/watch?v=eikOIJErs6E) Husqvarna 401 Svartpilen Stock exhaust sound 2023 | 2023-03-31 | 23 | stock ('unmodified stock exhaust ... euro 5') | phone, stationary |
| [`Lf8hbVh5pbo`](https://www.youtube.com/watch?v=Lf8hbVh5pbo) Stock Exhaust vs. LeoVince LV-10 Titanium / Husqvarna Vitpi… | 2021-04-01 | 308 | chapters: 0:05 stock / 2:04 no muffler (open link pipe) / 2:37 LeoVin… | camera/phone; idle recorded at the bike, riding record… |
| [`Ldon048ZD60`](https://www.youtube.com/watch?v=Ldon048ZD60) Husqvarna Svartpilen 401 sound comparison OEM exhaust vs. C… | 2023-07-26 | 66 | part 1 (0-43 s, assumed) OEM; part 2 (44-65 s, assumed) premuffler/ch… | phone, stationary |
| [`zVQQfdwxDAI`](https://www.youtube.com/watch?v=zVQQfdwxDAI) HUSQVARNA VITPILEN 401 AKRAPOVIC SOUNDCHECK | 2020-04-05 | 42 | Akrapovic slip-on ('mit Akra Endschalldaempfer') | phone, close |
| [`l1yr1eQqtP0`](https://www.youtube.com/watch?v=l1yr1eQqtP0) LEOVINCE GP ONE HUSQVARNA VITPILEN 401 Exhaust sound in 4K | 2018-12-30 | 65 | LeoVince GP One slip-on | camera, close to the outlet ('idle and revs only') |
| [`QkYVAYPkr8k`](https://www.youtube.com/watch?v=QkYVAYPkr8k) Husqvarna Vitpilen 401 sound [RAW Onboard] | 2025-02-09 | 750 | stock ('all stock') | separate sound recorder on the bike (Schaaf set-up, se… |
| [`_hXWhpkhRko`](https://www.youtube.com/watch?v=_hXWhpkhRko) 2024 Husqvarna Svartpilen 401 cold start - stock exhaust | 2024-05-02 | 32 | stock | phone, stationary |
| [`YJbWxB9BMWQ`](https://www.youtube.com/watch?v=YJbWxB9BMWQ) 2025 Husqvarna Vitpilen 401 / Pure Sound / Country Roads / … | 2025-07-24 | 791 | stock (not stated otherwise; new bike) | DJI Mic 2 on the bike/rider + DJI Action 4 (FPV) |
| [`w7iuBDDNeKE`](https://www.youtube.com/watch?v=w7iuBDDNeKE) 2024-2026 Husqvarna Svartpilen 401 - IXRACE Aftermarket Exh… | 2025-06-02 | 215 | IXRace MK2B shorty slip-on (AM3260SB) WITHOUT baffle/dB-killer | phone, close to the outlet |

Grade-A segments (12 total, 4 shown):

| video | t0–t1 s | condition | rpm | exhaust | mic |
|---|---|---|---|---|---|
| `KDbdERH9aGY` | 10.0–20.0 | idle-warm | 1801 | stock | ThatBikeSound: professional record… |
| `Lf8hbVh5pbo` | 56.8–60.0 | riding-steady-stock | 3627 | chapters: 0:05 stock / 2:04 no muffler … | camera/phone; idle recorded at the… |
| `Lf8hbVh5pbo` | 38.9–42.1 | riding-pull-stock | 3731 | chapters: 0:05 stock / 2:04 no muffler … | camera/phone; idle recorded at the… |
| `Lf8hbVh5pbo` | 128.0–136.0 | idle-no-muffler | 1859 | chapters: 0:05 stock / 2:04 no muffler … | camera/phone; idle recorded at the… |


## 3. Model vs real: method

- **Model state measured:** the working tree on fado at 2026-12-17 23:29 CET. The most recent source changes were
  `twostroke.js` / `kits-2t.js` at 23:27 and `model.js` / `multicyl.js` at 23:26. **The Tomos realism workflow is rebuilding
  the 2-stroke model right now.** The `tomos_*` rows are a snapshot of a moving target; re-run them after that work lands
  (§6). `src/**` was read, not edited.
- **Renders:** `research/sounds/scripts/yt/idx/idx_render.mjs` uses the same control vector and engine path as
  `tools/engine-lab-render.mjs renderScenario()` (`compileConfig` → `createEngine` → `setControls` / `render`). Settings: 48 kHz,
  seed 7, quality `high`, the real exhaust's model counterpart, and the listener preset nearest the mic. Output is the mono mix
  (L+R)/2 as float WAV, with no gain and no limiter, in `build/yt-index-renders/` (gitignored).
  - `idle`: free-running model at its own idle; 3 s settle, then the analysis window. The rpm is left to the model, and the
    difference is reported.
  - `fastidle` / `held` / `cruise` / `wot`: follow mode (as in game) at the measured rpm. Throttle and load: 0.08 / 0.3 / 0.3–0.85
    / 1. Gear and speed are estimated (speed drives the model's wind noise on the rider / onboard listeners).
  - Mic → listener: tailpipe close → `exhaust`; camera behind / beside → `rear`; trackside → `side`; helmet / chest POV → `rider`;
    recorder or camera on the bike → `onboard`.
- **Metrics:** `research/sounds/scripts/yt/idx/idx_measure.py`. One code path measures both the real window (decoded from yt-raw)
  and the model window, so the numbers are comparable. The per-bike JSONs were built by five different task scripts, so their
  numbers are not mixed in here. The firing comb rpm search is ±5 % around the JSON rpm (real) or ±4 % (model).
  - Bands: 60–200, 200–500, 0.5–1k, 1–2k, 2–4k, 4–8k Hz. Each band is measured against the 60–8000 Hz total, against the
    200–8000 Hz total, and against the power on firing harmonics 1–4.
  - Spectral centroid over 60–8000 and over 200–8000 Hz.
  - Period jitter: detrended std over one marker per cycle (`detect_cycles` from `xr_single_analyse.py`).
  - Per-firing HF energy spread (eJit). Crest: peak / RMS and 99.9th percentile / RMS.
- **Gap score (lower is better):**
  - Score = rms(Δ bands re 200–8000 Hz) + 6·|log2 centroid₂₀₀ ratio| + 0.5·|Δ period jitter| + 0.1·min(30, |Δ eJit|)
    + 0.5·|Δ crest₉₉.₉|.
  - Only the part from 200 Hz up is scored. Phones and action cameras roll off or wind-load 60–200 Hz and below, and the
    firing fundamental (10–15 Hz for the big singles at idle) is below every phone mic's range. The 60–200 Hz level is shown
    but not scored.
  - Per-bike rank = weighted mean. Weights: 1, ×0.6 for grade B, ×0.6 for rider / onboard listeners (unknown mic, wind),
    ×0.6 for proxy bikes, ×0.5 for recorders known to be HF-damped or limited.
  - Confidence is "low" when Σw < 1 or the bike's two references disagree by more than 20 score points.
- **Detector floor:** on clean model output in follow mode, the cycle detector reads 0.03–0.2 % period jitter. Real values below
  about 1 % are therefore real, but noisy real recordings (wind, Doppler, AGC) inflate both jitter numbers. Treat real
  period-jitter numbers as upper bounds. eJit is more robust.

## 4. Model vs real: gap

### 4.1 Ranked summary (most off first)

1. **`vit401g2` (score 23.8, low confidence).** Only one usable reference: grade-B Schaaf onboard with an HF-damped recorder,
   w = 0.18. The model `onboard` listener at 5111 rpm is +9…+17 dB too strong at 0.5–8 kHz, and its centroid is 1.2 octaves
   above the real one. Most of that is the recorder. The Gen 2 voice itself is **unverified**; this needs a clean static Gen 2
   reference first.
2. **`fz6` (20.8, low confidence because the references disagree).**
   - Spectral: idle `YcOuDcIP-ZY` matches within ±4 dB (score 7.9). The `QElXFgsRcfs` "stock" clip is 18–24 dB darker above
     500 Hz, so its stock / LeoVince assignment (already flagged unverified) is suspect.
   - **Robust idle gap:** the model idle is too unsteady for an inline 4. Period jitter is 18 % against 7–13 % real, and
     per-firing spread 17–21 % against 7–12 %.
   - Full throttle at 12,160 rpm: the model is −8 dB at 2–8 kHz and its crest is 3 dB lower (too smooth). The real clip is
     wind-loaded (B).
3. **`sm610` (20.4, medium).**
   - Idle against a **gutted** stock can: the model (`sm610-fullpower`, the nearest open can) is far too dull. Centroid ≥200 Hz
     is 484 against 1855 Hz, and 2–8 kHz is −8…−13 dB. Partly an exhaust mismatch: the model has no "gutted OEM" option.
   - The onboard cruise at 3988 rpm matches well (score 8.0).
4. **`tomos_apn6` (15.2, consistent across references).**
   - Idle is too dark (2–4 kHz −5…−10 dB, 4–8 kHz −9…−12 dB, centroid 0.5–1.1 octave low) and **too spiky**: crest₉₉.₉
     16.5 dB against 11.7–11.9 dB real.
   - Full throttle at 6044 rpm (stock, POV): the 4–8 kHz rasp is missing (−18 dB). The firings are too uniform: eJit 6 %
     against 20 %.
   - Model free idle sits at 1450–1630 rpm against 1640–1890 real.
5. **`tomos_a35` (14.9, consistent).**
   - Idle crest 18.2 dB against 8.3 dB real. The model idle is a sharp click train; the real one is a soft, irregular
     put-put.
   - Under load (cruise at 6590, Tecno Bullet held at 7800) the centroid is 0.5–0.8 octave too low: 4–8 kHz −9…−15 dB
     (−21 dB at idle), and 200–500 Hz +5…+11 dB.
   - Per-firing spread 3–7 % against 13–65 % real.
6. **`tomos_d7` (13.5, medium; proxy bikes).**
   - GP 50 on the pipe at 11,580 rpm matches spectrally within ±2 dB (score 6.7).
   - The BT 50 home-made chamber at 7500 rpm does not: the model is +7…+13 dB at 1–8 kHz and its crest is 5 dB high.
   - Both are too regular: eJit 2 % against 25–27 %.
7. **`vit401g1` (13.0).**
   - The ThatBikeSound idle at the pipe (pro recorder): the model is too dull (0.5–4 kHz −4…−11 dB, centroid 481 against
     1176 Hz).
   - The LV-10 Ti cruise at 5067 rpm matches (6.5). The stock cruise at 3627 rpm is too bright onboard: +6 dB at 0.5–1 kHz
     and 2–4 kHz, +11 dB at 4–8 kHz.
8. **`xr650r` (12.5).**
   - Uncorked stock idle, close mic: the model lacks 0.5–2 kHz (−7…−10 dB, centroid 303 against 531 Hz).
   - Stock idle at a few metres is fine except 4–8 kHz (−7 dB).
   - The onboard cruise reference is a hard-limited camera, so +15…+28 dB at 2–8 kHz is mostly the camera.
   - The model free idle of 1470 rpm against 1810 real is the uncorked bike's raised idle, not a model error.
9. **`nx650` (12.2).** Idle spectra are within ±6 dB. The gap is texture: eJit 4–5 % against 17–30 % real, and crest at
   riding 8.0 against 14.2 dB.
10. **`xt600` (11.9).**
    - Onboard cruise with the stock can and dB-killer out: 4–8 kHz +16 dB. The model has no "dB-killer out" option.
    - Full throttle with GPR: 0.5–2 kHz −6…−9 dB, centroid 328 against 462 Hz.
    - Crest at load 2.4–4.7 dB lower than real.
11. **`xr650l` (11.4, low confidence because the references disagree).**
    - Stock idles match within ±2 dB (`bbxQ4EIdm38`, score 4.4) or show +7.5 dB at 0.5–1 kHz (`xT-QeX5lLBM`).
    - The POV cruise at 5707 rpm is +19…+23 dB at 1–4 kHz at the `rider` listener. The mic is a clean Insta360, so check
      the rider path or the mechanical share at load (§5.4).
12. **`f900xr` (10.0).**
    - Spectra within about ±6.5 dB at idle, MIVV idle and POV cruise; the one exception is 4–8 kHz on the POV, −9.5 dB.
    - The gap is regularity: eJit 2–9 % against 20–37 %, and POV jitter 0.13 against 0.9 %.
13. **`dr650se` (9.9).**
    - Stock idles (studio condensers and Rode) within ±5 dB above 200 Hz.
    - **The model idle runs at 1515 rpm. Measured stock idles are 1303 / 1307 rpm, and the service spec is 1300 ± 100.**
    - The Yoshimura onboard is a recorder with almost no HF (2–8 kHz −44 dB), so it is down-weighted.
14. **`sx125` (7.8, best).** Idles (E5, E5+) are within ±6 dB above 200 Hz. The Arrow onboard cruise is too, except 4–8 kHz
    at −8 dB. The only systematic gap is texture: eJit 3–4 % against 14–22 %, and crest 1.4–2.8 dB low.


### 4.2 Ranking (most off first)

| # | model | segs (Σw) | confidence | score | tilt ≥200 Hz rms dB | |Δ centroid ≥200 Hz| oct (signed mean) | Δ period jitter (pp) | Δ firing-energy jitter (pp) | Δ crest 99.9 % (dB) | score spread |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `vit401g2` | 1 (0.18) | low | **23.8** | 12.5 | 1.15 (+1.15) | -6.6 | -10.4 | -0.2 | 0.0 |
| 2 | `fz6` | 3 (2.36) | low | **20.8** | 9.07 | 0.82 (+0.74) | +4.9 | +4.6 | -2.4 | 27.1 |
| 3 | `sm610` | 2 (1.36) | medium | **20.4** | 6.04 | 1.46 (-1.39) | -4.4 | -22.7 | -2.2 | 16.8 |
| 4 | `tomos_apn6` | 3 (2.6) | ok | **15.2** | 6.74 | 0.69 (-0.60) | -1.2 | -5.9 | +3.9 | 3.8 |
| 5 | `tomos_a35` | 3 (2.2) | ok | **14.9** | 7.04 | 0.56 (-0.44) | -2.4 | -12.7 | +2.4 | 4.0 |
| 6 | `tomos_d7` | 2 (1.2) | medium | **13.5** | 4.6 | 0.45 (+0.45) | -4.8 | -24.1 | +2.0 | 13.7 |
| 7 | `vit401g1` | 3 (2.2) | ok | **13.0** | 5.23 | 1.01 (-0.33) | -1.9 | -6.4 | -0.2 | 9.0 |
| 8 | `xr650r` | 3 (2.18) | ok | **12.5** | 5.49 | 0.83 (-0.59) | +1.0 | -1.0 | +0.9 | 16.3 |
| 9 | `nx650` | 3 (2.6) | ok | **12.2** | 3.85 | 0.54 (-0.02) | -2.8 | -21.6 | -3.2 | 10.2 |
| 10 | `xt600` | 3 (2.2) | ok | **11.9** | 5.3 | 0.62 (-0.25) | -2.3 | -3.9 | -2.4 | 7.3 |
| 11 | `xr650l` | 3 (2.6) | low | **11.4** | 5.52 | 0.46 (+0.46) | -3.0 | -6.9 | -0.9 | 22.4 |
| 12 | `f900xr` | 3 (2.6) | ok | **10.0** | 4.0 | 0.40 (-0.03) | -1.3 | -23.6 | +0.5 | 1.9 |
| 13 | `dr650se` | 3 (2.3) | ok | **9.9** | 4.9 | 0.55 (+0.14) | -0.5 | -10.2 | -1.0 | 15.6 |
| 14 | `sx125` | 3 (2.36) | ok | **7.8** | 3.27 | 0.21 (+0.20) | -1.9 | -12.7 | -2.2 | 1.8 |

### 4.3 Per-segment gap tables

Columns: real / model. `rpm` measured by the same comb on both (model idle = free-running, its own idle). Δ bands = model − real, each band re the 200–8000 Hz total (200–500, 0.5–1k, 1–2k, 2–4k, 4–8k). `LF` = 60–200 Hz re 200–8000 Hz (mic-dependent, not scored). jit = detrended period jitter %, eJit = per-firing HF energy spread %, crest = 99.9th-percentile |x| / RMS dB. w = ranking weight.

#### `tomos_a35`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `E8IJI4zEjWg` 109.6–111.4 (A) | idle, stopped after the run · exhaust not stated (bright 1-2 kHz, maybe afterma… · → `rider` | 0.6 | 2017 / 1886 | 811 / 943 | -4 +3 +2 -3 -21 | +0 / -5 | 6.7 / 5.66 | 9.7 / 19.2 | 8.3 / 18.2 | 17.5 |
| `E8IJI4zEjWg` 72–80 (A) | steady cruise near top speed · exhaust not stated -> model stock · → `rider` | 0.6 | 6579 / 6590 | 1304 / 890 | +11 +1 -3 +0 -15 | -22 / -6 | 5.7 / 1.59 | 13.0 / 7.0 | 9.9 / 9.4 | 14.7 |
| `5TbN_C8WEWg` 43–49 (A) | held revs on the stand, no load · Tecno Bullet (real bike has a 65 cc kit; model 50… · → `exhaust` | 1.0 | 7568 / 7800 | 2253 / 1313 | +4 -0 -0 +1 -9 | -11 / -20 | 3.28 / 0.97 | 64.6 / 3.6 | 14.7 / 14.4 | 13.5 |

#### `tomos_apn6`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `hV2FabhQuY8` 90–98 (A) | warm idle · assumed stock · → `rear` | 1.0 | 1892 / 1627 | 1987 / 902 | +2 +4 +5 -10 -9 | +0 / -1 | 14.86 / 13.79 | 25.7 / 21.2 | 11.7 / 16.6 | 17.0 |
| `iUGm-vXl2qs` 43.6–49.5 (A) | idle, original exhaust (A/B half 2) · original Tomos exhaust · → `rear` | 1.0 | 1641 / 1454 | 1291 / 889 | -1 +1 +3 -5 -12 | +1 / -1 | 8.47 / 11.44 | 24.0 / 21.1 | 11.9 / 16.5 | 13.2 |
| `Bt_Sy7ssfyk` 106–114 (A) | WOT steady, top gear · stock engine (Bing 12), exhaust not stated · → `rider` | 0.6 | 6020 / 6044 | 617 / 712 | +0 -1 +3 +2 -18 | -7 / -4 | 8.73 / 0.43 | 19.6 / 6.3 | 10.6 / 11.6 | 15.4 |

#### `tomos_d7`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `aa75H49PIoM` 30–38 (A) | held revs on the pipe (BT 50 proxy) · PROXY: Tomos BT 50, home-made chamber, VHST 28 (n… · → `rear` | 0.6 | 7847 / 7501 | 765 / 1365 | +3 -3 +7 +9 +13 | -33 / -20 | 5.77 / 0.77 | 27.3 / 1.6 | 10.5 / 15.3 | 20.4 |
| `vVZm9WnL18g` 34.1–36.3 (A) | on the pipe, trackside pass (GP 50 prox… · PROXY: Tomos GP 50 racer, racing chamber; Doppler… · → `side` | 0.6 | 11568 / 11581 | 1022 / 1062 | -2 +1 -0 -1 -1 | -8 / -12 | 5.21 / 0.49 | 24.6 / 2.2 | 10.9 / 10.1 | 6.7 |

#### `xr650r`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `_tcog5tEbO8` 10.8–15.0 (A) | warm idle · stock silencer, uncorked · → `exhaust` | 1.0 | 1810 / 1468 | 531 / 303 | +1 -7 -10 -4 -1 | +1 / +10 | 2.1 / 3.99 | 14.0 / 9.4 | 13.1 / 12.1 | 12.7 |
| `MqazPrSxRjw` 99.5–107.5 (A) | warm idle · stock silencer, custom head pipe · → `rear` | 1.0 | 1511 / 1474 | 1698 / 1016 | +1 +2 +0 +0 -7 | +5 / +5 | 3.48 / 4.32 | 3.7 / 6.9 | 10.8 / 13.4 | 9.9 |
| `ioVuzwkp48Q` 140.5–146.5 (B) | onboard steady cruise · stock uncorked; camera has a strong limiter · → `onboard` · camera with a hard limiter | 0.18 | 3759 / 3760 | 288 / 783 | -1 +6 +8 +15 +28 | -5 / +6 | 3.16 / 0.58 | 7.6 / 3.2 | 9.7 / 11.7 | 26.2 |

#### `xr650l`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `bbxQ4EIdm38` 60–70 (A) | warm idle · stock muffler · → `rear` | 1.0 | 1258 / 1318 | 984 / 1061 | -1 +1 +2 -0 -1 | +2 / +9 | 5.67 / 2.87 | 14.3 / 5.1 | 11.4 / 11.2 | 4.4 |
| `xT-QeX5lLBM` 41.5–49.5 (A) | idle (steadiest 8 s) · stock 2020 · → `rear` | 1.0 | 1690 / 1318 | 749 / 1061 | -3 +8 +2 +0 +4 | +1 / +9 | 1.53 / 2.87 | 9.9 / 5.1 | 13.0 / 11.2 | 9.1 |
| `MCF5o5VCPpU` 61–69 (A) | onboard steady cruise · presumed stock · → `rider` | 0.6 | 5707 / 5707 | 338 / 656 | -2 +5 +19 +23 +14 | -7 / +4 | 10.62 / 0.11 | 12.2 / 5.6 | 9.7 / 9.3 | 26.8 |

#### `nx650`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `2LFxktvqsMU` 95–105 (A) | warm idle · stock 2-into-2 · → `rear` | 1.0 | 1261 / 1305 | 613 / 757 | -0 -2 +5 +6 -0 | +12 / +6 | 3.17 / 2.63 | 17.5 / 4.4 | 11.9 / 10.8 | 7.6 |
| `6rLUSoyuYtM` 16–26 (A) | warm idle · stock 2-into-2 · → `exhaust` | 1.0 | 1329 / 1304 | 769 / 465 | +1 -3 +1 -6 -5 | +4 / +11 | 4.55 / 2.67 | 30.1 / 4.9 | 13.5 / 10.0 | 13.5 |
| `Cjz5XyHzDkY` 2–8 (B) | riding near the mic · stock · → `side` | 0.6 | 4411 / 4500 | 670 / 1032 | -1 -1 +3 +5 +7 | -6 / +9 | 7.9 / 0.03 | 151.3 / 7.2 | 14.2 / 8.0 | 17.8 |

#### `xt600`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `RSQBp-xp6Ng` 101–109 (A) | onboard steady cruise · stock silencer, dB-killer out (model: stock) · → `onboard` | 0.6 | 2816 / 2816 | 1148 / 1825 | +0 -1 -2 -5 +16 | +1 / +13 | 3.79 / 0.14 | 10.1 / 3.8 | 11.5 / 9.0 | 15.5 |
| `pOEN5Uor5o0` 64–70 (A) | WOT top gear, slow climb · GPR Trevale slip-on (model: xt600-gpr); Zoom H1 a… · → `onboard` | 0.6 | 5798 / 5400 | 462 / 328 | +1 -8 -6 -3 +12 | -4 / +5 | 1.91 / 0.21 | 17.7 / 5.8 | 13.8 / 9.1 | 14.6 |
| `8OoTZF_GsF8` 12–19 (A) | cold fast idle, original silencer · original silencer · → `rear` | 1.0 | 2322 / 2316 | 1381 / 872 | +1 +2 -3 -1 -4 | +7 / +9 | 3.31 / 1.49 | 9.3 / 11.6 | 10.7 / 9.7 | 8.2 |

#### `dr650se`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `3hKxjx4oe6Y` 38.5–43.5 (A) | warm idle, stock silencer (studio conde… · stock silencer on a Holeshot header · → `rear` | 1.0 | 1304 / 1517 | 1548 / 1117 | +0 +0 +0 +0 -5 | +12 / +9 | 2.4 / 2.29 | 21.6 / 3.5 | 12.6 / 11.1 | 7.8 |
| `uU7hbebHmi8` 15–25 (A) | warm idle, stock silencer · stock · → `rear` | 1.0 | 1307 / 1512 | 688 / 1120 | -2 +1 +3 +4 +4 | +7 / +9 | 2.8 / 2.38 | 6.6 / 3.3 | 11.6 / 11.2 | 8.0 |
| `Iem3NHPksfI` 425–433 (A) | onboard steady cruise · Yoshimura slip-on (model RS-2) · → `onboard` · recorder with almost no HF (2–8 kHz −44 dB) | 0.3 | 5246 / 5246 | 312 / 380 | +0 -7 +7 +20 +37 | -4 / +5 | 2.44 / 0.21 | 10.4 / 3.7 | 10.7 / 9.2 | 23.4 |

#### `fz6`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `QElXFgsRcfs` 133.5–139 (A) | warm idle · stock signature (clip assignment unverified) · → `rear` | 1.0 | 1241 / 1301 | 242 / 771 | -2 +18 +24 +19 +16 | -1 / +17 | 6.9 / 17.98 | 11.7 / 16.7 | 11.2 / 8.2 | 35.0 |
| `YcOuDcIP-ZY` 1–9.6 (A) | warm idle (set to 1250-1350 spec) · presumably stock · → `rear` | 1.0 | 1324 / 1302 | 707 / 795 | -1 +2 +1 +2 -4 | -7 / +18 | 12.99 / 18.2 | 7.1 / 20.7 | 9.8 / 8.4 | 7.9 |
| `Ayq75K48VTw` 74–80 (B) | WOT top gear near top speed (wind) · stock · → `rider` | 0.36 | 12168 / 12160 | 695 / 579 | -0 +2 -1 -8 -7 | +1 / -14 | 15.14 / 2.07 | 24.5 / 2.7 | 10.6 / 7.4 | 16.9 |

#### `f900xr`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `Yk_tY9xAJIo` 38–41 (A) | idle after a blip, stock · stock (first half of the before/after) · → `rear` | 1.0 | 1417 / 1269 | 1943 / 1589 | -2 +6 +1 -2 -2 | +13 / +10 | 9.12 / 5.65 | 29.9 / 7.4 | 9.3 / 10.3 | 9.4 |
| `Yk_tY9xAJIo` 76–86 (A) | warm idle, MIVV X-M1 dB-killer in · MIVV X-M1, same mic position as the stock half · → `rear` | 1.0 | 1347 / 1256 | 1115 / 1554 | -5 +5 +3 +1 +2 | +9 / +7 | 2.77 / 3.3 | 37.1 / 8.9 | 9.6 / 9.4 | 9.7 |
| `LrRiIiyiqG4` 393.8–397.3 (A) | onboard steady riding · stock (desc) · → `rider` | 0.6 | 4338 / 4324 | 879 / 644 | -1 +3 -6 -6 -10 | +7 / +3 | 0.89 / 0.13 | 19.6 / 1.9 | 8.2 / 9.1 | 11.3 |

#### `sx125`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `v-cU2pkKtvI` 35–45 (A) | warm idle, stock E5 · stock E5 · → `rear` | 1.0 | 2090 / 1910 | 621 / 653 | -0 -6 +4 +2 +0 | +1 / +10 | 4.31 / 1.44 | 16.2 / 3.3 | 13.7 / 10.9 | 7.8 |
| `jsFnQNocTMQ` 152–162 (A) | warm idle, stock E5+ · stock E5+ (short silencer) · → `rear` | 1.0 | 1933 / 1906 | 457 / 607 | -0 -4 +4 +2 +2 | +4 / +8 | 1.74 / 1.35 | 14.0 / 3.7 | 12.5 / 11.1 | 7.4 |
| `fQ6UmDsad7g` 252.4–255.6 (B) | onboard steady, Arrow Thunder · Arrow Thunder slip-on with dB-killer · → `rider` | 0.36 | 8487 / 8486 | 394 / 382 | +0 -0 +0 -5 -8 | -4 / +3 | 4.02 / 0.87 | 22.4 / 3.6 | 10.9 / 8.3 | 9.2 |

#### `sm610`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `rjnHMStPhV8` 58.8–65.3 (A) | idle, gutted stock can · stock can gutted (model: OEM off-road FULL POWER … · → `rear` | 1.0 | 1703 / 1580 | 1855 / 484 | +3 -0 -2 -8 -13 | +6 / +9 | 5.44 / 1.81 | 32.3 / 3.6 | 11.6 / 9.0 | 24.8 |
| `lmOe86DhWKg` 40–46 (B) | onboard steady, part throttle · not stated · → `rider` | 0.36 | 3945 / 3988 | 365 / 403 | +0 -3 +3 +4 -2 | -3 / +15 | 6.55 / 0.05 | 11.3 / 5.3 | 9.8 / 8.7 | 8.0 |

#### `vit401g1`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `KDbdERH9aGY` 10–20 (A) | warm idle, Gen 1 stock (pro recorder) · stock Gen 1 · → `exhaust` | 1.0 | 1801 / 1697 | 1176 / 481 | +4 -4 -6 -11 +2 | +7 / +11 | 6.49 / 4.08 | 8.7 / 3.7 | 11.5 / 11.5 | 15.5 |
| `Lf8hbVh5pbo` 56.8–60 (A) | riding steady, Gen 1 stock · stock Gen 1 · → `onboard` | 0.6 | 3627 / 3627 | 560 / 1320 | -4 +6 +1 +6 +11 | -8 / +5 | 1.6 / 0.06 | 12.6 / 3.7 | 10.1 / 10.4 | 15.5 |
| `Lf8hbVh5pbo` 225–233 (A) | riding steady, LeoVince LV-10 Ti · LeoVince LV-10 Titanium slip-on · → `onboard` | 0.6 | 5067 / 5067 | 437 / 352 | +1 -5 -1 -3 -0 | -5 / -3 | 1.76 / 0.12 | 9.9 / 3.6 | 11.8 / 10.7 | 6.5 |

#### `vit401g2`

| segment (video, window s) | condition · exhaust · mic → listener | w | rpm | centroid≥200 Hz | Δ bands (dB) | LF | jit % | eJit % | crest dB | score |
|---|---|---|---|---|---|---|---|---|---|---|
| `QkYVAYPkr8k` 576.4–578.6 (B) | onboard steady, Gen 2 stock (Schaaf rec… · stock Gen 2 · → `onboard` · recorder with HF strongly damped (4–8 kHz −40 dB) | 0.18 | 5110 / 5111 | 279 / 620 | -2 +9 +10 +17 +17 | -2 / +4 | 6.72 / 0.09 | 13.8 / 3.4 | 10.3 / 10.1 | 23.8 |


## 5. Cross-bike findings (what to fix first)

1. **The firings are too uniform (the model is more regular in 33 of 38 segments).**
   - Per-firing HF energy spread: model 1.6–12 % against real mostly 7–37 %. The exceptions are the Tomos and FZ6 free idles
     (model 17–21 %), xr650r `MqazPrSxRjw` and xt600 `8OoTZF_GsF8`.
   - Under load in follow mode, the model's period jitter is mostly 0.05–0.9 % (A35 cruise 1.6, FZ6 full throttle 2.1). The
     cleanest real onboard references read 0.9–2.5 %.
   - Crest under load is lower than real in 13 of 18 load segments.
   - This is the most consistent gap: under load the model sounds machine-perfect.
   - Lever: cycle-to-cycle combustion variability (burn-rate / IMEP COV) and a small PLL-tolerated period variation in follow
     mode. Targets: about 10–15 % HF energy spread and 1–2 % period jitter on 4T singles at load.
2. **Tomos 2-strokes: idle too impulsive, top end missing under load.**
   - Idle crest 16.5–18.2 dB against 8–12 dB real. The 4T idles match within ±3.5 dB through the same codecs and detector,
     so this is not a codec artefact. Per 0.25 s block, the model A35 idle peaks at 18–22 dB above RMS on every firing.
   - 4–8 kHz is −9…−21 dB under load (A35 cruise, Tecno held, APN 6 full throttle).
   - Hand both numbers to the Tomos realism workflow as acceptance targets.
3. **Idle rpm.**
   - DR650SE model idle 1500 against 1300 measured on two A references and the service spec 1300 ± 100 (`bikes.js` says
     1500; only the notes justify it).
   - FZ6 idle stability is too low (jitter 18 % against 7–13 %).
   - APN 6 free idle wanders 1450–1630 against 1640–1890 real.
4. **Rider / onboard listeners: no consistent bias, one strong outlier.** At 1–4 kHz the model is +7…+23 dB on 5 of 12 4T
   onboard references and −3…−8 dB on 4 of them.
   - Brighter than real: xr650r limiter camera, xr650l POV, dr650se and vit401g2 HF-damped recorders, vit401g1 stock.
   - Darker than real: xt600 GPR, fz6 full throttle, f900xr POV, sx125 Arrow.
   - The clean case worth a look is xr650l `MCF5o5VCPpU`: Insta360 POV, no music, no talking. There the model `rider` listener
     is +19 / +23 dB at 1–2 / 2–4 kHz at 5707 rpm.
5. **Missing exhaust variants seen in real videos:** SM 610 "gutted OEM can", XT600 "stock with the dB-killer out", DR650
   Yoshimura (only an RS-2 guess), A35 Tecno Bullet with a 65 cc kit, APN 6 MF Power / Laser / SL 50 / SLC 50 (the dyno
   videos are ready-made targets).

## 6. Problems, caveats, reproduce

- **Mic and codec:** loudness between videos is not comparable. Phones roll off below about 100 Hz. Several cameras use AGC
  or limiters. Every file is lossy (Opus or AAC at about 130 kb/s). Each reference is one mic position, so a gap of ±5 dB
  per band is within the mic spread: the two FZ6 and two DR650 stock idles disagree by up to 1.2 octaves in centroid.
- **Mic → listener mapping** is inferred from the description. The model has no "phone 1 m from the can" preset (`exhaust` is
  ISO 0.5 m / 45°; `rear` is 3 m).
- **Exhaust identity** is unverified wherever the JSON says "not stated" or "assumed" (see the per-segment table).
- **Matched points** are steady windows only (idle, held, cruise, full throttle). Pulls, ride-bys and starts are indexed but
  not scored yet.
- **Tomos:** the 2-stroke model is being rebuilt while this was measured. Re-run after it lands.
- **Reproduce** (light CPU, about 1 min render + about 1 min measure):
  ```
  python3 -I research/sounds/scripts/yt/idx/idx_collect.py . /tmp/segs.json
  systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0 node research/sounds/scripts/yt/idx/idx_render.mjs research/sounds/scripts/yt/idx/idx_spec.json build/yt-index-renders
  systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0 python3 -I research/sounds/scripts/yt/idx/idx_measure.py . research/sounds/scripts/yt/idx/idx_spec.json build/yt-index-renders/renders.json research/sounds/yt/analysis/model-gap.json
  python3 -I research/sounds/scripts/yt/idx/idx_report.py /tmp/segs.json research/sounds/yt/analysis/model-gap.json /tmp/frag.md research/sounds/yt/analysis/model-gap-ranking.json
  ```
  The operating points (video, window, rpm, exhaust, listener, throttle / load) are in `research/sounds/scripts/yt/idx/idx_spec.json`.
  To re-render only the Tomos rows, append `00_,01_,02_,03_,04_,05_,06_,07_` to the `idx_render.mjs` command.
- **Per-group scripts** (download, scan, segmenting, per-bike JSON builders) are in `research/sounds/scripts/yt/` with prefixes
  `apn_` (APN 6 / 4), `tomos_other_` (A35 / A3 / Colibri / Alpino / racers), `spec_dr650se.json` + `yt_*` (DR650), `xr_`
  (XR650R / L), `nxxt/` + `yt_single_analyse.py` (NX650 / XT600), `fb_` (FZ6 / F 900 XR) and `ss_` (SX 125 / SM 610 / Vitpilen).
