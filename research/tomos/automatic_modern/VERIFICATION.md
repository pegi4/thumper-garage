# automatic_modern: verification log

## A. Adversarial pass (independent verifier, 2026-12-17)

**Method**

- Every cited source was re-opened from the local copy: PDFs via `pdftotext` per page, plus 7 pages rendered to images and read by eye:
  - NL-KAT11 p.16 (220 dpi) and p.17
  - KATALOG-2016 p.18-19
  - TSI-SM45 p.33, TSI-STD p.34, TSI-CXL p.34, TSI-YXL p.37
- Owner's-manual scans (OM-SM p.24, 25, 16, 17; OM-REV p.4, 5, 19) and the tomos.si / tomos.nl / tomosusa HTML text were also re-read.
- Scripts, run with `python3 -I`:
  - `_scripts/verify_adversarial.py` re-checks quotes and a random parts sample; the machine output is `_work/verify_adversarial.json`.
  - `_scripts/apply_verification_fixes.py` applies every correction below. It is idempotent: run it after `build_outputs.py`, because a rebuild would undo the fixes.
  - The pre-fix JSON is kept in `_work/pre_verify_backup/`.
- Each touched JSON record carries `verification: {status: verified | corrected | unverifiable, note}`.
- Rendered pages are in `build/tomos_verify_am/` (not under research/).

**Automated result**

- 1,047 of 1,065 non-derived dimension quotes are found verbatim in their local source text.
- The 18 that are not found are multi-line table cells in KATALOG-2016 / NL-KAT11. All of them were read on the rendered page images and match.
- 141 entries come from page images (OM-SM, OM-REV) or catalogue rows, so a text check does not apply. A sample of them was checked by eye (below).
- Parts: 40 random rows (seed 20261217) were all found on their stated PDF page, with the part number and every qty token in the raw line.

### A.1 Numbers checked (n = 62)

V = verified, C = corrected (JSON fixed), U = unverifiable.

| # | Item | Value(s) in JSON | Re-opened source | Result |
|---|---|---|---|---|
| 1 | Bore x stroke | 38 x 43 mm | OM-SM p.24 image; KATALOG-2016 p.18; NL-KAT11 p.16 (all 11 columns); TSI-WEB12 (10 pages); TUSA-04 | V |
| 2 | Displacement | 49 cc | OM-SM p.24; KATALOG-2016 p.18 "49cc zračno hlajen - dvotaktni"; TUSA-04 | V |
| 3 | Compression Streetmate (US) | 10 (+-1):1 | OM-SM p.24 | V |
| 4 | Compression per NL column | 10.0/6.0 (Flexer XL, Standard, Standard XL, Quadro, Quadro EX); 6.0 (Flexer EX 25, Luxe 25, Luxe EX 25, Pack'R EX, Classic XL); 10.0/8.0 (Revival TS) | NL-KAT11 p.16 image | V. Values correct; 9 quotes were condensed (C: now verbatim) |
| 5 | Compression KATALOG-2016 | 10,0/6,0 (Flexer SM, Standard, Standard XL, Classic XL); 10,0/8,0 (Funtastic) | p.18-19 image | V |
| 6 | Power / torque A55 | 2.3 kW at 5700; 4.7 Nm at 3800 | OM-SM p.24; TUSA-04 Streetmate / Revival TS / Arrow techdata | V |
| 7 | Power 2017 SHA models | EURO 2 1,7 kW / EURO 4 2,3 kW (45); 1,0 kW (25) | si2017 Flexer / Roadie / Standard / Classic / Sprint-Sport text | V. This is not an A55-vs-A52 conflict: each page lists both homologation figures (old conflict 8 reframed) |
| 8 | Revival OM power / torque / top speed | 1.5 kW at 5000; 3.5 Nm at 2800; 30 mph; 20 % | OM-REV p.4 image | Values V. **C: member revival_ts → `revival_a35`**. This is the A35-engine "REVIVAL Standard, Full optional" (Bosna F75, rear 2¾-16), not the A55 Revival TS (16 entries) |
| 9 | Tomos ST 2004 power / torque / weight / tank | 1.8 kW at 5200; 3.5 Nm at 3500; 112.5 lb; 1.05 gal | tomosusa 2004 ST techdata | Values V. **C: member st_lx_a55 → `st_lx_a35`** (no A55 on that page; A35 figures) |
| 10 | Carb Streetmate | 14 mm Dell'Orto PHVA | OM-SM p.24; TSI-WEB12 streetmate-45 | V |
| 11 | Carb NL Quadro / Quadro EX | was "SHA (45) / SHA (25)" | NL-KAT11 p.16 image: "12mm Dell'Orto SHA (45 km/h) 9 mm Dell'Orto SHA (25 km/h)" | C (sizes were dropped) |
| 12 | Carb NL Revival TS | 14 mm PHVA (45) / 10 mm PHVA (25) | image prints "14mm Dell'Orto PHVA 14-12 (45 km/h) 10 mm Dell'Orto PHVA (25 km/h)" | C (verbatim; "14-12" is an editing slip in the brochure) |
| 13 | PHVA jets | MJ 55 (45) / 53 (25); pilot 25; starter 40; atomiser 209 GA; needle A07 | TSI-SM45 p.13; TSI-RACSI carb page (243160, 243159, 243222, 243162, 243106, 243104) | V |
| 14 | SHA main jets | 51 (45) / 49 (25, 20) | TSI-CXL carb ref 2 (212465 col B; 222681 cols C, E) | V |
| 15 | Spark plug A56 / gap | BR8ES (FE80R) / 0.8 mm | TSI-SM45 p.5 ref 23; OM-SM p.25 | V |
| 16 | Wheelbase 1080 / 1115 / 1155 / 1195 | NL-KAT11 per column | NL-KAT11 p.16 image | V |
| 17 | Wheelbase Funtastic | 1160 | KATALOG-2016 p.18 image; TSI-WEB12 funtastic-25 | V |
| 18 | Wheelbase Streetmate | 47 in; 1195 | OM-SM p.25; TSI-WEB12 streetmate-45 | V |
| 19 | Wheelbase Revival (OM) | 1195 | OM-REV p.5 | V (member → revival_a35) |
| 20 | Length | 1640 / 1695 / 1650 / 1826 (NL); 1655 (Funtastic, KATALOG-2016); 1800 (Streetmate, TSI-WEB12); 71 in (OM-SM); 1825 (OM-REV) | same pages | V |
| 21 | Seat height | 780 / 800 / 810 (NL); 790 (Funtastic); 30.3 in (OM-SM); 31 in / 31.5 in (TUSA-04) | same pages | V |
| 22 | Dry mass NL | 52 / 53 / 52 / 53 / 53 / 54 / 59 / 60 / 62 / 64 / 68 kg | NL-KAT11 p.16 image | V (all 11) |
| 23 | Dry mass KATALOG-2016 | 57 / 64 / 64 / 65 / 64 kg | p.18 image | V |
| 24 | Dry mass Streetmate / Revival TS (SI) | 72 / 71 kg | TSI-WEB12 text | V |
| 25 | Dry mass US | 153 lb (OM-SM, empty tank); 143 lb (TUSA-04, TUSA-07); Streetmate R 140; Sprint 106; LX 119 lb | images / HTML | V |
| 26 | Tyres NL (11 columns) | 2.50-16 (Flexer); 2.25-16 (1080 frame); 3.00-12 (Pack'R); 2.5-17 / 3.25-16 (Revival TS) | NL-KAT11 p.16 image | V |
| 27 | Tyres Streetmate | 2.75-17 / 3.25-16 | TSI-WEB12; OM-SM p.25 (2¾-17 / 3¼-16); TSI-SM45 p.31 / 33 (236432, 232718) | V |
| 28 | Tyre Standard 25-XL rear (catalogue) | "1/2-16*42J*MC2.S-TL" | TSI-STD p.34 rendered: the PDF itself prints "'TYRE' 1/2-16"; part 233107 = 2.50-16 (TSI-FLX25 p.29, OBN-FLXXL p.34) | C. `valueInterpreted` = 2 1/2-16 added. **The Standard 25-XL rear tyre is 2.50-16 and the front 2.25-16**, which refines conflict 1 |
| 29 | Tyres TSI-WEB12 Classic XL / Standard pages | 2.5-16 | page text matches, but it is part of the copied Flexer block | C (verified → false) |
| 30 | Tyres tomos.si 2017 Flexer page | 2.25-16 | quote present, but every 2017 16-inch page prints 2.25-16. The Flexer parts catalogues (233107), NL-KAT11 and KATALOG-2016 all say 2.50-16 | C (verified → false) |
| 31 | Tyres Classic XL (catalogue) | 2 1/4-16*38J black/white | TSI-CXL p.32 / 34 (rendered p.34) | V |
| 32 | Rims | 1.50A x 17 front, 1.85 x 16 rear (Streetmate); 1.20 x 16 (Classic XL) | TSI-SM45 p.33 rendered; TSI-CXL p.34 rendered | V |
| 33 | Spokes | L145 x 36 (Streetmate rear); L149 x 36 (Classic XL) | rendered pages | V. Classic XL qty for column E (20 P) was missing → C |
| 34 | Brakes | disc 230 / drum 105 (Streetmate, Revival TS); disc 190 / drum 110 (Funtastic); disc 190 (Youngst'R 236425) | OM-SM p.25; NL-KAT11; KATALOG-2016; TSI-YXL | V |
| 35 | Engine sprocket | Z26 209078 (all); Z20 236345 (Classic XL 20 P) | catalogues p.9 | V |
| 36 | Rear sprocket Streetmate 45 | 31 | **factory**: TSI-SM45 / TSI-REV p.33 "REAR WHEEL Z31 WITH PARTS 2-26 WITHOUT PNEUM." (rendered) | C: source upgraded from aftermarket (MD-A55) to OEM; verified → true; resolves old conflict 6 (the "27T" in MD's text is unsourced) |
| 37 | Rear sprocket Racing | Z26 (45) / Z31 (25) | TSI-RACSI p.32 | V: chain 98 vs 101 rollers is consistent with +5 teeth, so old conflict 7 is resolved |
| 38 | Rear sprocket Youngst'R XL | Z20 / Z31 / Z37 | TSI-YXL p.37 rendered | V |
| 39 | Rear sprocket Classic XL | T22 / T33 / T33 | TSI-CXL p.34 rendered | V. Added derived final-ratio entries (8 new) |
| 40 | Rear sprocket Standard 25-XL / Quadro 25-EX | Z33 (Z22 alternative) | TSI-STD p.34 rendered; TSI-QDR text | V |
| 41 | Chain lengths | 104 (Streetmate); 98 / 101; 95 / 100 / 100; 90 / 95 / 92; 93; 90 | rendered pages | V. 236936 qty "1,309" was dropped: it is 1.309 m of bulk chain → C |
| 42 | Chain 207083 | 90 rollers (Flexer 25-XL, Standard, Quadro books) vs "VERIGA 96 VALJČKOV" (TSI-FLX25) | text | U: real catalogue conflict, kept |
| 43 | Chain slack | was "10-15 mm" | OM-SM _16.jpg (manual p.19): "the chain yields 0.39 inches (10 mm) up or down". The 10-15 mm is the brake-lever figure (Fig. 17). OM-REV p.19: "10 mm up - 10 mm down" | C |
| 44 | Brake lever free play | 10-15 mm | Fig. 17 shows "10-15 mm" and "3 mm" with no caption saying which is free play | U |
| 45 | Service intervals | 300 / 1000 / 2000 / 3000 mi = 2 / 3 / 6 / 12 months (Revival OM) | OM-REV p.19 image | V. Also verified: Streetmate OM p.20 250 / 1.100 / 2.200 / 4.500 mi |
| 46 | Fuel tank NL | 3,5 l (Flexer, Pack'R, Revival TS); 4 l (1080 frame), each with 0,5 l reserve | NL-KAT11 p.16 image | V |
| 47 | Fuel tank TSI-WEB12 Classic XL / Standard | 3,5 l | part of the copied Flexer block (KATALOG-2016 / NL say 4,0 l) | C (verified → false) |
| 48 | Fuel tank US | 0.92 gal (0.13 reserve) OM-SM; 0.92 gal reserve 0.24 (TUSA-04) | images / HTML | V (both as printed) |
| 49 | Oil tank (service row) | listed Funtastic 0.8 l | TSI-WEB12 funtastic-25 "Mešanica"; KATALOG-2016 Funtastic oil tank "/" | C: Funtastic removed. The Racing 0.8 l comes from TSI-WEB12, not NL-KAT11 |
| 50 | Payload Classic XL | 160 kg (NL) / 106 kg (KATALOG-2016) | images | V (both printed so; conflict kept) |
| 51 | Cylinder studs | M7/M6 x 115 | EN books say "M7/M8X115"; TSI-RACSI and TSI-RAC45 "STOJNI VIJAK M7/M6x115"; MYR-A55V "M7/6 x 115"; TF-SMTUNE p.16 | V (M8 is an EN typo; three sources agree) |
| 52 | Tyre pressures | 34 / 37 PSI (OM-SM); 41 / 41 PSI (OM-REV, A35 Revival) | images | V |
| 53 | Suspension travel | 2.8 in / 1.6 in (OM-SM); 70 / 40 mm (OM-REV) | images | V (OM-REV applies to revival_a35) |
| 54 | Max speed, Revival TS on TSI-WEB12 | 25 km/h | page slug is "revival-ts-45" but the content is the 25 km/h version (8,0:1, 10 mm PHVA) | V (note added) |
| 55 | Top speed summary entry | "45/25/20 km/h, 30 mph" | quote was a paraphrase | C (verbatim quote, tagged derived) |
| 56 | RAL similar | M71 9006; S91 / S92 9017; S01 9003 | TSI-CXL / TSI-SM45 colour table | V |
| 57 | Colour code S01 material | baseColor was #1e1e1e (black) for white | colours.json internal | C → #f4f4f4 |
| 58 | Colour Classic XL NL 2011-12 | Zwart; Baby blue | NL-KAT11 text p.13 / 17 | V |
| 59 | Colour Revival TS NL 2011-12 | Blue metallic | NL-KAT11 p.14 text | V |
| 60 | Colour ST 2004 (US) | Classic Black, Laser Red, Ultra Blue | TUSA-04 | V; **C: member → st_lx_a35** |
| 61 | Baby-blue hex | si2017 swatch #3f71c5 | quadro_00.jpg photo is much lighter; the NL-KAT11 p.17 printed swatch samples #66c4dd | C: added `colourCharts.nl2011_swatches` (10 printed swatches, estimated) |
| 62 | Revival TS front tyre | 2.5-17 (brochures) | TSI-REV p.31 lists 236432 "Tire 2.3/4 17" (the Streetmate tyre) | V: conflict kept. The parts catalogue is the strongest evidence for the fitted part, but the brochures disagree |

### A.2 Part-number rows checked (n = 179)

- **Rendered pages, row by row** (139 rows, 4 different catalogues):
  - TSI-SM45 p.33: all 36 rows.
  - TSI-STD p.34: 30 rows.
  - TSI-CXL p.34: 36 rows.
  - TSI-YXL p.37: 37 rows.

  132 rows were correct and 7 were corrected (6 distinct part numbers; 229740 was wrong in both TSI-SM45 and TSI-CXL). The truncated 233107 tyre name on TSI-STD p.34 is printed that way in the PDF; it got an interpretation note only:
  - 229740 and 230952: qty "pair" lost.
  - 236936: qty "1,309" (metres) lost.
  - 232996: name "1", which is really a blank name with qty 1.
  - 236395: name "PNEUM." → "REAR WHEEL Z31 WITH PARTS 2-26 WITHOUT PNEUM.".
  - 232733: column E qty 36 missing.
- **Random sample of 40 rows** (`_work/verify_adversarial.json`): all on their stated page, with part number and qty tokens matching. Examples: 222098, 217313, 232971, 031930, 243141, 230905, 233717, 219871, 044692, 035070, 233729, 223435.

**Systematic fixes after the samples** (32 rows in total, logged in `parts.json → verification`):

- **11 rows: multi-line names re-attached.** The continuation line printed *above* a row belongs to that row, because the cells are bottom-aligned. The parser had glued it onto the previous row. Examples:
  - 237073 "ENGINE 45 km/h-BLACK" had absorbed the name of 230940 "CRANKCASE-CPL (with parts 2-8,18,60,47 and bearings)".
  - Racing 223421 "MOTORNA GRED" had absorbed 227459 "OJNICA KPL-RD…".
  - Also fixed: 243152, 236373, 243151, 227849, 211838, 236730, 237189.
- **Names restored from unparsedLines:** 236395 (×2) and 236839.
- **Quantities restored:** pair / par / PAIR and 1,309 (12 rows).
- **Blank denominations:** 232996 ×2; 243247 ×3 ("CLMP" in TSI-CXL).

Still open: racing45_en bilingual rows keep merged fragments. Use racing_si names instead.

### A.3 Model / year applicability

| Check | Finding |
|---|---|
| Puch vs Tomos | No Puch data in this family. Bore x stroke 38 x 43 and part numbers are Tomos throughout. OK |
| A3 / A35 vs A55 / A52 | **Two mix-ups fixed:**<br>1. The US Revival owner's manual (A35 Revival 2002-04) was filed under revival_ts. Now `revival_a35`, with `crossFamily: automatic_a3`.<br>2. The tomosusa 2004 "Tomos ST" (A35) was filed under st_lx_a55. Now `st_lx_a35`.<br>The P17 hard points stay on revival_ts / streetmate as `estimated`, with a note that the drawing shows the A35 Revival. |
| A56 = A55 naming | Confirmed: TSI-SM45 p.5 "CYLINDER WITH PISTON A56-B CPL" (233711) is the same number Myron's sells as the A55 cylinder |
| A5-type ("A52") top end | Confirmed: TSI-CXL p.5 "CILINDER CPL" 229402, "REED VALVE" 222238, "PISTON 38,0 X 50 mm" 227868, plug Bosna F75. TF-SMTUNE writes "Engine/Cylinder: A52/A55" for the Streetmate, which loosely mixes the names. Factory books fit only A56 to the Streetmate 45 |
| Country / speed variants | The TSI-WEB12 "revival-ts-45" capture is the 25 km/h version. Applicability is otherwise correct per qty column (CXL B/C/E, YXL B/C/D checked on rendered pages) |
| Copied spec blocks | Extended: on the TSI-WEB12 Classic XL and Standard pages, the tank (3,5 l), oil tank ("/") and tyres are also part of the copied Flexer block. On the 2017 pages, "2.25-16" is printed for all 16-inch models, Flexer included |

### A.4 New open questions found while verifying

- **Gearing: A52 vs A55 rear sprockets.** The A5-type ("A52") 45 km/h versions use about 0.77 times the rear sprocket of the A56 / A55 45 km/h versions on the same wheel size:
  - Youngst'R 45: Z20 vs Racing 45: Z26.
  - Classic XL 45: T22 vs Streetmate 45: Z31, adjusted for tyre OD.

  The gearbox parts lists are identical in both books. Either the A52 45 is a different engine tune, or it uses a different primary not shown in the catalogue. This is unresolved and important for the sound/drive simulation.
- **Chain 207083:** 90 rollers (three EN books) vs 96 (SI Flexer book).

## B. Researcher's original checks (kept)


### Automated checks

| Check | Result |
|---|---|
| Every parsed catalogue row's verbatim `raw` line is present in the pdftotext output of its catalogue | **4698 / 4698** across 10 catalogues |
| Unparsed lines kept in `parts.json` -> `catalogues[].unparsedLines` | 67 (address footers, rows without a part number such as "FORK BUTTOM LH") |
| Diagrams linked to assemblies | 157 of 159 assemblies |
| `grep "MAIN JET 55"` in Streetmate 45 catalogue text | 1 hit |
| `grep "PHVA 10"` in Racing SLO catalogue | 1 hit |
| `grep "A56-B"` in Streetmate 45 catalogue | 2 hits (cylinder, piston) |
| `grep "1155 mm"` in NL 2011 catalogue (Pack'R EX wheelbase) | hit |
| `grep "1080 mm"` in tomos.si 2017 Roadie page | hit |
| `grep "57 kg"` in KATALOG-2016 (Flexer SM) | hit |
| `grep "Z=33"` Flexer 25-XL / `SPOCKET Z20` Youngst'R XL / `BRAKE DISC 190` Youngst'R XL | 1 / 1 / 1 hits |

### Visual checks (page images read at full resolution)

| Item | Page | Read value |
|---|---|---|
| Streetmate US OM technical specifications | pages/streetmate_workshop_manual/..._24.jpg, _25.jpg | 49 cc, 38 / 43 mm, CR 10 (+-1):1, 2.3 kW at 5700, 4.7 Nm at 3800, 14 mm PHVA, tank 0.92 gal (0.13 reserve), oil 0.2 gal. Fork travel 2.8 in, shock 1.6 in, 2¾-17 / 3¼-16, disc 230 / drum 105, 34 / 37 PSI, 12 V 80 W magneto, NGK BR8ES 0.8 mm. WB 47 in, L 71 in, dry 153 lb, capacity 340 lb, seat 30.3 in |
| Streetmate OM gearbox oil | _11.jpg (manual p.14) | ATF A or ATF F, approx. 10 fl oz; SAE 30 + LIS 2 grease |
| Streetmate OM chain / levers | _16.jpg (manual p.19) | chain yields 0.39 in (10 mm) up or down; lever figure 10-15 mm and 3 mm |
| Revival US OM specs | pages/revival_owners_manual/Tomosrevivalom004.jpg, 005.jpg | 1.5 kW at 5000, 3.5 Nm at 2800, 30 mph, 20 % grade, starter 12 V 170 W. Tank 1 gal (0.1 reserve), oil 0.2 gal. Travel 70 / 40 mm, 2½-17 / 2¾-16, 41 / 41 PSI. Spark advance 1.5 mm before TDC, Bosna F75 0.8 mm. WB 1195, L 1825, 180 lb, GVW 350 lb |
| Colour tab mapping on tomos.si 2017 | _work/si2017_sheet.jpg | Swatch order matches photo colours for racing-tt (black / lime / orange), quadro (black / baby blue), standard (blue / red), luxe (black / silver), classic (black / mint), flexer (black / blue / ivory) |
| Wheel-scale auto detection | _work/wheel_check.jpg | Front-tyre lines are correct on standard_00, flexer_ex_07 and racing_00. flexer_ex_01 is unreliable (white fender) |

### Conflicts kept side by side (not resolved silently)

1. **Standard / Classic XL tyres.** KATALOG-2016 gives 2,5-16. NL-KAT11, TSI-WEB17 and the Classic XL catalogue (2¼-16 38J) give 2.25-16. Primary: 2.25-16. *Verifier: refined. The Standard 25-XL parts catalogue fits 2¼-16 front and 2½-16 rear (233107), see A.1 #28.*
2. **Classic XL and Standard on tomos.si 2012-16 pages.** These show 1115 / 1695 / 800 mm and 55 kg, identical to the Flexer, which is likely a template copy. They are marked `verified:false` in dimensions.json. *Verifier: confirmed. The tank, oil tank and tyres on those pages are part of the copy too (now also verified:false).*
3. **Classic XL payload.** 160 kg (NL-KAT11), 106 kg (KATALOG-2016) and 98 kg (TSI-WEB17).
4. **Streetmate dry mass.**
   - 72 kg (tomos.si 2012-16)
   - 60 kg (tomos.nl)
   - 143 lb / 65 kg (US 2004/2007)
   - 153 lb / 69 kg (US OM, empty fuel tank)
   - The differences are probably market and equipment related.
5. **Revival TS front tyre.**
   - 2.5-17 (NL-KAT11, Myron's, Revival OM). *Verifier: the Revival OM is the A35 Revival (`revival_a35`), so it is not evidence for the TS.*
   - 2.75-17 (TUSA-04 techdata; and the Revival TS catalogue front tyre row is shared with the Streetmate, "TIRE 2.3/4 17")
   - 2.25-17 (TUSA-07)
6. **Streetmate rear sprocket.** 31T (MD-A55, TF-SMTUNE) vs "27T" (MD-A55 derestriction text, US 30-mph spec?). *Verifier: resolved. The factory catalogue TSI-SM45 p.33 says "REAR WHEEL Z31".*
7. **Racing rear sprocket 45 km/h.** Printed as Z26 with part 209078, which is the engine Z26 number elsewhere. Kept verbatim; verify on the PDF diagram (fiche/racing_si/*zadnje-kolo*). *Verifier: resolved, the Z26 is real. Chain 98 vs 101 rollers for Z26 vs Z31, and sprocket numbers are shared between engine and wheel (236345).*
8. **A55 power.** 2.3 kW (EURO 4 / US) vs 1.7 kW (EURO 2 for the SHA models on the 2017 pages). *Verifier: reframed. The 2017 pages list both EURO 2 1,7 kW and EURO 4 2,3 kW for the same SHA models, so this is a homologation difference, not an engine conflict.*

### Not verified / limits

- The Myron's Mopeds US colour, VIN and price tables are secondary sources (`verified:false`).
- The Marctraider tuning manual is a community source (`verified:false`).
- Hard points in MODELING-SHEET / dimensions.json `estimated` entries come from a schematic owner's-manual drawing (tol 20-50 mm).
- Youngst'R XL engine rows sometimes lack the C-column qty in the text layer.
