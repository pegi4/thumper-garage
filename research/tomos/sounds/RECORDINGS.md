# Tomos and small two-stroke recordings for sound calibration

> See also **RECORDINGS-YT.md** (research/sounds/RECORDINGS-YT.md): the YouTube reference library for every bike (local measurement targets only — never shipped). Use it for calibration targets.

Compiled 2026-12-17 by the task `tomos-2stroke-sound`. The machine-readable list is `RECORDINGS.json` (47 records, with attribution, licence, local path, conditions and an analysis summary for each). It is built by `_scripts/build_recordings.py`. This file and the simulator design in `TWO-STROKE-DESIGN.md` use the same ids.

## 1. Policy

- **Downloaded:** only CC0, CC BY (3.0/4.0) and public-domain files. They came from the public Freesound CDN "HQ preview" (`*-hq.mp3`/`.ogg`, about 128–192 kbit/s, no login) or from Wikimedia Commons originals. Freesound originals (WAV/FLAC) need a login, so none were fetched. Where a recording becomes a real calibration target, the user can download the original with their own account. Freesound's HQ preview is the same audio, lossy-coded.
- **Links only:** CC BY-NC recordings and anything on YouTube or social media. These are never downloaded.
- **Untrusted data:** all files live under `raw/` (and `../*/sounds/raw` or `raw/<family>/` for files fetched by the family tasks). Nothing in them is executed. They are only decoded by `ffmpeg` inside `_scripts/analyse_2t.py`, which runs with `python3 -I` from outside the download directory.
- **What may ship in the app.** Shipping applies only to rows whose licence is CC0, CC BY or PD. CC BY needs an attribution line in the app credits, and `RECORDINGS.json → attribution` holds the exact string. The simulator is physical, so recordings are normally only *targets* (measured spectra and rpm traces), not shipped audio.
- **Extra condition on fs-699628 ("Old Tomos", dibko).** The page asks for credit to dibko and freesound.org, and asks that the raw file not be redistributed as stock material. Use it inside the app only, or as a measurement target.
- **The same extra condition on fs-787922 ("moped tomos automatic passing", klankbeeld).** Found by the realism-review on 2026-12-18: the Freesound page asks for credit to klankbeeld and freesound.org, no use in (royalty-free) stock material, and no re-upload of the raw file. It was missing from `RECORDINGS.json` (`conditions` was null). It now has the same treatment as fs-699628: the condition is in `RECORDINGS.json`, and the Sound Compare card and credits list show the credit line. The other klankbeeld uploads in the list (fs-660112, fs-705810, fs-622408, fs-867005 and others) probably carry the same text. Check their pages before shipping any of them.

### 1.1 Excerpts shipped in the Sound Compare page (2026-12-18)

`tools/sound-compare-refs.py` cuts these excerpts from the files above, re-encodes them as Opus-in-Ogg (96 kbit/s stereo, 64 kbit/s mono, 30 ms fades), and ships them as `public/sound-refs/<id>.ogg` (≈ 1 MB in total). Each card in `tools/sound-compare.html` shows the attribution line from `RECORDINGS.json`, and the page lists every credit with its source link. The rpm traces in `public/sound-refs/refs.json` are DERIVED: 60 × f0 × rpmScale, from a harmonic sieve plus Viterbi path at a 50 ms hop. They were not verified by listening or with a tachometer.

| card | recording | licence | excerpt | rpm p10/p50/p90 (derived) | closest model |
|---|---|---|---|---|---|
| old-tomos | fs-699628 | CC BY 4.0 + extra condition | 4–17 s | 5240/5317/5433 | APN 6 stock, side 3.5 m |
| wws-d7 | wws-tomos-d7 | CC BY 4.0 | 14–29 s | 5647/6962/9705 | D7 chamber |
| wws-d3 | wws-tomos-colibri-special-d3 | CC BY 4.0 | 3.5–15.5 s | 4220/4875/5552 | APN 6 + APN 6S cylinder + SHA 16 + generated chamber (no D-3 engine) |
| wws-d9 | wws-tomos-d9 | CC BY 4.0 | 27–40 s | 6368/8024/10481 | D7 chamber (no D-9 engine) |
| automatic | fs-787922 | CC BY 4.0 + extra condition | 42–54 s | 5317/5394/5592 (×2: read as 4-stroking; Doppler −5 % ≈ 30 km/h) | A35 stock, light throttle |
| simson-7000 | fs-488695 | CC BY 4.0 | 14–27 s | 6887/6987/7089 | APN 6 stock |
| simson-3600 | fs-488695 | CC BY 4.0 | 37–51 s | 3472/3679/3898 | APN 6 stock |
| gilera-12k | fs-140384 | CC0 | 43.5–53 s | 11429/12464/12737 | A35 + Parmakit 70 + PHBG 17.5 + Homoet P4, ISO 0.5 m listener |

fs-787922 (klankbeeld) has the same treatment: "Recording by klankbeeld on freesound.org (freesound.org/s/787922/), CC BY 4.0. Excerpt for in-app comparison only; not for redistribution as stock audio." Every licence name on the page links to its Creative Commons deed, as CC BY asks.

fs-699628 (dibko): the card and the credits list say "Recording by dibko on freesound.org (freesound.org/s/699628/), CC BY 4.0. Excerpt for in-app comparison only; not for redistribution as stock audio." Only a 13 s re-encoded excerpt ships, and only inside the page. The raw file is not redistributed.

## 2. How the numbers were derived (and how far to trust them)

`_scripts/analyse_2t.py` uses numpy only. Its steps:
1. `ffmpeg` decodes to mono 22.05 kHz.
2. Frames are 0.5 s Hann windows with a 0.25 s hop.
3. For each frame it computes:
   - f0, by harmonic log-contrast over 10 harmonics in [fmin, fmax];
   - q, the peak contrast;
   - SHR, the sub-harmonic ratio: energy at (k−½)·f0 against k·f0 for k = 1..6, in dB;
   - spectral centroid over 50 Hz–10 kHz;
   - energy share above 2 kHz;
   - harmonic slope.
4. Percentiles use only "good" frames: within 20 dB of the loudest frame and with q above the 40th percentile.

- **rpm = 60·f0 is DERIVED.** It assumes one firing per revolution (2T single) and no octave error. It is **not verified by listening**. Treat it as "confidence: medium" for the close-mic tracks, and "low" for distant or ambience tracks (fs-787922, fs-166717) and for idle passages, where 4-stroking (one firing every 2 revs) halves the apparent f0.
- **SHR as a "4-stroking" indicator.** A clean 2T at load gives SHR ≤ −18 dB. Values of −10 to −5 dB mean period-2 content (4-stroking, misfire, or octave ambiguity in noisy pass-bys). This is an **indicator, not proof**.
- **Centroid** depends on mic distance and position. Compare only within one recording (e.g. idle against full revs), or between WWS museum tracks, which share the same recording set-up.

## 3. Class A: real Tomos (6, all CC BY 4.0, all may ship with attribution)

| id | recording | licence | local file | analysis: f0 p10/p50/p90 = rpm; centroid p50; SHR p50/p90 | calibration use |
|---|---|---|---|---|---|
| `wws-tomos-colibri-special-d3` | Tomos Colibri special D-3 racer (1959, 3-speed, Dell'Orto 18; TMS collection) | CC BY 4.0 | yes | 63/86/126 Hz = 3780/5148/7536 rpm; cen 2088 Hz; SHR -20/-15 dB | Real Tomos 50 cc air-cooled racer, museum run-up: rev range, open-pipe brightness (centroid ~2.1 kHz) |
| `wws-tomos-d7` | Tomos D7 racer (7-speed, Dell'Orto 22; TMS collection) | CC BY 4.0 | yes | 72/100/178 Hz = 4320/5970/10710 rpm; cen 2146 Hz; SHR -19/-15 dB | Real Tomos expansion-chamber racer: on-pipe revs to ~10.7k (derived), the best "ring-ding / on-pipe" target we have |
| `wws-tomos-d9` | Tomos D-9 racer (rotary disc, Dell'Orto 22; TMS collection) | CC BY 4.0 | yes | 34/85/156 Hz = 2070/5088/9336 rpm; cen 2510 Hz; SHR -18/-13 dB | Rotary-disc racer: brightest of the set (centroid ~2.5 kHz), rev range to ~9.3k (derived) |
| `fs-787922` | Tomos Automatic (tag "Tomos-automatic"; model not stated, NL: most likely A3/A35) | CC BY 4.0 | yes | 35/46/95 Hz = 2100/2790/5706 rpm; cen 166 Hz; SHR -10/-5 dB | Stock automatic cruising pass-by at ~50 m (MKH30/50 MS): steady-cruise firing rate, distance-filtered spectrum |
| `fs-699628` | "old Tomos motorcycle" (model unknown; Lokanja vas SI) | CC BY 4.0 | yes | 85/88/90 Hz = 5112/5310/5430 rpm; cen 971 Hz; SHR -16/-11 dB | Stock old Tomos at a steady ~5300 rpm (derived, 88.5 Hz): stock-pipe timbre reference |
| `fs-660112` | "A Tomos 50cc moped passes by" inside a 290 s river-boulevard ambience (s-Hertogenbosch NL, 2022-06-28) | CC BY 4.0 | yes |  | Pass-by in real traffic ambience; time of the pass-by not located yet |

Notes:
- **WWS = "Work With Sounds"**, an EU project with the Technical Museum of Slovenia (TMS). These are stationary run-ups of museum racers in the TMS depot, which makes them the most valuable files: real Tomos engines on real chambers.
  - D7 reaches ~10.7k rpm and is the "ring-ding / on-pipe" target.
  - Colibri special D-3 is an early racer, an expansion-type open pipe on a Colibri base.
  - D-9 is the rotary-disc racer.
  - The Commons category could not be fully listed (the API rate-limited this task, "cirrussearch-too-busy" / "too many requests"), so other WWS Tomos files may exist. To check, open `https://commons.wikimedia.org/wiki/Category:Work_With_Sounds` in a normal browser.
- **fs-787922** is a stock Tomos Automatic (NL; tag "Tomos-automatic", model not stated). It is a pass-by at about 50 m on an MS pair. Use it for the steady-cruise firing rate only.
  - Window 45–55 s: f0 44–46 Hz, i.e. 2640–2760 rpm (derived).
  - The earlier A3 task measured 53.5 Hz on a different window.
  - Octave ambiguity is high (SHR p50 −10 dB), so it is **not** evidence of 4-stroking.
- **fs-699628** is the only "stock road Tomos" close recording. The model is unknown (Slovenia; a manual-gearbox bike from the sound, unverified). It holds a steady 85–90 Hz, i.e. ~5300 rpm (derived). That is close to the APN 6 rated speed of 5000 rpm (TN-APN6) and the APN 4 rated speed of 5000 (OM-APN4). In the fade-out frames (~126 Hz) SHR rises to −5..−7 dB.
- **fs-660112** contains a Tomos 50 cc pass-by somewhere inside a 290 s ambience. It is PARTIAL: only the first ~201 s were fetched (the CDN returned 502 on resume), and the pass-by time is not located yet.

## 4. Class B: other 50 cc / moped two-strokes (24)

| id | recording | licence | local file | analysis: f0 p10/p50/p90 = rpm; centroid p50; SHR p50/p90 | calibration use |
|---|---|---|---|---|---|
| `fs-140384` | Gilera Runner SP50 2T scooter, "removed factory speed-limiters (some of them are in the exhaust)", mic ~1 inch above exhaust, auto-choke cold idle, revs, backfire | CC0 | yes | 38/76/203 Hz = 2274/4590/12192 rpm; cen 800 Hz; SHR -18/-13 dB | Close-mic 50 cc 2T: free revs to ~12.2-12.7k (frames 47-51 s, derived; octave check needed), cold-idle choke, backfire |
| `fs-127592` | Derbi GPR 50 Racing with Metrakit Pro race kit | CC0 | yes | 49/68/143 Hz = 2934/4080/8604 rpm; cen 854 Hz; SHR -15/-9 dB | Race-kit 50 on a pipe: revs to ~13.2-13.6k (17-19 s, derived), idle and pull-away; tuned-kit target |
| `fs-488695` | Simson Schwalbe 50 cc 2T, fan-cooled, engine running | CC BY 4.0 | yes | 58/66/116 Hz = 3450/3930/6990 rpm; cen 1316 Hz; SHR -24/-20 dB | Stock fan-cooled 50 cc, very clean firing (SHR -23.5 dB): stock APN/Colibri timbre proxy |
| `fs-488696` | Simson Schwalbe start/stop/centre stand | CC BY 4.0 | yes |  | start / stop foley |
| `fs-378347` | Simson (Czech recording) idle | CC0 | yes |  | idle |
| `fs-378349` | Simson running | CC0 | yes |  | running |
| `fs-378350` | Simson "nechce chytnout" (will not start) | CC0 | no |  | kick attempts without firing (cranking compression); link only, not downloaded |
| `fs-198614` | vintage 50 cc Italian enduro moped start and ride-off | CC BY 4.0 | yes |  | kick start, ride-off |
| `fs-198613` | "a vintage moped i recorded in italian countryside, 50 cc enduro" (starting) | CC BY 4.0 | yes |  | start attempts, idle |
| `fs-78651` | Trac moped idling | CC BY 4.0 | yes | 35/46/149 Hz = 2112/2760/8946 rpm; cen 1123 Hz; SHR -14/-9 dB | idle ~2760 rpm (derived, 46 Hz) |
| `fs-166717` | moped driving by (street, Zoom H2n) | CC0 | yes | 32/66/144 Hz = 1890/3990/8622 rpm; cen 500 Hz; SHR -11/-8 dB | pass-by |
| `commons-moped-driving-by` | moped driving by (2007) | Public domain | yes |  | pass-by |
| `fs-3185` | passing moped, closest ~12 ft, omni ECM8000 | CC0 | yes |  | measurement-mic pass-by (Doppler, level vs distance) |
| `fs-523959` | moped pass-by, city | CC0 | yes |  | pass-by |
| `fs-509522` | scooter drive-by, country road, mono (make unknown) | CC0 | yes |  | pass-by (2T or 4T not stated) |
| `fs-336549` | "Motorcycle (50 cc or 125cc) changing gear and passing by" (Barcelona street) | CC BY 4.0 | yes |  | gear change on a small bike in a street canyon |
| `fs-751727` | old Solex (friction-drive 49 cc 2T) passes and brakes | CC0 | yes |  | lowest-power 2T reference |
| `fs-591372` | Aprilia SR-50 starting | CC0 | yes |  | CVT scooter start |
| `fs-705810` | 50 cc scooter, suburban night NL | CC BY 4.0 | yes |  | distant pass-by at night |
| `fs-622408` | slow 50 cc scooter, street | CC BY 4.0 | yes |  | part-load street |
| `fs-868284` | "Loud motorcycle starting and crawling past" (tags moped; make unknown; phone recording) | CC0 | yes |  | only if it proves to be a 2T (listen first) |
| `fs-22041` | "brommer.mp3" by Charel Sytze: a neighbour leaving home on his moped on a rainy day (NL) — https://freesound.org/people/Charel%20Sytze/sounds/22041/ (added 2026-12, two-stroke-fixes) | CC BY 3.0 | yes (raw/freesound2/22041_117199-hq.mp3, preview) | 31/80/124 Hz = 1880/4790/7460 rpm; cen 562 Hz; SHR -11 dB | warm idle → pull-away of a street moped; idle / ride-off proxy for the APN 6 (rain noise: use only the louder frames) |
| `fs-56510` | "mopedfoerbi.wav" by fastson: moped drive-by — https://freesound.org/people/fastson/sounds/56510/ (added 2026-12) | CC BY 3.0 | yes (raw/freesound2/56510_586391-hq.mp3, preview) | f0 p50 124 Hz = 7440 rpm (derived, octave unchecked); cen 952 Hz | ride-by proxy (Doppler sweep) |
| `fs-867005` | klankbeeld: boys on 50 cc scooters across the river (ambience, NL) — https://freesound.org/people/klankbeeld/sounds/867005/ (added 2026-12) | CC BY 4.0 | yes (raw/freesound2/867005_1648170-hq.mp3, preview) | f0 p50 97 Hz; cen 394 Hz (distance-filtered) | distant 50 cc scooters (CVT); weak proxy, ambience only |

Best proxies:
- **fs-488695, Simson Schwalbe.** Fan-cooled stock 50 with a very clean firing (SHR −23.5 dB). Use it for the stock APN 4/6 and Colibri VS50 timbre.
- **fs-140384, Gilera SP50, de-restricted.** Revs to 12.2–12.7k (derived, q 17–19, SHR −21..−28 dB in 47–51 s). A clean high-rpm 50.
- **fs-127592, Derbi GPR Metrakit.** Revs to 13.2–13.6k (derived). This is the "tuned A35 / BT 50 with race kit" target.
- **fs-751727, Solex.** The lowest-power 2T.

## 5. Class C: other two-strokes (7)

| id | recording | licence | local file | analysis: f0 p10/p50/p90 = rpm; centroid p50; SHR p50/p90 | calibration use |
|---|---|---|---|---|---|
| `fs-175964` | Yamaha DT(R) 125 2T enduro, kick start and tick-over, courtyard | CC0 | yes | 37/66/107 Hz = 2220/3990/6420 rpm; cen 874 Hz; SHR -16/-12 dB | kick start + idle of a piped 2T enduro |
| `fs-148868` | Honda CRM 250 2T dirt bike, onboard ride/pull-away | CC0 | yes | 28/56/93 Hz = 1650/3360/5580 rpm; cen 377 Hz; SHR -16/-10 dB | onboard pull-away through the powerband |
| `fs-675214` | vintage 2-stroke dirt bike (optical/mag Hollywood effect) | CC0 | yes |  | vintage small 2T |
| `fs-168847` | 1938 Express SL 102, 98 cc Sachs 2T: fuel cock, tickle, two kicks, idle, two blips, decompressor stop | CC0 | yes | 24/34/108 Hz = 1470/2010/6480 rpm; cen 855 Hz; SHR -13/-9 dB | slow idle ~2000 rpm (derived), decompressor shut-down: the old-moped "putt-putt" |
| `fs-158891` | Vespa PX 200 2T (rotary valve), onboard, "exhaust had a rusted hole" | CC0 | yes | 38/55/79 Hz = 2310/3300/4740 rpm; cen 398 Hz; SHR -19/-11 dB | part-throttle cruising, starter, switch-off |
| `fs-448130` | Vespa (model unknown) start and drive | CC0 | yes |  | only if 2T (listen first) |
| `fs-508846` | two-stroke chainsaw: start, revving, kill (24/96 PCM-M10) | CC0 | yes | 55/106/158 Hz = 3324/6372/9498 rpm; cen 931 Hz; SHR -19/-14 dB | rich no-load 4-stroking and blip dynamics of a tiny 2T |

## 6. Class D: not downloaded (13)

The NC licences, the downloadable but weak-relevance files, and one file fetched by the bt50_ctx task (large MX bikes, weak relevance).

| id | recording | licence | local file | analysis: f0 p10/p50/p90 = rpm; centroid p50; SHR p50/p90 | calibration use |
|---|---|---|---|---|---|
| `fs-587858` | 2stroke_kickover.wav (Komar) | CC BY-NC 4.0 | no |  | non-commercial |
| `fs-587860` | 5sec_2strokekick.wav (Komar) | CC BY-NC 4.0 | no |  | non-commercial |
| `fs-161399` | Old moped | CC BY-NC 3.0 | no |  | non-commercial |
| `fs-270` | BROMMER.aiff | CC BY-NC | no |  | non-commercial |
| `fs-271` | BROMMER1.aiff | CC BY-NC | no |  | non-commercial |
| `fs-22041` | brommer.mp3 | CC BY 3.0 | no |  | downloadable; make unknown, weak relevance |
| `fs-486461` | Noise pollution - Twin-stroke sand buggies (Trabant) | CC BY-NC | no |  | non-commercial; twin |
| `fs-412819` | two-stroke Trabant engine 01.wav | CC0 | no |  | car twin, not a moped |
| `fs-148855` | motorbike crm 250cc kick start rev engine.wav | CC BY 4.0 | no |  | link only (bt50_ctx task) |
| `fs-192354` | Solex30sek.mp3 | CC BY | no |  | Solex; not fetched |
| `fs-608668` | solex mopeds pass voices | CC BY 4.0 | no |  | group of Solex, long ambience |
| `fs-237146` | Vespa Piaggio passing 01.wav | CC BY | no |  | Vespa (2T/4T unknown) |
| `fs-553396` | motocross ambience NL160522_03 | CC BY 4.0 | yes |  | large MX bikes; downloaded by bt50_ctx task: raw/bt50_ctx/fs_553396_1648170-hq.mp3 |

## 7. YouTube and social (links only, never downloaded)

Family tasks already collected video ids, model by model:
- `../t14_t15/SOUND-TUNING.md` §"YouTube": 14 TL/TLS, 15 SL/SLH/SLC, Sprint, 90 E, 4L (including a Bing 15 mm + Homoet 4P), 14 M with an Airsal 74 cc kit.
- `../apn/service-data.json`, `../automatic_a3/service-data.json`, `../automatic_modern/SOURCES.md`, `../bt50_ctx/service-data.json`, `../colibri_puch/service-data.json` and `../colibri_puch/sounds/RECORDINGS.json`, `../misc_special/service-data.json`: about 40 more ids, under keys/sections named "video"/"youtube".

Use them only for listening and A/B judgement. Never download them, and never extract audio from them.

Searches that give the most useful listening material (with a browser, by the user):
- `https://www.youtube.com/results?search_query=tomos+apn+6+zvok`
- `…?search_query=tomos+a35+homoet` and `…?search_query=tomos+a35+tecno+bullet`: for the stock vs pipe comparison.
- `…?search_query=tomos+automatic+a3+original+uitlaat`
- `…?search_query=tomos+bt50+expansie`

## 8. Paid options (not bought; for the user to decide)

| item | price | what it gives | source / status |
|---|---|---|---|
| asoundeffect.com "Tomos APN-4 1973" library | ~USD 55 | the only identified stock APN recording found | price from the t14_t15 task notes; not re-checked by this task |
| Freesound originals (WAV) | free, but needs a login | lossless versions of every CC0/CC BY row above | needs the user's account |
| Own recording session (recommended) | ~€0 with a phone plus a cheap measurement mic (e.g. Behringer ECM8000, about €30–45, street price not verified) | APN 6 / A3 / A35 stock and with pipe: idle, 3000/5000 rpm steady, WOT in a gear, coast-down; mic 0.5 m at 45° from the tailpipe plus onboard; note gear and speed | the best calibration source by far; see the protocol in TWO-STROKE-DESIGN.md §16.4 |

## 9. Gaps

- No freely licensed recording of an **identified** stock APN 4/6, A3/A35, A55 or BT 50. fs-699628 and fs-787922 are the closest, but their models are not stated.
- No free recording that is known to be an A35 or A55 with a Tecno or Homoet pipe. fs-127592 (Derbi) is the proxy.
- WWS Commons listing incomplete (rate-limited).
- Partial files: fs-158891 (~195 s of 304.5 s) and fs-660112 (~201 s of 290 s).
- None of the derived rpm values has been confirmed by listening. Before using one as a hard target, listen and check the octave.
