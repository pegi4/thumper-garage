# XR650R: independent verification report (verify-xr650r, 2026-12-16)

Scope: an adversarial re-check of `service-data.json`, `dimensions.json`, `parts.json`, `colours.json` and `SOURCES.md`, plus gap-filling for 3D modelling.
- Script: `verify/apply_verification.py`. It is idempotent on a fresh copy; backups of the pre-verification files are in the session scratchpad.
- Measurement helpers: `verify/om_lh_px_to_mm.py`, `verify/om_rh_px_to_mm.py`, `verify/circle_fit.py`, `verify/grid_overlay.py`, `verify/parts_crosscheck.py`.

## 1. JSON validity / schema

- All four JSON files parse (`python3 -I -c json.load`).
- `dimensions.json` had 4 placeholder entries with `value: null`:
  - `engine.conrod.cc_length_est`
  - `engine.valve.stem_seal`
  - `engine.oil_filter.element`
  - `rear.shock.eye_to_eye`

  Two of them were typed `oem-manual` although they had no value. All four were moved to a new top-level `gaps` list. The shock length is now `rear.shock.eye_to_eye_est`, typed `estimated`.
- New per-entry fields:
  - `verified` (true/false), `verifiedAgainst`, `verifiedNote` and `confidence` on entries that were checked.
  - `addedBy` on new entries.
  - Top-level `verification` blocks in `dimensions.json`, `service-data.json` and `parts.json`.
  - `dimensions.json.count` was updated (343 → 358).

## 2. What was checked, and how

| set | method | checked | result |
|---|---|---|---|
| SM spec tables 1-4 … 1-11 | Opened the page images `pages/sm2000_p008/009/010/011/012/013/014/015` and compared each value by eye | about 180 dimension entries and the matching service-data rows | **0 value errors**. 1 incomplete entry: the front caliper piston OD was the U-type value only, though correctly labelled "(U)". Added the ED/DK value 26.900-26.950 |
| SM torque tables 1-14, 1-15 | page images `sm2000_p018/p019` against all 65 frame torque rows | 65 rows, all compared one by one | 0 transcription errors. 1 internal SM inconsistency: brake pedal pivot bolt prints 26 N·m on p.1-15 but 25 N·m in the chapter text. Annotated in both files |
| OM 2007 p.158-162, 93, 104 | `text/owners-manual-2007.txt`, plus a diff against the 2005 OM | 22 entries | 0 errors. 2005/06 OMs also list dry weight 125.5 kg (127 kg California); the 2007 OM omits it. Crankcase drain bolt is 24 N·m in OM 2007 and 25 N·m in the older OM; annotated |
| American Honda press releases | text extracted from `raw/hondanews-specs/*.html` | 13 entries (46 mm fork, 240/240 discs, 40 mm carb, 58.3 in, 36.8 in, 277 lb, 44 mm shock, 37/32 mm valves, 2-into-1 stainless headers) | all confirmed. **Valve head sizes (37/32 mm) were flagged by the docs agent as "search snippet, low confidence". They are confirmed by the 2006 Features & Benefits text** ("37mm intake valves and 32mm exhaust valves") |
| derived values | recomputed: tyre ODs, sprocket pitch diameters, displacement, NGK code decoding, 19T crank sprocket | 11 entries | arithmetic correct |
| parts.json, all rows | every part number searched for in the raw Sun City HTML it was scraped from | 1053 rows | 1046 found in the 2004 page. The other 7 are other-year rows (2000/2006), correctly annotated, and found in the 2000 raw pages. **No fabricated rows** |
| parts.json against an independent catalogue | part numbers matched against the cmsnl 2004 ED, 2004 GE-KPH and 2006 AUS catalogues (scraped separately by the docs agent) | 1053 rows | 963 (91.5%) found. The 90 not found are market-specific Australian parts, supersessions, alternative jets, spark plugs and consumables |
| parts.json, 30-row random sample (seed 650) | raw-HTML presence + cmsnl ref/qty match | 30 rows | 28 confirmed. 2 are present in the source but absent from cmsnl (87586-GF8-640 label, 90321-KF0-000 nut), so marked `verified:false` = unconfirmed, not wrong. Two of the 28 had a quantity filled from cmsnl during this pass, so they confirm the part number only |
| parts.json quantities | 43 rows had `qty: null` (carburettor jets, gasket kits, chain sets, cylinder head) | 43 | filled from cmsnl where ref and part number matched exactly, marked `qtySource` |
| colours.json | colour codes in the catalogue part names (`*R134*`, `*NH196*`, `*NH146M*`, `*NH1*`) | about 10 rows | consistent |

**Error rate**
- Numeric values: 0 transcription errors in about 230 checked dimension entries and 327 service-data rows.
- Labelling and completeness issues: 6.
- Placeholders removed: 4.
- BOM: 0 fabricated rows out of 1053. 30-row sample: 93% second-source confirmed, 7% single-source.

## 3. Corrections and flags applied

1. `front.brake.caliper_piston`: tagged `appliesTo: U type`. New entry `front.brake.caliper_piston_ed`, 26.900-26.950 mm (limit 26.89).
2. `controls.brake_pedal_bolt` and the service-data torque row: the 25 vs 26 N·m inconsistency is documented.
3. **`rear.shock.spring_rate` (93.5 N/mm) is `verified:false`, confidence low.** The arithmetic matches OM p.104 ("1 turn = 1.5 mm / 14.3 kg"). But 9.5 kgf/mm is implausibly stiff for this bike class, where about 5-6 kgf/mm is typical. The OM figure probably does not describe the spring rate. Do not use it for animation tuning without confirmation.
4. **`rear.axle.thread` (16 mm) is `verified:false`.** SM p.1-14 prints 16 mm. But rear-wheel fiche F-13 lists an 18 mm U-nut (90305-KZ4-891) and an 18 × 32 × 2 washer, and Honda advertises a "large-diameter rear axle". Unresolved.
5. `drive.chain.links_ed`: page citation corrected to 1-10 (also listed on 3-17).
6. `fuel_tank.reserve` 4.5 L: confirmed as printed. The page's own conversions (1.19 US gal, 0.99 Imp gal) match 4.5 L, so it is not an OCR error. The US OM says 2.0 L (0.53 gal) and the press release says 0.5 gal. The SM value is probably an editorial error at Honda; both are kept with notes.
7. `fuel.carb.bore`: the SM gives a 42 mm throttle bore, while the US press release says "Keihin 40mm". This is a genuine document conflict, so both are kept.

## 4. Gap filling

**New fact found:**
- ~~Chain and sprockets are on the **right**, rear disc on the **left**, front disc on the **right**.~~ **Corrected by erratum E1 (2026-12-16):** chain and sprockets are on the **LEFT**, front disc and caliper on the **LEFT**, rear disc, caliper, brake pedal and muffler on the **RIGHT**. OM 2007 p.56 shows the bike's right side and p.57 its left side; this pass had the two views swapped. See `data/layout.json`.

**New entries:**
- `controls.brake_pedal_height` = 68 mm (SM 3-2).
- Front rim width 1.60 × 21. Derived from the "STOPPER, BEAD, 1.60" part name.

**Derived chassis geometry (from rake, trail and tyre size):**
- Steering-axis ground intercept: x = 1586 mm (US) / 1593 mm (ED).
- Total fork offset: 63.5 mm (US) / 62.7 mm (ED).

**Estimated from OEM illustrations** (OM 2007 side views, rendered at 400 dpi and saved as `pages/om2007_p065_LH_400dpi.png` and `pages/om2007_p066_RH_400dpi.png`; method in MODELING-SHEET §2):
- Swingarm pivot at (512, 460) mm. The LH and RH views agree within 9 mm.
- Swingarm length about 526 mm.
- Shock eye-to-eye about 430 mm.
- Crank centre (667, 531) mm. **Superseded by erratum E2:** that point is the right-side clutch cover. Re-measured on the left (alternator) side: (760, 445) mm ±30.
- Clamp heights 0.90 / 1.06 m.
- Fork length about 0.86 m.
- Clamp offset about 45 mm + axle lead about 18.5 mm. The split is an estimate; only the sum is derived.
- Seat, tank and fender outline points.
- Rear rim 2.15 × 18 (typical value, unconfirmed).

**Web searching:** the shared web-search budget (200 calls) was already used up when this pass started, so no new web documents were found. Direct fetches of dealer fiche pages (Sun City) now return HTTP 403. Targets for the next pass:
- Forum owner measurements: shock length, clamp offset, swingarm length, header OD.
- Aftermarket data: Race Tech, Works Performance and Elka shock lengths; Scotts/RG3 clamp-offset statements; FMF/Pro Circuit/White Bros header sizes; IMS and Clarke tank listings; Renthal "XR650R" bend sheet.

## 5. Coverage after verification (modeller's view)

| area | coverage |
|---|---|
| overall dimensions, wheels, tyres, discs, sprockets | 95% (OEM) |
| steering geometry | 85%. Axis and total offset are derived; the clamp/axle-lead split is estimated |
| swingarm, shock, linkage positions | 50%. Pivot and shock eyes from the illustrations, ±25-30 mm; linkage points not measured |
| engine envelope (crankcase width, cylinder/head heights, mount points) | 30% |
| body parts (tank, seat, shrouds, fenders, muffler) | 40%. Outline points only; no dimensions |
| part list / exploded-view structure | 95% |

## 6. Most important remaining gaps

1. A real dimensioned drawing, or measurements of a real bike: swingarm pivot, clamp offset, shock eye-to-eye, fork length and spacing.
2. Engine envelope: crankcase width, head height, mount-bolt coordinates.
3. Handlebar bend and width; header and muffler diameters; tank, seat and shroud dimensions.
4. Rear rim width; rear axle diameter (16 vs 18 mm conflict).
5. US service manual 61MBN00, still not found free.

## 7. Errata applied after this pass (2026-12-16, params-xr650r)

| # | What was wrong | Fix | Where |
|---|---|---|---|
| E1 | Sides mirrored: the p.56 view ("LH" file) is the bike's RIGHT side, the p.57 view ("RH" file) its LEFT side | chain, sprockets, front disc and caliper LEFT (−Z); rear disc, caliper, brake pedal and muffler RIGHT (+Z). 16 `layout.side.*` entries added to `dimensions.json`; new `data/layout.json` | §4 above, `MODELING-SHEET.md` "Sides" |
| E2 | Crank centre read on the clutch cover (right side) | `engine.crank_centre_est` = 760, 445 (circle fit on the alternator cover, p.57). Old value kept as `engine.clutch_cover_centre_est` | `dimensions.json`, `MODELING-SHEET.md` §3 |
| — | Fuel-cap and grip readings did not match either view when re-read | fuel cap 871, 1101; grip end 915, 1177 (mean of both views) | same |

Script: `verify/apply_errata_e1_e2.py`. x/y values from the two views are otherwise unaffected, because the pixel-to-mm transforms do not depend on which side is shown.
