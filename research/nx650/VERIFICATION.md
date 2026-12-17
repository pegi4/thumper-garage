# NX650 (RD02): independent verification report

verify-nx650, 2026-12-16. This pass re-checked the files written by the earlier "docs" and "bom" researchers.

Scripts are in `_scripts/verify/`:

- `check_bom.py`: parts-list check against the live catalogue site
- `apply_verification.py`: writes the tags and corrections into the JSON files
- `annotate_photo.py`: marks the measured points on the studio photo

The JSON files as they were before this pass are kept as `_scripts/verify/*.bak.json`.

## 1. JSON validity and schema

- All six JSON files parse: `service-data.json`, `dimensions.json`, `parts.json`, `colours.json` and the two `parts-catalogue_*.json`.
- **`service-data.json`:**
  - Every entry has `item / value / unit / standard / service_limit / source{doc,page,kind}`.
  - 19 entries used source labels outside the task's set: `oem-parts-catalogue (via fiche site)` and `oem-official`.
  - These were normalised to `oem-manual`. The original label is kept in `source.kindDetail`.
- **`dimensions.json`:**
  - All 389 entries have `key / value / unit / source.type`, and there are no duplicate keys.
  - The Wikipedia-sourced entry was relabelled `estimated`, with `typeDetail: secondary-web`.
- **`parts.json`:** 1308 rows. All rows have a part number and an integer quantity.

## 2. Numeric spot-check (service manual, owner's manual, Honda DE)

Method: each page was viewed again as a page image and compared value by value with the JSON. Pages checked:

- SM88 1-3, 1-4, 1-5, 1-6, 6-1, 7-1, 12-1, 13-1 and 14-1
- OM pp. 81–83
- Honda DE '88/'89 sheet, p.1
- SM 12-16, for the fork-cap torque

**Result: 271 `service-data.json` entries and 150 `dimensions.json` entries are marked `"verified": true`. No transcription errors were found.** Error rate on the checked set: 0 / 271.

Three misprints in the manual itself were found and recorded in the entry notes. The JSON values were already the plausible ones:

- **SM 1-3:** prints compression "125 kPa (12.5 kg/cm², 178 psi)". The JSON keeps 1250 kPa, which matches the kg/cm² figure.
- **SM 12-16:** prints the fork cap bolt as "34 N·m (2.3 kg-m, 17 ft-lb)". The kg-m and ft-lb figures, and pages 1-5 and 12-1, all give 23 N·m. The JSON keeps 23.
- **Disagreements between SM pages:** the earlier researchers had already flagged these, and the note in each entry is correct.
  - head bolt: 30 on 6-2, 36 on 1-5
  - disc bolt: 15 on 12-1, 38 on 1-5
  - handlebar holder: 24 on 12-1, 26 on 1-5
  - upper fork pinch bolt: 24 on 12-1, 28 on 1-5 and 12-16
  - caliper bracket bolt: 25 on 12-1, 27 on 1-5, 28 on 14-1

**Aftermarket values re-fetched:**

- **JT Sprockets s619:** confirms JTF306 15T, JTR245/3 45T, 520 chain, length 108. These are marked verified.
- **NG Brakes disc 046:** confirms 256 / 144 / 4 mm, 4 holes Ø10, A = 118, B = 166, and NX650 88/92 and 92/04 fitment. These are marked verified.
- **ProX and Wössner piston values:** not re-fetched, left unmarked.

## 3. Parts-list spot-check

- **Method:** 8 assemblies were re-fetched live from cmsnl (`raw/verify-cmsnl-refetch/`): F__0800, F__1000, F__1400, F__2900, F__2300, E__1200, F__2400 and F__1500.
- **Assembly-level comparison:** each page's embedded data (partCode, quantity, reference) was compared with `parts.json`, and product names with the card titles.
- **Row-level check:** 40 random rows (5 per assembly).
- **Result:** **40 / 40 rows match** on ref, part number, quantity and name. These rows carry `"verified": true` and a `verifiedNote` in `parts.json`; there is also a top-level `verification` block.
- **Set comparison:** at assembly level, the live part-number sets and the `parts.json` sets are identical for all 8 assemblies.

## 4. Corrections made

| File / key | Problem | Action |
|---|---|---|
| dimensions `brake.front.disc.hole_pcd` | arithmetic error: √(118² + 166²) = 203.67, not 203.1 | changed to 203.7. Marked verified:false because the rectangle hole pattern is an assumption |
| dimensions `final.ratio_eu_1988` | JT does not say "EU". The OM (EU) gives 47/15, JT gives 47T only from 1991 | kept the value, verified:false, explanation in `correction`. Best reading: 45T / 108 links for 1988-90, 47T / 110 links for 1991-94 |
| dimensions `fork.front_wheel_bearing_tools` | the note said "6302". The parts book gives 6202 (15×35×11) | verified:false, corrected in `correction` |
| dimensions `fork.tube.od` (41 mm) | source is Wikipedia, which has no inline citation. It is not an aftermarket maker spec | relabelled estimated (secondary-web), verified:false |
| dimensions `electrical.headlight.bulb_type` (H4) | an inference, not documented | relabelled estimated |
| dimensions `overall.seat_height` | — | added a note on the photo evidence and the 1990+ seat part change |
| service-data fuel tank (13 vs 16 L) | the conflict was unexplained | note added: the tank part number changes in 1990 (17500-MN9-000/010 → 17510-MN9-872), so 16 L most likely belongs to the 1990+ tank. Derived, not proven |
| colours | the earlier note said the "white/blue" scheme was a gap | **resolved:** white/blue = NH-196 + PB-182 on the tank, cowls, fenders and side covers, with a PB-198 frame. It appears in the **1990 (L) and 1991 (M)** catalogues, not 1988. Shown in the 1991 M studio photo |

No values were found to be invented. Every value in `service-data.json` that was checked has a real page behind it. Names for paint codes other than B-123M-U (e.g. "Ross White", "Florida Blue", "Fighting Red") are **not** printed in any OEM document obtained; treat them as unverified labels.

## 5. Gap filling done

- **The web-search budget was already used up** by earlier agents, so no new searches were possible. Only known URLs were re-fetched: JT, NG Brakes, Wikipedia, cmsnl.
- **New `derived` and `estimated` entries in `dimensions.json`, keys `geometry.*`:**
  - fork offset: 64.8 mm, derived from caster, trail and tyre radius
  - where the steering axis meets the ground
  - nominal axle heights
  - swingarm pivot: x 0.510, y 0.408, length about 0.517
  - bottom-bridge height
  - engine mount width: about 220 mm, from the 10×242 through-bolt
  - clutch-cover centre
  - typical rim sizes
  - photo cross-checks
- **Photo calibration:**
  - Photo used: the 1991 M England studio photo, a near-orthographic right-side view. Scale was set from the EU wheelbase.
  - It was checked against three OEM figures: ground clearance (0.4% off), overall height (+1.9%) and overall length (+1.0%).
  - The measured points are marked on `pages/verify_photo1991_measurement_points.png`.
- **`MODELING-SHEET.md`:** frame and chassis coordinates in the project frame, a part-dimension table and a fiche map for each assembly.

## 6. Remaining gaps, by importance for 3D work

1. **No OEM side-view dimension drawing or frame drawing.** The head-tube ends, footpegs, crank position and shock mounts are EST (±20–30 mm).
2. **No shock eye-to-eye length or linkage geometry.**
3. **Fork tube OD (41 mm) is unverified.** Fork length and slider OD are also unknown.
4. **Rim widths, rear disc diameter and exhaust pipe diameters are undocumented.**
5. **EU service manual and the 1990/1997 addenda were not available.** EU-specific tolerances, rear disc, and the 1990+ tank and swingarm changes are covered only by part numbers.
6. **Seat-height conflict:** OEM 870 ('88-'89 US) against a photo silhouette of about 0.92 for the 1991 EU seat. Most of this is perspective, but it is unresolved.
