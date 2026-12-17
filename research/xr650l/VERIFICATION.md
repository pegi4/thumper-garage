# Honda XR650L: independent verification report

Verifier: verify-xr650l, 2026-12-16. Scope: `SOURCES.md`, `service-data.json`, `parts.json`, `dimensions.json` and `colours.json`, plus gap-filling for 3D modelling.

**Constraint during this pass.** The shared web-search budget for this run was already used up when this pass started; the WebSearch tool refused every query. No new documents could be found by searching. Verification therefore used:
- the documents already downloaded;
- direct re-downloads of URLs that were already cited (CMSNL, WRS, JT and others);
- geometric derivation.

A follow-up session with a fresh search budget is needed for the forum and tyre-maker searches listed in section 6.

## 1. JSON validity and schema

| File | Parses | Changes made |
|---|---|---|
| `service-data.json` | yes | Checked entries gained `verified` (bool) and `verifiedBy` (method + page image). Added a top-level `verification` block. One value corrected (`correction` field). Added `verifierNote` on the swingarm pivot and disc entries. |
| `dimensions.json` | yes | Every checked entry has `verified`/`verifiedBy`. Two values or sources were corrected, each with a `correction` field. 26 new `geometry.*` entries were added (`addedBy`, `uncertainty`). `counts` and `verification` were updated. The file was re-serialised with indent=1. |
| `parts.json` | yes | The 172 rows of the six live-re-fetched assemblies gained `verified: true`. Added a top-level `verification` block. |
| `colours.json` | yes | Unchanged. NH138 Shasta White for 1993 was confirmed on `fiche/cms98_COLOR1_color-table-xr650l-93.gif`. |

No structural schema errors were found. The only inconsistency is between the two parts files. `fiche/cmsnl-xr650l-1998-usa-partslist.json` uses `part_no` without dashes and the 1998 ref numbers. `parts.json` uses `partNo` with dashes plus `partNoRaw` and the 2006 ref numbers. The two catalogues number some assemblies differently: for example, the 1998 F10 list skips ref 4. Both files correctly reflect their own catalogue.

## 2. Numeric values checked

### 2.1 Against page images (read visually, value by value)

| Page image | Content | Entries compared | Result |
|---|---|---|---|
| `pages/sm1993-p-010.png` (SM 1-4) | general dims, frame, engine | 30 | all match |
| `pages/sm1993-p-013.png` (SM 1-7) | head / valves / cam / rockers | 26 | all match. The "65 kPa" compression misprint is correctly flagged. The inch value for the IN outer-spring limit printed 1.34 is correctly flagged. |
| `pages/sm1993-p-015.png` (SM 1-9) | transmission | 30 | all match. The C1 bushing ID limit printed 20.01 is correctly flagged as a probable misprint. |
| `pages/sm1993-p-017.png` (SM 1-11) | wheels, fork, shock | 19 | all match |
| `pages/sm1993-p-018.png` (SM 1-12) | brakes, charging | 17 | all match |
| `pages/sm1993-p-020/021/022.png` (SM 1-14..1-16) | all torque values + thread dia + qty | 94 | all match |
| `pages/om2002-p-185.png`, `p-189.png` | 2002 dims, caster 27°, trail 102, dry 148.7 kg | 8 | all match |
| `fiche/cms98_COLOR1_*.gif` | 1993 colour NH138 | 1 | match |
| `raw/jtsprockets/JTR301_large.png`, `JTF1309_large.png` | sprocket PCD 153, bore 125, holes 10.5, spline 25/21.7, hub 37×8.5 | 9 | match. JT fitment "XR650 L-P..C" is confirmed in the HTML. |

### 2.2 Against extracted text

- OM18 pp.115-117 (dimensions, caster 27°/trail 102, turning radius 1.6 m, bulbs 60/55 W, 27/8 W and 23 W, torques 39/88/85 N·m): all match.
- Hondanews 2008/2017/2024 press sheets (rake 27°, trail 102 mm, seat 37.0 in, discs 256/220 mm, 15T/45T, 42.5 mm CV carb): all match.
- An automated OCR match of every `dimensions.json` entry sourced to the SM or OM18 (151 entries) found 141 directly. The other 10 were resolved by hand: all correct.

### 2.3 Derived arithmetic recomputed

| Item | Result |
|---|---|
| displacement | 644.03 cm³: OK |
| front sprocket pitch Ø | 76.35: OK |
| **rear sprocket pitch Ø** | **was 227.48, corrected to 227.58** (15.875/sin 4°) |
| tyre-OD estimates | 678.2 / 667.4: OK as arithmetic, still estimates |
| gear tooth counts | consistent with the ratios. M2 = 17T (28/17); the disassembly table's "16T" is a misprint. |

### 2.4 Aftermarket values: re-fetch attempts

| Source | Result | Status |
|---|---|---|
| WRS HO03FI front disc | re-fetched: 256 OD / 144 ID / 4 thick / 4 holes Ø10.5 / spacing 166 | `verified: true` |
| ProX 03.1660 conrod (oro2u.com) | HTTP 403 | `verified: false`: 132 c-c, 24 small end, 36×71 pin, 23 width unconfirmed |
| Kibblewhite 30-3003/30-3004 (lutzkasgarage, powersportsuperstore) | 429, and the spec block was missing from the fetched text | `verified: false`: valve heads 36/31, lengths and tulip angles unconfirmed |
| MTX rear disc (firestorm) | 404 | `verified: false`: rear disc ID 105 unconfirmed. Rear OD 220 is OEM (press). |
| Rim sizes 21×1.60 / 18×2.15 | eBay category page only | `verified: false`: low confidence |

### 2.5 Totals

| File | verified: true | verified: false (unconfirmable) | not individually checked |
|---|---|---|---|
| `service-data.json` | 238 of 371 | 0 | 133 (mostly lubrication/crank/clutch/electrical pages 1-6, 1-8, 1-10, 1-13 and free-text items) |
| `dimensions.json` | 422 of 460 original | 15 | 23 original + 26 new `geometry.*` (estimates, not verifiable) |
| `parts.json` | 172 rows (6 assemblies) | 0 | rest: same scraper, sampled via the 1998 re-fetch below |

## 3. BOM (parts list) verification

The pages were re-downloaded live from CMSNL into `raw/verify-cmsnl-refetch/`. Rows were compared on ref no. + part no. + quantity, using the embedded catalogue data (`partCode`/`quantity`/`reference`).

| Listing | Assemblies | Rows compared | Mismatches |
|---|---|---|---|
| 2006 (cat. 2001-2006) vs `parts.json` | F10 front wheel, F22 swingarm, E07 clutch, F08 front fork, F14 fuel tank, E05 cylinder | 172 | **0** (no missing, no extra rows) |
| 1998 (cat. 1993-2000) vs `fiche/cmsnl-xr650l-1998-usa-partslist.json` | F13 rear wheel, F06 steering stem, F22 swingarm | 100 | **0** |

Names were also compared for F10 (all 35 rows identical).

The CMS98 ref citations in `service-data.json` were also checked: F10 refs 6 and 21, F13 refs 9, 10, 22, 23, 28 and 29, F22 refs 8, 24 and 27, E03 refs 1, 13, 23, 28, 37 and 38, E07 refs 6, 7 and 9, E14 refs 4, 8 and 9, E16 ref 30, F08 ref 39. All are correct.

One flag: `parts.json` F29 ref 30 has the name "NUT, FLANGE (6MM) [name inferred from Honda std part no. 94050-06000]". The inference is disclosed in the row and plausible.

## 4. Errors found and corrections

| # | File / entry | Problem | Action |
|---|---|---|---|
| 1 | `service-data.json` cylinder_head_valves "Cylinder head bolts" | said "2 socket bolts"; E02 ref 9 (qty 2) + ref 10 (qty 1) = **3** | corrected, with a `correction` note |
| 2 | `dimensions.json` `sprocket.rear.pitch_diameter` | 227.48 is an arithmetic slip | corrected to **227.58** |
| 3 | `dimensions.json` `brake.front.disc_od` / `brake.rear.disc_od` | labelled aftermarket, although Honda press sheets print 256 / 220 mm | re-sourced as `oem-brochure` (hondanews 2017-2024); aftermarket kept as cross-check |
| 4 | `dimensions.json` `engine.spark_plug.thread` | sourced to the NGK naming system without fetching it | re-sourced to the SM93 p.1-14 torque table (spark plug thread 12 mm) |
| 5 | swingarm pivot thread (both files) | SM93 p.1-16 prints 10 mm, confirmed on the image | judged an **OEM misprint**: parts book NUT,U,14MM 90305-GE8-003 and 90 N·m (a standard 10 mm flange bolt is 40 N·m). New entry `geometry.swingarm_pivot_bolt_dia = 14`. |

**Error rate:**
- Values: 2 wrong out of about 660 numeric values checked (≈0.3%).
- Sourcing: 2 mis-attributed sources.
- BOM: 0 errors in 272 rows.
- Fabrication: no fabricated values were found. All estimates were already labelled `estimated` or `derived`.

The previous researchers' own misprint flags were all checked and are correct:
- compression 65 kPa should be about 637 kPa;
- M2 printed 16T should be 17T;
- C1 bushing ID limit printed 20.01 is probably 20.10;
- the 1993 caster printed 63°35' is measured from horizontal, giving a 26°25' rake; 2002+ documents give 27°.

## 5. Gap-filling done in this pass (no web search available)

The 2018 owner's manual p.16 "Parts Location" right-side illustration is vector line art. It was rendered at 600 dpi and scaled with wheelbase 1455 mm = 1106.9 px, i.e. 1.3145 mm/px. Outputs: `pages/om2018-p-020_rightside_600dpi_crop.png` and `pages/om2018-p-020_rightside_mmgrid.png`, with a mm grid, the steering axis and the derived points drawn on.

**Scale checks against OEM numbers:**
- footpeg height 414 mm (spec 415);
- lowest skid-plate point ≈340 mm (spec GC 330);
- front tyre OD 693 mm (nominal ≈686-690);
- fork drawn parallel to a 27° line through the axle.

Least-squares circle fits to the tyre outlines give front R = 263.5 px and rear R = 238.8 px. The rear tyre is drawn about 6% small, a perspective effect, so rear-end readings carry about ±3% uncertainty. The left-side illustration (p.17) is in stronger 3/4 perspective and was not used.

**Added (`dimensions.json` `geometry.*`):**
- fork total offset 65.3 mm (derived from trail and rake), split into an estimated triple-clamp offset of ≈24 mm and an estimated axle lead of ≈41 mm;
- countershaft-to-axle distance 630.4 mm (derived from the 110-link chain and 15/45 sprockets);
- swingarm pivot (486, 500) mm, swingarm length ≈514 mm (estimated);
- footpeg X, crank centre, engine envelope;
- seat profile, tank envelope, rear-end X = -391 mm (derived from overall length);
- front fender tip, muffler, headlight, grip end, clamp heights;
- fork slider OD ≈56 mm and fork length ≈960 mm (estimated);
- tyre ODs used for the model, 688 / 664 mm (estimated);
- handlebar 22.2 mm (derived from holder 95014-22200);
- swingarm pivot bolt 14 mm (parts book).

## 6. Remaining gaps (need a session with web-search budget)

1. **Shock eye-to-eye length** and shock body/reservoir dimensions. Not in SM93. Need an aftermarket shock listing (Cogent, Race Tech, YSS, Works) or a forum measurement.
2. **Exact swingarm length and pivot position.** The current value is illustration-derived, ±30 mm. Need a forum measurement or a frame drawing.
3. **Triple-clamp offset and fork-leg centre spacing.** The split is estimated. Need an aftermarket triple-clamp listing.
4. **Tyre maker ODs** (Dunlop K850 / Bridgestone TW301/TW52 data books) and an **OEM rim width** confirmation (DID part 44701-MY6-671/42701-MY6-671).
5. **Exhaust header OD and muffler body dimensions.** None found. Gasket 18291-MN5-650 has no size in its name.
6. **Engine width** (crankcase, covers, cylinder head) and cylinder/head heights. No dimensioned drawing exists in the obtained documents.
7. Spoke gauge and length; fuel tank, seat and side-cover dimensions; handlebar bend (rise, sweep, width).
8. Lateral (Z) positions of everything: footpegs, chain line, fork spacing, muffler offset. Only the overall width of 855 mm and the hub-to-rim offsets (front 20.25, rear 19.0) are OEM.
9. Service manual editions after 1993 (61MY658 for 2018, 61MY652 for 2012 and so on) and 2007-2024 fiche, which are captcha- or 403-blocked, as already documented in `SOURCES.md`.
