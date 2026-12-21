# Vitpilen 401 Gen 1 road and workshop checks

Run `node tools/vit-powertrain-test.mjs` for the CPU simulation using the bike data and layout directly. The figures below are regression baselines for a straight run, with no wind and an 80 kg rider unless specified. They are simulated results.

## Inputs and estimates

[Verification](VERIFICATION.md) and the [modelling sheet](MODELING-SHEET.md) cover the gearing, dimensions and source differences. The 2020–23 model uses 151 kg without fuel, about 158.1 kg wet. Both simulations take 80/30 primary reduction, all six gear pairs and 45/15 final reduction from the shared data. Sixth gives 6.72 overall and about 163 km/h at 9,500 rpm with a nominal 306 mm rear radius.

The shared torque table uses the digitised 2018 pull scaled to 37 Nm. Estimated gearbox and chain efficiency is 92%. The light crank uses ordinary clutch capacity during shifts. The pilot estimates revs from ground speed, shifting up at 9,000 and down at 4,000 rpm. The ride controls retain their own automatic and assisted strategies.

Estimated drag area is 0.49 m² with rider and 0.37 m² for the bare bike. Asphalt rolling resistance is 0.017. Wheel inertias of 0.48 and 0.69 kg m² and tyre crown radii of 55 and 70 mm are estimates shared with the SM. The unladen front load fraction is estimated at 51%, with rider mass centred 140 mm forward of the seat reference. The dyno models equivalent rotating mass and road load. Its launch differs from the road run because it omits tyre slip and shifts at 9,400 crank rpm.

The ECU cut strategy is estimated. A 310 rpm margin lets free revs peak near the estimated 10,200 rpm limit. Factory ABS approximates available brake torque separately at each contact patch. It does not simulate pump pulses or cancel engine braking. Sim has no powered traction control. Easy and Normal retain the game assists.

## Results at 30, 60 and 120 Hz

| Check | Result |
| --- | --- |
| Electric start from rest | 0.48–0.50 s to fire, settles near 1,680 rpm |
| Neutral full throttle | 10,209–10,239 rpm peak |
| Dyno 0–100 km/h | 6.05–6.14 s, 7.72 s with another 80 kg at 60 Hz |
| Dyno full speed | 161.1 km/h |
| Road 0–100 km/h, pilot shifts | 7.38–7.40 s Easy and Normal, 7.64–7.67 s Sim with manual clutch |
| Road full speed | 161.3 km/h across all assists |
| Road full braking from top speed to below 1 km/h, staying in sixth | 5.47–5.74 s, zero sampled locks above 2 m/s |
| Road 10% uphill at 60 Hz | 100 km/h in 10 s, 133.7 km/h after 50 s |

The starter check begins with the crank stopped. EngineSim has no coolant or oil temperature model. Automatic, assisted and pilot shifts all reach sixth then return to first. Sim brake tests on mud isolate each channel in neutral from 60 km/h. Each channel prevents lock through 1.5 s of full application. Disabling only that channel in the test fixture produces over one second of lock.
