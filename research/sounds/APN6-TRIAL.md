# APN 6 rider-camera listening trial

**Keep the stock sound.** A longer bearing impact reduced the rider-camera excess by 1.3–1.8 dB and preserved idle, but made the fixed dyno microphone a worse match. Extra shielding of the direct case path had little effect on the spectral slope. Human listening is pending. Neither experiment changes the app.

## Listen locally

The five-pair test opens in a browser. Run `python3 research/sounds/scripts/apn_listen.py` after rendering the trial below, then open `build/iteration-03/apn-audio/listen.html`. Use `--all` for both seeds. Each clip contains only synthesized audio. Listen at a comfortable volume, switch between A and B, and mark the more natural sound or choose **No difference**. Reveal the identities after the last vote. The browser stores votes and notes locally when local storage is available. Reset clears them. The file works offline and needs no OpenRouter key.

Run `python3 research/sounds/scripts/apn_trial.py` from the repository root with NumPy, Node, FFmpeg and the local [calibration §23](CALIBRATION.md) archive in `build/sound-allbikes/tomos-round2` (scripts, jobs, yt WAVs and traces). The tool renders temporary copies of the physical engine sequentially. The real audio is read only for measurements.

In `build/iteration-03/apn-audio/`, start with `wot_bt104_s11.wav`, then compare the third-gear pulls (`bt81`, `bt161`), dyno (`rk2`) and rider idle. Repeat with seed 23. Each file has two synthesized four-second clips separated by half a second, 20 ms fades and fixed gains to −23 LUFS. Maximum measured true peak before 16-bit conversion was −8.7 dBTP. Note which half sounds more natural, any sharp ticks, and whether the engine loses body. Allow ties. Check `key.json` afterward. The order is randomized per point and reversed across seeds to limit [slot bias](AI-IDENTIFICATION.md).

## What changed in the trial

- **Edge** adds a second 1.4 kHz pole to the direct case path in the rider zone to approximate another obstruction. Ground reflections, facade images, intake and exhaust retain their original paths.
- **Film** tests whether a thicker oil film at speed could spread each bearing impact. The half-sine pulse preserves impulse and grows from 0.15 ms at 2,500 rpm to 0.30 ms at 5,000 rpm, clamped outside this range. These are exploratory bounds. Actual contact times are unknown. Only stock and film enter the listening pairs.

## Measurements

The table gives 2–4 kHz power relative to 60–200 Hz in dB. Model columns average seeds 11 and 23 in dB. RPM is the mean simulated crank speed. Full throttle follows the original RPM traces at the archived gear and speed. Warm neutral idles settle freely at closed throttle, so their speeds can differ from the recordings. The three recorded idle speeds estimated in §23 were 1665, 1592 and 1777 rpm respectively.

| Point | RPM | Recording | Stock | Edge | Film |
|---|---:|---:|---:|---:|---:|
| Rider bt104 | 6090 | −11.3 | −1.3 | −2.6 | −3.1 |
| Rider bt81 | 5990 | −6.1 | −1.6 | −2.9 | −3.4 |
| Rider bt161 | 5016 | −6.5 | −3.1 | −4.0 | −4.4 |
| Dyno rk2 | 6375 | +1.6 | −0.6 | −0.6 | −2.2 |
| Handheld idle hv | 1710 | −5.1 | −6.3 | −6.3 | −6.3 |
| Handheld idle iuorig | 1733 | −9.4 | −6.3 | −6.3 | −6.3 |
| Handheld idle jh | 1704 | −7.1 | −6.3 | −6.3 | −6.3 |
| Rider idle control | 1710 | — | −3.8 | −5.9 | −3.8 |

Both sources use a 48 kHz mono downmix, 8,000-sample Hann windows with 50% overlap and no additional Opus pass. See `scores.json` for individual results. All three rider segments share one camera whose bass response and wind filtering are unknown. Relative to 1–2 kHz instead, film improved the rider slope from −1.6/−1.7/−0.8 to −2.6/−2.6/−1.2 dB against −6.8/−6.2/−4.1 recorded. Edge stayed within 0.2 dB of stock. Film also reduced already weak 0.5–1 kHz body by 0.4–0.5 dB. The dyno power centroid over 200–8,000 Hz fell from 1575 to 1370 Hz against 1585 Hz recorded.

Each variant passed the repository artifact scan on 16 raw renders (~132 seconds), with zero D3 steps, D9 clicks, nonfinite samples or clips. Maximum absolute stereo sample was 0.6363 for stock and edge, 0.6273 for film. Film matched all eight idle controls sample for sample. Edge matched all handheld and dyno controls. These steady and accelerating segments do not test shifts, live worklet timing or phone CPU load.
