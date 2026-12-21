# 2005 5VX6 Fazer S1 powertrain

See [the modeling sheet](MODELING-SHEET.md) and [verification](VERIFICATION.md) for the factory data and tooth counts. The results here are simulated on flat asphalt with an 80 kg rider unless otherwise specified. Run `node tools/fz6-powertrain-test.mjs` to reproduce them without a browser.

## Engine and transmission

The net full-throttle crank curve from `src/data/fz6.js` covers the entire 599.8 cc engine. The published peaks are 63.1 N·m at 10,000 rpm and 72 kW at 12,000 rpm. The intermediate torque points, crank inertia (0.012 kg·m²) and loss model are estimates. Friction uses the single's pressure model with its speed term scaled by the stroke ratio 44.5/82 to account for mean piston speed. The four-stroke friction conversion uses total swept volume per 4π radians.

The crank pickup measures a full revolution. At 12,000 rpm that means 200 rotations and 400 firing opportunities each second. Firing TDCs at 0°, 180°, 360° and 540° correspond to cylinders 1, 2, 4 and 3. The spark index assumes even spacing. A cut suppresses indicated torque until the next opportunity. The limiter flag describes the last spark decision, the fired flag records any combustion during an engine step, and cumulative counts retain all events. The 480 Hz simulation resolves the nominal 475 Hz maximum firing rate.

The red zone starts at 14,000 rpm. The limiter setting of 14,250 rpm, 150 rpm soft band, 14,150 rpm comparator and 35 rpm hysteresis are estimates. After settling at full throttle in neutral the test counted 428 fires and 986 cuts over three seconds at each of 30, 60 and 120 Hz. The workshop sampled peaks of 14,316–14,322 rpm.

The primary is 86/44, with 37/13, 37/19, 28/18, 32/24, 25/21 and 26/24 gears and a 46/16 final drive. The automatic rider and pilot shift up with the clutch locked at a road speed corresponding to 12,000 rpm. The nominal 629.8 mm rear tyre gives about 234 km/h in sixth at this engine speed before slip. The 273 km/h redline speed is a gearing calculation.

## Road load and braking

The model uses 207 kg wet, a 51% static front share for the motorcycle and 35° steering lock each way. Estimated quantities include the 0.56 m bike centre of mass height, 0.55 and 0.85 kg·m² wheel inertias, 92% transmission efficiency, 0.017 rolling resistance coefficient and upright drag area of 0.425 m². A full tuck reduces that area by 13% on the road. The loaded dyno assumes the tucked position throughout. The two 298 mm front discs share a single wheel braking moment sized for roughly 1.12 g of theoretical demand at full lever. Available grip depends on load transfer and surface. Neither wheel has factory ABS. Easy and Normal retain their game assists.

The rider’s seat datum is 444 mm forward of the rear axle, at 795 mm above the ground. The Fazer solves the rising quadratic branch of the tyre curve implicitly so that the wheel and chassis use the same force. At about 233.7 km/h the estimated drag is 934 N and rolling resistance is 48 N. Sixth gear supplies about 982 N at the tyre, with roughly 3% rear slip. The roller has no tyre slip and settles at 236.5 km/h. Neither speed is a measured road result or a speed clamp.

## Node test results at 60 Hz

The trail demo aims for speeds up to 56 km/h. Shifting only at peak power kept it in first for an entire lap. The trail rider now shifts up at 5,300 rpm and down at 3,000 rpm using the road speed and the locked gear ratio. The full-load test still shifts at 12,000 rpm. The production Valley Loop test reached third in 205.7 seconds with zero respawns.

| Scenario | 0–100 km/h | Speed after pull | Braking to 1 km/h |
| --- | ---: | ---: | ---: |
| Sim, manual clutch and shifts | 5.22 s | 233.7 km/h | 8.98 s |
| Easy, automatic shifts | 4.13 s | 233.7 km/h | 8.08 s |
| Normal, pilot | 4.13 s | 233.7 km/h | 8.42 s |
| Easy, pilot, uphill 10% | 4.78 s | 209.8 km/h in fifth | 6.68 s |
| Loaded roller | 4.27 s | 236.5 km/h | 8.78 s |
| Roller with extra 80 kg | 5.25 s | 235.1 km/h | 9.05 s |

Road pulls last 50 seconds. Road braking uses 52% lever and 12% pedal. Roller pulls last 55 seconds and include a separate two-second coast before full drum braking. The test also checks frame-rate consistency, wheel lock on mud, shift order, over-rev rejection, idle return and shutdown. Timing depends on launch inputs and shift schedules.
