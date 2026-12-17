# Suzuki DR650SE / DR650S: verification pass (verify-dr650se, 2026-12-16)

This pass independently checked the two earlier research outputs in this folder (the "docs" pass and the "bom" pass), corrected what was wrong, and filled modelling gaps. Scripts are in `_scripts/verify_update.py` (marks, corrections, new entries) and `_scripts/sideview_points.py` (photo-scaled side view). Both are idempotent and run with `python3 -I <script> <bike_dir>`.

Each checked JSON entry now has `"verified": true|false` and a `"verification"` note saying how it was checked.

## 1. JSON validity
`dimensions.json`, `service-data.json`, `parts.json` and `colours.json` all parse, before and after the pass. No schema changes were needed. Additive changes:
- Fields `verified` and `verification` on checked rows.
- `dimensions.json` `totals` now also counts `verifiedTrue` and `verifiedFalse`.
- `parts.json` has a new top-level `verification` block.

## 2. What was checked, and how

### 2a. Numeric values (`dimensions.json` and `service-data.json`)
| Group | Count | Method | Result |
|---|---|---|---|
| Vehicle dimensions, mass, geometry (caster, trail, steering angle, turning radius), engine basics, capacities | 26 | Read against SM text, PDF pages 14-15 (1-7/1-8), 266 (11-2) and 276 (12-2) | all correct |
| SERVICE DATA tables: valves, cam, cylinder, piston, rings, conrod, crank, oil pump, clutch, transmission, chain, carburettor, electrical, brakes, wheels, tyres, suspension | ~115 | SM text, PDF pages 229-236 (7-28..7-35); page images where the OCR is noisy | all correct. One OCR caveat: the E-03 main jet reads "#JLIO" on 7-32; #140 was accepted from the other columns and from the 10-6/11-7 supplement images |
| Chassis tightening torques | 30 | SM 7-26 (PDF p.227) | all correct |
| Engine mounting bolt lengths, spacers, torques | 11 | Page image `pages/sm9609-p43_3-6_engine-mounting-bolts.png` | all correct |
| Shock spring set lengths (253.5 / 247.5 / 238.5) and damping (8 clicks) | 4 | Page image `pages/sm9609-p159_5-46_shock-spring-setting.png` | correct |
| Brochure values (disc 290/240, 12.0 L, DR8EA plug, L/W/H, wheelbase, clearance, seat, curb mass) | 12 | `text/brochure-2026-us.txt` lines 68-145 | quoted correctly |
| 2020 owner's manual values (DID 525V11 chain, CR10E plug) | 2 | `text/owners-manual-dr650s-2020-manuals.txt` lines 5197 and 5215 | correct |
| Catalogue-printed sizes (`cat.*` in dimensions, `parts_catalogue_dimensions` in service-data) | 513 + 141 | Script: find the part-number line in the M1, K6 or K7 catalogue text and confirm the number appears there; 12 also read by hand | 504 and 139 matched directly. 9 bearing rows come from the ISO 6003/6204/6205 designations and are correct. 2 battery-cushion rows sit on continuation lines and are correct. **1 mislabel** (below) |
| Aftermarket values | 44 | Each cited URL fetched again on 2026-12-16, or the local copy read | TracTive shock, Teknik stock data (fork 43 mm OD), Stopp front disc, Bridgestone TW41/TW42, YTX9-BS datasheet, EBC FA185/FA152 and both JT diagrams all match. Rear disc ID 118 mm: source URL is 404, so **unverified**. CR10E thread/reach/hex: wemoto returns 403, so **not re-verified** (the values are plausible for NGK CR plugs) |
| Derived arithmetic (sprocket pitch diameters, chain length, ISO tyre diameters, rim bead diameters and widths) | 10 | Recomputed | correct |

Totals in `dimensions.json`: 756 entries (729 original plus 27 new). 713 are `verified: true` and 5 are `verified: false`. The rest are new estimates or derived values with no external source to check against.

Caliper piston count: the front caliper has **2 pistons** (fiche `fiche/H-6_front-caliper_K6.png` shows two pistons in the piston set) and the rear has **1 piston** (`fiche/H-11_rear-caliper_K6.png`: one piston, two seals). The earlier conclusion stands: the brochure's "two-piston rear caliper" is wrong.

### 2b. BOM rows (`parts.json`)
- **42 rows checked:** 32 drawn at random (seed 7) plus 10 chassis rows (swingarm, rear wheel and sprocket, frame, footrest, front caliper). Reference, part number and quantity were matched against the M1 catalogue text, and against the diagram for FIG.535A, 541A and 550A. **0 wrong rows.**
- **Cross-year claims checked by script for every row:** 687 "2006 K6 (same P/N)" claims and 786 "2007-2010 K7-L0 (same P/N)" claims. Of these, 6 K6 claims and 2 K7 claims matched only the base number, not the colour suffix. Examples: 53111-13E00-019 does not exist in K6, which has -YJ4 and -YU1; seat 45100-32E40-BYD is K8-only in the K7 book. **18 year strings were corrected** to "same base P/N; colour suffix differs or absent".

### 2c. Colours (`colours.json`)
Of 16 colour codes, 12 appear in the M1 colour chart and YU1 appears in the K6 and K7 books. **YUD, A8W and GY8 come only from suzukicycles.org**, an enthusiast site. They are not in any Suzuki document here, so treat them as unconfirmed. colours.json already says this for YUD and A8W; GY8 (2027) is in the same position.

## 3. Error rate
| Data | Checked | Wrong value | Unsupported or unverifiable | Imprecise metadata |
|---|---|---|---|---|
| Numeric values | ~760, about 110 of them read by hand | 0 | 4 (rear disc ID, three CR10E thread/reach/hex values) | 1 (spring "NT:45" filed as a tooth count) |
| BOM rows | 42 | 0 | 0 | 18 of 1,473 cross-year claim strings (1.2%) |

**Overall error rate in values: about 0.1-0.5%.** The earlier work is reliable. Its weakness was coverage, not accuracy.

## 4. Corrections made
1. `cat.130A.28.spring.teeth` was renamed `cat.130A.28.spring.nt_code` and its unit changed to `code`. A carburettor spring has no teeth; "NT:45" is a catalogue size code whose meaning is not published.
2. In `parts.json`, 18 cross-year strings were corrected on 6 colour-suffixed rows (fuel-cock screw 13601-05148-XC0, front fender -019/-30H, emblems 68177-04A00-CT5/-8YM, seat 45100-32E40-BYD).
3. `brakes.rear.disc_id` (118 mm) is now `verified: false`: the source URL is dead and the value came from a search snippet. Do not use it for modelling without another source.
4. `electrical.spark_plug.thread`, `.reach` and `.hex` are now `verified: false` (source returns 403).
5. These three aftermarket values were marked "via search summary" before. They have now been fetched directly and confirmed: `suspension.front.fork_tube_od` (43 mm, Teknik), the TracTive shock values, and the battery datasheet values.

## 5. Conflicts recorded in this pass (not "corrected": both sources kept)
| Item | Source A | Source B | Use |
|---|---|---|---|
| Upper engine-mount bolt length | SM 3-6 (1996): bolt 1 = 53 mm | M1 2021 catalogue FIG.401A ref 7: BOLT (8X55) | 53 for 1996, 55 for 2021 (a part supersession is possible) |
| Front fork travel / oil level / oil grade | SM 7-34/7-35: 260 mm, 164 mm, #10 | Teknik stock data: 240 mm, 130 mm, SAE 7.5 | SM (Teknik's figures are shop data and may be for a revised fork) |
| Rear shock eye-to-eye | Teknik stock KYB 456 mm / 123 mm travel | TracTive replacement 455 mm / 126 mm | 456 for the stock shock |
| Overall height | SM 1195 mm (2002+) | Photo: 1382 mm to the mirror tops | SM 1195 **excludes mirrors**; it is roughly the headlamp-housing and handlebar top (photo ~1205-1215) |
| Seat height / ground clearance | SM 885 / 265 mm | Photo 905 / 276 mm | SM. The photo bike is unladen with the suspension topped out; shift photo-derived seat and underside points down by about 15-20 mm |
| Spark plug | SM, OM2008, OM2020: NGK CR10E | BR2025/2026: NGK DR8EA | Unresolved. CR10E is M10 and DR8EA is M12, so a 2022+ head change (11100-32E30 seen on US fiche) would explain it, but no manual confirms it |

## 6. New data added (gap filling)
Web search was unavailable for this pass: the shared WebSearch budget of 200 calls per turn was already used up. **No new forum or owner-measured values could be searched for.** The gaps were filled with:
- **A direct fetch of Teknik Motorsport's stock suspension data** for the DR650SE: KYB shock 456 mm eye-to-eye, 123 mm travel, 14 mm shaft, 40 mm body ID, 85 mm sag. Added to `dimensions.json` (`*.stock`) and `service-data.json` `rear_suspension`.
- **Values derived from manual numbers:**
  - Total fork offset 69.1 mm, from R·sin(caster) − trail·cos(caster).
  - Steering-axis ground point x = 1601 mm.
  - Countershaft-to-rear-axle distance 642.7 mm, from the 110-link chain and 15/42 sprockets.
- **Side-view photo scaling.** The 2026 US brochure contains an almost orthographic studio side view (684×439 px; `pages/brochure2026-img/img-004.jpg`). Circles fitted to both tyres give the axle centres. The scale, 3.657 mm/px, comes from the SM wheelbase of 1490 mm. Checks:
  - Fitted tyre diameters are 693 mm (TW41 data: 698.5) and 641 mm (TW42 data: 647.7).
  - Overall length is 2271 mm (SM: 2255).

  Both are within 1%. From this, 20 key points (swingarm pivot, footpeg, grip end, top clamp, seat, tank, engine, muffler and more) were added as `geometry.*` entries with `source.type = "estimated"` and stated error bands of ±15-35 mm. The annotated overlay is `pages/dr650-sideview-2026-annotated.png`.

## 7. Remaining gaps (most important first)
1. **No manufacturer frame drawing.** The swingarm pivot, head-tube position and length, shock mounts and engine-mount coordinates are photo estimates, not documented values.
2. **No lateral (Z) dimensions:** fork tube centre spacing, chain line, footpeg span, handlebar width and rise/sweep, tank and side-cover widths, crankcase width. Only overall width (865 mm) and the 235 mm engine through-bolts give lateral limits.
3. **No service manual for 2010 onward**, and no fiche for 2022+ (the US head 11100-32E30 and the plug question are unresolved).
4. **Exhaust pipe diameters, muffler body size, tank and seat dimensions, and fork outer-tube OD** are not in any source here. Only photo estimates are possible.
5. **Rear disc inner diameter and spoke count** are not verified.

When web search is available again, look first for a DR650 owner swingarm-length measurement (pivot to axle), triple-clamp offset (the derived total is 69 mm) and fork spacing, plus header and muffler diameters (aftermarket exhaust fitment sheets, e.g. FMF or Yoshimura DR650 instructions, often give the header OD).
