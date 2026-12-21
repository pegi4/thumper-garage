# BMW F 900 XR crank timing control

The third-gear listener check combines crank timing, gas exchange, waveguide propagation and the listener mix. Its missing 270° k4 notch is reproducible with stochastic combustion disabled. A fixed-speed crank restores it. Angle-domain measurement recovers the notch before the exhaust network in third gear and at the listener in neutral. [Previous order comparisons](F900XR-ORDERS.md) · [Calibration §22.9](CALIBRATION.md#229-test-suite-toolsengine-lab-testmjs---no-browser-4t-groups-a1a3-mc0mc6-v1v5-vp)

## Reproduction

```sh
mkdir -p build/iteration-03/twin-control
node tools/perf/twin-control.mjs > build/iteration-03/twin-control/control.jsonl
node tools/engine-lab-test.mjs --quick --no-browser --only=MC1
node tools/engine-lab-test.mjs --quick --no-browser --only=MC2,MC5
```

The diagnostic renders the actual F 900 XR `MultiEngine` in Node at 48 kHz, seeds 7, 23 and 101, and high, low and verylow. It discards 2 s and measures 4 s. It records summed per-cylinder exhaust mass flow, summed outlet radiation and stereo averaged to mono. It takes Hann-windowed projections at 1–16 orders, first against time using the exact mean crank speed, then against the actual crank angle using an angle-based Hann window and integrating with respect to angle. Equal unit impulses at interpolated exhaust-valve opening (EVO) crossings isolate the timing contribution. The ideal dyno prescribes 1250 rpm at the crank before each physical sample, leaving the valves, combustion and acoustic paths in use. Third gear uses the existing 1250 rpm follow controls at 5% throttle. Free neutral uses closed throttle and its usual idle-speed control. The repeatable cases disable combustion CCV and static cylinder trims, with a neutral CCV-only case retaining the trims.

`TWIN_MODES`, `TWIN_TIERS` and `TWIN_SEEDS` take comma-separated subsets. `TWIN_ENGINE` allows a temporary replacement for the engine module. With the tracked engine, none of the control renders yield a nonfinite sample, pressure floor, afterfire or clip. Maximum stereo peak is 0.0803 and the existing click metric peaks at 2.47. MC1 passes all four ideal-comb checks. Unchanged MC2/MC5 exits 1 with the four known failures.

## Results

The 270° metric is the positive depth of k4 below the lower of k3 and k5, with a negative value indicating k4 exceeds at least one neighbor. The 360° metric is summed odd orders relative to even. Ranges cover all three seeds and tiers. All values are dB.

| Listener controls | 270° depth, time | 270° depth, angle | 360° odd/even, time | 360° odd/even, angle |
| --- | ---: | ---: | ---: | ---: |
| Stock third gear | −1.2…3.3 | 0.9…3.3 | −21.9…−16.9 | −19.3…−15.7 |
| Repeatable third gear | −1.3…3.2 | 0.9…3.3 | −21.9…−18.0 | −18.8…−16.5 |
| Stock free neutral | −2.3…14.7 | 7.3…9.1 | −13.1…3.1 | −28.4…−24.6 |
| Free neutral, CCV off | 8.6…9.3 | 6.8…7.9 | −30.9…−28.4 | −27.4…−25.3 |
| Free neutral, CCV and trims off | 8.6…9.6 | 6.9…8.0 | −32.3…−11.0 | −28.4…−25.2 |
| Ideal dyno, stock headers | 14.9…24.0 | 14.9…24.0 | −22.0…−19.8 | −22.0…−19.8 |
| Ideal dyno, equal headers | 17.2…25.1 | 17.2…25.1 | −55.6…−26.4 | −55.6…−26.4 |

For stock high tier, seed 7, the 270° third-gear crank ranges from 777 to 1633 rpm. Mean time from cylinder 1 EVO to cylinder 2 EVO is 31.86 ms and the return is 64.14 ms. On the fixed-speed dyno those intervals are 36.00 and 60.00 ms. At the third-gear event times, equal impulses alone have −0.7 dB of k4 depth. The actual port-flow k4 depth goes from −3.7 dB in time to +13.2 dB in angle, but the exhaust outlet and listener recover only +2.3 and +1.1 dB in angle. Pipes propagate in physical time, so applying an angle projection after wave propagation cannot restore a port-flow cancellation.

At 360° in repeatable third gear, high tier seed 7, mean intervals are 47.99 and 48.01 ms. Equal impulses achieve −49.4 dB odd/even, while mass flow, outlet radiation and listener give −21.7, −18.0 and −18.0 dB in time. With the dyno held at 48.00/48.00 ms, the listener still gives −19.8 dB on high. Matching the two estimated headers by copying the left branch into the right raises high-tier rejection to −55.6…−52.6 dB while verylow reaches −26.4 dB. The physical-cylinder pair also improves at the mass-flow tap from −24.4 to −57.3 dB, showing that the header asymmetry affects both the generated flow and its propagation. This experiment retains the actual shared intake and independently solved cylinder states.

Stock neutral in time can lose the 360° contrast even on renders with no reported misfire. Stock neutral angle measurements satisfy both existing numerical criteria across the tested seeds and tiers. This supports a neutral, angle-domain crank-layout regression check. Stock neutral time measurements still describe the speed wander a listener hears. High and low use the same two physical cylinders and give identical results. Verylow has one physical cylinder with a phase-cloned partner.

## Clone correction

Previously, a zero value for the master cylinder’s kernel variation in `_cloneSpark` was treated as missing. With cycle-to-cycle variation (CCV) deliberately off, a fallback of 0.06 still produced random gain in the cheaper clones. The engine now honors zero and switches off scatter as soon as the control changes. [The regression test](../../tools/clone-combustion-test.mjs) covers both BMW and FZ6 during a zero → enabled → zero transition. It reproduced the fault before the fix.

The table reports 126 renders after the correction in `92a274d`. The gain deviation from the static trim was zero in every CCV-off test. With factory trims left enabled, the neutral comparison passed the 270° and 360° criteria in both time and crank angle across all seeds and tiers. With both CCV and trims off, one verylow seed still lost the 360° contrast in time. All measured order values in both stock conditions matched the earlier renders. The four existing third-gear failures remain visible.

## Other variants tested in isolation

A second clone variant records the physical cylinder's density-corrected flow `sum(md * kr)` in a separate phase table. It feeds that effective flow through the cloned port's pipe density and keeps raw mass flow in the original table. With equal headers on the dyno, verylow 360° odd/even improves from −26.4 to −38.1…−37.8 dB. The same change reduces the verylow 270° notch depth from 24.9…25.1 to 17.9…18.2 dB with matched headers and from 3.1…3.2 to 1.8…1.9 dB in repeatable third gear. This trial identifies a source-domain modeling difference between physical and cloned ports. A change to the production clone acoustics would need wider calibration and quality-tier regression work.

A separate temporary variant computes spring and damper coefficients from the reduced inertia `Jc * Jroad / (Jc + Jroad)`. This makes their nominal frequency and damping ratio apply to the relative coordinate of two free inertias. At the stock third-gear inertias this lowers both coefficients about 8%. The high tier repeatable third-gear notch becomes −1.9…−1.8 dB and 360° stays at −18.0 dB. The result gives no basis to change the stock driveline calibration to meet these thresholds. The experiment has no exact-model recordings or independently measured crank ripple, header mismatch or torsional damping.

Temporary source trees, patches and JSONL output are local to `build/iteration-03/twin-control`. To compare with the earlier clone behavior, export `model.js`, `multicyl.js` and `twostroke.js` from `b2f682d:src/audio/physical` to an isolated local directory. Run the diagnostic with `TWIN_ENGINE` pointing to that copy of `multicyl.js` and `TWIN_MODES=repeatable,neutral TWIN_TIERS=verylow`.
