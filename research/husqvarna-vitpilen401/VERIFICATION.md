# Husqvarna Vitpilen 401 (Gen 1 2018-23, Gen 2 2024+): verification pass (verify-vitpilen401, 2026-12-17)

This pass checked the research output in this folder against the cited sources, looking for errors on purpose. It did not reuse the researcher's text layers or parsers:

- **Owner's manuals:** all 12 were re-extracted from the raw PDFs with `pdftotext -layout` into a scratch folder.
- **Parts rows:** re-parsed from the saved dealer HTML with `html.parser`. This is a third parser: the build used cell regexes and `verify_update.py` used the `data-part` attribute.
- **RDW:** figures recounted from `raw/rdw/*.json` for every type-approval extension.
- **Brochure:** the media folder was re-extracted page by page.
- **Photos:** press photos, the swing-arm detail photo and fiche diagrams were checked by eye.

| Script | What it does | Run with |
|---|---|---|
| `_scripts/adversarial_verify.py` | the checks; writes `text/adversarial-report.json` | `python3 -I _scripts/adversarial_verify.py <scratch-dir>` |
| `_scripts/adversarial_fixes.py` | the corrections; idempotent (a second run changes no bytes) | `python3 -I _scripts/adversarial_fixes.py` |

Every corrected JSON field carries the tag `[verify 2026-12-17]`. The researcher's own `_scripts/verify_update.py` still passes after the fixes (29/29, 2,681/2,681, 17/17, 9/9). Its earlier results are summarised in §9.

New page renders in `pages/`:
- `ba26-techdata-p134.png`: the BA26 page that prints "Final drive 14:43".
- `mf24-p9.png` and `mf24-p10.png`: media-folder engine and exhaust pages. The existing `mf24-p8.png` turned out to be the "Technology features" page.

## 1. JSON validity
All five JSON files parse before and after the pass. The changes are corrections plus a few additions:

- **New rows and entries:**
  - one `service-data.json` row (Gen 2 wheel design);
  - five `dimensions.json` entries (`drive.sprockets.gen1/gen2`, `drive.chain.links.both`, `wheels.rim.gen1/gen2`).
- **New blocks:**
  - `sound-exhaust.json` `synthParamsProposal`;
  - `parts.json` `verification.adversarialPass`.
- **Totals:** recomputed in `service-data.json` and `dimensions.json`.

## 2. Key numbers re-read from the raw PDFs (64 checks, about 45 distinct quantities)
Pages are PDF pages of the official files (see SOURCES.md §A). "Stored" means the value in the JSON files before this pass.

| # | Quantity | Gen 1 (doc, pdf page → printed) | Gen 2 (doc, pdf page → printed) | Result |
|---|---|---|---|---|
| 1 | Bore | OM18 p.221 → 89 mm | OM24 p.128 → 89 mm | OK |
| 2 | Stroke | OM18 p.221 → 60; OM23 p.120 → 60 | OM24 p.128 → 64; BA26 p.132 → 64 | OK |
| 3 | Displacement | OM18 p.221 → 373 cm³ (89×60 = 373.3) | OM25 p.128 → 398 cm³ (89×64 = 398.1); WEB25 398.6; RDW 399 | OK |
| 4 | Compression | OM18 12.6; OM21 p.237 12.4; OM23 p.120 12.54 | OM24 p.128 12.59 | OK (the edition differences are real prints) |
| 5 | Primary | OM18 p.221 → 30:80 | OM24 p.128 → 33:86 | OK |
| 6-11 | Gears 1-6 | OM18 p.222 → 12:32, 14:26, 19:27, 21:24, 23:22, 25:21 | OM25 p.128 → 12:32 … 25:21; MF24 p.10 "same ratios" | OK |
| 12 | **Final drive** | OM18 p.228, OM23 p.124 → 15:45 | OM24 p.132, OM25 p.132, OMS24 p.134 → 15:45; **BA26 p.134 → "Final drive 14:43"** | **WRONG for Gen 2** (§4.1) |
| 13 | Idle | OM18 p.222 → 1,680 ± 50 | OM24 p.128 → 1,600 ± 50 (BA26 1,550-1,650) | OK |
| 14 | Steering head angle → rake | OM18 p.228 → 65° (rake 25°) | OM24 p.132 → 66° (rake 24°) | OK |
| 15 | Trail | no OEM figure: derived 100.2 ± 8 mm (offset "X=33 mm" from the fiche, which is an assumption) | no OEM figure: 95 mm (1000ps, secondary) | correctly flagged `estimated` |
| 16 | Wheelbase | OM18 p.228 → 1,357 ± 15.5; RDW 136 cm | OM24 p.132 → 1,368 ± 15.5; RDW 137 cm | OK (WEB23 1,368 is a web error, already noted) |
| 17 | Seat height | OM18 p.228 → 835 (ASEAN low 810, OM23) | OM24 p.132 → 820; MF24 p.3 820 | OK |
| 18 | Ground clearance | OM18 p.228 → 170; OM21 p.245 → 145 | no OM value; WEB25 180 | OK |
| 19 | Weight without fuel | OM18 p.229 → 148; OM21 p.245 → 151; RDW 148 (*00) / 151 (*01, *02) / 153 (*03, Euro 5) | OM24 p.132 → 159.37; RDW 158; WEB25 154.5 | OK; WEB25 is the outlier (RDW and OM agree within 1.4 kg) |
| 20 | Tank | OM18 p.227 → 9.5 l | OM24 p.131 → 13 l; MF24 p.7 "13l" | OK |
| 21 | Tyre sizes | OM18 p.230 → 110/70 R 17 54H, 150/60 R 17 66H | OM24 p.132 → 110/70 ZR 17 54W, 150/60 ZR 17 66W | OK |
| 22 | Tyre make | OM18 p.230 → Metzeler Sportec M5 Interact | OM24 p.132 → Michelin Power 6 | OK |
| 23 | Svartpilen tyres / weight | OMS18 p.238 → Pirelli Scorpion Rally STR; p.237 → 150 kg | — | OK (kept as sibling data, not used for the Vitpilen) |
| 24 | Rear disc | OM18 p.228 → 230 | OM24 p.131 → 240; MF24 p.6 | OK |
| 25 | Wheel travel | OM18 p.228 → 142 / 150; OM21 p.244 → rear 142 | OM24 p.131 → 150 / 150 | OK (`rear.wheel.travel.both` covers 2018-19 + Gen 2 only; note added) |
| 26 | Rear caliper | OM18 "single-pot, floating" | OM24 p.131 "single-pot" vs MF24 p.6 / WEB25 "twin-piston" | conflict stands. The MY2024 diagram shows one floating caliper body with one bleeder, and the pads 90113090000 are the Gen 1 part. The piston count cannot be seen. |
| 27 | Fork length | OM18 p.230 → 744 | OM25 p.133 → 753 | OK |
| 28 | Shock length | OM18 p.231 → 304 | OM25 326 (single edition) | OK |
| 29 | Run-in limit | OM18 p.77 → 7,500 | OM24 p.54 → 7,500 | OK |
| 30 | Shift-light range | **no range printed** in OM18-OM23 | OM24 p.48 → RPM2 7,000-10,000 | Gen 1 redline note wrongly used the Gen 2 range (fixed) |
| 31 | Rated-power rpm | RDW noise test 4,500 rpm on all 81 Gen 1 registrations → 9,000 | RDW 4,250 on 9 → 8,500 | OK |
| 32 | Power / torque | WEB21/23 32 kW, 37 Nm; RDW 31 kW (Euro 4) / 32 kW (Euro 5) | MF24 p.9 45 hp / 33 kW / 39 Nm; RDW 33 kW | OK |
| 33 | Throttle body | WEB21/23 Bosch 46 mm; **ride-by-wire now OEM-confirmed** by the MY2018 fiche 28511012044 "ride by wire throttle cpl." | WEB25 Dell'Orto 46 mm; MF24 p.9/p.10 RBW | improved |
| 34 | Stationary noise | RDW 85 dB(A) (*00, 34/34), 82 (*01 1/1; *03 37/37), **\*02: 82 on 7, 85 on 2** | 93 dB(A) @ 4,250 (9/9) | earlier claim "single-valued per approval" was wrong for *02 (note added) |
| 35 | Wheel design | spoked, beige-gray "JAA" rims (fiche 28609001033JAA; photos) | **cast, 6 spokes**: MF24 p.3 and p.6, WEB25 "six-spoke", MY24/MY25 photos | `colours.json` said "10-spoke" (**WRONG**, fixed) |
| 36 | Front disc side | LEFT: MY21 and MY22 left press photos show the disc and the radial caliper on the near side | RIGHT: MF24 p.6 "moved to the right hand side"; MY25 right photo; the MY24 front-left photo shows no left disc | OK |
| 37 | LeoVince weights | GP One 3.62 lb (−0.90), LV-10 2.84 lb (−1.68) re-read: 1.64 / 1.29 kg; OEM silencer 4.52 lb = 2.05 kg | — | OK |
| 38 | Dyno pull ends | Motorcyclist chart ends ≈ 10,150-10,200 rpm (header 41.41 hp @ 8,740) | Cycle World chart ends ≈ 10,400 (header 38.92 hp @ 9,050); its torque trace disagrees with P = T·rpm/5252 below ~5,000 rpm | OK (`validFromRpm` 5,500 is right) |

**Score:** 62 of the 64 scripted checks matched the stored values. The two that did not are both genuine errors in the research:
- BA26 final drive;
- Gen 1 shift-light range.

## 3. Part-number rows
- **All 2,681 rows** were re-found by ref + part number with `html.parser`.
- **49 rows were checked on ref, part number, name and "# On Img" count;** all 49 match:
  - 24 random rows (seed 401) across all three BOMs, among them 90240023005, 28511012044, 60036035250, 93830064000, J900001601200, 90104031000, 96330018033, J300000701600, 90241002000 and 28101001000;
  - the 25 targeted rows below.

| Row | Catalogue / assembly ref | Part no. | Name in the HTML | Check |
|---|---|---|---|---|
| 1 | 2018 exhaust 1 | 28505083000 | Silencer | OK (brushed, photos) |
| 2 | 2018 exhaust 2 | 93805007000 | header cpl. | OK |
| 3 | 2018 exhaust 12 | 93605008000 | catalytic converter cpl. | OK |
| 4 | 2018 exhaust 10 | 93505050000 | premuffler | OK |
| 5 | 2020 exhaust 2 | 94305007031 | PIPE ASSEMBLY A | OK. There is no separate cat row in 2020, so "cat in the header" is an inference |
| 6 | 2020 exhaust 10 | 28105050044 | ASSEMBLY PREMUFFLER | OK |
| 7 | 2020 exhaust 1 | 28605083033 | Silencer PAU | OK (black, photos) |
| 8 | 2024 exhaust 12 | 96305107000 | PIPE ASSEMBLY A | OK (two O2 sensors, refs 9 and 10) |
| 9 | 2024 exhaust 1 | 96305050000 | premuffler assembly | OK |
| 10 | 2018 countershaft 17 | 90833029044 | SPROCKET 15T W. LOCKING PLATE | OK |
| 11 | 2018 rear wheel 22 | 95810051045 | Rear sprocket 45T | OK (HV site: 90510051045 "45 teeth", a supersession) |
| 12 | 2024 countershaft 17 | 96333029014 | SPROCKET DRIVE | OK (14T per kit name and BA26) |
| 13 | 2024 rear wheel 23 | 96310051043 | rear sprocket 43T | OK |
| 14 | 2024 rear wheel 98 | SPA214G433K118B | drivetrain kit 14Z/43Z | OK (the same number is in the 2024 Svartpilen fiche) |
| 15 | 2018 front wheel 1 | 28609001033JAA | Front wheel cpl. beige-gray | OK |
| 16 | 2024 front wheel 1 | A61609001044C1 | KIT FRONT WHEEL | OK |
| 17 | 2024 rear wheel 1 | A61610001044C1 | Rear Wheel Assy. Black | OK |
| 18 | 2018 cover 2 | 28508050000ABB | Spoiler, left, ceramic white | OK |
| 19 | 2020 side trim 2 | 28608050044BGA | SIDE COVER LH ADVE SILVER SATIN+DEC | OK |
| 20 | 2020 side trim 6 | 28108041000KDA | KT17 SEAT COWL LH DARK GALVANO MATT+DEC | OK |
| 21 | 2020 tank-seat 16 | 28108057000BG | HUSKVERNA COVER TOP-ADVENT.SILVER GLOSS | OK as a row; **its meaning was misread** (§4.4) |
| 22 | 2024 cover 2 | A61708062010ACA | PT SIDE LH COVER+DECAL ASLY HSQ V401 CKD | OK |
| 23 | 2024 cover 16 | A61735031000CCB | VITPILEN JU181393 RADTR LH CVR +DCL | OK; this blue-black part was missing from the Gen 2 scheme text (fixed) |
| 24 | 2018 frame 1 | 2850300100030 | frame, black | OK |
| 25 | 2024 frame 1 | 96303001000C1 | FRAME ASLY FRONT JP111113 BLACK GLOSS NG | OK |

**Sprocket rows in every saved catalogue:**
- 15T / 45T / kit 15Z/45Z in Vitpilen MY2018 (both dealer sites), MY2020, MY2023 and Svartpilen MY2018.
- 14T / 43T / kit 14Z/43Z in Vitpilen and Svartpilen MY2024.
- The 2025 Hunter Valley site hides non-stocked rows and shows no sprocket.

## 4. Generation, model and year mix-up hunt

### 4.1 Gen 2 final drive (the main error)
The first build stated that OM24, OM24US, OM25 **and BA26** print 15:45. That is false for BA26.

**Evidence:**
- **BA26**, the MY2026 manual (rewritten "BA" layout, pdf p.134), prints **"Final drive 14:43"** (render: `pages/ba26-techdata-p134.png`).
- **Two catalogues agree** with BA26: the MY2024 Vitpilen and Svartpilen fiches (drive sprocket 96333029014, "rear sprocket 43T" 96310051043, "drivetrain kit 14Z/43Z").
- **The older Gen 2 manuals copy Gen 1 text.** OM24, OM24US, OM25 and OMS24 keep the Gen 1 sentence "Hoses must be used in the tubeless tires on this vehicle" on a bike with cast wheels (OM24 p.132). BA26 drops that sentence and changes the final drive. Their 15:45 is most likely carried over from the Gen 1 template.

**Decision:**
- Gen 2 final drive = **14:43 (3.0714), `verified: true`**: three OEM documents. OM24/OM25 15:45 is kept as the conflict and `previousValue`.
- Gen 2 overall ratios were recomputed: 1st 21.345 (5.40 km/h per 1000 rpm) … 6th 6.724 (17.15 km/h per 1000 rpm).
- The rows in `service-data.json` (secondary ratio + Gen 2 final drive) are rewritten, and there are new `dimensions.json` `drive.sprockets.*` entries.

**Physical cross-check, not proof:** the same 118-link chain on 3 fewer teeth places the axle about 12 mm further back. The OM wheelbase grows by 11 mm (1,357 → 1,368), but the swing arm is new, so this is only a consistency check.

### 4.2 Other mix-ups found

| Finding | Where | Action |
|---|---|---|
| Gen 1 redline evidence used the Gen 2 shift-light range (RPM2 7,000-10,000). Gen 1 OMs print no range | `sound-exhaust.json` gen1 `redlineRpm` note | rewritten. Gen 1 limiter EST 10,200 still rests on the dyno-run end |
| Gen 2 `bore.src` and `sparkPlug.src` cited Gen 1 manuals (OM18-OM21, OM22/23) | `sound-exhaust.json` | sources now cite OM24/OM24US/OM25/BA26 (values unchanged: 89 mm, VR6NEU) |
| Gen 1 `ratedPowerRpm.src` contained Gen 2 text ("45 hp at 8,500 rpm") | `sound-exhaust.json` | removed from the Gen 1 field |
| Gen 2 wheels "black cast 10-spoke" | `colours.json` MY2024 scheme, `MODELING-SHEET.md` | **6-spoke**: MF24 p.3 and p.6 say "6-spoke"; one MF24 bullet says "5-spoke" (typo, outvoted); WEB25 "six-spoke"; photos. New service row and `wheels.rim.gen2` (3.00×17 / 4.00×17, WEB25) |
| Gen 2 swing arm row is named "KIT SWING ARM ASSLY D-390 EL ORG" (KTM 390 Duke naming of a shared part) | `parts.json` 96304030000C1 | `partNoNote`: the colour must come from the photos. The MY24 swing-arm detail photo and the MY25 right photo show it **black** |
| Gen 1 web tables (WEB21/WEB23) print "Wheels: Cast aluminium wheels" and "Handlebar: Steel, tapered Ø 26/22 mm" | raw `hqv-web/model-2021/2023.html` (not stored as data) | web errors. The Gen 1 Vitpilen has spoked wheels and **clip-on halves** (fiche: 2018 "handlebar aluminium" 2850200700030; 2020/23 "HANDLEBAR L/S" 93802001000 + "R/S" 93802001100). Do not import those rows |
| Gen 2 OMs copy the Gen 1 tube note onto cast wheels | `service-data.json` Gen 2 tyre row | note added. Gen 2 Vitpilen tyres are tubeless on cast rims |
| WEB21 rear travel 150 vs OM20/OM21 142 (MY2021) | web vs OM | OM kept (already a conflict row) |
| WEB23 wheelbase 1,368 = Gen 2 value | web | already recorded by the researcher. Confirmed: RDW 136 cm on all Gen 1 approvals |
| Gen 2 weight 159.37 kg is identical in the Vitpilen and Svartpilen OM24 | OM | possibly a shared figure. RDW gives 158 (Vit) / 159 (Svart). Use 158-159 kg; WEB25 154.5 is the outlier |
| 390 Duke data applied to the Vitpilen? | all JSON | none found in numeric data. Catalogue names containing "390 DUKE" are genuine shared parts (piston kit, valve kit, clutch kit) |
| Svartpilen data applied to the Vitpilen? | all JSON | none. The Svartpilen tyres, bar, wheels, rack, screen and belly pan stay in `siblingDifferences` |

### 4.3 Media-folder page citations (wrong pages, values right)
- **The engine and exhaust rows cited "MF24 p.8".** The text is on pdf p.9 (power, throttle body, airbox, plasma coating) and pdf p.10 (gearbox ratios, exhaust). Seat height "p.2" is on pdf p.3. Corrected in `service-data.json` (with `pageNote`), `sound-exhaust.json`, `SOURCES.md` and `MODELING-SHEET.md`.
- **`pages/mf24-p8.png` was described as the engine/exhaust page,** but it is "Technology features". The correct pages are now rendered as `mf24-p9.png` and `mf24-p10.png`.

### 4.4 Colours per year

| Years | Check | Result |
|---|---|---|
| 2018-19 | KTM AG Commons photo: white tank spoilers with yellow pinstripe, dark seat cowl, bronze rims, bronze clutch cover, **brushed** silencer, black frame; fiche ABB / CCB / JAA / 30 | OK. 2019 is still assumed equal to 2018 |
| 2020-21 | MY20 right and MY21 left press photos: silver tank sides, bronze accent line, dark seat cowl, black silencer; fiche BGA / KDA / KDB / JAA | OK, with one correction: "silver gloss **tank top cover**" BG is the **ignition-lock cover**. Its base number 28108057000 is the MY2023 "Ignition lock cover" (BH), and ref 16 is the MY2018 "Cover, ignition lock". Fixed |
| 2022-23 | MY22 right and left photos: white tank, white/light-grey seat cowl, black silencer, bronze rims; MY2023 fiche ABA / BH, Excel-rim alternative | OK. The MY2022 catalogue was not fetched |
| 2024+ | MY24 front-left, MY24 swing-arm detail and MY25 right photos; fiche ACA / AC / C1A / CC / CCB | OK, with three corrections: 6-spoke wheels; the **blue-black CCB radiator covers** were missing from the description; "2024-2026" became 2024-2025, because nothing documents 2026 colours |
| Codes | CCA (Svartpilen) | Name found: the MY2024 Svartpilen fiche prints "BLK BLUE MSHINE" with suffix CCA. Added as an inference for MY2018 |

KDB (MY2020 front fender) is still a name *inferred* from KDA. On the MY21 photo the fender reads mid-grey and lighter on top, which is consistent but not proof.

## 5. Sides (checked again by eye)
- **Front disc + radial caliper:** Gen 1 LEFT (MY22 left crop, caliper behind the left fork foot); Gen 2 RIGHT (MY25 right; MY24 front-left shows no left disc).
- **Silencer outlet:** RIGHT on both generations.
- **Chain:** LEFT.
- **Gen 2 shock:** clearly visible from the right with its white spring (swing-arm detail photo), which is consistent with an off-centre mount biased to the right. The OEM text says only "offset to the side".

## 6. Corrections made (all through `_scripts/adversarial_fixes.py`)

| # | File | Change |
|---|---|---|
| 1 | `service-data.json` | Gen 2 final drive row: 14:43, `verified: true`, BA26 + Svartpilen fiche sources; the secondary-ratio row is limited to Gen 1 |
| 2 | `sound-exhaust.json` | gen2 `finalDrive` 14:43 (with `previousValue`); gen2 `overallRatios` recomputed |
| 3 | `sound-exhaust.json` | Source fixes (gen2 bore and spark plug, gen1 rated rpm); gen1 redline note; gen1 spark-plug edition note; gen1 RBW now fiche-confirmed |
| 4 | `sound-exhaust.json`, `service-data.json`, MD files | media-folder page numbers corrected |
| 5 | `sound-exhaust.json` | new `synthParamsProposal` with `vit401g1` / `vit401g2` (bikes.js field names, every estimate tagged with ±) |
| 6 | `service-data.json` | new Gen 2 wheel-design row; RDW *02 noise note; Gen 2 tyre tube-note; Gen 2-only note on the RPM2 range |
| 7 | `dimensions.json` | new `drive.sprockets.gen1` [15, 45], `drive.sprockets.gen2` [14, 43], `drive.chain.links.both` 118, `wheels.rim.gen2` (WEB25), `wheels.rim.gen1` (Svartpilen sibling, estimated); note on `rear.wheel.travel.both` |
| 8 | `colours.json` | Gen 2 6-spoke wheels, CCB radiator covers, years 2024-2025; BG = ignition-lock cover; CCA name; C1 swing-arm colour warning |
| 9 | `parts.json` | `partNoNote` on the D-390 swing arm and on the three Gen 2 sprocket rows; `verification.adversarialPass` |
| 10 | `SOURCES.md`, `MODELING-SHEET.md` | final-drive text, wheel spokes, page list |

## 7. Error rate

| Data | Checked | Wrong value | Wrong or unsupported metadata |
|---|---|---|---|
| OM key numbers | 64 scripted (≈45 quantities) + 6 MF24 + 10 WEB + RDW all fields | **1**: Gen 2 final drive (the modelling value; it affects gearing, sound pitch per road speed and the chain line) | Gen 1 redline evidence borrowed from Gen 2; 3 Gen 2 `src` fields citing Gen 1 manuals; 8 wrong MF24 page numbers; one mislabelled page image |
| Part rows | 2,681 by script; 49 on all fields | 0 | the D-390 swing-arm name needed a colour warning |
| Colours | 4 schemes, 6 photos, 25 suffix rows | 1 (10-spoke → 6-spoke) | BG part misidentified as a tank cover; CCB radiator covers missing; 2026 assumed without evidence |
| Homologation | 5 approvals, 81 Gen 1 + 9 Gen 2 registrations | 0 | *02 noise "single-valued" was wrong (82 / 85) |
| Aftermarket | 4 LeoVince figures, Akrapovič news quotes | 0 | — |

**Overall:** the OEM numbers are reliable, and every stored value was printed in an OEM document. But the one wrong value is a gearing value that the sim and synth would have used, and it came from trusting the older of two conflicting manual editions.

## 8. Remaining gaps and owner checks
- **Not published anywhere public:**
  - redline / limiter (EST 10,200 Gen 1 / 10,400 Gen 2);
  - valve timing and lift, con-rod length;
  - airbox volume;
  - exhaust pipe ODs and lengths, silencer volumes;
  - lateral (z) exhaust positions;
  - trail (Gen 1 derived, Gen 2 secondary).
- **Still conflicting:** the Gen 2 rear caliper piston count (OM single-pot vs MF24/WEB25 twin-piston).
- **Not fetched:** the MY2019, MY2021 and MY2022 catalogues. They are assumed equal to their neighbours; the photos support 2021 and 2022.
- **Recordings:** no freely licensed recording exists (27 YouTube links, links only).
- **Owner checks, in order of value:**
  1. model year / VIN;
  2. sprocket teeth (for a Gen 2, it confirms 14/43);
  3. a tape-measured right-side photo square to the bike;
  4. exhaust outlet height and offset;
  5. an own audio recording per `research/sounds/RECORDINGS-FRIENDS.md`.

## 9. Earlier internal pass by the researcher (kept for traceability)
`_scripts/verify_update.py` → `text/verify-report.json`. It found and fixed four things before this pass:
1. Gen 1 premuffler position: it sits under the crankcase, x ≈ 0.42-0.97 m (low confidence).
2. The Ø54 / Ø60 clamp positions.
3. Service-data rows that had been split by printed string.
4. Three colour patches that had been sampled off-target.

It also cross-checked:
- **MY2018 catalogue on two dealer sites:** 848/858 identical; the differences are supersessions.
- **MY2020 vs MY2023 catalogues:** 853/886 identical.
- **Dyno curves:** P = T·rpm/5252 holds within 0.8 % (Gen 1) and 1.1 % (Gen 2) above 5,500 rpm.

Those results were re-confirmed by this pass, with two exceptions: its RDW check covered only approvals *00, *03 and the Gen 2 approval (so the *02 noise split was missed), and its 29 OM checks never read the BA26 final-drive line.
