# BMW F 900 XR firing orders, 2026-12-21

All four MC2/MC5 failures reproduce on clean commit `2e4d2f4` before the SM 610 work. Run
`node tools/engine-lab-test.mjs --quick --no-browser --only=MC2,MC5`.
[CALIBRATION §22.9](CALIBRATION.md) documents the same failures after the two-mass driveline landed in `72c6f23`.
The engine, voice, seed and assertions remain unchanged.

MC2 holds 1250 rpm in third gear with 5% throttle. At the listener k3/k4/k5 are
−16.5/−15.3/−11.4 dB. The test requires k4 more than 6 dB below both neighbors.
Odd/even energy is +1.4 dB, inside the 270° range. Changing only firing to 360° yields
−18.6 dB against a limit of −20 dB. MC5 fails the same k4 criterion on low and verylow.
The strong orders stay within 0.0 and 2.8 dB of high respectively, inside the 4 dB limit.

## Matched measurement check

The BMW [reference analyzer](../bmw-f900xr/_scripts/twin_orders.py) reads 16 orders
over four seconds and takes local peaks. The lab reads single bins over three or two seconds.
For an independent check, use the warm stock setup in `tools/engine-lab-orders.mjs`,
seed 7, 48 kHz stereo averaged to mono, 1.2 s settling, then 4 s Hann.
Read the largest DFT magnitude within ±0.08 fc of each k·fc on the reference grid
(16000/262144 Hz spacing). Use mean simulated rpm divided by 120 for fc.
This avoids a blind frequency search locking onto the wrong harmonic during idle wander.
Compare the existing follow controls with free neutral at closed throttle, clutch engaged,
speed and load zero, initial 1250 rpm. Repeat both with firing [0, 360].
All order levels are dB relative to the strongest of k1–16 within the render.
The ratios are dB of summed odd over summed even power.

| Controls | Tier | 270° mean rpm | 270° k3/k4/k5 | 270° odd/even | 360° mean rpm | 360° odd/even |
|---|---|---:|---|---:|---:|---:|
| Third | high, low | 1252 | −16.9 / −15.6 / −11.8 | +1.5 | 1251 | −18.3 |
| Third | verylow | 1252 | −9.6 / −13.1 / −9.3 | +0.1 | 1250 | −19.1 |
| Neutral | high, low | 1235 | 0 / −17.4 / −7.8 | +0.3 | 1208 | −3.1 |
| Neutral | verylow | 1218 | 0 / −18.9 / −12.5 | +1.9 | 1217 | −0.6 |

High and low both simulate two physical cylinders. Only verylow clones a partner.
Across all 12 renders neither channel clipped or produced a nonfinite sample.
Maximum absolute stereo sample was 0.079 rounded. No floors or afterfires.
Neutral logged one stock misfire on high and low, zero on verylow and two on
each 360° run. Third gear logged none. The free 360° control therefore needs
its combustion stability checked before attributing the difference to crank layout.

## Interpretation

The two recommended 270° proxies in the [BMW modeling sheet](../bmw-f900xr/MODELING-SHEET.md)
also miss the strict local minimum. The stored [CFMOTO](../bmw-f900xr/references/sound-analysis/fs-881965.orders.json)
has k3/k4/k5 of −18.7/−14.5/0 dB and the
[Interceptor](../bmw-f900xr/references/sound-analysis/fs-544617.orders.json)
has −20.5/−17.0/−2.6 dB. Neither is an exact-model recording.
The ideal two-pulse cancellation alone cannot establish the expected listener depth.

Peak picking leaves the third-gear failures intact. Switching to neutral restores the
stock minimum but loses the 360° contrast. Neither change resolves both checks.
A rigid driveline would discard the calibrated torsional dynamics and still missed
the contrast in §22.9. Keep the failures visible pending a stable 360° control and
independent evidence for changes to crank inertia or driveline damping.

## Follow-up

The [crank timing controls](F900XR-CONTROL.md) distinguish exhaust-valve timing from pipe and listener response across 126 renders. A regression in zero variation on cloned cylinders has been corrected. The four stock third-gear checks still fail.
