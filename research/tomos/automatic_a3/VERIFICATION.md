# Tomos Automatic A3 / A35 / Colibri: verification pass (verify-automatic_a3, 2026-12-17)

This pass is an independent, adversarial check of the research files in this folder. Each cited source was opened again: the PDF pages were rendered fresh at 110-400 dpi with `pdftoppm`, rather than relying on the researcher's crops. Nothing in the downloads was executed. Downloads were read only through `pdftoppm`/`pdftotext` and `python3 -I` scripts kept in `_scripts/`.

**Scripts** (run in this order):
1. `_scripts/parse_catalogues.py` (patched, see §4)
2. `_scripts/build_parts.py`
3. `_scripts/verify_update.py` (new, idempotent)

Run each as `python3 -I <script> .` from this folder.

**What was added to the JSON:**
- Each checked JSON row now has a `verifierCheck` object: `{by, date, result: verified|corrected|unverifiable, how}`.
- `parts.json`, `service-data.json` and `colours.json` also have a top-level `verification` block.
- `dimensions.json` `totals` now has `verifierChecked` and `verifierResults`.

**Backups:** the files as they were before this pass are in `raw/verify/preverify/` (gitignored).

## 1. Summary

| file | rows checked | verified | corrected | unverifiable |
|---|---|---|---|---|
| service-data.json (176 rows incl. 2 added) | 176 | 167 | 5 | 4 |
| dimensions.json (103) | 100 | 74 | 5 | 21 (scaled from photos or drawings, or aftermarket) |
| parts.json: row sample | 22 (+ 9 more catalogue rows used for service-data) | 9 | 13 (part no. right but name, qty or ref wrong; 1 wrong part no.) | 0 |
| colours.json | 13 factory + 3 added; finishes, decals | all leaflet colour lists | A3ML wheels/mudguards applicability | photo-only colours, Myron's |
| sound-tuning.json | 3 recordings, tuning block | 3 licences | - | dealer prices not re-fetched |

The key numbers (bore/stroke, cc, CR, power, port timing, ratios, torques, bearings, wheels/tyres, wheelbase, L/W/H, weights, colours) all match the documents. These are the errors found:

1. **Generator rating (service-data, `Electrical system (A35/Colibri wiring diagram)`)**: the generator is **12 V 80 W**; 12 V 60 W is the A.C. regulator. Source: WM-A35 pdf p.32 (Colibri) and p.33 (A35), read at 400 dpi: "GENERATOR 12V 80W", "A.C. REGULATOR 12V 60W". **Corrected.**
2. **Port map, lower window**: the earlier text read "lower boost window 10.5 high". On the drawing, 10.5 runs from the dashed datum (base) line to the window *top*. A separate 3.5 gives the gap from the datum to the window bottom, so the window is about 7 mm high. **Corrected.**
3. **Sprint/Targa tyre**: the second tyre is **SAVA B8 26P** (227771), not "BB". Source: p.41 page image. **Corrected.**
4. **Sprint/Targa carburettor**: the factory book also gives **main jet 53 (229827)**, with **54 (217940)** as an interchangeable alternative. So the "#53, secondary" A35 jet is now factory-confirmed. **Corrected/extended.**
5. **RDW type-approval rows**: the `e12*92/61*...` approvals are mid-1990s-and-later EU approvals (e12 = issued by Austria). They cover the A3-type pressed frame with the **A35** engine (commercial names A3, Standard, Luxe, Quadro, Classic). They are not the 1970s-80s A3 engine family the row claimed.
   - Wheelbase 108 in 128 of 136 rows; 8 rows say 164, a data-entry error.
   - Empty mass 45-56 kg for name "A3", up to 59 kg for all type-A3 rows (Quadro E-start).
   - **Applicability corrected** in service-data and in the two RDW dimension entries.
6. **Side-view drawing orientation**: US-BULLET-OM fig. 4 (`..._sideview_RH.png`) faces left, so it shows the **left (chain) side**. Fig. 5 (`..._LH.png`) faces right and shows the **right side** with the exhaust. The file names are kept; the `hp.*` entries now carry `viewSide: "LH (front to the left)"`, and references/README.md is corrected. The hub points (89,338)/(397.5,336) and ground y=411 sit on the hub centres; the x/y hard points are not affected.
7. **A3ML wheels and mudguards depend on market and year**:
   - 1985 factory catalogue (p.36 lists only the 36-spoke wheel) and 1986 export leaflet photo: spoked wheels and chrome mudguards.
   - UK 1984 and UK 1987 leaflets: black cast 6-spoke wheels.
   - UK 1987 A3ML also has a headlamp fairing and red-painted mudguards.

   colours.json and MODELING-SHEET.md had "cast alloy on ML" as a general rule. **Corrected.**
8. **parts.json parser defects** (details in §4):
   - 55 A3 S/L/SL rows were silently dropped.
   - 194 A3 S/L/SL rows had a quantity sitting in `oemName`.
   - 175 Sprint/Targa refs had been misfiled as `variant`.
   - One wrong part number: A3 S/L/SL p.26 **277460 → 217460** (BLATNIK PREDNJI-KROMIRAN, chrome front mudguard).
9. **Snorfiets mapping** (MODELING-SHEET `s1_nl`, "late 1970s"): the KOK-NL-1989 Snorfiets is a late-1980s A3-frame single-speed bike. The same leaflet also shows the ATX 50, which dates from 1988 or later. It is not evidence for a 1970s S1. **Note added.**
10. **Conflict flagged, not resolved**: countershaft bearing 035.031.
    - WM-A35 p.7 lists 035.072 / 035.031 as 6201 12x32x10.
    - Sprint/Targa 2001 p.11 (page image) lists `035031 KROGLIČNI LEŽAJ 6000*10X26X8`.
    - The conflict is recorded in the row's `conflict` field.

Two smaller notes:
- The **KOK-1976** brochure exists here only as the dLib OCR `.txt` (no PDF in raw/). Its rows were checked against that text, not a page image; the researcher's note "read in the document page" overstates this.
- The **Automatic NT** paragraph is internally inconsistent: 40 x 38 mm = 47.8 cm³, but it prints "43 ccm". The re-fetched tomos.si 2004 archive says 48 cm³, 1.3 (1.8) kW at 4500, 43 kg.

## 2. Numbers checked (sample of ≥ 30 key values, all against the page image unless stated)

| # | value | file / key | source re-opened | result |
|---|---|---|---|---|
| 1 | bore 38, stroke 43, 49 ccm | service engine_general | WPB-A3-NL pdf p.6 image ("Boring 38 mm, Slag 43 mm, Cilinderinhoud 49 ccm"); WM-A35 pdf p.4 image ("38 × 43 mm", "49 ccm") | verified |
| 2 | 48.7 cm³ exact | service | IT leaflets (OCR text and IMG-RKFMUU9N p.2 image) | verified |
| 3 | CR 8.5 (A3) / 9.1 (A35) / 6:1 (Snorfiets) | service, dims | WPB p.6; WM p.4; KOK-NL p.2 image "6 : 1"; IT A3 E/N/S "1 : 8,5" | verified |
| 4 | power 1.5 kW @5500 (UK), 1.05 kW @4500 / 1.09 kW @4800 (IT), 1.8 hp @5500 (US), 1.45 kW @5200 + 3.5 Nm @3500 (A35), 1.8 (2.4) kW @5200 (archive) | service | UK leaflet OCR; IT text and image; US-OM p.8 image; WM p.4 image; Wayback tomos.si 2004 re-fetched | verified (WM vs archive conflict kept, both shown) |
| 5 | port timing 50 km/h: exhaust 135°, transfer 94°, intake 180.0°, ignition 20° | service port_timing, dims | WM-A35 pdf p.38 fig. 20 at 300 dpi | verified |
| 6 | port timing 40 km/h: 130° / 88° / 141° / 17° | same | WM-A35 pdf p.39 fig. 21 at 300 dpi | verified |
| 7 | port map: cylinder 67.0, exhaust height 10.0, exhaust roof 34, blowdown 5.5, transfer 7, window width 26.0 | service, dims | WM p.38 at 300 dpi. Scale check: 9.42 px/mm gives 10.1 / 33.4 / 5.3 / 6.9 mm | verified; lower-window wording corrected |
| 8 | ignition 1.5+0.2 mm (A35), 1.8-2.0 mm (A3), 24° (US) | service, dims | WM p.4; WPB p.6; US-OM p.7. Recomputed: 20° ≈ 1.6 mm with r = 21.5, l = 85 | verified |
| 9 | primary 66/17 = 3.8823, 53/24 = 2.4615 | service transmission | WM pdf p.5 image | verified |
| 10 | 72/11; gearbox 25.4117 / 16.1189 | same | WM p.5 | verified |
| 11 | chain 22/26 = 0.846; totals 21.502 / 13.631; 96 rollers | same | WM p.5. Z=26 is drawn on the mainshaft line, Z=22 on the wheel axis | verified |
| 12 | sprockets: A3MS rear Z22 (209.261); US SP Z22 / GM Z24; Sprint gearbox Z26 (209078) and rear Z22 (222586) | service, dims | A3MS p.36 image; US-ERM p.5 image; Sprint p.11 and p.43 crops | verified |
| 13 | chain ½ × 3/16: 90 rollers (A3MS), 91 links (NL), 96 (WM) | dims | A3MS p.36; WPB p.6; WM p.5 | verified |
| 14 | 15 A35 torques (18 / 12 / 15 / 30 / 25 / 80 / 25 / 7 / 6 / 10 / 60 / 35 / 25 / 35 / 32 Nm) | service torque_A35 | WM pdf p.6 image | verified |
| 15 | bearings 6203-C3 ×2, 608, 6201, 6006, 6201-Z; seals 17×35×7, 35×47×7 | service, dims | WM pdf p.7 image | verified (035.031 conflict, see §1.10) |
| 16 | tyre 2¼-16 (044.924), tube 044.925, rim 207.059, 36 spokes, 6001 Z bearings | service, dims | A3MS p.36 image | verified |
| 17 | tyre designation "20 x 2.25 in" and "20 in x 2.00 in" (early NL) | service | US-OM p.7 image; UK leaflets; 1976 text; WPB p.6 image | verified |
| 18 | Sprint tyre 2.25-16 SAVA MC2 31P / B8 26P | service | Sprint p.41 crop | **corrected** (BB → B8) |
| 19 | tyre pressure 1.5 / 2.2 atm | service | WPB p.6; US-OM p.7 | verified |
| 20 | wheelbase 1080 | service, dims | IT text "Passo: 1080 mm" and IT E/N/S image; US-OM p.8 image; RDW 108 cm | verified (RDW applicability corrected) |
| 21 | length 1640, width 620 / 680, height 1020 / 1040 / 1050 | service, dims | WPB p.6; IT texts and image; export leaflet | verified |
| 22 | dry mass 44 (NL, UK 1984, export 1986, IT AR..GB, NL A3 B, 1976 A3), 45 (UK ML 1987, Snorfiets), 47 (UK MS 1986), 43 (IT E/N/S), 42 (NT 1976), 46-52 (US) | service, dims | leaflet texts; KOK-NL image; US-OM p.8 image | verified |
| 23 | Colibri 57 kg; Targa LX / Classic 51 kg | dims | tomos.si 2004 archive re-fetched | verified (Sprint 51 kg is TMS only, not re-opened) |
| 24 | RDW empty mass 45-56 | dims | `_hub/raw/rdw/tomos_type_variants.json` re-aggregated | verified for name "A3"; **applicability corrected** |
| 25 | fork travel 60 (1976) / 70 (US); shock 40; fork spring 215 / 200 | service, dims | 1976 text; US-OM p.7; WM p.48 text | verified |
| 26 | brake drum 90 (+0.5 / -1.5 as printed), wear 90.10; shoes 18 mm; lining 4 / 2.2; 28.8 cm² | service | WM p.49 image (the odd tolerance really is printed); US-OM p.7 | verified |
| 27 | fuel tank 4 l / 0.5 reserve; 4.5 l (NL); 6.7 l (US TT LX / Golden Bullet); 5.4 l (NT) | service, dims | WPB p.6; KOK-NL image; US-OM p.7; 1976 text | verified |
| 28 | gearbox oil 220 cm³ ATF / Donax T6 (A3); 300 cm³ (A35) | service, dims | WPB p.6; 1976 text; WM p.4 | verified |
| 29 | carburettor: Encarwi A85 jet 48 (NL); SHA 14-12 jet 51 (A3MS); SHA 14-12 (Sprint, jet 53/54); SHA 14-12 P (A35 index) | service | WPB p.6; A3MS p.16; Sprint p.19 crop; A35 index p.19 image | verified, jets **extended** |
| 30 | US A3 SP / GM: piston length 50 / 52.5, pipe Ø26 / Ø22 | service, dims | US-ERM pdf p.5 image | verified |
| 31 | cylinder groups 38.010-38.030 / 38.510-38.530; piston D1-D4 tables; ring 0.63 kg; ovality 0.006; HB 195-250 | service | US-ERM pdf p.10 image | verified |
| 32 | A35 piston groups 37.955 / 37.865 / 37.775 (A), 37.965 / 37.875 / 37.785 (B) | service | WM p.37 text layer | verified |
| 33 | piston code 38.0 × 50 and 38.5 × 50; pin 12 mm | dims | Sprint p.7 crop; A35 index p.19 image "BAT D38×50/12 KPL" | **upgraded** to verified (2nd factory source) |
| 34 | base gasket 1.0 mm (223796) | service | Sprint p.7 crop | verified |
| 35 | electrical: 6 V 17 W (A3 NL, 1976), 12 V 28 / 50 / 75 W (US), 12 V 50 W (NL A3 B) | service | WPB p.6; US-OM p.7; KOK-NL image | verified |
| 36 | A35 / Colibri generator | service | WM pdf p.32 / p.33 at 400 dpi | **corrected** 60 → 80 W |
| 37 | 2nd gear at 18-20 km/h (UK), 18 km/h (export) | service | leaflet texts | verified |
| 38 | 7.12 km/h per 1000 rpm in 2nd | dims (derived) | arithmetic re-done | verified (arithmetic only) |
| 39 | tyre OD 520.7 (derived), photo 505, seat height 788 / 800, hard points | dims | no OEM figure exists; the "20 x 2.25" designation implies about 508 mm | unverifiable (tolerance raised to 15 mm on `wheel.tyre.od`) |

## 3. Colours

| entry | check | result |
|---|---|---|
| A3MS UK 1986 blue / red / metalized silver; A3ML UK 1987 blue / red / black | UK leaflet texts | verified |
| IT 1987 A3 AR / AL bianco / silver; BK bianco metallizzato + blu; BS silver-rosso; GB nero | IT leaflet text | verified (BK line break leaves "white and blue" vs "white-blue two-tone" open) |
| NL A3 B metallic rood / Ontario blauw / zwart / wit; Snorfiets bleu-clair / metallic rood / wit | KOK-NL p.2 image ("KLEUR" boxes) | verified; leaflet is undated but c.1988-89 |
| **Added**: IT 1987 A3 E (blue / red swatches, light-blue bike), A3 N (white / dark blue), A3 S (black / white; black bike with gold-coloured wheels) | KOK-A3ENS-IT p.2 image; the swatches are unnamed, so the colour names are the verifier's reading | added |
| **Added**: A35 S / L black cast wheels; A35 SL white wheels, white handlebar, white luggage carrier, white rear shock; A35 L chrome carrier | A35 index p.19 image (223761/762/765/766 "AL ČRNO"; 227662/663 "AL BELO"; 227509; 229023; 227236; 229013) | added |
| **Added**: A3ML wheel and mudguard finish by market | A3MS p.36; 1984 / 1986 / 1987 leaflet photos | added (see §1.7) |
| decals A3MS / ML (217.733, 219.002, 219.001, 219.012); A35 (227767 / 612 / 617, 229002 / 003 / 004) | A3MS text p.24; A35 index image | verified |
| photo-only colours (Colibri 1989, UK 1984), Myron's US years, hex samples | - | unverifiable (photo / secondary) |

No paint codes were found by this pass either.

## 4. Part numbers (20+ row sample) and parser fixes

The sample was drawn with `random.seed(20261217)`: 6 rows from A3MS, then 5 each from A3 S/L/SL, A35 S/L/SL and Sprint/Targa. One extra error was found while reading. Every row was cropped from a fresh page render.

| catalogue | p. | part no. | printed (page image) | JSON before | result |
|---|---|---|---|---|---|
| A3MS-1985 | 18 | 219.626 | 43, Matica / Nut, 1 | same | verified |
| A3MS-1985 | 6 | 031.076 | 22, Matica M 7 / Nut M 7, 4 4 | name raw OCR "MaticaMT NutMT" | corrected (name) |
| A3MS-1985 | 30 | 031.510 | 35, Podložka 8 / Washer 8, 2 2 | same | verified |
| A3MS-1985 | 38 | 031.848 | 5, Vzmetni obroč B 10, 2 | same | verified |
| A3MS-1985 | 16 | 219.594 | 28, Tesnilo / Gasket, 1 | same | verified |
| A3MS-1985 | 28 | 213.487 | 16, Nosilec blatnika - kromiran, – / 1 (ML) | same | verified |
| A3 S/L/SL | 26 | 209783 | 37, KLJUČAVNICA, 1 1 1 | oemName "1" | corrected |
| A3 S/L/SL | 14 | 223027 | 47, VZMET, 1 1 – | oemName "1" | corrected |
| A3 S/L/SL | 6 | 035504 | 9, SKLOPKA RC-081208 (hand-written "prostega teka"), 1 1 1 | garbled | corrected |
| A3 S/L/SL | 26 | 222416 | 1, VEZ VILIČNA SPODNJA - GRUNDIRANA, 1 1 1 | oemName "1" | corrected |
| A3 S/L/SL | 6 | 209004 | 12, ZATIČ, 6 6 6 | oemName "6" | corrected |
| A3 S/L/SL | 26 | **277460** | 38, **217460** BLATNIK PREDNJI-KROMIRAN, 1 1 – | wrong part no. | **corrected** |
| A35 S/L/SL | 10 | 229023 | label "229 023 m. 3"; index: PRTLJAŽNIK BELA / luggage carrier white | same | verified (+ name) |
| A35 S/L/SL | 8 | 219375 | label; index OBJEMKA / clamp | no name | verified (+ name) |
| A35 S/L/SL | 12 | 219254 | label with model marks; index NOSILNA CEV | no name | verified |
| A35 S/L/SL | 8 | 223603 | label; index SESALNO KOLENO / intake elbow | no name | verified (+ name) |
| A35 S/L/SL | 12 | 219255 | label with model marks | - | verified |
| Sprint/Targa 2001 | 25 | 229836 | 10 / 1L, ŠČITNIK DESNI-lakiran / SHIELD RH PAINTED, 1 1 (A, B) | name garbled, qty missing | corrected |
| Sprint/Targa 2001 | 45 | 227448 | 4, NOSILEC ŽARNICE / LAMP HOLDER, 1 ×6 | ref missing | corrected |
| Sprint/Targa 2001 | 23 | 222744 | 11, PREDNJI TEČAJ / HINGE, 1 1 | ref missing (read as variant) | corrected |
| Sprint/Targa 2001 | 13 | 031075 | 22, MATICA M6 / NUT, 1 1 1 1 | same | verified |
| Sprint/Targa 2001 | 35 | 222115 | 34, version "03/01do", DRŽALO KRMILA-ČRNO / HANDLEBAR HOLDER, 2 ×6 | ref and version missing | corrected |

Part numbers were right in 21 of 22 rows; most of the errors were in names, quantities and refs.

Nine more catalogue rows were read on page images for service-data:
- A3MS p.36: 209.261, 207.012, 044.228, 044.924.
- Sprint/Targa: 230260 / 229827 / 217940 (p.19), 222586 (p.43), 209078 and 035031 (p.11), 223747 / 227334 / 223796 (p.7), 229079 / 227771 (p.41).

**Parser fixes in `_scripts/parse_catalogues.py`** (each marked `verify-automatic_a3`):
1. OCR `L` → `1`, and `:` / `.` are now allowed inside part numbers. The A3 S/L/SL scan prints "2L9250" and "2:1.9255", so lines like these had been dropped without trace. A3 S/L/SL rows: 347 → **402**. The rows recovered include fork 219250, 219211, 219255, 219242, 222418, 219244 and 219227.
2. All trailing quantity columns now go to `qtyRaw` (`"1 | 1 | 1"`). The A3 S/L/SL book is Slovene-only, so `oemName` is now null instead of holding the first quantity (wrong in 194 rows).
3. A 1-2 digit token before the part number is now taken as the ref when the ref column is empty. The parser had stored refs such as "11" as `variant`. Sprint/Targa rows with no ref: 295 → **120**.

The 342 rows the researcher had verified are unchanged (checked by diff). parts.json totals are now:
- 1756 rows (was 1701), of which 358 are verified (was 342).
- 917 unique part numbers (was 904).
- 87 A35 rows now carry `indexOcr`: the raw, low-quality OCR of the factory index pp.17-19, as a draft name.

**Known residue:**
- 120 Sprint/Targa rows have no ref; the OCR lost both the ref and the version column on lines that begin with a version code.
- A3 S/L/SL rows whose ref was OCR'd as `;` are still skipped (e.g. 219251).
- OCR names stay garbled unless `verifierCheck` says otherwise.

## 5. Model / year applicability checks

| claim | finding |
|---|---|
| Puch vs Tomos | No Puch data is mixed in. The A3 / A35 / Colibri documents are all Tomos Koper (WM-A35 is headed TOMOS on every page, with a Koper imprint "... D.O.O. KOPER, PROIZVODNJA DVOKOLES" on the back page; catalogues "Tovarna motornih vozil TOMOS Koper"). The Anker Laura engine of the T/TT/N/NT is a separate early engine and is kept apart. |
| A3 vs A35 | Port timing, port map, ratios, torques, bearings and the 9.1 CR are A35/Colibri (reed) data from WM-A35; none is applied to the A3 piston-port engine. The derived 7.12 km/h per 1000 rpm and the sound-clip speed use A35 ratios. That is correct for post-1990 NL bikes but would be wrong for a 1970s-80s A3, whose gear ratios remain **unknown**. |
| A35 vs Colibri (A5) | WM-A35 p.51: same engine family. The frames differ (Colibri has a rectangular tube frame with the engine in the swinging arm). The rows are labelled correctly. |
| Country variants | US SP/GM, IT AR..GB vs E/N/S, NL A3 B vs Snorfiets and UK vs export A3ML are kept separate. Corrections: the A3ML wheels/mudguards (§1.7) and the RDW era (§1.5). |
| A3S/L/SL tyre "17 x 2.25" (TMS) | The catalogue gives 2¼-16 (OCR). The researcher's choice of the catalogue value stands. |
| Snorfiets / S1 | See §1.9. |

## 6. Gaps and paid options (unchanged by this pass)

**Gaps:**
- No paint codes anywhere public.
- No catalogue for Automatic T/TT, N/NT, C, 1 and S1. dvotaktol.com lists Automatic N and A3 catalogues; they were not fetched.
- A3 (pre-A35) gear ratios and port timing.
- Rod length.
- An OEM tyre outside diameter.
- Steering-head and swingarm-pivot coordinates.
- Colibri A5, TX 50 and Revival books are not transcribed.

**Paid / restricted** (see SOURCES.md §G):
- Haynes A3K/A3M/A3MS/A3ML manual (ISBN 9781850108252, out of print).
- German Ersatzteilkatalog, eBay, US$ 49.99.
- A35 engine manual reprint, about US$ 16.95.

## 7. Files touched by this pass

- `VERIFICATION.md`: new.
- `_scripts/verify_update.py`: new.
- `_scripts/parse_catalogues.py`: patched.
- `parts.json`: rebuilt, then marked.
- `service-data.json`, `dimensions.json`, `colours.json`, `sound-tuning.json`: marks and corrections.
- `MODELING-SHEET.md`: rim line, s1_nl line, verification note.
- `references/README.md`: fig. 4 / fig. 5 sides.
- `SOURCES.md`: raw/verify line.
- `raw/verify/`: the Wayback tomos.si archive page and three Freesound pages (gitignored).
- `raw/verify/preverify/` (gitignored): backups.
