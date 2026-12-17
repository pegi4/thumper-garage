# Aprilia SX 125 (4-stroke, 2018 on): sources

Scope: the 4-stroke, liquid-cooled 125 cc supermoto SX 125 (2018 on), with the RX 125 enduro sibling for comparison. Covered generations:

| Generation | Model years | Emission | Type code | VIN / variant code |
|---|---|---|---|---|
| E4 | 2018–2020 | Euro 4 | RDW `KX1`, approval e1\*168/2013\*00127 | SX `ZD4KXB00…`, RX `ZD4KXJA0…` |
| E5 | 2021–2024 | Euro 5 | RDW `KT`, approval e49\*168/2013\*00062 (ext. 00/01/02) | SX `KTB00`, RX `KTA00` |
| E5+ | 2025 on | Euro 5+ | RDW `XS`, approval e24\*168/2013\*00116 | SX `XSB00`, RX `XSA00` |

The VIN key comes from SSM CHAR-11: `ZD4` = WMI, then the 2-letter model, then the variant. The RS 125 is `KC`; the SX is `KX`.

The 2-stroke SX/RX 125 (2008–2013, 54 × 54.5 mm) is a different bike and is **out of scope**. Several web spec databases (1000ps 2020, ultimatespecs) still carry its figures; they were ignored.

All files under `raw/` are downloads. They are treated as untrusted data and parsed with `python3 -I` scripts kept in `_scripts/`.

## 1. Documents used

| ID | Type | Document | Local copy | Used for |
|---|---|---|---|---|
| SSM | oem-manual (workshop) | Piaggio **Service Station Manual 2Q000273 "RS 125 – Tuono 125 – Euro 4"**, © 2017, 378 pp, born-digital English. Free download: todomecanica.com/component/k2/download/9138_d210b1ff9ab222a70e64d68316ca71db.html | `raw/todomecanica-9138/rs125-tuono125-e4-ssm.pdf`; text in `text/ssm-rs125-tuono125-e4-2Q000273(.paged).txt`; page renders in `pages/` | Engine data (CHAR-11..13), 48 engine torques plus 183 RS-chassis reference torques (CHAR-14..56), overhaul data (ENG-183..222), electrics, maintenance |
| MSP | dealer-fiche (official catalogue reproduction) | motorcyclespareparts.eu, Aprilia off-road. 12 variant-years crawled: SX E4 EMEA 2018, SX E4 EU 2018/2019/2020, SX E4 ASIA 2019, SX E5 EU 2021/2022/2023/2024, SX E5 ASIA 2021, RX E4 EU 2018, RX E5 EU 2021 | `raw/msp/<variant>/<assembly>.html` plus `img/` | parts.json (41 assemblies), fiche/ (112 unique diagrams), sprocket teeth, E4→E5 changes, decal kits, colour suffixes |
| MSP-partuse | dealer-fiche | "fits" pages for 1A007103 (head), AP3CBA000675/677 (cams) | `raw/msp-partuse/` | Proves the SX E4 engine is the same as the RS/Tuono 125 E4 engine |
| RDW | homologation (CoC data) | Netherlands RDW open data, `m9d7-ebf2` (vehicles) and `8ys7-d773` (power/noise); 44 SX records, plus RX/RS for comparison | `raw/rdw/*.json` | Dimensions, masses, noise and test rpm, power, Vmax, approval numbers, list prices per type |
| PR2019 | oem-brochure (press) | Piaggio press release, 5 Nov 2019, SX/RX 125 MY2020 | `raw/press-piaggio/171485.html`, `text/press-171485.txt` | E4 chassis data, MY2020 colours |
| PR2021 | oem-brochure (press) | Piaggio press release, 5 Mar 2021, "New Aprilia SX and RX 125" (Euro 5) | `raw/press-piaggio/203579.html`, `text/press-203579.txt` | E5 engine changes, chassis, colours |
| PR2024 | oem-brochure (press) | Piaggio press release, 5 Nov 2024, SX/RX 125 MY2025 (Euro 5+) | `raw/press-piaggio/309135.html`, `text/press-309135.txt` | E5+ power and torque, design, colours |
| PR-RS2025 | oem-brochure (press) | Piaggio press release RS/Tuono 125 MY2025 (same engine family) | `raw/press-piaggio/309127.html` | Cross-reference only |
| Press photos | oem-brochure (images) | 36 public 640 px previews from the three press posts | `raw/press-piaggio/img/`; a selection is in `references/` | Side views, colours, photo scaling |
| WIDE2018 | oem-brochure | Piaggio Wide, June 2018, "Aprilia SX and RX 125: pure fun" | online only | 2018 colours (Red Fun, Black Drift), 220 mm rear travel |
| WIDE2022 | oem-brochure | Piaggio Wide, 3 Mar 2022, "New 2022 Aprilia products…" | online only | 2022 colours (Red Flash, Silver Alien, Yellow Stark) |
| BENNETTS2018 | press test | Bennetts BikeSocial SX125/RX125 (2018) review | online only | E4: 15 bhp at 10,700, 8.3 lb-ft at 8,000, 870 mm seat, 135 kg, 7.5 l, £3,399 |
| VISOR2021 | press (data sheet) | Visordown 2021 RX/SX 125 | online only | E5 data sheet: 11 kW at 10,000, 11.2 Nm at 8,000, CR 12.0–12.6, **primary 29/69**, final 13/62, dimensions, WMTC |
| MOL2021 | press | motorradonline.de 2021 | online only | E4→E5 change, "700 rpm earlier", 11.3 → 11.2 Nm |
| UM2021 / MCO2021 | press | Ultimate Motorcycling, Motorcyclist 2021 first looks | online only | Cross-check (UM tyre sizes conflict with the press release) |
| YM2023 / YM2024 / YM2026 | press (Japan) | Young Machine spec tables | online only | Japanese colours, 6.2 l tank (JP), 2026 E5+ data: 2050 mm, 1430 mm wheelbase, 136 kg, 11.4 Nm at 8,500 |
| M4T | aftermarket-spec | m4tuning.com SX 125 4T 2021–2024 exhaust pages | `raw/exhaust-pages/049bdef6.html` | Arrow, GPR and LeoVince codes and prices |
| LV / EP-ARROW / EP-GIANNELLI / MV-GPR | aftermarket-spec | LeoVince 14422EU page; easyparts Arrow 52509AKN and Giannelli 73831B6KZ; moto-vision GPR E4 | online only | Codes, materials, weight (LeoVince 2.55 kg, "−3.03 kg vs OEM") |
| Freesound | recordings | 8 proxy recordings (see sound.json) | `raw/freesound/*.mp3` (HQ previews) | Sound proxies |

**Counts by type:**
- 1 workshop manual (same-engine RS/Tuono E4).
- 1 dealer fiche (12 variant-year catalogues, 476 assembly pages, 112 diagrams, plus 3 part-use pages).
- 1 homologation register (3 JSON extracts).
- 3 official press releases for the SX, plus 1 for the RS/Tuono.
- 2 Piaggio Wide articles.
- 36 official press photos.
- 8 press tests and spec tables.
- 5 aftermarket pages (about 13 exhaust products).
- 8 freely licensed proxy recordings.

## 2. Verification policy

- Every row in service-data.json and dimensions.json has `source` (doc, page or URL, and a quote) plus `verified`.
- `verified: true` means the quote string was found **automatically** in the saved text (SSM page text, press text, MSP HTML or RDW JSON). See `_scripts/build_data.py`, `ssm()` and `press()`. One quote first failed on a hyphenated line break and was corrected.
- `verified: false` means the value was read online through a WebFetch extract (Bennetts, Visordown, Young Machine and others), or it is a photo estimate. Re-check these against the URL before treating them as authoritative.

## 3. Searched but not found (gaps)

- **Owner's manual, 4T SX/RX 125, any year:** not on aprilia.com (403 to automated clients), manualslib, manualzz or manualshive. The manualslib items 1287533 and 854196 and manualslib.fr 930162 are the **2-stroke** 2008 SX/RX.
- **SX/RX-specific 4T workshop manual and any E5 or E5+ SSM:** not found. The RS/Tuono E4 SSM is the substitute.
- **2025+ (XS) parts catalogue:** MSP stops at 2024, and the Louis bike database (XSB00/25) returns 403.
- **Valve timing degrees, valve lift, valve head diameters, con-rod length, rake/trail, rev limiter/redline:** not published. The only hint is the E5 part name "Intake Valve D21".
- **Dyno or power curves:** none found, only peak figures.
- **Official paint codes or RGB:** none exist publicly. colours.json gives names plus photo estimates.
- **Exhaust geometry (lengths, diameters, volume):** unpublished for both stock and aftermarket. Only photo estimates are given.
- **Chain length:** retailers give 428 with 138 or 142 links (conflicting, not stored as fact).
- **Freely licensed recording of an SX/RX 125 4T, or of the shared engine** (RS 125 4T, Tuono 125, Derbi 125 4T): none on Freesound or Wikimedia Commons. YouTube has walk-around and exhaust videos (links only, not downloaded).
- **3D models or blueprints of the SX 125 4T:** none found.

## 4. Paid, registration-only or blocked items (not obtained)

| Item | Where | Price / condition |
|---|---|---|
| Full-resolution press photos (up to 6720 × 4480) and the PR PDFs/DOCs (SX/RX 125 2019/2021/2024) | press.piaggiogroup.com | free press-account registration with email activation (not used) |
| SX/RX 125 service, owner's and parts manuals on CD | ebay.de listing 225899194524 | paid; price not captured |
| RS4 125 2012 blueprint (nearest relative) | the-blueprints.com | €12 / 8 credits |
| Arrow Thunder 52510AO/AON/AKN (E5) | m4tuning | €346.14–422.12; racing collectors 52002PD €195.08 |
| GPR Furore Evo4 Nero / Poppy E5 (homologated) | m4tuning | €524.11 each |
| GPR Albus Evo4 E5.A.76.CAT.ALBE4 | m4tuning | €548.51 |
| GPR Albus / Furore racing (A.76.RACEDB.ALB / .FUNE) | m4tuning | €391.38 / €366.98 |
| GPR Penta Adventure full titanium A.76.PNFT | m4tuning | €438.22 |
| LeoVince LV One Evo 14422EBU | m4tuning | €418.70 (discontinued) |
| Giannelli Ipersport Black Line 73831B6KZ (E4 full system) | easyparts | €532.32 |
| aprilia.com model pages, louis-moto, malossistore | — | HTTP 403 to automated clients (not bypassed) |
