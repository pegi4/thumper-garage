# BMW F 900 XR K84, 0K21 EU, MY2020

## Inputs

See [verification](VERIFICATION.md), [modelling sheet](MODELING-SHEET.md) and
[the digitised BMW curve](references/power-torque-presskit2019-digitised.json).
The engine uses the full-power 92 Nm at 6500 rpm curve, yielding 77.2 kW at
8500 rpm from the sampled 86.7 Nm. The 1250 rpm idle endpoint is extrapolated.
One 720° cycle contains sparks at 0° and 270°, giving alternating 270° and
450° intervals. Cylinder numbering assumes the left cylinder fires first.
The mean crank torque already includes both cylinders. Individual sparks
drive the cut logic and events.

The primary ratio is 1.821. Gear ratios are 2.833, 2.067, 1.600, 1.308,
1.103 and 0.968, with 17/44 sprockets. The 180/55 ZR17 nominal rear radius
of 314.9 mm gives 234.18 km/h at 9000 rpm in sixth without slip. The 227 km/h
estimate in the data sheet includes a separate 0.97 rolling factor. Ride
and the workshop use the model radius directly. Neither speed is a cap.
BMW specifies over 200 km/h.

The 219 kg wet bike has 51.1% front load. The rider seat is 514 mm forward
of the rear axle and 825 mm above ground. The footpeg is at 584 and 263 mm.
Seat and peg horizontal positions and steering lock (33°) follow layout.js
estimates. Fork and rear travel are 170 and 172 mm respectively. The standard
twin 320 mm front rotors and single 265 mm rear rotor use the simulation's
aggregate wheel torque estimates and independent ABS channels. The simulation
approximates ABS by limiting torque to available tyre grip. It does not model
pump cycles, BMW ASC maps or individual pad forces.

## Simulation assumptions

- Crank inertia is 0.025 kg m². Both redline and limiter are 9000 rpm.
  Estimated BMS-M logic starts skipping sparks at 8650 rpm, cuts at a
  measured 8730 rpm and uses 35 rpm hysteresis. Pickup lag and the uneven
  ignition intervals allow free-rev peaks around 9100 rpm.
- Gearbox and chain efficiency is 92%. Wheel inertias are estimated at
  0.55 and 0.85 kg m² front and rear. The bare bike centre of mass is
  estimated at 600 mm high and the rider centre 140 mm forward and
  240 mm above the seat.
- Estimated upright drag area is 0.58 m² for the tall screen and rider.
  Full tuck reduces it by 13%. The workshop assumes this tuck with either
  80 or 160 kg aboard (299 or 379 kg total). The passenger changes mass
  only. An empty bike uses 0.42 m². Air density is 1.2 kg/m³ and asphalt
  rolling resistance coefficient is 0.017.
- Ride Auto and the full-speed pilot use speed-derived rpm with the
  clutch locked. They shift at 7000 in first and 8100 thereafter to allow
  for tyre slip. The demo uses 4500 up and 2300 down below a 20 m/s
  target. These are game rider choices. Assisted manual still allows the
  rider to hold the limiter before intervening.

## Regression checks

Run `node tools/f900xr-powertrain-test.mjs`. The 30/60/120 Hz runs exercise
the starter, idle, clutch bite, six gears, neutral limiter, downshift
protection, both ABS channels and the demo pilot. Level-road Auto reaches
about 216 km/h with 0–100 km/h around 3.65 s. The workshop reaches about
218 km/h with a rider and 217 km/h two-up. These are simulation results.
