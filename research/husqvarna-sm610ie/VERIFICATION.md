# Husqvarna SM 610 i.e. (MY2007-2009): verification pass (verify-husqvarna-sm610ie, 2026-12-17)

This pass re-checked the research output in this folder against the cited sources. It re-opened the raw workshop-manual page JSON, re-read page images, re-extracted the brochure PDFs and re-read the owner's manual online. Each part row was re-parsed from the saved dealer HTML with a separate parser. Wrong values were corrected, and modelling conflicts were resolved where the evidence allowed.

- **Corrections script:** `_scripts/verify_update.py`. It is idempotent and runs with `python3 -I _scripts/verify_update.py .`.
- **Checked rows:** each carries a `verification` note tagged `[verify 2026-12-17]`.
- **New page images:** saved under `raw/verify-pages/` (gitignored): WM pdf 75, 99, 108, 109, 331, 485 and 486.

## 1. JSON validity
All five JSON files parse before and after the pass. The changes are additive:
- `verification` notes.
- `likelyIntendedValue` on `frame.check.N`.
- `valueOrder` on re-parsed catalogue dimensions.
- `qtyPerVehicle` / `qtyNote` and `partNoNote` in `parts.json`.
- `linkCheck2026_12_17` / `generationCheck` on recording links.
- One new service-data row (front caliper side).
- `dimensions.json` `verificationPass`.

## 2. Key numbers re-checked against sources (43)
WM = workshop manual 8000 A7918 (raw page JSON, IT/EN/FR/DE/ES columns). OM = owner's manual on ManualsLib 1072625, pages 8 and 9, read online. BR08 = 2008 SM brochure, `pdftotext` of `22_29_3.pdf`. BR08de = 2008 enduro brochure.

| # | Item | Stored | Source re-read | Result |
|---|---|---|---|---|
| 1-3 | Bore, stroke, displacement | 98, 76.4, 576.28 cm³ | WM A.4 (pdf 14) in 5 languages; OM p.8; BR08de "98x76,4"; π/4·9.8²·7.64 = 576.28 | OK. BR08 prints "97x76,4", which is a brochure error |
| 4 | Compression ratio | 11:1 | WM A.4, OM p.8 | OK |
| 5 | Valve angle in/ex | 20°/20° | WM A.4 | OK |
| 6 | Valve clearance (cold) | 0.05 / 0.05 mm | WM A.4 | OK |
| 7 | Spark plug, gap | NGK CPR8E, 0.55-0.65 mm | WM A.4 | OK |
| 8 | Primary | 32/75 = 2.343 | WM A.7 (pdf 17), OM p.8 | OK |
| 9-14 | Gears 1-6 | 2.615 / 1.812 / 1.350 / 1.091 / 0.916 / 0.769 | WM A.7, OM p.8; tooth counts recomputed | OK |
| 15 | Final drive | 15/45 = 3.000 | WM A.7, OM p.8; fiche ref 20 has 45T "STD" and 43T/44T SM options | OK |
| 16 | Overall ratios | 18.389 … 5.409 | WM A.7; 2.34375 × 2.615 × 3 = 18.39 | OK |
| 17 | Chain | 5/8"×1/4" (520), SM 112 links, 1778 mm | WM A.7; fiche SM chains "…X112" | OK |
| 18 | Firing interval | one power stroke per 720° (single) | derived | OK |
| 19 | Idle | 1600 rpm | WM D.8 (pdf 68): "minimo di 1.600 giri/1'" | OK |
| 20 | "Redline" | 8250 rpm | WM M.34 (pdf 395): LED bar full scale / warning "ca. 8250" | OK as quoted. It is a display threshold, **not** a rev-limiter value (note added) |
| 21 | Run-in limit | 5500 rpm | WM M.34 | OK |
| 22 | Power classes | 39 kW / 22 kW | WM a.1 (pdf 3) VIN validity list | OK |
| 23 | Throttle body | Ø42 | BR08 "throttle body Ø 42 mm"; BR08de TE 610 "drosselklappe Ø 42 mm" | OK |
| 24 | Wheelbase SM | 1485 | WM A.15 image, OM p.9 "Interasse 1485", BR08 1485 | OK |
| 25 | Length / width / height | 2080 / 820 / 1190 | WM A.15 image, OM p.9 | OK |
| 26 | Seat height | 910 (TE 940) | WM A.15, OM p.9, BR08 "seddle height 910"; BR08de TE 940 | OK |
| 27 | Ground clearance | 245 | WM A.15, OM p.9, BR08 | OK |
| 28 | Mass | 142.5 kg | WM A.15 text layer "kg 142,5", footnote "Kerb weight, without fuel"; OM p.9 "Peso a secco"; BR08 "kerb weight" | value OK; the wording conflict is recorded |
| 29 | Fuel tank / reserve | 12.5 / 3.6 l | WM A.16 (pdf 26), OM p.9 | OK |
| 30 | Rake / trail SM | 27° / 70 mm | WM A.9 (pdf 19), IT/EN/FR | OK. **The verification note was wrong:** the OM spec table has no rake, trail or steering-lock row. Notes corrected |
| 31 | Steering lock | 39° each side | WM A.9 | OK (WM only) |
| 32 | Bare-frame steering angle | 29° | WM Y.5 (pdf 478) | OK |
| 33 | Fork | Marzocchi USD Ø45, travel 250 | WM A.9, OM p.8, BR08 | OK |
| 34 | Rear wheel travel | 290 | WM A.9, OM p.8 | OK |
| 35 | Front disc | Ø320 floating | WM A.9, OM p.8, BR08 | OK |
| 36 | Rear disc | Ø220 | WM A.9, OM p.8 "ø 220 mm"; BR08 says 240 | OK (BR08 is the outlier) |
| 37 | Pad areas | 39.6 / 29.5 cm² | WM A.9 | OK |
| 38-39 | Rims | 3.50×17, 4.25×17 | WM A.9, OM p.7; fiche rim names "3.5X17", "4.25X17" | OK |
| 40-41 | Tyres | 120/70-17, 150/60-17 | WM A.9, OM p.7, BR08 | OK. Rear make: WM MTR 22, OM 2008 issue MTR 01 |
| 42 | Tyre ODs | 599.8 / 611.8 | recomputed | OK |
| 43 | Frame-check table A-N | 12 X/Y pairs | WM Y.5 text layer re-read | all as printed. **N is +479.7**, which is almost certainly a sign misprint (`likelyIntendedValue` [-479.7, 545.9]). Check: point F maps onto the 27° steering axis to within 2 mm, which confirms X is positive rearward |

Engine-overhaul values were also re-read on the raw pages: cam lobe heights 33.410/33.198 (G.26), valve spring free lengths 36.5/43.1 (G.18), stem protrusion (G.11), guide OD 12 and height 47 (G.15), ring thicknesses (G.35), balancer journal wear limits (G.38), small-end bush 24.000-24.021 (G.40) and shock spring length 234.5-237.5 (D.33). All match.
- `engine.balancer_journals`: the values are **wear limits**, and the label is correct.
- `engine.piston_pin_bore`: the value is the con-rod small-end bush ID. The key name is misleading; the component text is correct.

Torque spot checks: neutral sensor 8 Nm, ignition cover 8 Nm, radiator 7 Nm, rear-frame upper screw 25.5 Nm, front spoke nipple 4.4 Nm. All match the X-tables.

## 3. Part-number rows
- **Every row (1,129) was re-parsed** from `raw/c8-huntervalley/2009_te-sm-ie-610/*.html` with an independent regex, matching ref, part number, description, count and note.
  - 1,129 of 1,129 match.
  - 10 descriptions differ only by collapsed double spaces.
- **29 rows were checked individually:** 22 random (seed 610) plus 8000A5251, 8000A6741, 8000A7909, 8000A8485, 8A00B0844, 8000B0899 and 80B0A3612.
- **17 colour and sprocket rows were checked:** 80C0A4711, 80D096816/15, 80A0A4716, 80A0A4738/39, 80C0A8483, 8000A6154/56/61/62/67/68, 8000A8484, 8A00A4859, 8B00A4859 and 8G0096837. All match.
- **MY2008 vs MY2009** was re-compared from the raw HTML: 35 pages, 1,129 rows each, 0 differences.
- **Year changes:** frame 8A00A7801 → 8A00B0844 and handlebar 800088280 → 80B0A3612 were confirmed in the raw 2007 and 2009 HTML.

### Errors found in `parts.json`
1. **`qty` is not a per-vehicle quantity.**
   - The dealer column is "# On Img", and the cell text is "N on diagram".
   - Where the diagram draws the SM and TE variants under one ref, it double-counts. Examples: FRONT FENDER ×2, COWLING ×2, HEAD LIGHT ×2 and the H4 bulb ×2. WM M/I sections: the SM has **one** 12V-55/60W headlamp bulb.
   - It also double-counts the DAMPER CASE ×2 (one shock) and CHAIN ADJUSTER LH ×2 / RH ×2.
   - It under-counts the clutch drive plates (×2).
   - Fix: added `qtyPerVehicle` on 17 rows, corrected the `partNumberConventions.qty` text, and marked `piecesSM610_sumQty` (1191) as a sum of diagram counts.
2. **41 rows carry KTM-group numbers (10-11 digits) or "MULTI SUPERS".** Examples: 54813008200 "REP.SET PISTON … 2006", 0770291016 "…HUSABERG", 61311053000 battery and 0025060206 screws. These are the dealer's current post-2013 supersessions, not numbers printed in the 2009 Husqvarna catalogue. Each is flagged with `partNoNote`.

## 4. Model / year / generation mix-up hunt
| Check | Finding |
|---|---|
| BR08 spec table: "97x76,4" | Brochure typo. Two OEM manuals give 98; the stored value is 98 |
| BR08 rear disc 240 | Brochure outlier; WM and OM give 220 (stored 220) |
| BR08 feature list ("Marzocchi 50 mm forks", "semi-perimeter frame", "Kokusan") | Applies to the SM 450/510 pages, **not** the 610. Not used anywhere in the data (grep confirmed) |
| WM is 02-2007 (2007 VINs only); OM is the MY2008 issue | Only the rear tyre make differs (MTR 22 vs MTR 01). Recorded |
| DE brochure figures | TE 610 i.e. values (seat 940) are used only as TE comparisons |
| 2010 "SM 610 i.e." | The 2010 c8 index was not saved and now returns 403. The MY2010 row is set `verified: false` |
| A US spec site names a "2009 SM 610R" | Not an OEM designation. Not used |
| Recording links (29) | All resolve (YouTube oEmbed). Only **14 titles confirm the i.e. model**. The other 15 may be the carburettor SM/TE 610 (2000-2006); see `generationCheck` per link |
| KTM-era part numbers | 41 rows flagged (section 3) |

## 5. Side conflicts resolved (important for modelling)
**Orientation rule** (checked against WM pdf 75, a photo captioned "Remove the R.H. side panel" with the bike facing right): a bike that faces right in a photo shows its right side.

| Item | Result | Evidence |
|---|---|---|
| **Silencer** | **LEFT, high confidence** (was medium) | (1) WM E.8 (pdf 103) workshop photo, facing left, with pipes, silencer, chain and side stand on the near side. (2) BR08 img-014, facing left, with chain, sprocket, side stand and silencer; the "SM 610" decal and SACHS label read correctly, so the image is not mirrored. (3) WM D.15 (pdf 75) RH side panel photo: no silencer on the right. (4) Fiche diagram 051023: heat guards on the near (left) side |
| Right-facing studio photos WM A.15 and BR08 img-005 | **Horizontally mirrored left-side photos** | They show the silencer *and* the chain on the near side. Their x/y measurements stay valid (`photo.*` notes corrected); their sides must not be used |
| **Front disc + caliper** | **LEFT, high confidence** (was "one photo") | WM Y.12 (pdf 485): "Inserire dal lato destro il perno ruota … vite (3) sul lato sinistro della forcella", and the SM photo shows screw 3 with the disc and Brembo caliper on that leg. BR08 img-011 faces left, and its lettering is not mirrored |
| `colours.json` image labels | Corrected | Earlier text called img-011 a "right side" view. It is a left-side view, so verification moved from the RIGHT radiator cover 8000A6162 (now `verified: false`) to the LEFT cover 8000A6161 (now `true`) |

## 6. Other corrections
1. **Paid documents (SOURCES.md):**
   - The emanuals "USD 33" is a **subscription** (USD 33/month or USD 197/year), not a per-document price (`raw/shops/p1-p4.html`).
2. **Virex exhaust:**
   - The saved `raw/shops/p11.html` is the shop's 404 page, and the live URL is still 404.
   - The price "EUR 427" was removed. The option is now `status: dead-link`.
3. **GPR Furore Nero:** both shop pages returned 429 on re-fetch. A search snippet gives USD 555 (gprexhaustsdirect) and USD 444.96 (sixty61). The material is described as "matte black aluminum body", which contradicts the stored "black-coated stainless". It is marked unverified.
4. **Catalogue dimensions:** 22 `cat.*` entries had numbers dropped by the first parse. All are now fixed.
   - Screw lengths written `-L10`, `L30` or `-L16`.
   - The bush "D14XD8XD6,25X4", which was stored as [6.25, 4] and is now [14, 8, 6.25, 4].
   - The cam-shim washers "18X12X.0.3-0.6", where the thickness was dropped.
5. **Service data:**
   - Silencer source ref corrected from "13/15" to 15.
   - MY2009 price note now cites the archive dates: 2009-05-22 and 2010-01-15. The pages still say "SM 610IE 2008".
   - New row: front caliper side.
6. **Page labels:** SOURCES.md and the new notes use the printed page labels: pdf 75 = D.15, pdf 485 = Y.12.

## 7. Error rate
| Data | Checked | Wrong value | Wrong or unsupported metadata |
|---|---|---|---|
| Key numbers (manual/brochure) | 43 plus about 15 overhaul and torque values | 0 | 3 rows claimed OM agreement for rake, trail and lock, but the OM has none |
| Catalogue dimensions | 270, by script | 1 materially wrong (bush D14×D8) | 21 incomplete (length or thickness dropped) |
| Part rows | 1,129, by script; 29 + 17 by hand | 0 part numbers or refs wrong | `qty` semantics wrong; 41 supersession numbers unflagged |
| Colours | 2 schemes per year (factory page + price list re-read); 17 allocation rows | 0 | 1 photo-side mislabel (radiator cover R/L) |
| Sides | silencer, front caliper | n/a | silencer understated (medium → high); A.15/img-005 orientation misread |
| Shop / aftermarket | 4 | 1 dead price (Virex) | emanuals subscription price misread as a document price |

The OEM numeric values are reliable. The weak spots were metadata and interpretation: what the quantity column means, image orientation, and shop prices.

## 8. Remaining gaps (unchanged by this pass)
- Not published anywhere public: valve timing degrees, valve head diameters, con-rod length, cylinder inclination, header and silencer dimensions, power and torque curves, and paint codes.
- Only one source each for the swing-arm pivot, footpegs and silencer coordinates. These are photo estimates; the photo is mirrored but correctly scaled.
- Front caliper piston count: read from photos only (looks like a 4-piston radial Brembo). WM A.9 says only "fixed caliper".
- Only 14 of the 29 recordings are confirmed as the i.e. model. None is freely licensed.
