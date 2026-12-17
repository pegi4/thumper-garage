# Aprilia SX 125 (4T): verification pass (verify-aprilia-sx125, 2026-12-17)

This was an adversarial check of the research pass in this folder. Cited sources were opened again: the saved SSM text and page renders, the saved press-release text, the raw MSP and RDW downloads, and the online pages fetched again. I looked for wrong values, wrong model, year or generation, and quotes that do not support the stored number.

**Corrections and marks.** All changes are made by `_scripts/verify_update.py`. Run it with `python3 -I _scripts/verify_update.py .`. It is idempotent.

> **Re-run order:** run it again after any rebuild with `build_data.py` or `build_parts.py`, because those scripts overwrite the marks.

Each checked row now has `verified` plus a `verification` text tagged `[2026-12-17 verify-aprilia-sx125]`.

**Checker scripts (kept outside the project, not needed again):**
- an independent MSP row parser;
- an SSM quote-on-cited-page checker.

## 1. JSON validity
`dimensions.json`, `service-data.json`, `parts.json` and `colours.json` all parse, before and after the pass.

**Fields added:**
- `tag`, `tagNote`, `conflict`, `note` on dimensions;
- `sourceClass`, `conflict` on service rows;
- `qtyMsp`, `qtySource`, `verifierNote` on part rows;
- a top-level `verification` or `verificationPass` block in each file.

**`dimensions.json` source types.** It used two source types, `homologation` and `press`, that are not in the DATA-MODEL tag enum. Every entry now also carries a DATA-MODEL `tag`:
- `homologation` (RDW) maps to `oem-brochure`, with a note that it is manufacturer-declared type-approval data.
- `press` maps to `oem-brochure`, with a note that it is a **secondary** magazine reproduction. Prefer RDW or press-release values.

## 2. Key numbers checked (51 by hand, plus automated sweeps)

| # | Item | Stored | Re-checked against | Result |
|---|---|---|---|---|
| 1-3 | Bore × stroke, cc | 58 × 47, 124.2 | SSM pdf p12 (CHAR-12), text and page render | correct (E4 engine) |
| 4 | Compression | 12.0 ± 0.5 (E4) / 12.0-12.6 (E5) | SSM p12; Visordown 2021 fetched again | correct |
| 5 | Idle | 1900 ± 100 rpm | SSM p12 | correct |
| 6-11 | Gear ratios | 11/33, 15/30, 18/27, 20/24, 25/27, 23/22 | SSM p12; Visordown 2021 lists the same for E5 | correct. `applies` widened to E4 **and E5**: all gearbox-gear fiche part numbers are common to E4 and E5 |
| 12 | RS final drive | 13/60 (RS only) | SSM p12 | correct, and correctly kept out of the SX values |
| 13-14 | SX sprockets | 13 / 62 | Raw MSP HTML: "Pinion Z=13" B044264/1A011741; "Zahnkranz Z=62" 2R000371 on all 10 SX pages; Visordown "13/62" | correct |
| 15 | Primary | 29/69 | Visordown 2021, fetched again; moto-data.net RS4 125 2017-18 "69/29 (2.38)" (same E4 engine) | correct, two agreeing **secondary** sources; no OEM print |
| 16 | Firing interval | 720° | 4-stroke single | correct |
| 17 | Firing frequency | 15.83 Hz at idle, 83.3 / 89.2 Hz at rated power | rpm/120 | correct |
| 18 | km/h per 1000 rpm in 6th | 10.34 | 2.3793 × 0.9565 × 4.7692 = 10.854 overall; 1.870 m rolling circumference | correct. RDW Vmax 110 km/h works out to about 10,300-10,650 rpm, depending on the rolling factor |
| 19-20 | Valve clearance | IN 0.15-0.20, EX 0.20-0.25 | SSM p206 | correct |
| 21-22 | Cam lobe height | IN 31.488, EX 30.864 | SSM p205 | correct |
| 23 | Piston classes M-P | 57.963-57.991 | SSM p214 | correct as printed, but see §4.6 (E4 SX pistons are classed A-D in the fiche) |
| 24 | Head bolts | M8 × 166, ×4, 27 Nm + 90° | SSM p54; fiche AP3ADN000115 "Screw M8X166" qty 4 | correct, and the two documents agree |
| 25 | Main journal classes | 32.480-32.485 / 32.485-32.490 | SSM p194 | correct |
| 26 | Clutch plates | 5 driving, 4 driven | SSM p183; fiche ref 3 qty 5; ref 21 qty 3 + ref 4 qty 1 | correct |
| 27 | Base gaskets | 0.3 / 0.4 / 0.5 mm by protrusion | SSM p217 | correct (the fiche lists only the 0.4 and 0.5 gaskets) |
| 28 | Oil / coolant | 900 cm³ / 0.78 l | SSM p12 | correct |
| 29-34 | Length / width / height / wheelbase / masses (×3 types) | KX1 206/82/114/141 cm, 127/134 kg; KT 208/82/114/143, 127/134; XS 205/82/114/143, 129/136 | My own aggregation of `raw/rdw/voertuigen-sx125.json` (44 SX records) | all correct. The one odd "APRILIA SX125" 2009 record (152 cm wheelbase, a 2-stroke) is correctly excluded |
| 35-37 | RDW noise | 85 / 88 / 86 dB at 5350 / 5000 / 5250 rpm | `raw/rdw/8ys7-d773-sx125.json` joined by registration | correct. Rated rpm = 2 × test rpm, which matches 10,700 / 10,000 / 10,500 |
| 38 | Seat height E4 | 870 | Bennetts 2018, fetched again: "SX125: 870mm / RX125: 905mm" | correct, and it is the SX value |
| 39 | Seat height E5/E5+ | 880 | Visordown 2021, Young Machine 2023/2024/2026 | correct |
| 40 | Wheelbase E5 press | 1425 (RDW 143 cm) | Visordown, Young Machine 2023/2024 ("SX 1425, RX 1430") | correct, not the RX value |
| 41 | Length E5 press | 2075 | Visordown, Young Machine | correct (the RX is 2145) |
| 42 | Kerb mass | 134 (E4/E5), 135 claimed wet (Bennetts), 136 (E5+) | Visordown, Bennetts, Young Machine 2026, RDW | correct |
| 43 | Fuel tank | 7.5 (E4), 7 (E5/E5+), 6.2 (Japan 2023-24) | Bennetts, Visordown, Young Machine 2023/2024/2026 | correct as quoted; the real conflict between sources stays |
| 44-45 | Rims | 2.50 × 17 / 3.50 × 17 | Young Machine 2024, Bennetts, Visordown; fiche 2R000434 "Hinterrad 3.5×17'" | correct |
| 46 | Tyres | 100/80-17, 130/70-17 | PR2019, PR2021 and PR2024 text; fiche 2R000354 / 2R000355 | correct |
| 47 | Discs | 300 front / 220 rear | PR text; fiche 865533 "Brake Disc Ant.D300" | correct. Conflict noted for the rear (§5) |
| 48 | Fork | 41 mm USD, 240 mm | PR2019, PR2021, PR2024, Wide 2018 | correct |
| 49 | Rear travel | 220 (E4) / 210 (E5, E5+) | PR2019 / PR2021 / PR2024 | correct. Conflict noted (§5) |
| 50 | Power / torque | 15 bhp at 10,700 and 8.3 lb-ft at 8,000 (E4); 11 kW at 10,000 and 11.2 Nm at 8,000 (E5); 11 kW at 10,500 and 11.5 Nm at 8,500 (E5+) | Bennetts, Visordown, motorradonline (11.3 → 11.2 Nm, "700 rpm earlier"), PR2024 | correct |
| 51 | Throttle body | 32 mm | Visordown 2021 | correct |

**Colour names** were checked against:
- PR2019 and PR2021 text;
- Wide 2018 and Wide 2022, fetched again;
- Young Machine 2023, 2024 and 2026;
- the MSP "Colour:BLACK DRIFT[Black]" annotations.

**Three reference photos were viewed:**
- 203579_11 is Red Raceway;
- 203579_5 is Rally Tribute;
- 171485_7 is a black and grey MY2020 bike, which is Silver Speedway by elimination.

All three photos show the right side, with the exhaust visible.

**Automated sweeps:**
- All **334 SSM-cited quotes** in service-data.json were found on the exact cited PDF page: 334 of 334, with 0 found on a different page and 0 missing. 19 rows store a derived value (a midpoint, a unit conversion, or a gasket chosen from a range), so the number is not printed in the quote. All 19 were checked by hand and are correct.
- Aftermarket checks:
  - LeoVince 14422EU: 2.55 kg, "-3.03 kg vs the OEM", fits 2021-2024, not road legal. Correct.
  - Giannelli 73831B6KZ: €532.32, types ZD4KXB00 and ZD4KXJA0. Correct.
  - Saved m4tuning page: all 8 E5 codes listed with prices are present.
- **Recordings:** all 8 licences match the saved Freesound pages. The NC clip and the race-crowd clip are correctly marked not shippable.

## 3. Part-number rows

- **25 random SX rows (seed 11).** Each was checked with an independent regex parse of `raw/msp/<variant>/<assembly>.html`: part number, ref, presence on every variant listed in `appliesTo`, no unlisted variants, and quantity. **0 wrong.**
- **13 targeted row groups:**
  - sprockets;
  - front disc and front rim (all variants);
  - rear wheel;
  - tyres and tubes;
  - head and cams, including the part-use pages, which confirm that 1A007103, AP3CBA000675 and AP3CBA000677 are shared by the SX/RX E4 2018 and RS/Tuono 125 E4 2017-18;
  - head bolts;
  - clutch;
  - valve buckets;
  - swingarm;
  - tanks;
  - exhaust;
  - spokes.
- **Quantity source.** `data-dl-quantity` equals the largest option of the order drop-down on 6669 of 6669 rows that have one. The 148 rows without one are "no longer available" parts.
- **Transcription error rate:** 0 of 38+ rows checked.

## 4. Errors and mix-ups found, and what was changed

1. **SX spoke quantities were wrong.** Rows 2R000445, 2R000443, 2R000458 and 2R000459 had qty **1** on every SX page, because MSP pre-fills 1. The same pages list 36 nipples per wheel, and the RX pages give 18 per spoke number. These rows are now **qty 18**, with `qtySource: "derived"` and `qtyMsp: 1` (36 spokes per wheel). No other SX row has a smaller quantity than its RX counterpart.
2. **2018 SX EMEA fiche: likely copy error from the RX catalogue.**
   - The front disc at ref 5 is 865801, which is the RX disc on both RX pages. Every other SX page lists 865533 "Brake Disc Ant.D300", and all press sources give 300 mm.
   - The 2018 SX front rim 2R000463 is likewise the RX-page number. The 2019-2024 SX pages list 2R000442.
   - `verifierNote` was added to both rows. Model the SX with 865533 and 2R000442.
3. **The `yearDifferences` lists were inconsistent.** The build compared (ref, part number) pairs, so parts that changed ref number were reported as E4-only and E5-only at the same time, or as one-generation-only while also being shared. Examples:
   - decals 2H003589 and 2H003590;
   - 2H002335 and 2H002336;
   - heat shield 2B004444;
   - 1A006094;
   - 2B004544.

   11 bad entries in total. The lists were recomputed on a part-number basis over SX pages only. The curated E4→E5 exhaust text now says the heat shield 2B004444 carries over, and that the E5 SX adds muffler protection 2B008170.
4. **2023 colour list.** It said "White Wonder (JP, late 2023)" and "black × silver / black × red". Young Machine of 5 April 2023 actually names Yellow Stark (new), Silver Alien and Red Flash (carried over), and gives no White Wonder. White Wonder is now **2024** only, from the Young Machine 2024 page, shipping from about April 2024. The service-data year-changes text was corrected the same way.
5. **`engine.valve_stem_d` = 4.0 mm** was labelled `oem-manual`. The SSM does not print a stem diameter; it gives only the guide ID 4.012 and stem minimums of 3.96 and 3.95 mm. It is now `derived` with tol 0.05.
6. **E4 piston classes (caveat, not changed).** The E4 SX fiche pistons are 1A0075210**A-D**. The RS/Tuono E4 SSM table gives classes **M/N/O/P**, which match the **E5** SX pistons, 1A0175050M-P. The SSM class diameters are therefore not proven for the E4 SX piston letters. A `verifierNote` was added on the four rows. Bore 58 mm and the fitting clearance are unaffected for modelling.
7. **Press figures were all `verified: false`.** They had not been checked after being read online. 13 dimensions and 21 service rows were fetched again, confirmed, and marked `verified: true` with the quote. They are flagged `SECONDARY` where they come from a magazine.

**No model, year or generation mix-ups were found in the stored SX values:**
- All seat heights, lengths, wheelbases, rims and tyres are the SX figures, not the RX figures.
- No RS 125 chassis figure leaked into SX rows. The RS values (trail 93.6 mm, rear disc 218, rims 2.75 × 17, 14.5 l tank, 13/60 final drive) are kept only as reference rows marked "RS only".
- The 2-stroke SX 125 (54 × 54.5) data is correctly excluded.

## 5. Conflicts recorded (both sides kept, in `conflict` fields)

| Item | Source A | Source B | Use |
|---|---|---|---|
| Rear travel E5/E5+ | PR2021 and PR2024: 210 mm | Young Machine 2026: 220 mm | 210 (220 is the E4 value) |
| Rear disc | PR2019/21/24, Bennetts, Young Machine 2024: 220 mm | Young Machine 2026: 218 mm (the RS SSM also says 218 for the RS) | 220 ± 2 |
| E5+ torque | PR2024: 11.5 Nm at 8,500 | Young Machine 2026: 11.4 Nm | 11.5 |
| RX final drive | Visordown: 13/69 | RX fiche: "L. Zahnkranz 58" (2R000478) | RX only; no effect on the SX |
| E4 vs E5 wheelbase | RDW KX1: 141 cm | RDW KT and XS: 143 cm; no E4 maker figure | RDW as declared |
| Fuel tank | 7.5 l (Bennetts, E4) and 7 l (Visordown, Young Machine 2026) | 6.2 l (Young Machine Japan 2023-24) | 7 l for E5 |

## 6. Error rate

| Data | Checked | Wrong value | Wrong scope or label | Unsupported |
|---|---|---|---|---|
| Numeric values | 51 by hand, plus 334 automated SSM quotes, plus 18 RDW values re-aggregated | 0 | 2: valve stem labelled oem-manual; 2023 colours | 0 |
| Part rows | 38+ | 0 transcription errors | 4 quantity rows (spokes); 2 catalogue copy errors flagged; 11 bad year-difference entries | 0 |

The values are accurate. The weak points were:
- quantity defaults taken from the MSP order field;
- automated year-difference bookkeeping;
- press values that had never been confirmed.

## 7. New findings useful for modelling and sound
- The **E5 head adds a secondary-air (SAS) reed valve**: fiche 1A017197 "Reed Valve", covers 1A020313 and 1A020322, and "Spark Arrester Sheet" 1A017483. The E4 head has none of these. This matters for how the E5/E5+ sounds on overrun, because secondary-air systems can cause exhaust pops when the throttle is closed. That is a general effect of such systems; no SX source documents it.
- From the 2021 data sheet, the **gearbox is unchanged from E4 to E5**: same ratios, and all gear part numbers are common.

## 8. Remaining gaps (unchanged by this pass)
- No SX owner's manual.
- No SX or E5 workshop manual.
- No 2025+ fiche.
- Not published anywhere: rake/trail, redline, valve timing and lift, con-rod length, power curves, paint codes, and exhaust geometry. Exhaust and seat geometry are photo estimates at about ±40 mm.
- The primary ratio rests on two secondary spec listings.
- 14 photo estimates stay `verified: false` by design.

## 9. Paid or blocked items
These are unchanged from `SOURCES.md` §4:
- full-resolution press kit (free press registration);
- eBay manual CD (price not captured);
- RS4 125 blueprint at the-blueprints.com (€12);
- aprilia.com, louis-moto and malossistore return 403.
