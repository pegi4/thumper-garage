# Aprilia SX 125 4T Euro 5 playable powertrain

The 2021 KT uses the six gearbox reductions 33/11, 30/15, 27/18, 24/20, 27/25 and 22/23. The 69/29 primary reduction and 13/62 sprockets give 10.854 overall in sixth. With the nominal 0.3069 m rear radius, sixth gives 106.59 km/h at 10,000 rpm and 110 km/h at 10,320 rpm. The mass is 134 kg in running order and 214 kg with the default 80 kg rider. See the [modelling sheet](MODELING-SHEET.md) and [source verification](VERIFICATION.md) for the numerical evidence, including the 110 km/h RDW declaration, the shared E4/E5 gearbox fiche and the secondary references for the primary ratio.

EngineSim uses the Euro 5 catalogue curve, interpolated from the 11.2 Nm at 8,000 rpm and 11 kW at 10,000 rpm ratings. The curve between and beyond those points, 0.0055 kg·m² crank inertia, 10,500 rpm redline and 11,000 rpm limiter are estimates. The 1,900 rpm warm idle comes from the earlier engine family service manual. The EFI limiter uses an estimated soft spark cut and the standard EngineSim idle governor and pumping losses. The workshop dyno advances the crank at the same 480 Hz cadence as the ride. The dyno and road use 92% transmission efficiency and normal clutch capacity through all shifts. The physical audio engine has its own combustion and exhaust models.

The road and dyno share the nominal wheels, mass and rider drag area of 0.51 m². The dyno uses asphalt rolling resistance 0.017 and a solo drag area of 0.36 m². The road retains the existing speed-dependent rider tuck, which helps explain its slightly higher top speed. Recorded speed is the equilibrium of wheel power and road load. The chassis uses 240/210 mm suspension travel, estimated wheel inertias of 0.42/0.57 kg·m², and an estimated 0.56 m unladen centre of mass height. These values, the brake torque and steering-response settings are simulator estimates.

Sim uses the SX front ABS flag and limits front brake torque against available tyre grip. This approximates the Bosch front-only feature through the wheel-force model. The real controller's pressure modulation is outside the model. The ordinary arcade braking assist uses its existing linked-braking and pitch behaviour.

## Node checks

Run the following checks with reference geometry or the assembled SX respectively. Both use the normal EngineSim, RollingRoad and BikePhysics entry points. The road checks cover touch gear events, the assisted manual and automatic gearbox methods, and both demo pilot classes with the seed 7 Thumper Valley course.

    node tools/sx125-powertrain-test.mjs
    node tools/sx125-powertrain-test.mjs --model

| Run | Frame rates | 0–50 km/h | 0–100 km/h | Settled top speed | Speed after 2 s closed throttle in 6th |
|---|---|---|---|---|---|
| Workshop dyno | 30/60/120 Hz | 4.55–4.57 s | 19.13–19.17 s | 110.25 km/h | 93.75 km/h |
| Easy road | 30/60/120 Hz | 5.98–6.06 s | 22.33 s | 111.61 km/h | 99.75 km/h |
| Normal road | 60 Hz | 5.98 s | 22.33 s | 111.61 km/h | 96.55 km/h |
| Sim road | 60 Hz | 5.37 s | 21.72 s | 111.61 km/h | 96.55 km/h |

The dyno electric starter catches in 0.48–0.50 s, idle settles to 1,900 rpm, and the neutral limiter peaks at 11,019–11,040 rpm. In sixth at top speed the engine is below the limiter. The dyno and Easy refuse a 6→5 downshift at top speed, then accept it after coasting. Dyno braking from about 92 km/h to 1 km/h takes 4.13–4.15 s. Easy takes 3.53 s from about 98 km/h. The Sim rider uses a manual clutch and meters front brake force.

From a nominal 60 km/h in Sim, holding the front brake on grass for 90 frames gives zero front-lock frames with the SX flag, compared with 88 without it. The respective terminal speeds are 40.13 and 38.71 km/h. The test verifies wheel rotation under braking. Holding the rear pedal on mud locks the rear for 82 of 90 frames with either front ABS setting.

Both mobile gearbox modes traverse all six gears and return to first under braking at 30, 60 and 120 Hz. The demo pilots use road-speed-equivalent engine rpm, upshifting above 8,300 and downshifting below 4,500. Road-speed input prevents wheelspin on loose surfaces from causing premature upshifts. The shared pilot shifter reaches all six gears on asphalt. On the first 90 s at Thumper Valley, the screenshot pilot travels 1.13 km and reaches 58.73 km/h. TrackPilot travels 1.06 km and reaches 56.88 km/h. Both use gears 1–4 at those speeds and record zero crashes. These checks cover Node physics and input handling. Actual handset controls, browser presentation, acoustics and real-world braking are separate validation.
