# Colibri / Puch-licence family: adversarial verification (verify-colibri_puch, 2026-12-17)

This pass re-opened the cited sources and checked them against the researcher's JSON.
- **Printed specs:** the page images under `pages/`, the TMS book text in `research/tomos/raw/dlib/brovinsky-2015-motorcycles-from-koper.text` (Appendix Tables 1-2), the live Wikipedia *Norton Commando* page and the live Freesound page.
- **1961 English catalogue:** viewer page images in `raw/dvotaktol/pages/...-T03-T12-en/page/`.
- **1972 obnovi catalogue:** three pdf pages rendered at 150 dpi with `tools/heavy.sh pdftoppm`, saved in `raw/obnovi/verify/` (gitignored).

Changes are applied by `_scripts/verify_update.py`, which is idempotent and is run as `python3 -I _scripts/verify_update.py .`. Each checked JSON row now carries `verification: {by, status, note}`, where status is `verified`, `corrected`, `added` or `unverifiable`.

## 1. Result in one line

The printed-spec transcription is accurate: no wrong numbers were found in about 120 values read against the page. The errors are in metadata and interpretation:
- 1 mislabelled mass (dry instead of with fuel)
- 1 reversed bracket reading (the SR 150 main jet)
- 3 wrong page references (the Puch 1956 programme)
- 1 source that gives only the launch spec for a later model (Norton tyres)
- 1 rim size marked "printed" when it was inferred

The OCR-only rows of the 1972 catalogue (`verified: false`) are much worse than "noisy": on the one page checked, only 2 of 15 printed rows came out fully correct.

## 2. Key numbers checked (sample of 40; each value read on the page image or source text)

| # | Member | Value | Source re-read | Status |
|---|---|---|---|---|
| 1 | Colibri 03/T03/12/T12 | bore 38 / stroke 43 mm / 49 ccm | OM1965 p.9 (viewer 10); LF-COL50-EN p.2; TMS Table 2 | verified |
| 2 | VS 50 | 38 x 43, 49 ccm, CR 6,5:1, ignition 3,5 mm BTDC | LF-VS50 p.6 | verified |
| 3 | 03 / T03 / 12 | CR 6,5:1 | OM1965 p.9 | verified as printed; **conflict added for T03** (below) |
| 4 | T12 | CR 8,5:1 | OM1965 p.9 | verified (conflict with the CAT61 head marked "ε 1:8" kept) |
| 5 | all 1965 | ignition 2,5 mm BTDC; mix 1:25, 5 % while running in | OM1965 p.9 | verified |
| 6 | all 1965 | Bing 12 mm diffuser, needle clip in 2nd groove, main jet 50 | OM1965 p.9; CAT61 viewer 47 (202.191 main jet 50, 202.190 spare 48) | verified |
| 7 | VS 50 / 01-04 | primary 58:16 = 3,63; gears 28:10 = 2,8 / 23:16 = 1,44; final 34:11 = 3,09 | LF-VS50 p.6; LF-COL50-EN p.2 | verified. Derived 31.37 / 16.11 recomputed. |
| 8 | 03 / 12 | overall 31,4 / 16,15 and 31,4 / 13,5 | OM1965 p.10 | verified |
| 9 | T03 / T12 | overall 40,2 / 24,7 / 15,6 | OM1965 p.10 | verified |
| 10 | 03, 12 / T03, T12 | gearbox oil 200 / 300 ccm | OM1965 p.10 | verified |
| 11 | all 1965 | 17 W at 3200 rpm, 6 V; reflector 85 mm; bulbs 15/15 W and 2,4 W; plug W 225, gap 0,5 mm | OM1965 pp.10-11 | verified |
| 12 | all 1965 | fork travel 60 mm, rear 40 mm, head angle 63°, trail 85 mm | OM1965 p.11 | verified |
| 13 | all 1965 | drum 105 mm, lining 25 mm | OM1965 p.11 | verified; **conflict added**: LF-VS50 and LF-COL50-EN print a 90 mm drum |
| 14 | all 1965 | tyre 23" x 2,25, dynamic OD 584 mm, spokes 2,5 x 190 | OM1965 p.12 | verified |
| 15 | all 1965 | tank 5,5 l (incl. reserve) or 8,5 l; lowest seat 830 mm | OM1965 p.12 | verified. The SL text says "navadnega sedeža" (normal seat); the SR text says "(sportsko sedište)". |
| 16 | 03 / T03 / 12 / T-12 | dry mass 55 / 56 / 58; permissible 145 / 145 / 205 | OM1965 pp.13-14 | verified. The header prints "03 T 03" over a single column, so 03 and T03 share it. |
| 17 | same | wheelbase 1160; L 1810, W 725, H 1003; ground clearance 145 / 130 / 130 | OM1965 pp.13-14 | verified |
| 18 | 03 / T03 / 12 / T12 | 2 KS at 6000 (03) / 2,3 KS at 6600; 55 / 60 km/h | OM1965 p.13 | verified |
| 19 | 01-04 (leaflet) | dry 40, operating 44, axle 135 kg; L 1810, W 625, H 990, clearance 140, seat 830 | LF-COL50-EN p.2 | verified |
| 20 | VS 50 | 43 kg with fuel, 135 kg permissible; L 1790, W 625, H 990, clearance 140, seat 830; tank 4,6 l | LF-VS50 p.6 | verified |
| 21 | T03 | TMS 43 kg | TMS Table 2 | **corrected**: the key was `mass.dry`, but TMS prints "43 (with fuel)"; T03 and T13 are separate TMS columns |
| 22 | T13 | 43 kg, 1810 x 625 x 990 | TMS Table 2 | verified (key made `mass.with_fuel`) |
| 23 | Colibri Scooter | 2,3 KM, 3-speed, 12" x 3", 63 kg, 1680 x 580, 50 km/h, 5,5 l | TMS Table 2 | verified |
| 24 | A-OS / A-ON | 49 ccm, 1,8 KM (SR 1,6 KS), 42 km/h, 3 speeds, 2 l/100, 5,5 l / A-ON 2,25 KM, 4-speed foot shift, 48 km/h, 2,2 l | LF-AOS pp.1-2; TMS (A-OS 1972, 38 x 43, 43 kg) | verified. TMS puts the A-OS in the Puch-design engine table, so it is not a new-engine model. |
| 25 | SG 250 | 2 x 45 x 78 twin-piston, CR 6,2, 13,8 HP at 5800 (EN) / 13,8 KS at 5400 (YU, TMS), 2,3 mkg | LF-SG250-EN p.2; LF-SG-YU p.6; TMS Table 1 | verified. "Uniflow" is printed only by Puch: "Doppelkolbenmotor mit Gleichstromspülung" (PUCH-PROG-1956 viewer p.6). Note added. |
| 26 | SG 250 | overall 19,5 / 10,6 / 7,1 / 5,4; 3,50-16; 155 kg ready / 139 dry; 13 l; 1985 x 645 x 920; seat 735 | LF-SG250-EN p.2; LF-SG-YU p.6 | verified. **YU leaflet values added**: seat 710, plugs W 225 T, shock oil 80 cc. |
| 27 | SG 250 | wheelbase | EN, YU, Puch 1956 and TMS all re-read | **unverifiable**: not printed anywhere. The null placeholder is now an explicit `tag: gap`. |
| 28 | SV 175 | 2 x 42 x 62, 172 ccm, CR 6,5, 10 HP at 5800; overall 21,53 / 11,87 / 8,45 / 6,46; 3,25-16 | LF-SV175-EN p.2 | verified. Internal inconsistency noted: 2,1 x 2,93 = 6,15, not 6,46. |
| 29 | SV 175 | wheelbase 1265; L 1925, H 925, W 685; clearance 120; seat 705; 119 kg; 11,5 l | LF-SV175-EN p.2 | verified |
| 30 | SV / SVS (Puch) | lindgrün, 10 PS, 11,7 l / SVS red, 2 carburettors, 11,9 PS | PUCH-PROG-1956 p.5 | verified |
| 31 | RL 125 | 52 x 57, 120 ccm, 5,1 PS, overall 20,4 / 11,6 / 6,6; 3,25-12; drum 125 / 25; travel 70 / 80; 100 kg; 6,75 l | LF-RL125 p.8 | verified. This is a **Puch Werk Freilassing print** (34.536/150/II.56), not Tomos. The manual and TMS print 121 ccm. |
| 32 | SR 150 | 57 x 57, 147 ccm, CR 6,5, 6 PS at 5500, 4,5 mm BTDC | OM-PUCH-ROLLER p.8 | verified as printed. 57 x 57 computes to 145.4 cc (note added). |
| 33 | SR 150 | overall 18,6 / 10,7 / 6,18; primary 17:32 = 1,88; final 14:46 = 3,28 | OM-PUCH-ROLLER p.9 | verified (arithmetic checks) |
| 34 | SR 150 | main jet "85 (SR125: 80)" | OM-PUCH-ROLLER p.9 | **corrected**: the page prints "Hauptdüse 80 (85)" with no model key in that block. On the same page, brackets mean SR[A] 125, which would make the SR 150 jet 80. Now kept as printed and flagged ambiguous. |
| 35 | SR 150 | travel 120 / 90; 7 l; 3,25-12 split rims; pressures 1,25 / 1,6 / 2,0; drum 160 / 20 | OM-PUCH-ROLLER pp.10-11 | verified. Note: the front suspension is a **Schwinggabel** (link fork), not telescopic; the RL has a telescopic fork. |
| 36 | Norton TN 750 | 73 x 89, 745 ccm, 58,5 KM at 6800, 185 kg dry, 14,7 l, 5,7 l/100, 200 km/h, 2210 x 650 | TMS Table 1 | verified |
| 37 | Norton | CR 8.9, 2 x Amal 30 mm, wheelbase 56.75 in (1441 mm), seat 33-34 in | Wikipedia, fetched again | verified (generic Commando data) |
| 38 | Norton | tyres 3.00-19 / 3.50-19 | Wikipedia / TMS | **corrected source**: TMS Table 1 prints them. Wikipedia gives them only as the 1968 launch spec, and says 3.60 / 4.10-19 after the 1969 TT. |
| 39 | T12 (1972) | sprocket z=34 / 31 / 35; chain 94 / 92 rollers; 6002 bearings x 2; 36 spokes 206.716; tyre 044.931 23" x 2,25" | CAT72 pdf 83 and 87 (150 dpi) | verified |
| 40 | Colibri rim | "19 in" | CAT61 viewer 95, 044.507 "Rim protective rubber ribbon 19"" | **corrected tag**: `oem-manual` changed to `derived`. No rim size is printed; 19 in is inferred from the rim tape. |

### Applicability checks (Puch vs Tomos, model vs year)
- **Puch 1956 programme colours** (MS 50 L red / türkis / lindgrün; RL lindgrün with beige wheels; SG black / türkis; SGA sepia-metalisé; SGS red; SV lindgrün; SVS red):
  - These are Steyr-Daimler-Puch (Werk Freilassing, German market) colours of the parent models. `colours.json` now carries an `applicability` field saying so.
  - They are **not evidence** of Tomos-built colours.
  - The MS 50 L and RL text is on viewer **page 4**, not 5. Page refs were corrected in `service-data.json` and `colours.json`. `references/puch_graz_1956_programme_p4.jpg` was added; unlike p5-p7 it is stored already rotated upright.
- **LF-RL125 and OM-PUCH-ROLLER** are Puch documents. Tomos "Galeb" assembly may differ in details. Everything taken from them describes the Puch parent.
- **OM1965 rows copied to `colibri_01_04`** describe the 1965 Colibri 03 (2 KS / 55 km/h, 105 mm drums, 5.5 / 8.5 l tank). The c.1958-61 01-04 leaflet differs: 90 mm drum, 4.6 l tank, 40 / 44 kg. The leaflet values were added as separate rows, so both years are kept.
- **T03 compression:** OM1965 gives 6.5:1 (grouped with 03 / 12). CAT61 1 MP-20 fits cylinder head 203.015 "without decompressor - ε 1:8" to **T03 and T12**; the 03 and 12 get 201.102. Confidence was lowered, an `engine.head` row was added for T03, and a conflict was recorded.
- **T13** is not a column in the OM1965 table. Its 1160 mm wheelbase is an assumption based on the shared frame (note added).
- **MS 50 drawing used for the VS 50 hard points:**
  - The drawing is a Colibri MS 50 with a single sprung saddle. A rear damper strut and swinging fork are visible, so a swing-arm pivot estimate is legitimate.
  - The researcher's axle and tyre pixel coordinates were re-measured and agree (axles about (190, 490) / (855, 480); tyre 330-340 px).
  - The drawing is an advertising line drawing, so "true-scale" is now worded as "near-true-scale" in MODELING-SHEET.
  - Seat and tank points do not apply to the VS 50 S.
- **A-OS / A-ON (1972):** TMS confirms the A-OS uses the 38 x 43 Puch-design engine. For the A-ON (2.25 KM, 4-speed foot shift) no engine data were found, so do not assume Puch-engine parts or tuning kits fit it.
- **Not touched:** `research/tomos/lineup.json` still says "VERIFY" for the SG split-single. The SG-250 EN leaflet ("Single-cylinder, two-stroke, twin-piston engine, Bore: 2 x 45 mm") and Puch 1956 ("Doppelkolbenmotor mit Gleichstromspülung") settle it. The hub owner should update it.

## 3. Part-number rows checked (184 rows compared with the page image)

| Catalogue / page | Rows | Result |
|---|---|---|
| CAT61-EN viewer 95 + 97 (24. Rear wheel, driving chain: refs -, 1-23, 40-47) | 43 | 0 wrong part numbers or quantities. Descriptions of 201.061 and 201.831 were abridged; completed. |
| CAT61-EN viewer 69 (17. Pivoted fork, prop stand) | 24 | 0 errors. Footnote a = "For mopeds with exhaust silencer aside" confirmed; T12 uses only the 228 mm bolt. |
| CAT61-EN viewer 23 + 25 (3. Cylinder and decompressor, refs 12-21) | 22 | 0 errors (203.015 head ε 1:8 for T03 / T12) |
| CAT61-EN viewer 47 (10. Carburettor Bing / SRB, refs 10-26) | 20 | 0 errors |
| CAT61-EN viewer 91 (23. Front wheel, refs -, 1-17) | 21 | 0 errors |
| CAT72 pdf 83 (1 MP-19/2, rear wheel) | 22 | 0 errors. The page has one "Komada" column, so quantities apply to T12 and T12-N. |
| CAT72 pdf 87 (1 MP-19/6, rear wheel / chain) | 14 | 0 errors |
| **CAT72 pdf 21 (1 MP-4/2, clutch release), OCR-only rows** | 15 printed | **Replaced.** The OCR parse had 11 rows. Refs 2 (200.134), 8 (200.136), 9 (200.137) and 14 (200.122) were missing. Refs 7, 11 and 12 were unresolved; they are 200.129, 201.099 and 200.127. Ref 1 had quantity 6 instead of 1, 5 rows had empty quantities, and 031.044 had lost its ref 15 and its "o" mark. All 15 rows are now hand-read and `verified: true`. |

Other parts fixes:
- 7 part numbers had the printed "□" symbol glued onto them (e.g. `032.072□`). The symbol was moved to `mark`.
- `parts.json` has a new `verification` block.

**Consequence for modelling:**
- Trust the 1961 hand transcription and the CAT72 pages marked verified: 47, 51, 55, 61, 77, 79, 81, 83, 85, 87 and now 21.
- Treat every other CAT72 row as a draft. It may be incomplete, and its quantities are unreliable.

## 4. Unverifiable or not re-checked
- **Aftermarket tuning entries:**
  - The maxiscoot product page returns HTTP 403, so its values remain unconfirmed.
  - The other kit entries were already `verified: false` and were not re-fetched.
- **Colour hex values:** none can be verified. No paint codes or colour chips exist in any source. Every scheme has `hexVerified: false`; names and page refs were checked.
- **Rows not re-opened:**
  - `steering.balls` (CAT72 p.61 / CAT61 viewer 73)
  - the front-spoke line on CAT61 viewer 93 (the 198 / 189 conflict stays)
  - the Dell'Orto rows (viewer 49)
  - the P66H / Puch66 history rows
  - the sl.wiki "Colibri Mosco" mention (still `verified: false`)
- **Freesound:** "Old Tomos" #699628 by dibko was fetched again and is CC BY 4.0, 27.9 s, Lokanja vas, Slovenia. The saved pages of #415037, #787922 and #78651 also link to CC BY 4.0.

## 5. Conflicts added to `service-data.json → conflicts` (8 new, 18 total)
1. T03 compression: 6.5:1 (OM1965) vs the ε 1:8 head (CAT61, T03 and T12).
2. Brake drum: 90 mm (1957-61 leaflets) vs 105 mm (OM1965).
3. T12 tank: 13 l in the TMS 1965 column, probably a typo; OM1965 gives 5.5 / 8.5 l.
4. SG 250 plugs (W 235 T1 vs W 225 T), shock oil (75 vs 80 cc) and gross mass (330 vs 325 kg).
5. SR 150 main jet bracket ambiguity.
6. SR 150: printed 147 ccm vs 145.4 cc computed. RL 125: 120 vs 121 ccm.
7. SV 175 top gear: 6.46 overall vs 2.1 x 2.93 = 6.15.
8. Norton tyres: 1968 launch spec vs sizes used after 1969.

## 6. Counts after this pass
- **`service-data.json`:** 320 rows (313 plus 7 added): 297 verified, 7 corrected, 7 added.
- **`dimensions.json`:** 191 values: 161 verified, 6 corrected, 1 added, 1 unverifiable (SG wheelbase gap).
- **`parts.json`:**
  - 1961 catalogue: 559 rows (555 hand-verified).
  - 1972 catalogue: 611 rows (198 verified, 542 with part numbers).
  - 182 rows carry a page-image verification mark from this pass. Two more p.83 rows were read but are marked for the "□" fix.
- **`colours.json`:** 20 schemes, page and applicability fixes only.
