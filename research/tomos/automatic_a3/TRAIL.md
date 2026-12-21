# A35 demo ride on the Valley Loop

In the 600-second mobile Chrome run at 4× CPU throttling, the A35 accumulated
1,771 m of trip before 13 consecutive 30-second samples rounded to 0 m.
Peak speed in those samples fell from 0.0043 to 0.0009 m/s. The engine
continued running. [Soak result](../../../build/iteration-03/soak-a35-600/soak.json)

The Node reproduction enters Free Ride with the production low-quality World,
seed 7, physical collision props, default Easy assist and the production A35
geometry. At fixed 16.65 ms frames, the original pilot slowed on the Rocky
Climb and drifted toward the bank around trail metre 1,761. At the end of the
240-second run it was moving at approximately 0.007 m/s.

TrackPilot planned a 1.6-second coast to back down the slope. It kept counting
the requested drive throttle toward its 1.2-second stuck timer even while
applying zero throttle. The timer kept restarting the coast. The same branch
left the park steering-avoidance flag active on the trail, which held the
pilot to 6 m/s afterward.

The pilot now counts stuck time during the drive phase. After the coast
expires, it reapplies throttle and can make another powered attempt. The
6 m/s avoidance cap applies within the park. The test uses the same course and
vehicle physics throughout, with no respawn on the A35 runs.

Run the CPU regression from the repository root.

```sh
node tools/a35-trail-test.mjs
node tools/game-test.mjs --ride
```

| Bike | Complete loops | Time | Highest gear | Minimum distance in a full 30 s sample | Longest near-stop | Respawns |
|---|---:|---:|---:|---:|---:|---:|
| Tomos Automatic A35 | 2 | 572.0 s | 2 | 56.1 m | 1.5 s | 0 |
| Tomos APN 6 | 1 | 239.3 s | 4 | 223.9 m | 1.3 s | 0 |
| Honda XR650R | 1 | 206.2 s | 3 | 249.3 m | 1.2 s | 0 |

A near-stop is a continuous interval below 0.25 m/s. A separate stationary
pilot check confirms a fresh throttle attempt after 1.6 seconds of coasting.
The A35 also launches from an already-running neutral start, reaching
13.5 km/h after four seconds.

The Node integration covers the game, rider controls, world collisions, and
vehicle physics. The Chrome soak measures progress under frame pacing and CPU
throttling alongside audio and rendering.

Run `node tools/a35-trail-test.mjs --fleet` for the full check. It uses each
registered production model and the real control loop, with canvas drawing
stubbed only while constructing decals. All eight bikes completed their loops
without respawning. The additional bikes took 206.0–207.6 seconds for one
loop at the same fixed cadence.

## Ten-minute browser retest

The corrected ride crossed the start line twice in Chrome at 4× CPU slowdown.
The low-quality world ran on a desktop GPU with an 844 × 390 touch viewport.
The bike covered 5,236 m. All 20 windows showed movement, with a minimum
of 75 m in 30 seconds. The longest interval without 0.5 m of motion was
2.88 seconds, below the 12-second failure threshold. No engine stalls,
respawns, 10 ms digital audio gaps or frames above 50 ms were detected.
The mean of the 30-second frame rates was 59.98 FPS. All five returns to
the garage restored 153 geometries and 10 textures.

```sh
CHROME_SLOTS=1 BIKE=tomos_a35 CPU=4 SECONDS_RIDING=600 node tools/mobile-soak.mjs build/a35-retest
```
