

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
