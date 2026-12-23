# DR650SE validation follow-up

## 23 December 2026 · iteration 06

Keep the factory reconstruction optional. The estimates below describe this model only. The original component packages in public/models are unchanged. Only the complete optional GLB was replaced (7,454,868 to 7,467,004 bytes, +12,136). Three.js counted 954 meshes, 191 instanced meshes and 726,474 triangles including hidden internals.

The raw assembly SHA-256 is `31220a51312e2c26cd75ece17b4e1b3ffe0641dde90a130daa4343773428198e`. The control trial supplied the front wheel and fork packages. The frame, electrical parts, cables, side covers and cover hardware were regenerated. A terminated tank rebuild led to a focused 445A build with the previous tank, seat and other body panels retained. A fresh full CAD run may fit the seat skirt differently to the revised cover. Chassis, cable and assembly evidence is specific to this raw input. Package reports and overlay masks from earlier work were reused, so the aggregate validator is not an independent recertification of every package.

### Geometry and remaining constraints

- The estimated passenger bracket folds out 40 mm below the two original mounting pads. The pegs, springs and pins move with the clevises. The relay is now on a left-offset carrier returning to the rear battery wall, and the fuse box sits farther right. The rear sweep no longer reports these contacts. The tool holder and cap, battery holder, CDI screw, turn and interlock relays, chain buffer and shock reservoir still interfere. In particular the starter interlock relay is a separate part from the relocated starter relay.
- Moving the master cylinder 10 mm inboard puts the estimated reservoir centre at 197 mm from the centreline and leaves 2.5 mm to the switch boot interface. The brake hose starts at the updated union. The knuckle guard and mirror still intersect the cylinder assembly.
- Both gaiters distribute fork travel over the bellows between rigid 20 mm cuffs. The caliper contact is gone. Top-out still reveals reflector and dust seal interference. At compression the spring and damper rod collide, and the tyre reaches front cover brackets and the header.
- The cable fitter (`pilot/dr650se_cables_route.py --fit-bends`) optimizes tangent arc trims on shared straight runs, with fixed terminals and clips, then compares CAD bends and clearances in motion. It reduced bend violations but made the worst resting penetration 0.26 mm deeper. The right switch harness still clips the lamp socket and throttle return. The main harness also hits the socket in motion. The first fixed trunk run is 11.704 mm long and turns 82.198 degrees at its stub. A 48 mm arc needs about 41.9 mm of tangent there before sharing any room with its neighbour. Free controls alone cannot meet this bend. The connector lead and tie positions are estimates that need a new fit.
- The can envelope and inclined right cover peg moved the closest exhaust point from the cover to the rear mount region near (−101, 896, 90) mm. Header geometry is unchanged. The two rising-leg front-edge residuals are 46.7 and 18.2 mm. The descending leg is visible in the model mask. The estimated 31 mm gap from the engine plate outer face at z 59 to the cooler keep-out at z 90 cannot fit a 38.1 mm pipe, even before clearance. This rules out a lateral shift into that gap only. The cooler is still a provisional envelope.
- The new tread ray reproduced [the fender conflict](FRONT-FENDER.md) at Y 905.150 with wall crossings 903.105 and 905.796 mm. A 5 mm air gap and the existing 2.691 mm vertical wall require Y 912.841. Even the trace maximum plus uncertainty gives only 911 mm. No wall, travel or tolerance changes were made.

### Full validator

Both the 21 December baseline and this run have 464 passes, 12 failures, one warning (`P1.params`) and zero skips. All failure IDs are unchanged. Values are mm except bend counts. For the front and steering rows the middle column is the earlier rigid-boot baseline. The unmerged gaiter trial also measured 4.686 mm.

| Failure ID | Before | After |
|---|---:|---:|
| FR3.cross_package_rest | 7.5 | 7.0 |
| KIN.steer_sweep | 7.34 | 4.686 |
| KIN.front_travel | 7.34 | 4.686 |
| KIN.rear_travel | 14.999 | 5.405 |
| X1.bike_exhaust_vs_bodywork | 8.4 | 14.2 |
| X1.bike_front_fender_vs_tyre_bottomed | 0.1 | 0.1 |
| exhaust.G7.header_overlay_mean | 11.3 | 11.3 |
| bodywork.X1.front_fender_bottom_out | 0.1 | 0.1 |
| cables.CAB.rest_no_intersection | 3.2 | 3.46 |
| cables.CAB.rest_cable_cable | 3.49 | 3.49 |
| cables.CAB.pose_no_intersection | 6.16 | 6.16 |
| cables.CAB.bend_radius | 67 | 47 |

Preservation differences and floating nodes were both zero. Trail was 111 mm. All 99 quick checks passed. The OEM app loaded 947 parts and both gaiters tracked the slider at 12 steering/travel combinations, including reset, with X-ray and exploded selection checked separately. Inspected side, iso, engine and fully compressed captures against the Suzuki CGI. The descending header remains exposed and tread appears through the front fender. On the same desktop GPU and loader, the compressed side view changed from 1,331 to 1,332 calls and 1,276,301 to 1,277,387 rendered triangles across passes. Both reported 33 textures. Texture bytes and phone performance were not measured.

## 21 December baseline

21 December 2026. Keep the reconstructed bike optional.

The rebuilt model passed 464 checks, failed 12 and produced one provenance warning. No checks were skipped. The new export loaded successfully in Three.js. The packaged bike in `public/models` remains unchanged while the clearance checks fail.

## What was rebuilt

The final smoothing weld previously discarded faces on the fuel tank, tank molding, tank tape, three rear fender pieces and seat. The exporter now preserves the source faces and transfers smoothing normals when a weld would remove faces. Comparing the smoothed bodywork in package and assembly coordinates found the same 94,424 triangles, including the original degenerate faces. Retaining those faces preserves topology for validation.

The fresh raw assembly, bake, Three.js check, front and rear suspension sweeps, steering sweep, resting intersections, preservation, floating components, clearance and ground checks are in the local `build/iteration-03/dr-exact/` directory. The assembly has zero preservation differences, zero floating nodes and 111 mm of trail. The interrupted rear sweep was repeated from the same raw input. The original component hashes still match `inputs.sha256`.

The full validator used the rebuilt raw and baked models. Its local copy of `tools/asset-pipeline/checks/dr650se.json` redirects only the assembly and chassis report paths. Individual package reports, cable measurements and overlays are inherited from their previous runs. A passing package result does not certify fresh measurements on this assembly.

## Remaining validator flags

| Check | Observation |
|---|---|
| At rest | Right switch housing versus master-cylinder boot, 7.5 mm excess |
| Steering and front travel | Left fork boot versus caliper housing, 7.34 mm excess at bottom-out including both 35° steering poses. Uncompressed steering clears at ±35° and ±43°. |
| Rear travel | Left passenger bracket versus swingarm, 14.999 mm excess at full compression. The rear tyre also intersects the starter relay. |
| Exhaust | 8.4 mm to bodywork against 15 mm required. Header overlay mean error 11.3 mm against 8 mm allowed. |
| Front fender, two checks | Sampled distance 0.1 mm against 5 mm required. [A ray through the highest tread vertex](FRONT-FENDER.md) confirms the wall intersects the tyre. The trace and mount constraints rule out a simple change in crown curvature. |
| Cables, four checks | 3.2 mm excess at rest, 3.49 mm cable-to-cable, 6.16 mm while posed and 67 bend-radius violations in the existing report |
| Parameter provenance | One warning from `P1.params` |

Use the memory-capped `tools/heavy.sh` wrapper for CAD checks. Save each chassis section with `--only` into one report for each distinct raw input. When geometry changes, start a fresh report and regenerate the dependent measurements before promotion. Preserve the existing tolerances.
