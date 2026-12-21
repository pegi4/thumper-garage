# Tomos Automatic A35 load validation

This test runs the production bike with three payloads on flat ground and on slopes.
It uses deterministic seed 1234 and runs locally on the CPU. Run it from the repository root.

```sh
node tools/a35-load-test.mjs
```

It runs `BikePhysics` + `EngineSim` on `TestGround` with the production geometry from
`src/bikes/tomos_a35.js`. Most checks use the `sport` assist (physical grip table,
no linked brakes or arcade grip compression). Braking scenarios use
both brakes, so the design's hold-front-brake reverse action is not entered.

## Local data used as the reference

| Item | Local source and applicability |
|---|---|
| Model mass | `src/data/tomos-a35.js`: 53 kg wet mass (marked estimated). |
| Rider loads | `src/sim/params.js` uses 75 kg by default and supports `specs.riderKg`. The US Bullet manual supplies an 80 kg comparison load. The Dutch A3 workshop manual supplies a 150 kg gross comparison load, which gives a 97 kg rider with the model's estimated 53 kg wet mass. [Local service data](service-data.json) |
| Top speed | `src/data/tomos-a35.js` calls this the 50 km/h version and lists `top_speed_kmh: 50`, while its header says the stock model reaches about 45-46 km/h. The existing powertrain test expects 44-48 km/h. The US-BULLET-OM 30 MPH (48.3 km/h) row is US A3 Bullet, not A35. |
| 2nd gear engagement | `service-data.json` KOK-A3M-1984 p.1: about 18-20 km/h (UK), about 18 km/h (export), A3 family. `src/sim/auto-drive.js` sets the model thresholds at 19 km/h up and 16 km/h down; that 16 km/h downshift point is a model hysteresis value, not an OEM figure. |
| Brakes / stopping | Local A35 data list 90 mm drums. `src/sim/params.js` estimates brake torques. The US owner's manual shows A3 stopping distances at light and medium load. [US Bullet manual, PDF p. 8](pages/us_bullet_om_p08_characteristics_dimensions.png) |
| Engine / clutch | `src/data/tomos-a35.js`: torque curve is marked estimated. `src/sim/auto-drive.js`: centrifugal shoe capacities are estimates, and both clutches can share drive during the change. |

The speed and shift thresholds exercise the existing model calibration. The
10% climb gives a baseline under moderate load. The 15% and 20% runs report
performance and check contact force against available grip, the direction of
wheel rotation and tyre force during low-slip powered rollback, and the absence
of rider-input reverse activation.

## Measured outcomes

### Sustained flat (full throttle, 50 s)

| Rider | Top speed (last 5 s mean) | Last-5 s range | 1→2 speed | Final gear / rpm | Max \|kappa\| |
|---|---:|---:|---:|---|---:|
| 75 kg | 46.45 km/h | 0.014 km/h | 18.93 km/h | 2 / 6544 | 0.012 |
| 80 kg | 46.34 km/h | 0.018 km/h | 18.93 km/h | 2 / 6529 | 0.012 |
| 97 kg | 45.96 km/h | 0.041 km/h | 18.92 km/h | 2 / 6474 | 0.010 |

All three loads reached steady speed in 2nd, with one 0→1 and one 1→2 change,
no limiter cut, no stall, no crash and no non-finite value. The measured 45.96-
46.45 km/h agrees with the local "about 45-46 km/h" comment and sits inside the
existing 44-48 km/h test band; it does not reach the listed 50 km/h figure.

### Sustained uphill (full throttle, asphalt, 30 s)

The original setup commands full throttle as soon as the kick-start begins,
with both brakes released. Signed displacement is measured from the initial
centre-of-mass position in world X.

| Rider | Grade | Final speed | Last-3 s mean | Displacement x | Gear / rpm | Max \|kappa\| | Max rear Fx |
|---|---:|---:|---:|---:|---|---:|---:|
| 75 kg | 10% | 18.37 km/h | 18.37 | +122.7 m | 1 / 4186 | 0.013 | 223.3 N |
| 75 kg | 15% | 6.78 km/h | 6.44 | +26.1 m | 1 / 4170 | 0.013 | 228.4 N |
| 75 kg | 20% | -10.56 km/h | -10.22 | -55.4 m | 1 / 4170 | 0.013 | 229.5 N |
| 80 kg | 10% | 18.21 km/h | 18.21 | +118.7 m | 1 / 4152 | 0.012 | 225.2 N |
| 80 kg | 15% | 1.17 km/h | 1.10 | +3.8 m | 1 / 4170 | 0.013 | 229.7 N |
| 80 kg | 20% | -15.17 km/h | -14.65 | -74.9 m | 1 / 4170 | 0.013 | 230.8 N |
| 97 kg | 10% | 17.64 km/h | 17.64 | +100.8 m | 1 / 4034 | 0.011 | 231.2 N |
| 97 kg | 15% | -0.09 km/h | -0.09 | -1.8 m | 1 / 4170 | 0.011 | 233.7 N |
| 97 kg | 20% | -28.18 km/h | -27.28 | -135.6 m | 1 / 4170 | 0.012 | 234.9 N |

At 10% all three loads sustain a climb in first. At 15% the 75 kg case is still
accelerating at 30 s, the 80 kg case creeps uphill, and the 97 kg case settles
near rest. Every 20% case rolls backwards.

### 20% comparison with the engine already running (80 kg)

After five seconds of standalone engine warm-up at the physics timestep, the
test places the bike on the grade using the production rolling respawn method.
Each run then applies full throttle for 30 s. The rolling entries start in the
gear chosen by that method with crank RPM matched to the road speed if above
idle.

| Entry speed | First speed below -0.1 km/h | Furthest uphill | End position | Final speed |
|---|---:|---:|---:|---:|
| 0 km/h | 0.08 s | 0.0 m | -61.4 m | -13.88 km/h |
| 14 km/h | 9.05 s | +17.2 m | -13.9 m | -10.27 km/h |
| 30 km/h | 14.25 s | +47.6 m | +29.6 m | -7.94 km/h |

The 30 km/h entry reaches 47.6 m uphill before rolling back through the latter
part of the interval. Its positive end position shows why displacement alone
cannot establish a sustained climb.
The stationary run with `sim` assist, which removes the sport suspension-force
envelope, also rolls back. It finishes at -14.40 km/h with 230.9 N peak rear
tyre force and 0.013 peak rear slip.

### Traction surfaces (80 kg, full throttle, 25 s)

| Surface | Flat final speed | 10% grade final speed | Max \|kappa\| | Surface kp |
|---|---:|---:|---:|---:|
| Asphalt | 45.29 km/h (2nd) | 18.21 km/h (1st) | 0.012 | 0.10 |
| Gravel | 40.30 km/h (2nd) | 16.94 km/h (1st) | 0.031 | 0.20 |
| Grass | 35.55 km/h (2nd) | 5.32 km/h (1st) | 0.024 | 0.15 |
| Mud | 18.08 km/h (1st) | -0.12 km/h (1st) | 0.045 | 0.25 |

These cases vary rolling resistance as well as grip. All cases stayed below
their surface's peak slip. The test checks the force limit to allow wheelspin in
future cases with larger drive torque.

### Closed-throttle coasting (25 s full throttle, then 25 s closed throttle)

| Rider | Speed at throttle-off | 2→1 downshift | Final speed | Final gear / rpm / engagement |
|---|---:|---|---:|---|
| 75 kg | 45.54 km/h | 16.00 km/h at 40.25 s | 9.29 km/h | 1 / 1895 / 0.000 |
| 80 kg | 45.29 km/h | 16.00 km/h at 40.52 s | 9.49 km/h | 1 / 1894 / 0.000 |
| 97 kg | 44.31 km/h | 16.00 km/h at 41.32 s | 10.08 km/h | 1 / 1893 / 0.000 |

Each run had the single sequence 0→1, 1→2, 2→1, then stayed in 1st with the
clutch disengaged at idle. No stall, no 1→2 chatter and no artificial cut.
In a separate 14 km/h first-gear coast, the rear wheel overran the idling crank
below the second clutch's threshold. The one-way roller freewheeled for the
sampled half second with zero clutch load and engagement.

### Braking from drive through 2→1, then reacceleration (both brakes, 10 s stop, then full throttle)

| Rider | 2→1 on brake | Stop time / distance | Speed before release | Reaccel 1→2 | Final after 8 s |
|---|---:|---:|---:|---:|---|
| 75 kg | 16.84 km/h | 2.40 s / 15.1 m | 0.000 km/h | 18.89 km/h | 30.57 km/h, 2nd |
| 80 kg | 16.91 km/h | 2.45 s / 15.2 m | 0.000 km/h | 18.89 km/h | 29.84 km/h, 2nd |
| 97 kg | 16.58 km/h | 2.58 s / 15.7 m | 0.000 km/h | 18.93 km/h | 27.56 km/h, 2nd |

The bike remained stopped under both brakes, never entered the reverse state,
and reaccelerated through a single 1→2 change at about 18.9 km/h. No stall,
limiter cut or chatter. These stopping distances are model measurements only;
there is no OEM A35 stopping-distance figure in the local data to compare.

### Hysteresis around 16/19 km/h (controlled speed hold near 17.2 km/h)

| Rider | 2→1 at | Hold in 1st | 1→2 on reaccel | Hold in 2nd |
|---|---:|---:|---:|---:|
| 75 kg | 16.03 km/h | 17.19-17.26 km/h, gear 1 | 18.92 km/h | 17.19 km/h, gear 2 |
| 80 kg | 15.99 km/h | 17.18-17.28 km/h, gear 1 | 18.91 km/h | 17.18 km/h, gear 2 |
| 97 kg | 16.01 km/h | 17.17-17.29 km/h, gear 1 | 18.93 km/h | 17.17 km/h, gear 2 |

All three had exactly 0→1, 1→2, 2→1, 1→2. In 1st the model stayed in 1st above
16 km/h until the 19 km/h upshift, then in 2nd stayed in 2nd while held below
19 km/h until it later crossed 16 km/h. No chatter or shift cut.

### Fixed timestep invariance, 30/60/120 Hz game frames

A 60 s flat timeline (25 s full throttle, 20 s coast, 8 s full throttle, 7 s both
brakes) and a 10% grade version (same schedule) were run at 30, 60 and 120 Hz.
At matching internal times all checkpoints (25, 45, 53, 60 s: speed, gear, rpm,
distance, x) matched the 60 Hz run within 1e-6 (the measured states were
identical). The gear sequences matched; frame-observed shift times differed by
at most one 30 Hz frame and shift speeds by at most 0.31 km/h across the
compared 30/120 Hz runs. Flat checkpoint speeds were 45.542 km/h at 25 s,
12.580 at 45 s, 35.434 at 53 s and 0 at 60 s; 10% grade was 18.373 km/h at 25 s.

### Shift cut, stalls, chatter and finite outputs

Across every scenario and load: 0 non-finite values, 0 engine stall events,
0 limiter cuts and 0 crashes. The two-speed automatic emitted no `shift` or
`neutral` events and never set the conventional gearbox cut timer (`_shiftT`
stayed 0). At every full-throttle 1→2 change the script checks throttle > 0.999
and positive last-step engine torque (> 0.2 Nm), so there is no artificial
shift cut. Gear sequences were exactly those listed above.

## Applicability of the 20% figure

The US A3 Bullet owner's manual lists maximum climbing ability of 20% with an
80 kg load. The characteristics table gives no entry speed, starting procedure,
surface, or climb length. The standing-start footnote belongs to the braking
chart on the same scan. The production model uses the A35 reed-valve engine
and Colibri/A35 gear reductions. An A35-specific source with a grade and test
procedure would be needed to set a hill-start acceptance target. [US Bullet manual, PDF p. 8](pages/us_bullet_om_p08_characteristics_dimensions.png) · [Local A35 specifications and source notes](VERIFICATION.md)

The 80 kg comparison gives a combined simulated mass of 133 kg. Gravity pulls
the bike downslope with `133 × 9.81 × sin(atan(0.20)) = 255.9 N`. The A35's
first gear gives `25.4117 × 22/26 = 21.502` overall and second gives 13.639.
At the 3.5 Nm crank peak, 0.88 model transmission efficiency and 0.259 m
rear radius give `3.5 × 21.502 × 0.88 / 0.259 = 255.7 N` of ideal steady
first-gear drive before rolling resistance. The nominal asphalt rolling term
for the two wheels totals about 22 N at this mass and grade in forward travel.
The estimated first clutch capacity is about 1.96 Nm at the 3,500 rpm torque
peak, below the available crank torque, so a launch also loses drive through
clutch slip.

The original unbraked kick-start run peaked at 230.8 N of rear uphill tyre
force. At 30 s the rear wheel turned backwards at 16.38 rad/s while its tyre
still pushed uphill with 230.7 N and the front supplied another 5.7 N uphill
as it rolled backwards. Rear slip peaked at 0.013 against asphalt's 0.10 peak
and the rear contact had about 962 N of available longitudinal grip. The
clutch settled at about 4,170 rpm and 3.15 Nm. That corresponds to about
230 N at the rear radius before wheel resistance and inertia. The first-gear
clutch kept applying uphill torque during rollback, consistent with the direction
of relative rotation and the separate forward-overrun result. The brief
285.6 N rear force peak on the 30 km/h entry is a transient as the driveline
and wheel speeds change.

The original assertion fails because the estimated A35 drivetrain cannot
sustain this grade with this load. The local manual supports keeping the
20% run visible as a comparison. The revised load checks, original A35
powertrain checks and production geometry checks all pass.
