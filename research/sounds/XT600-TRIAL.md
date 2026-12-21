# XT600 sound trial · 20 December 2026

**Decision.** Keep the live sound unchanged while auditioning the mechanical layer. The louder layer moved four of six conditions closer to the measured recordings. Two cases moved slightly further away. These are measurements of particular clips, not listener ratings.

## Setup

This was a local render and analysis pass. No model calls, extra recordings or API credits were needed. The baseline uses the current XT600 tuning, including a tailpipe jet Strouhal coefficient of 0.08. Each alternative changes only one parameter. The mechanical variant sets the physical engine's mechGain to 1.6. All variants keep the specified stock or GPR exhaust.

For each of six operating points, render five variants at 48 kHz with seeds 7 and 23. Use the existing engine warm-up and free-idle or follow controls from the reference index. Decode both sources to mono at 16 kHz, high-pass at 50 Hz and omit the first and last 50 ms of each comparison window. Use up to five seconds per clip. Compute spectral power from 2,048-sample Hann windows with a 512-sample hop and normalize each band's power to the 60–7,500 Hz total. Average the two simulated band shares in dB, then subtract the corresponding recording's share. The five bands are 60–200, 200–500, 500–2,000, 2,000–4,000 and 4,000–7,500 Hz.

## Results

| Variant | Mean absolute gap over five bands, dB | Mean absolute 2–4 kHz gap, dB |
|---|---:|---:|
| Current | 6.72 | 12.01 |
| Jet 0.12 | 6.24 | 10.96 |
| Jet 0.16 | 6.00 | 10.52 |
| Jet 0.20 | 5.94 | 10.20 |
| Mechanical 1.6× | 5.72 | 9.45 |

| Recording window | RPM | Current 2–4 kHz gap | Mechanical 1.6× gap |
|---|---:|---:|---:|
| 17 · stock cruise, onboard | 2,816 | −21.5 | −19.2 |
| 18 · GPR full throttle, onboard | 5,400 | −17.0 | −13.6 |
| 19 · stock fast idle, rear | 2,321 | −11.5 | −8.1 |
| X21 · stock idle, rear | 1,395 | −4.0 | −1.6 |
| X22 · GPR full throttle, onboard | 5,998 | −16.4 | −12.8 |
| X23 · GPR part throttle, onboard | 2,944 | −1.6 | +1.5 |

The engine reported no nonfinite samples or afterfires in these 60 runs. The five-band gap increased from 2.30 to 2.59 dB for X21 and from 3.51 to 3.57 dB for X23. The six segments come from three recordings, so they are not independent microphone setups. These results do not justify a global treble boost.

## Audition

The local XT600-AB.wav file contains simulator renders only. Each pair starts with current sound, followed after a half-second pause by the 1.6× mechanical layer, loudness-matched to −23 LUFS. The pairs start at 0 s (fast idle), 9.5 s (cruise), and 19 s (full throttle). Listen for excessive ticking or whine, then compare against another microphone before tuning the production model.
