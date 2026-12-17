# Yamaha FZ6-S Fazer S1 (target 2005 5VX6): verification pass (verify-yamaha-fz6-fazer, 2026-12-17)

This pass independently re-opened the cited sources and checked the research files in this folder. The sources were the page images in `pages/`, the pdftotext layers in `text/`, the raw CMSNL HTML, the saved Yamaha press HTML, the fiche GIFs and the Commons and press photos. Two aftermarket pages were fetched again.

Corrections and verification marks were applied by `_scripts/verify_update.py`, which is idempotent: `python3 -I _scripts/verify_update.py .`. Text fixes in `MODELING-SHEET.md` and `SOURCES.md` are marked "verifier". Backups of the pre-pass JSON were kept outside the repo.

## 1. JSON validity
All four JSON files parse before and after the pass. All changes are additive or corrections:
- `verified` / `verification` fields on rows that were re-checked.
- An `adversarialPass` block in each file's `verification` object.
- `colourRemarkOriginal` on 14 parts rows.
- 3 new `dimensions.json` entries plus 1 renamed key.

## 2. Key numbers re-checked (51 values, all against the cited page or quote)

| # | Value | Re-checked on | Result |
|---|---|---|---|
| 1–7 | L 2,095 / W 750 / H 1,215 / seat 795 / WB 1,440 / GC 145 / turning 2,800 mm | SM04 p-028 (2-1) image; **OM05 (2005 EU target year) p-082 image** | correct, identical in the EU 2005 OM |
| 8 | Wet 207 kg (USA ex-CAL; CAL 208) | SM04 p-028; OM05 p-082 "207.0 kg" | correct |
| 9 | Dry 187 kg (brochure) vs 186 kg (press) | brochure text; PR03 / PR03a spec tables | both quoted correctly; conflict kept |
| 10 | Front weight 51 % | PR03 + PR03a ("49 % on existing Fazer") | correct |
| 11–14 | Bore × stroke 65.5 × 44.5, 600 cm³, 12.2 : 1, idle 1,250–1,350 | SM04 p-029 image, OM05 p-082, brochure, PR03a | correct |
| 15 | Firing order 1-2-4-3, 180° steps (#2 180°, #4 360°, #3 540°); #1 on the left | SM04 p-089 (3-12) image | correct. Flat-plane crank correctly derived |
| 16–23 | Primary 86/44 = 1.955; final 46/16 = 2.875; gears 37/13, 37/19, 28/18, 32/24, 25/21, 26/24 | SM04 p-036 (2-9) image; OM05 p-083 | correct. Overall ratios and road speeds recomputed: match (234.0 km/h @ 12,000 in 6th also in the club table) |
| 24–25 | Caster 25°, trail 97.5 mm; frame "Diamond" | SM04 p-037 (2-10); OM05 p-083; PR03a (from 24° / 88.6 mm) | correct |
| 26–29 | Rims 17 × MT3.50 / MT5.50; tyres 120/70 ZR17 58W, 180/55 ZR17 73W | SM04 p-037/038; OM05 p-083 | correct |
| 30–33 | Discs 298 × 5 / 245 × 5; caliper bores 30.2 + 25.4 / 38.1 | SM04 p-038 (2-11) | correct |
| 34–37 | Fork 43 mm, 130 mm travel, spring 354.0 mm, oil 0.467 L | SM04 p-039 (2-12) | values correct, **but one key was wrong** (see §4.1) |
| 38–40 | Shock stroke 50 mm, spring 185.0 / 172.0 mm; chain 50V4 × 118 | SM04 p-040 (2-13) | correct |
| 41–43 | Swing-arm 590 mm (from 516.5), fork pitch 210 (from 190), steering lock 35° | PR03a HTML | correct |
| 44 | Crank 10 mm rearward and 5 mm higher than FZS600 | PR03a | correct |
| 45 | 72 kW (97.9 PS) @ 12,000; 63.1 N·m @ 10,000 | PR03, PR03a, brochure ("98 HP") | correct |
| 46 | Red zone from 14,000 r/min | OM04, **OM05**, OM06, OM07 text | correct in all four years |
| 47 | 2005: piston H 5 mm, 15-link limit 239.3 mm, con-rod bolt 15 Nm + 120° | SM05 p-007 / p-008 images | correct. NB SM05 is the **US** 2005 supplement (5VX8/5VX9). The EU 5VX6 parts list shows the same rod change (5VX-11650-00 rod + 5VX-11654-00 bolt) |
| 48 | Pivot shaft 120 N·m (2004) → 125 (2005) | SM04 p-048; SM05 p-008 | correct |
| 49 | FZ6-SA 212 kg wet, 185 kg load; FZ6-N 755 × 1,085 mm, 201 kg | SM06A p-010; SM04N p-009 | correct |
| 50 | Colours 5VX6: A 0865 DPBML / B 0853 DNMB / C 0820 BS4; LGB 0098, SL 0035 | PC 1D5VX-352S1 p-005/006 images | correct |
| 51 | 2005 wheels: SL for DPBML, LGB for DNMB/BS4; 2006+ LGB only | PDF 5VX6 lines 1964–2052; 5VXB, 5VXL, 4P51 text | correct |

Also re-checked:
- **Every row** on torque pages 2-18 (engine, 44 rows) and 2-21 (chassis, 47 rows) against the images. 0 errors.
- The colour tables for 5VXB, 4P51/4P52, 5VXL, 4P53/4P54, 5VX8, 1B31 and 1B39 in the catalogue text layers. All match `colours.json`.
- The club colour sheet for all 13 marketing names.
- All derived arithmetic recomputed: swept volume 599.8, Vc 13.39, offset 38.4, sprocket PCDs 81.37 / 232.63, chain centre distance 686.4, tyre ODs 599.8 / 629.8, BMEP 13.2 bar, piston speed, firing frequencies. All correct.

`service-data.json` now has 390 rows `verified: true` (before: 243) and 179 that are still text-layer only. `dimensions.json` has 80 / 94.

## 3. Parts rows re-checked (22 rows)
A fresh script (scratch, not the researcher's parser) read the raw CMSNL `partReferences` (partCode, quantity, reference) out of the saved HTML of each block. It also located each row in the Yamaha PDF text 1D5VX-352S1.
- **Random 12** (seed 20261217): 93440-10153 ×16, 90105-06557 ×2, 90201-10021 ×6, 95817-06100, 90450-53002 ×4, 90401-10159 ×2, 90149-10006 ×2, 5VX-2830D-00-P4, 90109-06031 ×3, 5VX-2836L-00, 90430-08143, 5VX-W0042-50.
- **Key 10**: header 5VX-14602-00, catalyst 5VX-14740-00, muffler 5VX-14710-00, protector 5VX-14708-10, wheels 5SL-25168-00-35 / 5SL-25338-00-98, tank 5VX-Y2410-30-02, throttle body 5VX-13750-01, front discs 5VX-2581T-00 ×2, frame 5VX-21110-00.
- **Result: 22 / 22 correct** on part number, ref and qty, in both CMSNL and PDF.
- 2007 and 2006 cross-year claims checked in the 5VXL and 5VXB PDFs:
  - 2007 (5VXL): header 4S8-14610-00, O2 sensor 2D1-8592A-00, catalyst 4S8-14740-00, muffler 5VX-14710-01, throttle body 5S3-13750-00.
  - 2006 (5VXB): same header, catalyst and muffler as 2005; throttle body 5VX-13750-02.
  - All correct.

## 4. Errors found and corrected
1. **Wrong key** `chassis.fork.oil_level` = 0.467 L. That is the oil *quantity* per leg. It is now `chassis.fork.oil_quantity`, and a new `chassis.fork.oil_level` = **134 mm** was added (SM 2-12, verified on the image).
2. **Model-year mix-up, frame.** MODELING-SHEET named the 2005 frame 5VX-21110-**08**. That is the **2006 5VXB** frame (-08 / -18). The 2005 5VX6 frame is **5VX-21110-00** (sup. -09), which `parts.json` already had right. The 2007 frame is 4S8-21110-29. Fixed in the sheet.
3. **Mis-described part.** 5VX-2581T-00 (CMSNL "DISC BRAKE ASSY", listed under FRONT BRAKE CALIPER) is the **front brake disc**: Yamaha PDF "DISCO DE FRENO", 2 off. The sheet implied a caliper. The calipers are 5VX-2580T-00 / -2580U-00. Fixed in the sheet and annotated in `parts.json`.
4. **Duplicate exhaust option.** `fz6s1-leovince-lvone-3091` was listed as a separate "race version". 1811-3091 is the Parts Unlimited number for the **same** 8422E: the LeoVince US page reads "Part #: 8422E … Parts Unlimited Part #: 1811-3091". Struck from the table. **The real aftermarket count is 6, not 7.**
5. **Colour over-claim in `parts.json`.** On 14 rows the `colour` field stated a body paint colour for parts without a colour suffix. Those rows are: front fender, upper cowl body, inner panels, side covers, emblem, and both wheels' variant labels. The catalogue only says which bike colour the part is *fitted to*. The -10 versions are shared by the black and the silver bike, and by FZ6-N bikes in several colours, so they cannot be body-matched paint. The field was reworded and the original kept in `colourRemarkOriginal`. The wheel finish itself (SL / LGB) is correctly stated.
6. **Source-type mislabel.** 11 photo-scaled or photo-counted entries carried `source.type: owner-measured`. Changed to `estimated` to match their `tag`.
7. **Missing citations.** The aftermarket rows had no URLs. The URLs were added to SOURCES.md, and the LeoVince weight (5.10 kg, −0.80 kg) and the Two Brothers part numbers were re-confirmed on line.
8. **Unverified identifier.** "RJ07" (frame / VIN family) is not in any downloaded Yamaha document. It appears only in a Commons file name. It is now flagged as unverified in `service-data.json` and `parts.json`.
9. **Cosmetic fixes.** Missing printed page numbers were filled for SM04 chapter-2 rows (2-n = pdf n + 27). The garbled cylinder-head torque string was cleaned up.

## 5. Generation and variant hazards found (not errors in values, but important for modelling)
- **The calibrated side photo is a US 2008 FZ6, which probably has 2007 underpinnings.** In the EU, 2007 (5VXL) kept the S1 body but got the 4S8 (S2-family) frame, header with O2 sensor, and catalyst. The Commons photo shows a **dark-grey frame and black engine covers**. The 2005 press photos (`azul_2005`, `negro_2005`) show a **silver frame, swing-arm and engine**. Use the photo for overall geometry only. Do not use it for finishes, header routing (P13 collector point) or the 2005 frame shape. A caveat was added to every photo-scaled entry.
- **"2007 is still S1"** is true for the bodywork only. SOURCES §0 was corrected.
- **The 5VX6 PDF is the Spain print** (production code 040, SPAIN). The UK bike follows the CMSNL England fiche. The researcher's market-difference notes are correct.
- **Twin outlets.** The fiche drawing (`…_0014_EXHAUST.gif`) shows two round outlet stubs on the **muffler body (ref 11)**, not only on the protector, and the Commons rear photo shows two open pipes with inner tubes. So "twin outlets may be cosmetic" is now **unlikely**. The sheet was updated (2 real outlets from one shell, still not stated in OEM text).
- **Spanish names.** Some rows in the Yamaha Spanish book are mistranslated in the source itself: 4BP-24780-00 seat lock is called "TORNILLO CONTROL DE AIRE", and 5VX-13971-00 fuel pipe is called "ANILLO DE ESPACIADOR". Annotated; the English CMSNL names are authoritative.

## 6. Gaps partly filled
- **Brake-disc bolts:** 5 per disc. Front: M6, 10 × 90109-064G6 for 2 discs. Rear: 5 × M8 90109-08045. Both agree with the SM torque table (front M6 18 N·m, rear M8 30 N·m). PCD and disc ID remain unknown.
- **Battery position:** "under the fuel tank, short of the head pipe" (PR03a), added as `layout.battery_position`.
- **Recordings:** three Freesound searches had been rate-limited ("Not so fast, cowboy": fz600, yamaha r6, sport bike inline 4). Re-run: still **no FZ6 recording**. Only 146428 (BY-NC) and 855305 (R6, CC0) are relevant. The licences of both were re-read on the saved pages: by-nc/3.0 and publicdomain/zero/1.0.

## 7. Error rate
| Data | Checked | Wrong value | Wrong label / metadata |
|---|---|---|---|
| Numeric values (§2 + full torque pages) | ~150 by hand | 0 | 1 key (fork oil level / quantity) |
| Parts rows | 22 | 0 | 14 colour fields over-claimed; 1 part described as a caliper in the sheet |
| Summary text (sheet / sources) | – | 1 year mix-up (2006 frame number given as 2005) | 1 duplicate exhaust row; "2007 still S1" incomplete |

The values in the files are reliable. The errors were in interpretation: labels, the model year attached to a part number, and colour semantics.

## 8. Remaining gaps and doubts
1. Valve timing, rod length, cylinder tilt, ignition advance curve and rev-limiter rpm are not published. The R6 (5SL) service manual might give the rod length, since PR03a says the "crank shaft" is the same as the R6's. Not searched.
2. Pairing of the 4-into-2 header is still unresolved. The fiche drawing does not show which primaries merge.
3. The finish of the non-suffixed variant parts (fender, cowl body -00/-10, tail side covers) needs a close look at the 2005 press photos per colour.
4. The 179 `service-data` rows that are text-layer only are mostly electrical and engine-internal tolerances. They were not re-read on images.
5. Marketing names (Galaxy Blue, Diamond Black, Silver Storm, Blue Stone, …) rest on the club sheet. Only the 2004 three (Silver Tech, Galaxy Blue, Blue Stone) are confirmed in a Yamaha brochure.
6. No dimensioned side drawing exists. The side-view coordinates come from a later US bike; see §5.
