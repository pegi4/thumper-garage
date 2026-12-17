# Tomos t14_t15: verification log

## Adversarial verification (verify-t14_t15, 2026-12-17)

The verifier re-opened the cited sources (page images in `raw/render/`, `raw/dvotaktol/`, `references/`; dLib OCR text; the 4L wikitext) and checked **more than 60 numbers and facts** plus **131 parts-catalogue rows on 6 pages**. Every entry in `dimensions.json` and `service-data.json` now carries `verification{status, by, date, method}`. The colours in `colours.json` carry the same object. The statuses are:

| status | dimensions | service-data |
|---|---|---|
| verified (page image re-read) | 52 | 78 |
| verified-ocr (dLib OCR re-read, no readable image) | 14 | 17 |
| corrected | 4 | 12 |
| added by the verifier | 8 | 9 |
| community-text (4L wiki re-read) | 6 | 14 |
| unverifiable (estimates, unchecked catalogue OCR) | 6 | 1 |

**Pipeline.** The JSON is rebuilt by `python3 -I _scripts/build_data.py`, which now ends by running `_scripts/verify_apply.py`. Corrections live in `_scripts/facts.py` (marked `verify-t14_t15`). Parts are rebuilt by `parse_catalogues.py` then `build_parts.py`, with `parts/corrections.json`. Pre-verification copies are in `raw/_verify_backup/`.

### 1. Errors found and fixed

| # | where | was | now | evidence |
|---|---|---|---|---|
| 1 | service `carb.model` colibri_14vn_14 | Bing 1/12/226, main jet 54 | Bing 1/13/11, Ø13 mm, main jet 70, clip 2nd groove | OM14VN p.4: the 1/12/226 / 54 line is in the **Colibri A-ON** paragraph (52 kg, 46 km/h). The 14 VN carburettor is on p.5. |
| 2 | service `gearbox.overall_ratios` / `speed_per_1000rpm` | 14 VN = 14 TLS [40, 21, 14.8, 11.5] / 9.35 | 14 VN: [40, 21, null, **11.6**] / [2.70, 5.10, null, **9.25**] | OM14VN p.6, including the worked example 6 × 9,25 = 55,5 km/h. III is misprinted (24,8 / 2,75), so it is left null rather than borrowing 14 TLS 14,80. |
| 3 | `colibri_15_touring_sport` (merged lineup id) | Colibri 15 (OMC15) values applied to both models; Touring gears "open" | Every row has an `entry.variant` field. 14 Touring rows were added from the factory **Colibri 15/14 Touring leaflet (LFC15T)**. | LFC15T: 15 Touring is CR 10:1, 4.2 KM @ 6500, **5 speeds** ("PET PRESTAV"), 76 km/h, 2.5 l/100, Ø105 lamp and drums, 65/60 mm travel, 2.5×18, 61 kg, 1850×650×1020, Bosna F80. OMC15 "Colibri 15" (5.3 KM, 11:1, 140/125, Ø130, 610 wide, 13/32) is the **Sport**; this matches TMS and the Sport leaflet. |
| 4 | 15 Touring gear count conflict | open | **5** (LFC15T + TMS). The OM14VN row (4) is kept with confidence low. | OM14VN's "Colibri 15 Touring … štiri prestave, 60 kg" matches LFC15T's **Colibri-14 Touring** (4 speeds, 60 kg, 72 km/h). It is probably that model or an early spec. |
| 5 | service `gearbox.speeds` 4 (TMS) | included nl_4l | nl_4l removed; separate WIKI4L row | TMS Table 3 has no 4L. |
| 6 | `drive.chain.pitch`, `gearbox.oil`, `vehicle.length` | nl_4l cited to OMSPRINT / OMC15 / OM14TLS with verified=true | nl_4l moved to WIKI4L rows (verified=false) | Same values are in the 4L wikitext ("Ketting: 1/2 x 3/16", "400 cc SAE 30", "Lengte 1850"). |
| 7 | dims `wheel.tyre` tomos_14tlc 2.75-16 | cited to OMSPRINT (Sprint manual) | cited to BR1976 p.3 ("16" X 2,75") + TMS | The Sprint manual does not cover the 14 TLC. |
| 8 | service `carb.main_jet` / `carb.needle_jet` tomos_14tl_1980 | "group 7 ref 15" / "ref 12" (OCR, unverified) | ref **24** (208.077) / ref **21** (208.076), verified | PC14TL80 p.24 image. The old refs were shifted by the parser bug (§3). |
| 9 | service `carb.main_jet` tomos_90_electronic | ref 19, part no. 213.118 | 213.**548**, verified | PCE90 p.26 image. OCR "213.il8" was normalised to a clean-looking wrong code. |
| 10 | service `drive.chain.links` tomos_14tl_1980 | "group 16 ref 14" | p.48 ref **36** (201.832) | Code located via crossIndex. Same row image-read in PC15SLC80 p.48. |
| 11 | dims `wheel.bearings.rear`, chain links 15 SLC / 90 E | verified=false | verified (044.226 6203-2Z ×1, 044.225 6201-Z ×2; 201.832 92 links; 213.551 89 links) | PC15SLC80 p.46/p.48, PCE90 p.56 images |
| 12 | dims `vehicle.mass` colibri_15_touring_sport | one text row "60 / 65" | Sport 65 (OMC15) and Touring 61 (LFC15T) | see #3 |
| 13 | dims `vehicle.gradeability` 14 TLS | cited to OMSPRINT | note: the 14 TLS 25 % is in BR1976 p.3 and TMS | — |
| 14 | LFPTT77 / LF14TL80 rows | verified=true | verified=false, confidence high, status verified-ocr | Only dLib OCR text exists locally. Both language halves agree, but this file's rule is "verified = read from the page image". |
| 15 | colours.json Colibri 15 | reference images = leaflet covers | inner pages `leaflet_c15sport_003/005`, `leaflet_c15_14touring_004/005` | The covers show riders, not the bike. |

Rows added: 15 SLC generator "Bosch 6 V 19/5 W" (OM15SL "Dodatek" p.003; TN14M says 17 W/5 W, TMS says 12 V/50 W, so there are three figures); 14 TLC fuel consumption 2.4 l/100 (BR1976, TMS); and Colibri 14 Touring 60 kg / 72 km/h (LFC15T).

### 2. Numbers re-checked against the source (sample, more than 60)

V = matches source; C = corrected (see §1); every OM/TN/leaflet number was read on the page image named in `verification.method`.

| fact | models | value | source re-read | result |
|---|---|---|---|---|
| bore × stroke | 14/15 family (TMS rows), 14 VN, 14 TLS, C15, Sprint, 14 M, 15 SLC, PTT | 38 × 43 | TMS p.72-73; OM14VN p.4; OM14TLS p.8; OMC15 p.4; OMSPRINT p.3; TN14M p.4; LFPTT77 | V |
| bore × stroke, cc | 90 Electronic | 48 × 48, 90 cc | BR1976 p.4 (OCR), TMS | V (geometric 86.9 cc) |
| displacement | 14 VN, 14 TLS, C15, Sprint, 14 M, 15 SLC | 49 cm3 | same pages | V |
| compression | 14 VN / 14 TLS / 14 TLC / 14 TL80 / C15 Sport / 15 SL / Sprint / 15 SLC / PTT / 90E | 9 / 9 / 10 / 9 / 11 / 11 / 11 / 11 / 9 / 9.5 | OM14VN, OM14TLS, BR1976, LF14TL80, OMC15, LF15SL73, OMSPRINT, TN14M, LFPTT77, BR1976 | V (10 values) |
| power | 14 VN 3.5 KM@6500; 14 TLS 4.2@6500; C15 Sport 5.3@7300; 15 SL 6@8200; Sprint 6@8200; 14 M 3.1 kW@6500; 15 SLC 4.4 kW@8200; PTT 4.2; 90E 9 KS@7500 | | page images / OCR | V (9 values) |
| torque | 14 VN 41 kpcm@6000; 14 TLS 50@6000; C15 53@7000; 14 M 4.9 J@6000; 15 SLC 5.3 J@8000 | | | V |
| ratios + km/h per 1000 | 14 TLS | 40/21/14.80/11.50; 2.70/5.10/7.75/9.35 | OM14TLS p.9 | V |
| ratios + km/h per 1000 | 14 VN | 40/21/[24,8 sic]/11,6; 9,25 | OM14VN p.6 | **C** |
| ratios + km/h per 1000 | C15 Sport / 15 SL | 43.30/22.65/15.90/12.40/10.75; 2.45/4.68/6.67/8.55/9.85 | OMC15 p.5 = OM15SL p.5 | V |
| sprockets | 14 TLS, 14 VN (+15 Touring per OM14VN) | 14/32 | OM14TLS p.10, OM14VN p.6 | V |
| sprockets | C15 Sport, 15 SLC | 13/32 | OMC15 p.5; OM15SL Dodatek | V |
| chain | 14 VN, 14 TLS, C15, Sprint | 1/2" × 3/16" | OM14VN p.6, OM14TLS p.10, OMC15 p.5, OMSPRINT p.4 | V |
| carb | 14 TLS, 14 VN, PTT | Bing 1/13/11, Ø13, MJ 70 | OM14TLS p.9, OM14VN p.5, LFPTT77 | V (14 VN **C**) |
| carb | C15 Sport / Sprint | Bing 1/18/23, Ø18, MJ 85 / 75, idle 40, float 6.2 g | OMC15 p.4, OMSPRINT p.3 | V |
| ignition timing | 14 VN/14 TLS/14 M; C15/Sprint/15 SLC | 1.5 / 1.3 mm BTDC | OM14TLS p.8, OM14VN p.5, OMSPRINT p.3, OMC15 p.4, TN14M | V |
| points gap / plug gap | 0.35-0.45; 0.5 (C15: 0.6 text, 0.5 figure) | | OM14TLS p.10, OMC15 p.6, TN14M | V |
| plugs | 14 TLS/14 VN Bosch 225 T-1 / Bosna F75; C15/15 SL/Sprint W 260 T1; 14 M F80; 15 SLC F100 | | page images | V |
| tyres | 14 VN/14 TLS/C15/15 SL | 2.50-18, dyn. OD 570, spokes 2.75×178 (14) / ×150 (C15) | OM14TLS p.11, OM14VN p.7, OMC15 p.7, LF15SL73 | V |
| tyres | Sprint / 14 TLC | 2.75-16 | OMSPRINT p.4 / BR1976 p.3 | V (14 TLC source **C**) |
| tyres | 14 M / 15 SLC / PTT / 90E | 2.50-17 F, 2.75-17 R / same / 17×2.75 | TN14M p.4, OM15SL Dodatek, LFPTT77, BR1976 | V |
| wheelbase | 14 M + 15 SLC; PTT 77 | 1160; 1185 | TN14M p.4; LFPTT77 | V |
| L × W × H | 14 VN/14 TLS 1850×660×960; C15 1850×610×930 (drawing) / 960 (text); Sprint 1850×610×960; PTT 1850×810×980; 15 SL 1850×610×960 | | drawings and text | V |
| TMS dims | 14V 1850×650×960; 14TL 1850×650×1020; 15TL 1850×610×950; 14TLC/15SLC 1850×650×1020; Sprint 1850×610×930; 90E 1880×800×980 | | tms-72/73.png | V (TMS ≠ OMSPRINT for Sprint height: 930 vs 960) |
| mass | 14 VN 65; 14 TLS 65; C15 65; 15 SL 65; Sprint 67; 14 M 62 (= LF14TL80 62); 15 SLC 65; PTT 75; 14 TLC 63; 90E 70 | | | V |
| Vmax | 14 VN 68; 14 TLS 70 (BR1976; TMS 72); C15 80; 15 SL/Sprint/15 SLC 85; 14 TL80 72 (14 M 75); PTT 65; 90E 100 | | | V |
| suspension travel | 65/60 (14, PTT, 14 M); 90/60 (C15, 15 SL, Sprint, 15 SLC); 105/60 (90E) | | | V |
| drums | 105 (14 family, 15 Touring); 140/125 (C15 Sport, 15 SL, Sprint, PTT, 90E) | | | V |
| fork / shock oil | 14 VN 80 cm3 SAE 30; C15 110 cm3 SAE 20; shocks 48 ± 1 cm3 | | OM14VN p.7, OMC15 p.7 | V |
| tank | 14 VN 10 l; 14 TLS/C15/15 SL/Sprint/14 M/15 SLC 11 l; PTT 5.5 l; 14V 13 l (TMS) | | | V |
| head angle / trail | 14 VN 65° / 85; C15 63° / 85 | | OM14VN p.7, OMC15 p.7 | V |
| headlamp | 105 (14 family, 14 M); 130 (C15 Sport, 15 SL, 15 SLC) | | | V |

**Not re-measured:** the six drawing estimates (`EST`: scale, C15 wheelbase 1186, seat 820, head-tube top, swingarm pivot, 14M/15SLC scale). They stay `unverifiable` and verified=false.

### 3. parts.json: 6 pages, 131 printed rows, re-read

| page | printed rows | old parser kept | dropped | refs wrong in old data | part-number errors | qty missing (old) |
|---|---|---|---|---|---|---|
| PC14TL80 p.24 (carburettor) | 31 | 21 | 10 (refs 1-9, 25) | **20 of 20** (refs 10-30 numbered 1-20) | 427.053 → **027.053** | 0 |
| PCE90 p.26 (carburettor) | 21 | 18 | 3 (044.584, 215.149, 215.152) | 1 (assembly row) | 213.118 → **213.548**; 215.14 unresolved → 215.144 | 1 |
| PCE90 p.56 (rear wheel) | 24 | 21 | 3 (208.162, 208.119, 206.637) | 0 | M4.969 unresolved → 044.969 | 0 |
| PC15SLC80 p.46 (rear wheel) | 33 | 33 | 0 | 0 | 4 unresolved → 209.741, 206.498, 031.847, 031.124 | 6 |
| PC15SLC80 p.48 (rear wheel) | 7 | 7 | 0 | 0 | 0 | 6 |
| PCC15 p.66 (rear wheel, 1970) | 15 | 12 | 3 (208.183, 208.146, 026.330) | 5 (refs 2-6) + N flag on wrong row | 0 | 12 |
| **total** | **131** | **112** | **19 (14 %)** | **26** | **2 wrong, 6 unresolved** | |

The researcher's estimates do not hold. They said "about 95 % of rows captured" and "about 1 in 60 numbers is clean-looking but wrong". On these pages, 86 % of rows were captured and 2 of 112 numbers were clean-looking but wrong. Where a part number was present and clean it was right 104 out of 106 times.

**Root causes, fixed in `_scripts/`:**
1. **Dropped rows.** `parse_catalogues.py` `REF` allowed at most 12 leading spaces. Right-aligned single-digit refs (1-9) are indented further, so whole rows vanished; this happened mainly at the start of each section. The limit is now 24 spaces, and `B` is read as `8` ("3B"). This recovered **62 rows** across the catalogues (2,366 → 2,428).
2. **Invented refs.** `build_parts.py` wrote a sequence guess into `ref` whenever the OCR ref was missing or more than 4 above the previous one, so one dropped row shifted every later ref. Now `ref` is kept only when the printed ref was read and is in sequence (window 12). Otherwise `ref = null` and the old guess is kept in `refGuess`. **446** catalogue rows now have `ref = null`, mostly PCC15, whose 1970 OCR has almost no refs. Do not build DATA-MODEL item ids from `refGuess`.
3. Every row of the 6 pages above was set from the image through `parts/corrections.json` (`fix`, `add`, `qtyByPage`, new `refByPage`). The refs of p.28 and p.44 were carried over from the researcher's image check, and 213.523 on p.28 got qty 1.

Result: `verified_rows` 67 → **197** (8 pages). Rows 2,861 → 2,923. Distinct part numbers 1,209 → 1,216. Unresolved tokens 114 → 116, because the recovered rows include some unreadable tokens.

**Still open in parts.json.** About 1,980 catalogue rows are not image-checked, 446 refs are null and 981 quantities are missing. PCE90 p.56 prints the quantity column one row low around refs 36-38 (rim 36?); it is kept as printed. PC14TL80 p.24 ref 25 (main-jet gasket) has no part number printed. PCC15 p.66 ref 1 has a handwritten "208.170" above 208.177 (a probable supersession) that is not recorded.

### 4. Model and applicability checks

- **Puch vs Tomos.** All cited documents are Tomos Koper prints (TOZD Tovarna motorjev / Tomos tiskarna). No Puch document is cited. The "Puch MS 50 lineage" note on the pressed-steel frame is interpretation and was not checked.
- **14 TL (1980) vs 14 M.** TN14M covers **14 M** + 15 SLC, not "14 TL". The lineup id merges "14 TL (1980) / 14 M". LF14TL80 confirms 62 kg, 3.1 kW, 9:1, 11 l, 2.2 l/100, 6 V 17/5 W and a tube frame for the 14 TL. Vmax differs: the 14 TL leaflet says 72, the 14 M manual says 75. The 1160 mm wheelbase, the tyre pressures and the torque are 14 M figures; each is marked in `verification.remark`. The 14 TL's 17" tyres are independently confirmed by PC14TL80 044.967 / 044.968.
- **Colibri 15 Touring vs Sport:** see §1 #3/#4. Use `entry.variant`. The lineup could be split into two ids. The verifier did not change `../lineup.json` because it is outside this family directory.
- **14 VN vs Colibri A-ON vs 15 Touring:** OM14VN mixes three models on p.4-7. Rows now follow the paragraph each value is printed in.
- **15 SL (1973 vs 1976).** LF15SL73 shows a pressed-steel frame, 18" wheels and 65 kg. BR1976's "TOMOS 15 SL" block, as read in the OCR, has the same 85 km/h and 6 KS, and its OCR-mixed 16"×2.75 / 67 kg lines belong to the **Sprint** block (checked against the page layout). No 16" 15 SL exists in the data.
- **15 SLC sprocket.** The OM15SL "Dodatek" lists "motor ima verižnik s 13 zobmi" among the parts *changed* from Colibri 15 / 15 SL. Yet OMC15/OM15SL print 13 teeth for the Colibri 15. This is unresolved and noted on the row.
- **Market variants (25/40/45 km/h).** No restricted-market version of this family appears in any cited document; all are YU-spec. The NL 4L is the only export-market row, and it is community data.
- **APN cross-family data found in these manuals** (for the APN workers; not added here): OM14TLS p.8-10 gives the **APN 4 / 4 H** figures: 6.5:1, 2.5 KM @ 5000, 41 kpcm @ 3500, Bing 1/12/226 Ø12 main jet 64, ratios 50 / 26 / 18.50 / 14.30, 12/34 sprockets, 55 kg, Bosna F70. OM14VN p.4/6 gives the Colibri **A-ON** figures: Bing 1/12/226 jet 54, 52 kg, 46 km/h, 12/34 sprockets, 40 cm3 fork oil.

### 5. Conflicts table (updated)

| item | status after verification |
|---|---|
| 15 Touring gears | **resolved: 5** (LFC15T "pet prestav" + TMS); OM14VN "4" probably refers to the Colibri 14 Touring |
| 15 Touring vs TMS dims | TMS prints 1850 × 610 × 960 (Sport figures); LFC15T gives 1850 × 650 × 1020 |
| 15 SLC generator | TN14M 6 V 17/5 W vs OM15SL Dodatek Bosch 6 V 19/5 W vs TMS 12 V 50 W: open |
| Sprint height | OMSPRINT/LF 960 vs TMS 930 |
| 14 TLS Vmax | BR1976 70 vs TMS 72 |
| the rest | as in the researcher log below; all re-confirmed on the images (TMS 14TLS 5-sp, 16" for 14TL80/15SLC, 18" PTT and 136 mm drums are TMS errors or unexplained) |

### 6. Colours
12 of 13 schemes were re-looked at in the cited print and match: brochure 1976 p.3/p.4, Metalia 1973 p.2/p.3, the 15 SL leaflet, and the Colibri 15 Sport and Touring inner pages. The 90 E orange-red scheme was not re-checked, and the 4L colour comes from a video title. The Sprint is called "light blue metallic", but the 1976 brochure print looks mid-blue, so treat the hue as approximate. No factory paint names or codes exist in any source checked. The painted/unpainted frame codes 213.522 (lakiran) and 213.523 were re-read on PC14TL80 p.28.

## Researcher log (kept as written; superseded where the verifier section disagrees)

### parts.json

The OCR text layer of the obnovi.si scans was parsed by `_scripts/parse_catalogues.py` and `_scripts/build_parts.py`. Two pages were checked row by row against the page image:

| page | rows on page | parse before | fixes (parts/corrections.json) |
|---|---|---|---|
| PC14TL80 p.44 (front wheel) | 33 | 31 rows; 1 wrong number (245.763 -> 205.763); qty missing on most rows | 2 rows added (incl. 044.967 Plašč 2,5x17"); qty set for every row |
| PC14TL80 p.28 (frame) | 32 | 30 rows | 2 rows added (206.106 x2, 211.722) |

From these two pages:
- About 95% of rows are captured.
- About 1 in 60 numbers is clean-looking but wrong.
- About a third of rows have no qty.

All other rows have `verified=false`. A part number seen in 2 or more catalogues (563 of 1209 distinct numbers) is a strong confidence signal; see `crossIndex`. The 114 unresolved numbers keep their raw OCR token.

### Data conflicts found (kept as separate entries, factory doc preferred)

| item | conflict | resolution |
|---|---|---|
| 14 TLS gears | TMS Table 3: 5-speed. OM14TLS, Metalia 1973 and BR1976: 4 | 4 |
| 14 TL 1980 / 15 SLC tyres | TMS: 16x2.75. TN14M p.4, PC14TL80 044.967/044.968 and the OM15SL SLC supplement: 2.50-17 / 2.75-17 | 17" |
| 14 VN tyres | TMS: 23"x2.5" | typo; OM14VN gives 2.50-18 |
| 14 TL 1980 / 15 SLC electrics | TMS: 12 V 50 W. TN14M: 6 V 17 W/5 W. PC14TL80: Iskra-Bosch 6 V 20 W/15 W (214.640, 217.232) | 6 V; the 12 V figure probably belongs to a later model |
| 14 TLC / Sprint / PTT front brake | TMS: 136 drum. OMSPRINT and LFPTT77: 140 F / 125 R | the 136 figure is unexplained, possibly a shoe-lining size |
| PTT 77 wheels | TMS: 18x2.5. LFPTT77: 2.5x17 F, 2.75x17 R | 17" |
| Colibri 15 height | OMC15 drawing 930; same manual text 960 | both kept |
| Colibri 15 headlamp | description Ø130; electrics section Ø105 (copied text) | 130 |
| 15 Touring gears | OM14VN: four speeds; TMS: 5 | open |
| 90E tyres | BR1976: 17x2.75 front and rear. PCE90: front 2.5x17 | both kept |
| 90E Vmax | BR1976: 100 km/h; TMS text: 104 | 100 |
| 14 VN tank | OM14VN: 10 l; TMS: 13 l | 10 l (manual) |
| 14 TL 1980 Vmax | LF14TL80: 72; TN14M (14 M): 75 | both kept |
| 14 VN 3rd gear | printed 24.8 / 2.75 km/h | misprint for 14.8 (OM14TLS gives 14.80 / 7.75) |
| Colibri 15 plug gap | text 0.6; figure 0.5 | both kept |

### Drawing calibration checks
- **OMC15 005.jpg.** The length arrow gives 1.650 mm/px and the height arrow 1.623 mm/px, within 1.7% of each other. The wheelbase measured with this scale (1186 mm) matches the PTT 77 factory figure (1185 mm) for the same pressed-steel frame. The front tyre drawn at 604 mm against 570 dynamic OD shows that wheel outlines are drawn about 6% large.
- **TN14M 005.jpg.** The wheelbase-derived scale (2.334) and the tyre-derived scale (2.20) differ by 6%, so hard points on this drawing are ±40 mm.

### Not verified
- Every OCR-derived catalogue fact (jets, chain links, plugs) has verified=false.
- All 4L data comes from a community wiki.
- All colours are observed in scanned print.
