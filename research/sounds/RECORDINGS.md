# Real single-cylinder recordings (freely licensed) - calibration set

Collected 2026-12-16 for the Thumper Garage engine/exhaust sound model. Machine-readable index: `RECORDINGS.json`. Per-file analysis: `analysis/<slug>.json` + `analysis/<slug>.png`; cross-recording targets: `analysis/SUMMARY.json`, `analysis/summary-harmonics.png`. Scripts: `scripts/analyse_recording.py` (per file), `scripts/run_all.sh` (batch), `scripts/build_index.py` (this file).

**None of the five target bikes (XR650R, XR650L, NX650, XT600 2KF, DR650SE) exists as a freely licensed recording** on Freesound, Wikimedia Commons, BigSoundBank, BBC RemArc, Internet Archive or Pixabay (searched 2026-12-16). Everything below is a proxy. Relation: **A** = big 4-stroke single >= 400 cc, **B** = 4-stroke single 250-350 cc, **C** = < 250 cc single, **?** = engine unverified, **X** = contrast only (probably a 2-stroke).

## Licences and what may ship

- CC0 / public domain: use freely (credit is polite).
- CC BY 3.0/4.0: may ship **with the attribution string** from `RECORDINGS.json` shown in the app credits.
- BBC RemArc (`bbc-*`): personal, educational and research use only. **Analysis only; never ship them in the app or the repo build.**
- Freesound files are the public **HQ previews** (OGG ~192 kbps, original sample rate kept). Lossless originals need a free Freesound login; previews are adequate below ~16 kHz.

## Recordings

| rel | file | bike | cc | exhaust | scenario | dur s | SR | licence | quality |
|---|---|---|---|---|---|---|---|---|---|
| A | [fs-671044-suzuki-drz400s-start-pass](https://freesound.org/people/Flares.fr/sounds/671044/) | Suzuki DR-Z400S (2007) - proxy for Suzuki DR650SE (same maker, big dual-sport single) | 398 | not stated (presumably stock) | cold?-start, idle, blips, departures and pass-bys in forest | 119.9 | 48000 | CC0 1.0 | Zoom H1n handheld, outdoor forest ambience, distance varies; idle part close and clean; little energy below ~45 Hz (recorder low-cut / small capsules), so harmonics 1-3 at idle are under-represented. |
| A? | [bbc-07015174-norton-500-start-tickover-stop](https://sound-effects.bbcrewind.co.uk/search?q=07015174) | Norton 500cc (model/year not stated; Norton built both 500 singles - ES2/International/Manx - and 500 twins - Model 7/88) | 500 | not stated (period stock) | start, tickover (2+ minutes), switch off | 143.23 | 44100 | BBC RemArc licence | BBC archive, analog-era recording, broadband hiss, strong low-cut below ~40 Hz; long steady tickover is useful for jitter / pulse-shape statistics. |
| A? | [bbc-07015180-norton-500-tickover-depart](https://sound-effects.bbcrewind.co.uk/search?q=07015180) | Norton 500cc (as above) | 500 | not stated | approach, tickover, depart | 43.29 | 44100 | BBC RemArc licence | BBC archive; approach and departure include Doppler and distance changes. |
| A? | [fs-499265-bmw-f650gs-start](https://freesound.org/people/16HPanskaFantys_Tomas/sounds/499265/) | BMW "GS 650 F" (F650GS). If 2000-07 model: 652 cc Rotax single (closest displacement to the targets); 2008+ F650GS is a 798 cc parallel twin | 652 (single) or 798 (twin) - unverified | not stated | start-up (e-start), idle, ride away | 16.63 | 48000 | CC0 1.0 | mono, Sennheiser e835 dynamic + Edirol R-4 Pro, 24/48; short (16.6 s); some handling noise. |
| A (mixed) | [bbc-07020207-scrambling-pre1965-250-500cc](https://sound-effects.bbcrewind.co.uk/search?q=07020207) | Pre-1965 scrambles machines, 250-500 cc (mostly British 4-stroke singles, e.g. BSA Gold Star class; some 2-strokes possible) | 250-500 | period open/megaphone scrambles pipes | race atmosphere, many bikes | 192.27 | 44100 | BBC RemArc licence | multiple bikes overlap; crowd/PA; use only for texture and band balance, not per-bike harmonics. |
| A? (mixed) | [fs-815156-supermoto-race-slomczyn](https://freesound.org/people/lapuafox/sounds/815156/) | Polish Supermoto Championship field (mostly 450 cc 4-stroke race singles, class mix not stated) | ~450 (mixed) | race exhausts (brands not stated) | trackside race, several bikes at high rpm | 37.36 | 48000 | CC0 1.0 | multiple bikes; distance; Tascam DR-05X. |
| A/B (mixed) | [fs-176089-royal-enfield-group-passby](https://freesound.org/people/LukeIRL/sounds/176089/) | Group of Royal Enfield Bullets (350/500 cc long-stroke singles) at Wari-la, Ladakh (~5300 m) | 350/500 | not stated (typical stock peashooter) | group ride-by on mountain pass | 59.88 | 48000 | CC BY 4.0 | several bikes overlapping, very high altitude (thin air lowers sound power), wind. |
| B | [fs-202809-honda-xl250s-kickstart-rev](https://freesound.org/people/bone666138/sounds/202809/) | Honda XL250S (1981) - XR/XL lineage ancestor of the XR650L | 249 | not stated (presumably stock) | kick-start, idle, two revs, shut down | 14.31 | 44100 | CC0 1.0 | close, clean, quiet background; best clean idle pulse shape in the set. |
| B | [fs-218352-nsu-max-250-engine](https://freesound.org/people/photomonster/sounds/218352/) | NSU Max 250 (1954) | 247 | not stated (period stock) | garage: idle and revs | 114.1 | 44100 | CC BY 3.0 | recorded with a Pentax Optio S12 compact-camera mic in a garage (room reverb, AGC possible); no post-processing. |
| B | [fs-255704-royal-enfield-350-kickstarts](https://freesound.org/people/YleArkisto/sounds/255704/) | Royal Enfield Bullet 350 (1961) | 346 | not stated | failed kick-starts, creaks, final start | 44.29 | 48000 | CC BY 4.0 | Nagra analog tape (1988); mostly kick attempts, very little steady running - cold-start transient reference. |
| B | [fs-255707-ajs-m350-passby](https://freesound.org/people/YleArkisto/sounds/255707/) | AJS Model 16M 350 (1952) | 348 | not stated (period stock) | slow approach and pass-by on forest road | 98.53 | 48000 | CC BY 4.0 | Nagra analog tape (1982), Yle archive; slow pass gives steady low-rpm firing; distance changes. |
| B | [fs-274962-royal-enfield-350-firing](https://freesound.org/people/rsn267/sounds/274962/) | Royal Enfield Classic 350 | 346 | not stated | start and repeated revs | 20.1 | 44100 | CC0 1.0 | Zoom H4n; uploaded as MP3 (preview re-encoded); continuous revving, no steady idle; octave ambiguous at times. |
| B | [fs-361407-honda-crf250-leovince-onboard](https://freesound.org/people/richwise/sounds/361407/) | Honda CRF250 (X/R not stated) | 249 | AFTERMARKET: Leo Vince (model not stated) | start-up, idle, ride away (onboard) | 76.02 | 48000 | CC0 1.0 | Zoom H1 with home-made external mics on a backpack: rider perspective; wind noise rises with speed; idle sections clean. Only freely licensed aftermarket-exhaust single found. |
| B | [fs-510230-yamaha-tenere250-exhaust](https://freesound.org/people/Singular_Estudio/sounds/510230/) | Yamaha XTZ250 Tenere | 249 | not stated; mic close to the outlet | idle at the exhaust outlet | 17.45 | 96000 | CC0 1.0 | close to outlet, 96 kHz; outlet near-field. |
| B | [fs-510231-yamaha-tenere250-idle](https://freesound.org/people/Singular_Estudio/sounds/510231/) | Yamaha XTZ250 Tenere (250 cc dual-sport) - small cousin of the XT600 | 249 | not stated | idle, some acceleration, close | 61.17 | 96000 | CC0 1.0 | close shotgun mic (RODE NTG2), MixPre-3 96 kHz; clean. The automatic "lowest-f0" segment (7.0 Hz) is an octave error / stall - use the longest-stable idle (14.5 Hz). |
| B | [fs-517605-honda-crf250m-exhaust-contact](https://freesound.org/people/richwise/sounds/517605/) | Honda CRF250M (supermoto road bike) | 249 | not stated (presumably stock) | start, revs, stop | 19.44 | 48000 | CC0 1.0 | STRUCTURE-BORNE: stereo contact mics clipped to the header pipe - not airborne sound; spectrum is pipe-wall vibration (centroid ~1.8 kHz). Use for pulse timing/jitter only. |
| B | [wc-suzuki-gz250-rev-idle](https://commons.wikimedia.org/wiki/File:Suzuki_GZ250_Marauder_-_Acelerando_y_ralenti.ogg) | Suzuki GZ250 Marauder | 249 | not stated | revs then idle | 11.52 | 44100 | Public domain | short (11.5 s). |
| B | [wc-suzuki-gz250-start-idle](https://commons.wikimedia.org/wiki/File:Suzuki_GZ250_Marauder_-_Arranque_y_ralenti.ogg) | Suzuki GZ250 Marauder | 249 | not stated | start and idle | 10.08 | 44100 | Public domain | short (10 s); phone-class recording. |
| B? | [bbc-07020194-honda-250-kickstart-rev](https://sound-effects.bbcrewind.co.uk/search?q=07020194) | Honda 250 (as above) | 250 | not stated | kick start, revving | 18.77 | 44100 | BBC RemArc licence | BBC archive. |
| B? | [bbc-07020195-honda-250-rev-close-exhaust](https://sound-effects.bbcrewind.co.uk/search?q=07020195) | Honda 250 (model not stated; could be a twin, e.g. CB/CD250, or an XL250 single) | 250 | not stated; recorded close to exhaust | revving, close to exhaust | 27.59 | 44100 | BBC RemArc licence | BBC archive; close mic, tape-era hiss. |
| C | [fs-499236-yamaha-ybr125-idle](https://freesound.org/people/16HPanskaFantys_Tomas/sounds/499236/) | Yamaha YBR125 | 124 | not stated (stock) | idle (98 s) | 97.77 | 48000 | CC0 1.0 | mono, e835 dynamic, 24/48; long steady idle, good for jitter statistics. |
| C | [fs-575651-honda-xr125-no-muffler](https://freesound.org/people/DOD_IL/sounds/575651/) | Honda XR125L | 124 | NO MUFFLER (open header) - straight-pipe reference | revs | 13.56 | 44100 | CC0 1.0 | "little windy" (uploader); MP3 source; continuous revving. |
| C | [wc-pulsar-180-ug3](https://commons.wikimedia.org/wiki/File:Pulsar2.ogg) | Bajaj Pulsar 180 UG3 | 178.6 | not stated (stock) | onboard riding, accelerations through the gears | 72.61 | 44100 | CC BY 3.0 | heavy wind noise; octave ambiguous in places (flagged). |
| ? | [fs-516621-motorcycle-kickstart-idle-rideaway](https://freesound.org/people/chromakei/sounds/516621/) | unknown neighbour motorcycle (kick-started; idle firing 9.9 Hz -> 1180 rpm if 4-stroke single) | - | unknown | kick-start, warm-up idle, ride away | 143.26 | 48000 | CC0 1.0 | indirect: recorded inside a garage through an open door (MS Schoeps, 24/192 original); an aircraft passes; the HQ preview is 48 kHz. |
| ? | [fs-715695-dirtbike-pass](https://freesound.org/people/TRP/sounds/715695/) | unknown small dirt bike | - | unknown | pass-by with revs | 22.47 | 48000 | CC0 1.0 | Sony M10 handheld; distance/Doppler. |
| X | [fs-450032-dirtbike-onboard](https://freesound.org/people/kyles/sounds/450032/) | unknown dirt bike (same session as 450034) | - | unknown | onboard riding, medium speed | 8.09 | 48000 | CC0 1.0 | 8 s; onboard. |
| X | [fs-450034-dirtbike-start-idle-rev-kick](https://freesound.org/people/kyles/sounds/450034/) | unknown motocross bike | - | unknown | start, idle, rev, stop, kick start, false start, pull away / pull up | 269.19 | 48000 | CC0 1.0 | close, clean, long (269 s). Contrast only - not a thumper target. |
| X | [fs-450038-dirtbike-passby-jump](https://freesound.org/people/kyles/sounds/450038/) | unknown dirt bike (same session as 450034, likely 2-stroke) | - | unknown | pass-by and jump | 11.34 | 48000 | CC0 1.0 | Doppler, distance. |

## Calibration targets (best segment per recording)

Best segment = the automatically found longest stable-rpm run whose octave check passed (else the most regular one). rpm assumes a 4-stroke single (rpm = 120 x firing f0). Harmonics are from the cycle-synchronous mean (k = firing harmonic). NHR = residual / periodic energy after cycle-synchronous averaging.

| rel | slug | seg s | f0 Hz | rpm | jitter robust % | local % | shimmer % | centroid Hz | NHR bb / <500 / 0.5-2k / 2-8k dB | strongest harmonic k | env duty |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | fs-671044-suzuki-drz400s-start-pass | 13.9-17.9 | 14.82 | 1778 | 3.11 | 2.16 | 6.1 | 1767 | -0.3 / -9.4 / 8.5 / 18.3 | 7 | 0.17 |
| A? | bbc-07015174-norton-500-start-tickover-stop | 45.05-49.05 | 14.254 | 1710 | 5.04 | 6.15 | 26.0 | 812 | 8.4 / 6.4 / 16.6 / 16.8 | 5 | 0.33 |
| A? | bbc-07015180-norton-500-tickover-depart | 3.1-7.1 | 19.845 | 2381 | 2.83 | 1.52 | 30.1 | 481 | 5.4 / 3.6 / 14.5 / 18.1 | 16 | 0.31 |
| A? | fs-499265-bmw-f650gs-start | 1.55-3.95 | 11.251 | 1350 | 1.36 | 1.89 | 74.8 | 1279 | 6.9 / 5.4 / 11.0 / 11.2 | 2 | 1.00 |
| A (mixed) | bbc-07020207-scrambling-pre1965-250-500cc | 54.4-56.9 | 57.552 | 6906 | 5.00 | 1.91 | 25.8 | 455 | 3.9 / 2.2 / 12.9 / 22.7 | 2 | 0.24 |
| A/B (mixed) | fs-176089-royal-enfield-group-passby | 49.2-53.2 | 20.15 | 2418 | 3.33 | 1.40 | 25.5 | 148 | -2.7 / -2.8 / 11.6 / 18.4 | 7 | 0.12 |
| B | fs-202809-honda-xl250s-kickstart-rev | 8.25-12.25 | 12.201 | 1464 | 2.14 | 1.06 | 3.6 | 163 | -9.7 / -11.5 / 6.1 / 16.2 | 6 | 0.09 |
| B | fs-218352-nsu-max-250-engine | 46.15-50.15 | 9.265 | 1112 | 2.78 | 1.41 | 9.4 | 223 | -3.9 / -5.6 / 13.8 / 15.4 | 4 | 0.42 |
| B | fs-255707-ajs-m350-passby | 47.05-51.05 | 10.889 | 1307 | 3.09 | 0.88 | 20.3 | 109 | -6.9 / -7.1 / 12.8 / 16.4 | 8 | 0.16 |
| B | fs-361407-honda-crf250-leovince-onboard | 9.85-13.85 | 18.504 | 2221 | 1.43 | 0.62 | 4.0 | 247 | -6.5 / -8.3 / 3.9 / 18.3 | 5 | 0.05 |
| B | fs-510230-yamaha-tenere250-exhaust | 5.6-9.6 | 13.806 | 1657 | 4.27 | 1.57 | 10.9 | 140 | -9.3 / -10.3 / 8.9 / 17.4 | 7 | 0.17 |
| B | fs-510231-yamaha-tenere250-idle | 54.2-58.2 | 14.524 | 1743 | 3.75 | 2.66 | 12.5 | 270 | -1.7 / -2.9 / 19.2 / 17.4 | 7 | 0.20 |
| B | fs-517605-honda-crf250m-exhaust-contact | 2.45-6.45 | 18.206 | 2185 | 1.67 | 1.00 | 9.8 | 1729 | 14.8 / 5.8 / 18.9 / 18.9 | 2 | 0.77 |
| B | wc-suzuki-gz250-start-idle | 5.65-9.65 | 11.187 | 1342 | 2.58 | 1.90 | 6.9 | 113 | -6.4 / -6.9 / 16.2 / 16.0 | 9 | 0.12 |
| B? | bbc-07020195-honda-250-rev-close-exhaust | 12.45-16.45 | 10.296 | 1236 | 2.94 | 2.22 | 8.3 | 129 | 3.5 / 3.5 / 16.7 / 15.9 | 12 | 0.44 |
| C | fs-499236-yamaha-ybr125-idle | 57.35-61.35 | 10.132 | 1216 | 2.03 | 0.76 | 3.5 | 521 | -2.5 / -6.1 / 12.6 / 15.3 | 8 | 0.36 |
| C | wc-pulsar-180-ug3 | 53.1-57.1 | 77.285 | 9274 | 10.59 | 11.36 | 6.8 | 810 | 6.5 / 3.1 / 22.0 / 23.4 | 2 | 1.00 |
| ? | fs-516621-motorcycle-kickstart-idle-rideaway | 39.4-43.4 | 18.362 | 2203 | 2.02 | 2.04 | 7.4 | 495 | 8.9 / 6.8 / 17.5 / 18.0 | 3 | 0.86 |
| ? | fs-715695-dirtbike-pass | 16.15-19.15 | 32.59 | 3911 | 2.11 | 0.99 | 21.3 | 151 | -5.4 / -5.7 / 3.6 / 17.1 | 2 | 0.21 |


## What the set says (use these as calibration targets)

These are from the clean, close, steady-idle segments (relation A/B, not mixed groups, not contact mics). Values come from the table above.

- **Idle firing f0 is 10-15 Hz, which is 1200-1800 rpm as a 4-stroke single.** Examples: XL250S 12.2 Hz, GZ250 11.2 Hz, AJS 350 10.9 Hz, Tenere 250 13.8-14.5 Hz, DR-Z400S 14.8 Hz. The Norton 500 reads 14.3 Hz, or 7.5 Hz late in the clip; that later reading may be an octave error.
- **Period jitter at idle is about 1.4-4.3 % of the period** (robust SD; median about 3 %). Cycle-to-cycle local jitter is about 0.6-2.7 %. A synth with perfectly periodic idle will sound machine-like. These figures are the target for random period modulation.
- **Shimmer (SD of per-cycle RMS) is about 3.5-12 %** for close idle recordings. It rises above 20 % on pass-bys because the distance changes.
- **The strongest firing harmonic at idle is k = 4-9, about 40-130 Hz (most often k = 6-8).** Harmonics 1-3 are 10-40 dB lower in every recording. Part of that drop is microphone or recorder low-cut, which cuts most of the energy below about 40 Hz on handheld recorders. So **treat k <= 3 levels as lower bounds**.
- **The periodic part dominates below 500 Hz: NHR from -12 to -3 dB.** The residual dominates above that: about +4 to +19 dB in 0.5-2 kHz and about +15 to +18 dB in 2-8 kHz. The model can therefore be a deterministic pulse for the low band, plus noise in the upper bands gated by the cycle envelope.
- **The HF (>150 Hz) envelope is above half of its peak for only about 5-20 % of the firing cycle at idle** (`pulse.envDuty50`; XL250S 0.09, CRF250 0.05, DR-Z400S 0.17, Tenere 0.17-0.20). Two exceptions are wider, probably from room reverb or microphone placement: NSU Max 0.42 (garage) and YBR125 0.36. The blow-down is a short burst, followed by a quiet ringing tail. `pulse.meanWave128`, `pulse.sdWave128` and `pulse.envHF128` in each analysis JSON are the target shapes, sampled at 128 phase points.
- **The spectral centroid depends mostly on microphone distance and wind,** not on the engine: 110-270 Hz for close exhaust mics, 500-1800 Hz for handheld or ambient recordings. Use the centroid only in comparisons within one recording, for example idle vs. rev in the same file.
- **Aftermarket exhaust:** the only freely licensed aftermarket single found is the CRF250 with a Leo Vince exhaust (`fs-361407`). Its idle has the cleanest periodicity in the set: jitter 1.4 %, NHR(<500 Hz) -8 dB, HF duty 0.05, meaning a very short, sharp pulse. That fits a freer-flowing silencer, but it is one bike and the microphones were on the rider's back. It is not a controlled stock-vs-aftermarket comparison. **No free stock-vs-Akrapovič (or other brand) A/B pair of a single exists in these sources.**
- **No muffler:** `fs-575651` (XR125L with no muffler) is only revving; the octave is ambiguous. It is useful by ear as the extreme "open pipe" case.

## How the analysis works and how it was checked

`scripts/analyse_recording.py`, with numpy, scipy and matplotlib in a scratch venv (`python3 -I`):

1. Decodes to mono with ffmpeg; anything above 48 kHz is resampled to 48 kHz.
2. **Firing-f0 track** (0.7 s Hann windows, 0.1 s hop; 0.2 s hop for files over 150 s). Each candidate f from 6 to 140 Hz, on a 0.2 % log grid, is scored by a harmonic comb on the whitened audio spectrum: mean level at k·f minus mean level at (k-0.5)·f, scaled by √K. A second comb of the same kind runs on the whitened spectrum of the 150 Hz-3 kHz Hilbert envelope. A Viterbi path then follows rpm continuity. rpm = 120·f0 for a 4-stroke single; 60·f0 is also reported for a 2-stroke or a 360° twin.
3. **Segments:** runs of stable f0 (within ±8 %, at least 1.5 s), giving lowest-f0, longest and highest-f0 segments, each up to 4 s. Pass `--seg t0:t1:name` to choose segments by hand (`scripts/segments.txt` feeds `run_all.sh`).
4. **Per segment:** refined f0; harmonic levels 1-20 from both the long-window spectrum and the cycle-synchronous mean. Cycle markers come from low-passed waveform peaks or HF-envelope peaks, whichever gives the most regular periods. Every cycle is time-warped to the median period and averaged. Also computed: jitter (SD, robust MAD, local, and detrended), shimmer, and NHR (residual/periodic energy after synchronous averaging; broadband, <500 Hz, 0.5-2 kHz, 2-8 kHz). Further outputs: spectral NHR at 30 Hz-2 kHz, spectral centroid, band energy split, pulse shape, and an octave check (energy at half-integer harmonics; `AMBIGUOUS` when above -6 dB).

**Verification.**
- **Synthetic pulse trains with known parameters** (`scratchpad/recordings/synth/`):
  - f0 12 Hz, 2.5 % jitter, SNR 10 dB: measured 12.02-12.03 Hz, jitter (SD) 2.64-2.66 %, NHR -9.8/-10.0 dB.
  - f0 45 Hz, 1 % jitter: measured 44.95 Hz, 0.97 %, NHR -11.3 dB.
  - f0 9 Hz, 5.9 % jitter, SNR 0 dB: measured 8.99 Hz, 5.6 %, NHR -1.5 dB.
  - The robust (MAD) jitter reads about 20 % low on Gaussian jitter in short segments. For clean segments use `jitterPct` (SD) together with `jitterRobustPct`.
- **Real recordings:** the spectrograms with f0 overlay were inspected by eye for DR-Z400S, XL250S, CRF250 Leo Vince, Norton 500, Royal Enfield 350, Pulsar 180 and the motocross bike. The track follows the visible harmonic lines on idle, blips and pass-bys.
- **Downloads:** every file was checked with ffprobe for codec, sample rate, channels and duration.

## Known limitations

- Octave errors remain possible where the fundamental is weak and even harmonics dominate. Check `octaveCheck` and the PNG before using a segment. Specific cases:
  - The automatic "lowest-f0" segments of `fs-510231` (7.0 Hz) and `fs-450034` (7.5 Hz) are not idle.
  - The Pulsar 180 and Royal Enfield 350 revving files are ambiguous in places.
- `bbc-07020195` (Honda 250, close to exhaust): harmonics 1-7 of the tracked 10.3 Hz are all below -40 dB. The tracked f0 is probably not the true firing frequency, so do not use this file for harmonic targets.
- Freesound files are lossy HQ previews: OGG at about 192 kbps, with their content above about 16 kHz unreliable. All analysis here stays below 16 kHz.
- **"Exhaust" is mostly not stated by the uploaders.** "Not stated" does not mean stock.
- The motocross set (`fs-450034/450038/450032`) is probably a 2-stroke and is kept only as contrast. The neighbour bike (`fs-516621`) and the BBC Honda 250 and Norton 500 are unverified as singles.

## Searched but not usable or not downloaded (links only)

- **Freesound, non-commercial licence (CC BY-NC), excluded:**
  - [BMW GS Adventure 650cc running](https://freesound.org/s/653314/) and [starting](https://freesound.org/s/653313/)
  - [Motorcycle idle and revving](https://freesound.org/s/407437/)
  - [Bike 250cc start and idle](https://freesound.org/s/764546/)
  - [KTM Duke 200 with custom exhaust](https://freesound.org/s/760506/)
  - [Old motorbike engine](https://freesound.org/s/328218/) and [ride](https://freesound.org/s/362851/)
- **Not singles:**
  - Kawasaki Versys 650 (twin, CC0) [815139](https://freesound.org/s/815139/)
  - Royal Enfield Interceptor/Continental GT 650 (twins) [544617](https://freesound.org/s/544617/), [825379](https://freesound.org/s/825379/)
  - BMW F800GS [641223](https://freesound.org/s/641223/)
  - Wikimedia Commons [Lextek CP8C exhaust on Suzuki SV650](https://commons.wikimedia.org/wiki/File:Lextek_CP8C_Exhaust_Sound-_Suzuki_SV650_(15-17).ogg). This is an aftermarket-exhaust clip, but of a V-twin.
- **Pixabay:** scripted downloads are blocked (HTTP 403, Cloudflare). Its motorcycle sounds are largely re-uploads of Freesound items by "freesound_community", which are already covered here.
- **BigSoundBank (CC0):** only generic, unidentified motorcycles: [Motorcycle](https://bigsoundbank.com/motorcycle-s0281.html) and [Motocross circuit](https://bigsoundbank.com/motocross-circuit-s0888.html).
- **Internet Archive:** no CC-licensed motorcycle field recordings found.
- **Sonniss GDC bundles:** multi-GB zip packs with no per-file index of these models; not downloaded.
- **Commercial libraries, listen only:** [Watson Wu Husqvarna 701 Enduro demo](https://soundcloud.com/watsonwu/dirt-bike-demo-husqvarna-701-enduro-sound-fx-library) and the [A Sound Effect motorcycles category](https://www.asoundeffect.com/sound-category/vehicles/motorcycles-vehicles/).
- **YouTube and forum references for the exact five bikes and their exhausts:** see `GROK-SOUND-REFERENCES.md` (written by another agent; listen and measure only).

