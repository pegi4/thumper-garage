# DR650SE validation follow-up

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
