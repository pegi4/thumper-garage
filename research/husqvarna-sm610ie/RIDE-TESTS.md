# SM 610 i.e. road and workshop tests

Run `node tools/sm610-powertrain-test.mjs` with the assembled SM 610 model. The test also checks the road and workshop defaults when model geometry is absent. Both use the nominal 17-inch tyre radii of 0.2999 m front and 0.3059 m rear. The chassis checks cover the 1.485 m wheelbase, 0.910 m seat, 0.250/0.290 m travel, 70 mm trail and 39° steering lock.

Workshop manual A.7 gives primary 75/32, six gearbox ratios from tooth counts and final drive 45/15. The total reductions are 18.3894, 12.7441, 9.4922, 7.6705, 6.4453 and 5.4087. At 8,250 rpm the sixth-gear speed works out to 175.9 km/h. The measured simulator top speeds include road load.

| Local Node run with an 80 kg rider | 0–100 km/h | Settled top | After 2 s closed throttle in sixth | Brake to 1 km/h |
| --- | ---: | ---: | ---: | ---: |
| Workshop at 30, 60 and 120 Hz | 4.53–4.72 s | 171.45 km/h | 142.06 km/h | 6.18–6.20 s |
| Flat asphalt, Arcade at 60 Hz | 5.90 s | 170.40 km/h | 149.90 km/h | 5.15 s |
| Flat asphalt, Sport at 30, 60 and 120 Hz | 5.90 s | 170.40 km/h | 144.19 km/h | 4.91–4.93 s |
| Flat asphalt, Sim with manual clutch at 60 Hz | 7.48 s | 170.40 km/h | 144.19 km/h | 4.38 s |

Electric start caught in 0.48–0.50 s and settled within 25 rpm of the manual's 1,600 rpm idle. The workshop cut near the estimated 8,500 rpm limit and peaked at 8,557–8,617 rpm in neutral. It returned to idle after throttle release, stopped, and restarted. All five upshifts lowered crank speed once the clutch locked. The workshop accepted a downshift targeting 8,200 rpm and rejected a downshift above its over-rev threshold. Arcade and Sport kept both tyres down on launch, and the feathered Sim launch lifted the front for 0.47 s. The brake runs kept both tyres on the ground with no front wheel lock above walking pace. At 45 km/h, half steering for 0.50 s changed heading by 11.15° in Arcade and 9.98° in Sport, about 13–14% more than the neutral steering calibration on the same chassis.

The 151.75 kg bike mass adds a full 12.5 L tank at 0.74 kg/L to the manual's fuel-free kerb mass. Wheel inertias, tyre crowns, weight distribution, rider drag area (0.51 m²), and steering gains are simulator estimates. The 0.025 kg·m² crank inertia comes from the calibrated audio preset. The workshop runs the crank at 480 Hz, which keeps the cut and shutdown stable at a 30 Hz frame rate. These are simulation measurements on level asphalt and the workshop drum.
