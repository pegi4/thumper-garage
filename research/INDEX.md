# Thumper Garage research: master index

Compiled by the `synthesize` task on 2026-12-16 from everything under `research/`. Sources read:
- every bike folder's `SOURCES.md`, `VERIFICATION.md`, `MODELING-SHEET.md`, `parts.json`, `dimensions.json`, `service-data.json` and `colours.json`;
- `_3d-references/REPORT.md`, `_methodology/REPORT.md` and `_x-com/REPORT.md` (the Grok/X report, which was finished).

All paths below are relative to `/home/pegi4/Documents/motors3d/research/` unless they start with `/` or `src/`. Every number in the coverage tables was counted by script from the JSON files on 2026-12-16, not copied from the reports.

Companion documents:
- [`DATA-MODEL.md`](DATA-MODEL.md): catalogue, variant and 3D-node data model, with a JSON Schema.
- [`MODELING-PLAN.md`](MODELING-PLAN.md): build order, pipeline and acceptance checks.

**Source-tag vocabulary** (used in every bike folder):

| Tag | Meaning |
|---|---|
| `oem-manual` | Manufacturer service manual, owner's manual or parts book. Dealer-fiche reproductions of the parts book count here. |
| `oem-brochure` | Manufacturer brochure or press spec sheet |
| `aftermarket-spec` | A replacement-part maker's published data (JT, EBC, Stopp, NG, Kibblewhite, ProX, TracTive, Bridgestone and others) |
| `owner-measured` | A forum or owner measurement. **None were collected**, because the web-search budget ran out before the forum searches. |
| `derived` | Computed from OEM numbers, with the formula shown |
| `estimated` | Scaled from OEM line drawings or calibrated photos, or a typical value; carries a ± |

---

## 1. Coverage at a glance

| | XR650R | XR650L | XT600 2KF | DR650SE | NX650 RD02 | Total |
|---|---|---|---|---|---|---|
| Target variant (from `src/data/specs.js`) | 2000-07 RE01 (BOM: 2004 AUS/ED; geometry: US 2005-07) | 1993-2024 RD06 (BOM: 2006 USA) | 1987-89 2KF EUR/UK, colour 0036 WHITE, Fire Red frame | 1996-2027 SP46A (BOM: 2021 M1 E24) | RD02 1988 J England BOM; white/blue scheme = 1990 L / 1991 M | |
| Fiche assemblies (with parts / total pages) | 49 / 49 | 56 / 67 (incl. 8 colour tables, serial and VIN pages) | 49 / 49 (7 are Denmark or Sweden only) | 53 / 53 | 50 / 50 | 257 assemblies with parts |
| BOM rows | 1,053 | 1,253 (57 are colour-table rows) | 1,253 (1,086 apply to the target bike) | 973 | 1,308 (+2,229 later-year rows, 1989-99) | 5,840 |
| Unique part numbers | 963 | 1,145 | 1,008 | 879 | 1,227 | |
| Physical pieces (sum of qty) | 1,530 (23 rows with no qty) | 1,852 (57 with no qty) | 1,831 | 1,482 (2 rows "AR") | 2,023 | ≈8,700 |
| Standard-hardware rows (9xxxx Honda/Yamaha, 09xxx Suzuki) | 425 | 472 | 564 | 270 | 455 | |
| BOM rows second-source verified | 1,046 traced to raw HTML + 963 matched in cmsnl; 30-row sample: 28 confirmed | 172 live re-fetch (6 assemblies) + 100 rows of 1998 catalogue: 0 errors | **1,251 / 1,253 exact** (script vs embedded fiche data) | 42 sampled: 0 errors | 40 sampled + 8 whole assemblies: 0 errors | |
| `dimensions.json` entries | 358 | 486 | 294 | 756 | 389 | 2,283 |
| … verified true / false | 234 / 2 | 422 / 15 | 81 / 14 | 713 / 5 | 150 / 5 | 1,600 / 41 |
| … by tag (oem-manual / brochure / derived / aftermarket / estimated) | 288 / 16 / 33 / 11 / 10 | 390 / 3 / 36 / 35 / 22 | 261 / 2 / 24 / 2 / 5 | 653 / 7 / 30 / 48 / 18 | 317 / 0 / 23 / 36 / 13 | |
| `service-data.json` rows (verified) | 428 (327) | 371 (238) | 417 (265) | 484 (350) | 438 (271) | 2,138 (1,451) |
| Transcription errors found by verifiers | 0 in ≈560 values | 2 in ≈660 (fixed) | 0 copy errors; 12 wrong-market values (fixed) | 0 in ≈760 | 0 in 271 (plus 3 Honda misprints noted) | |
| Fiche diagram images on disk | 549 (9 catalogue variants plus Sun City 2000-06) | 133 (2001-06 and 1993-2000 catalogues) | 50 | 181 (M1 2021, K6 2005, K7-L0 2010) | 224 (1988 J England, 1989 K USA, 1991 M England, model photos) | 1,137 |
| Manual page renders (`pages/`) | 52 | 216 | 138 | 103 | 107 | 616 |
| Calibrated side view | OM 2007 line art (400 dpi) + 800-px press photo (±3%) | OM 2018 vector line art (600 dpi) + hondanews 928 px | XT600E 1990-03 only; **no 2KF studio side view** | Suzuki CGI 2400 px (±0.6%) + 2026 brochure | 1991 M England studio photo + 1994/1997 press photos | |
| Wiring diagram | SM 18 (ED/DK/U) | SM93 18-1 (300 dpi) | xt600.de German Yamaha scan | SM 7-8..7-11 + 9-11 | SM88 20-1/20-2 | |
| Cable/hose routing | SM 1-20..1-22 | SM93 1-21..1-30 | 2KF-SI1 PDF p.37-40 | SM 7-12..7-21 | SM88 1-9..1-18 | |

### Coverage estimate (synthesis judgement, 2026-12-16)

These percentages answer one question: how much of what an "every real part, dimensionally exact" model needs is documented with a source?

| Domain | XR650R | XR650L | XT600 | DR650SE | NX650 |
|---|---|---|---|---|---|
| Part identity: assemblies, ref, part no., qty, colour suffix | 95% | 90% (no 2007-2024 fiche) | 95% | 90% (no 2022+ fiche) | 95% |
| Internal and service dimensions (bore, stroke, valves, bearings, seals, fasteners, torques) | 90% | 85% | 85% | 90% | 85% |
| Chassis hard points (axles, steering axis, pivot, shock eyes, engine mounts) | 55% | 50% | 35% | 60% | 50% |
| External shapes (castings, frame tubes, tank, seat, plastics, exhaust) | 20% | 20% | 15% | 25% | 20% |
| Lateral (Z) layout: fork spacing, chain line, footpeg span | 15% | 15% | 10% | 15% | 15% |
| Colours: codes and part allocation (no OEM RGB exists for any bike) | 80% | 60% | 80% | 70% | 75% |
| **Weighted overall** | **≈62%** | **≈57%** | **≈52%** | **≈63%** | **≈58%** |

Across all five bikes the research is about **58%** complete. Part identity and service data are near complete. The gaps are all geometric: shapes, hard points and lateral positions. No dimensioned side, front or top drawing from any manufacturer was found for any of the five bikes.

---

## 2. Errata and cross-file conflicts found during synthesis (read before modelling)

### 2.1 New errors found during synthesis

| # | Bike | Issue | Evidence | Action |
|---|---|---|---|---|
| **E1** | XR650R | **Chain and brake sides are mirrored** in `xr650r/MODELING-SHEET.md` §3 "Sides" and `VERIFICATION.md` §4. They state chain RIGHT, rear disc LEFT and front disc RIGHT, which is wrong. | OM 2007 p.56 (`pages/om2007_p065-065.png`) draws the bike facing right, which shows the bike's **right** side: rear brake pedal, rear brake reservoir, rear caliper and spark-arrester muffler are all labelled there. p.57 (`pages/om2007_p066-066.png`) faces left, which is the **left** side, and labels "drive chain" and "front brake caliper". The verifier called p.56 "LH" and p.57 "RH", so its side labels came out reversed. | **Use: chain and both sprockets LEFT (−Z); rear disc and caliper RIGHT (+Z); front disc and caliper LEFT (−Z); muffler RIGHT.** This matches the project convention in `ARCHITECTURE.md` and the other four bikes. The x/y coordinates in that sheet are unaffected. |
| E2 | XR650R | The point labelled "crankshaft centre (alternator cover centre, LH)" at (0.667, 0.531) was read on the p.56 view. That view shows the **right** side, so the round cover is the clutch / right crankcase cover, not the alternator cover. | same pages | Treat the crank position as ±0.06 m until it is re-measured on p.57, which shows the left/alternator side. |
| E3 | NX650 | `src/data/specs.js` (variant text) says "1988-89 European model in white/blue". The verifier found the white/blue scheme (NH-196 + PB-182, PB-198 frame) only in the **1990 L and 1991 M** catalogues. | `nx650/VERIFICATION.md` §4, `nx650/colours.json` `curatedSchemes` | Either model the 1990/91 bike, with tank 17510-MN9-872 (16 L), seat 77200-MW2 and swingarm 52100-MW2-780, or use a 1988 scheme (R134 red, NH1 black or PB198 blue). Tell the specs owner. |
| E4 | XR650L | `specs.js` targets the "2023-2025 US model, white with black rims". The research BOM covers only the 1993-2000 and 2001-2006 catalogues. The 2024 white colour code is not known, and no fiche after 2006 could be fetched (captcha/403). | `xr650l/colours.json` `gaps`, `xr650l/SOURCES.md` §C | Mechanically fine, since the bike is unchanged. The colour scheme and graphics for the target year are unsourced. |
| E5 | XT600 | `_3d-references/REPORT.md` calls Sketchfab "XT600 YAMAHA" (Juliano.Castro1, CC-BY, 1.79 M tris) the "top candidate". `_x-com/REPORT.md` §2.2 looked at the thumbnail: it is a **modern motocross bike** with a single material, so it is not a 2KF and not a part assembly. | both reports | Do not download it expecting an XT600. |

### 2.2 Conflicts already recorded by the verifiers (still open)

| # | Bike | Conflict | Status |
|---|---|---|---|
| C1 | XR650R | Rear axle: SM 1-14 prints 16 mm, but fiche F-13 has an 18 mm U-nut and an 18 × 32 × 2 washer | unresolved; `verified:false` |
| C2 | XR650R | Rear shock "spring rate" 93.5 N/mm, derived from OM p.104, is implausibly stiff | unverified; do not use |
| C3 | XR650R | Fuel reserve 4.5 L (SM) vs 2.0 L (US OM); carburettor bore 42 mm (SM) vs 40 mm (press) | both values kept |
| C4 | XR650R | Wheelbase 1475 (US OM) / 1481 (press) / 1485 (ED) / 1490 (U); length 2195 (US) vs 2255 | market-dependent; the modelling baseline is US 1475 |
| C5 | XR650L | Swingarm pivot thread printed 10 mm (SM93 p.1-16); parts book and torque say 14 mm | 14 mm used (Honda misprint) |
| C6 | XR650L | Rim widths 21×1.60 / 18×2.15 come from an eBay listing only; valve heads 36/31, con-rod 132 c-c and rear disc ID 105 are unconfirmed aftermarket values | low confidence |
| C7 | XT600 | TYPE C engine (3AJ cylinder) for a 1988-89 UK bike is an inference; fork tube Ø41 mm and 36 spokes are unconfirmed | needs a VIN/engine number and a fork source |
| C8 | DR650SE | Spark plug CR10E (manuals) vs DR8EA (2025/26 brochures); rear disc ID 118 mm unverified; colour codes YUD, A8W and GY8 come only from an enthusiast site; the brochure's "two-piston rear caliper" is wrong (the fiche shows 1 piston) | partly unresolved |
| C9 | DR650SE | Front fork travel, oil level and grade: SM 260 / 164 / #10 vs Teknik 240 / 130 / 7.5; upper engine bolt 53 (1996) vs 8×55 (2021) | SM used; per-year |
| C10 | NX650 | Tank 13 L (US SM 88-89) vs 16 L (EU OM c.1991, 1990+ tank); seat 870 (SM) vs about 920 (1991 photo); fork tube Ø41 is Wikipedia only; sprockets 45T/108 links (1988-90) vs 47T/110 links (1991-94) | year-dependent; fork OD open |
| C12 | XT600 | The fiche names the front disc 43F-25831 "DISC, BRAKE (RIGHT)" but the caliper 1VJ-25810 "CALIPER ASSY (LEFT)". The 2KF right-side photo (`_3d-references/ortho/xt600_2kf_commons_Joschi71_right_photo.jpg`) shows no caliper on the right fork leg. | Model the disc and caliper on the LEFT, as the XT600 sheet does. The disc name is probably a carry-over from the 43F part. |
| C11 | NX650 | Honda SM internal disagreements: head bolt 30/36, disc bolt 15/38, handlebar holder 24/26, fork pinch 24/28, caliper bracket 25/27/28 N·m | noted per entry |

---

## 3. Honda XR650R (RE01, 2000-2007): `xr650r/`

**Identity.** Frame RE01, VIN `JH2RE01A*`, part prefix MBN. Liquid-cooled 649 cc RFVC-family single (100 × 82.6 mm), kick start, aluminium frame with the oil tank in the down tube. The type codes ED, U and DK are in the SM; the US and CM types are in the owner's manuals and the USA fiche.

### 3.1 Original documents

| # | Document | Edition | Local path | URL | Nature |
|---|---|---|---|---|---|
| 1 | Honda XR650R Service Manual, types ED/U/DK, 325 pp | Feb 2000 (scanned 2002, OCR 2019) | `xr650r/raw/cyclechaos-sm/Honda_XR650R_service_manual.pdf` (identical copy in `raw/cyclechaos-service-manual/`). Text: `text/service-manual-2000.txt`, `text/sm2000-pagemap_pages.txt` | https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf | manual archive (original Honda doc) |
| 2 | Same SM, sharper non-OCR scan (used for wiring and routing) | 2002 | `xr650r/raw/barbershack-wayback-sm/Honda_XR650R_manual.pdf` | http://web.archive.org/web/20161110220113id_/http://xr650r.barbershack.com/downloads/XR650R/Honda_XR650R_manual.pdf | archive.org |
| 3 | 2005 Owner's Manual 31MBN650 (USA/CA), 205 pp | 2004 print | `xr650r/raw/honda-owners-om-2005/2005_XR650R.pdf`, `text/owners-manual-2005.txt` | https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2005/2005_XR650R.pdf | oem-manual (official) |
| 4 | 2006 Owner's Manual 31MBN660 | 2005 print | `xr650r/raw/honda-owners-om-2006/2006_XR650R.pdf` | https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2006/2006_XR650R.pdf | oem-manual |
| 5 | 2007 Owner's Manual 31MBN670 (side-view line art p.56/57) | 2006 print | `xr650r/raw/honda-owners-om-2007/2007_XR650R.pdf` | https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2007/2007_XR650R.pdf | oem-manual |
| 6 | American Honda 2004 and 2005 specification releases, 2005 features, 2006 features & benefits | web | `xr650r/raw/hondanews-press/`, `raw/hondanews-specs/` | https://hondanews.com/en-US/powersports/releases/release-a7ce51a7682d3f2ab47fbb004c34c554-2004-honda-xr650r-specifications ; https://hondanews.com/en-US/releases/release-830e7f8b6c3ae5cc542e50004c34c3f1-2005-honda-xr650r-specifications ; https://hondanews.com/en-US/releases/release-e7a5bf17005e902bb7dcd3004c34c203-2006-honda-xr650r-features-benefits | oem-brochure |
| 7 | Parts catalogue 2004 ED (48 assemblies with diagrams) | cat. 6031 | `xr650r/fiche/xr650r-2004-ed/` (`parts.json`, 1500 px GIFs), `raw/cmsnl-xr650r-2004-ed/` | https://www.cmsnl.com/honda-xr650r-2004-4-european-direct-sales_model6946/partslist/ | dealer fiche |
| 8 | Parts catalogue 2006 Australia (U type, 51 diagrams) | | `xr650r/fiche/xr650r-2006-aus/`, `raw/cmsnl-xr650r-2006-aus/` | https://www.cmsnl.com/honda-xr650r-2006-6-australia_model8196/partslist/ | dealer fiche |
| 9 | Parts catalogue USA (cumulative '00-'06 colour tables, 62 assemblies) | | `xr650r/fiche/xr650r-2004-usa/`, `raw/partscatalog-eu-xr650r-2004-usa/` | https://partscatalog.eu/en/honda/oem/motorcycle-parts/xr650r-2004-4-usa | dealer fiche |
| 10 | Parts tables only: 2000 ED, 2007 ED, 2000 AUS, 2000 CA, 2003 CA, 2004 GE-KPH | | `xr650r/fiche/xr650r-*/parts.json`, `raw/cmsnl-xr650r-*` | https://www.cmsnl.com/x_model{6953,20207,6954,6951,6937,6945}/partslist/ | dealer fiche |
| 11 | Sun City Motorcycles Honda Australia fiche, per year 2000-2006 (**primary source of `parts.json`**) | | `xr650r/raw/suncity-fiche-2000..2006/`, `fiche/<year>_<assembly>.png` | https://shop.suncitymotorcycles.com.au/partFinder/fiche/honda-motorcycles/<year>/xr650r/<assembly> (now HTTP 403) | dealer fiche |
| 12 | bike-parts-honda 2004 catalogue 13MBNY41 diagrams (`bph2004_*`, main set in the modelling sheet) | | `xr650r/raw/bike-parts-honda-2004-13MBNY41/`, `fiche/bph2004_*.png` | bike-parts-honda.com (URL in raw dir) | dealer fiche |
| 13 | JT Sprockets drawings (front/rear) | | `xr650r/raw/jtsprockets/` | jtsprockets.com | aftermarket-spec |

Derived files:
- `service-data.json`: 428 rows in 18 sections, including 122 torque rows.
- `dimensions.json`: 358 entries, plus a `gaps` list.
- `parts.json`: 49 assemblies, Sun City 2004 AU primary, with per-year diagrams.
- `colours.json`: one scheme (R134 red, NH196 white, NH146M silver frame) and yearly TYPE1 stripe sets.
- `assembly-order.md`.
- `fiche/VARIANTS.md`: market and year differences matrix.
- `MODELING-SHEET.md` (read erratum **E1** first).
- `VERIFICATION.md`.
- `verify/*.py`: pixel-to-mm transforms.

### 3.2 Key gaps
1. No dimensioned drawing. Swingarm pivot (0.512, 0.460) and shock eyes are ILL ±25-40 mm; shock eye-to-eye about 0.43 (EST); clamp offset 45 + axle lead 18.5 (EST split of a derived 63.5 total).
2. Engine envelope, crankcase width, head height and the engine-mount coordinates other than the pivot.
3. Handlebar bend; header and muffler Ø; tank, seat and radiator outer dimensions; rear rim width (2.15 EST).
4. Rear axle 16 vs 18 mm (C1).
5. US SM 61MBN00 not found free; OMs 2000-2004 not on owners.honda.com.

---

## 4. Honda XR650L (RD06, 1993-2024+): `xr650l/`

**Identity.** Air-cooled 644 cc RFVC single (100 × 82 mm), dry sump, electric start; steel semi-double cradle. Essentially unchanged since 1993: caster/trail changed from 26.4°/97 mm (1993) to 27°/102 mm (2002+).

### 4.1 Original documents

| # | Document | Edition | Local path | URL | Nature |
|---|---|---|---|---|---|
| 1 | Honda XR650L Service Manual, 210 pp (believed 61MY600) | 1993 MY, © 1992 | `xr650l/raw/archive-org-honda-xr650l-sm/Honda_XR650L_Service_Manual.pdf` (+ `_text.pdf`, djvu text). OCR: `text/xr650l-sm-1993-ocr.txt`. Duplicate: `raw/archive-org-service-manual/sm.pdf` | https://archive.org/details/honda-xr-650-l-service-manual | archive.org |
| 2 | Same SM split into 21 chapter PDFs | 1993 | `xr650l/raw/gdrive-enduroteam-xr650l-sm/56_Honda_XR650L-93.zip`, `extracted/` | https://drive.google.com/open?id=0B-SYGAaTtZiuZEotc2RQX0RfMlk (via https://en.enduro.team/Honda_XR650:_manuals) | mirror |
| 3 | Owner's Manual 2002 (US), 230 pp, scan | 2002 | `xr650l/raw/gdrive-enduroteam-xr650l-om/XR650L-2002.pdf`; spec pages `pages/om2002-p-185..191.png` | https://drive.google.com/open?id=0B-SYGAaTtZiuaG14NnFVOEtVa3M | mirror |
| 4 | Owner's Manual 31MGW660 (vector side view p.16) | 2018 MY | `xr650l/raw/hondamotopub-om-2018/XR650L_31MGW660_0.pdf`, `text/xr650l-om-2018-31MGW660.txt` | https://2rom-prd-data.hondamotopub.com/om/AHM/XR650L/2018/XR650L_31MGW660_0.pdf | oem-manual (official) |
| 5 | Owner's Manual 2021 | 2021 MY | `xr650l/raw/jimdo-2021-owners-manual/2021-XR650L-owners-manual.pdf`, `text/xr650l-om-2021.txt` | https://s81b12f53dcca2766.jimcontent.com/download/version/1629092429/module/12848571926/name/'21%20Honda%20XR650L%20Motorcycle%20Owner's%20Manual%20PDF.pdf | dealer-hosted copy |
| 6 | Honda press spec sheets 2008, 2012, 2017, 2020, 2021, 2024 | | `xr650l/raw/hondanews-spec-sheets/*.html`, `text/hondanews-*.txt` | https://hondanews.com/en-US/powersports/releases/ (full URLs in `service-data.json` sources) | oem-brochure |
| 7 | Parts catalogue 1993-2000 (cat. 6771), 67 pages | 1998 W USA listing | `xr650l/fiche/cms98_*.gif`, `fiche/cmsnl-xr650l-1998-usa-partslist.json`, `raw/cmsnl-xr650l-1998-usa/` | https://www.cmsnl.com/honda-xr650l-1998-w-usa_model7794/partslist/ | dealer fiche |
| 8 | Parts catalogue 2001-2006 (**primary BOM**) | 2006 (6) USA | `xr650l/fiche/E_*.gif`, `F_*.gif`, `data/cmsnl_2006.json`, `raw/cmsnl-2006-usa/` | https://www.cmsnl.com/honda-xr650l-2006-6-usa_model35344/partslist/ | dealer fiche |
| 9 | partzilla 2009 fiche (Wayback copies) | 2009 | `xr650l/raw/wayback-partzilla/`, `data/wayback_partzilla.json` | web.archive.org (partzilla) | archive.org |
| 10 | JT JTF1309 / JTR301 drawings | | `xr650l/raw/jtsprockets/` | jtsprockets.com | aftermarket-spec |
| 11 | Kibblewhite 30-33490 head kit; WRS HO03FI front disc | | values only | https://www.ramsheadservice.com.au/product/cylinder-head-service-kit-0-465-lift-honda-xr-650l-1993-2022-various-applications-30-33490/ ; https://www.wrs.it/en/used-showcase/186760-ho03fi-left-braking-front-disc-r-fix-honda-xr-l-650-1993-2017.html | aftermarket-spec |

Derived files:
- `service-data.json`: 371 rows.
- `dimensions.json`: 486 entries, including 26 `geometry.*` keys.
- `parts.json`.
- `colours.json`: NH138 Shasta White 1993-99, R134 Fighting Red 2000-2021, white 2024 (code unknown).
- `assembly-order.md`, `MODELING-SHEET.md`, `VERIFICATION.md`.
- Page renders: `pages/sm1993-p-*.png` (every exploded view, routing and wiring), plus `pages/om2018-p-020_rightside_mmgrid.png` (scaled side view).

### 4.2 Key gaps
1. **Shock eye-to-eye not found anywhere.**
2. Clamp offset split (24 + 41 EST); fork spacing; swingarm pivot (0.486, 0.500) ±25 mm.
3. Exhaust Ø, engine width, tank and seat dimensions, spoke gauge.
4. Later SMs (61MY601/652/658/659) and the 2007-2024 fiche are blocked by 403/captcha.
5. The 2024 white colour code (needed for the specs.js target, E4).

---

## 5. Yamaha XT600 type 2KF (1987-89, EUR/UK): `xt600/`

**Identity.** Catalogue 272KF-300E2. The target bike is colour type B "0036 WHITE": Clean White tank, frame 2KF-21110-00-**FH** Fire Red, Chappy Red seat and caliper cover, Daido gold rims 1.60×21 / 2.50×18. Kick start, rear disc, 13 L tank. TYPE C engine (3AJ cylinder) assumed for 1988-89 (C7).

### 5.1 Original documents

| # | Document | Edition | Local path | URL | Nature |
|---|---|---|---|---|---|
| 1 | **Yamaha XT600 '87 Service Information 2KF-SI1** (Italian), 60 pp: exploded views with spec boxes, service data, torques, routing. **Primary source.** | 1st ed. May 1987 | `xt600/raw/4shared-xt600-2kf-service-manual-ita/Manuale_yamaha_XT_600_2kf-service_manual_ITA.pdf`; `pages/2KF-SI1_ita_p-01..60.png` | https://www.4shared.com/office/IIYmjidr/Manuale_yamaha_XT_600_2kf-_ser.html (no-login preview https://www.4shared.com/web/preview/pdf/IIYmjidr) | manual archive (user upload) |
| 2 | Yamaha XT600Z(U) '88 Service Information 3AJ-SE1 (English, sister Ténéré) | 1st ed. Dec 1987 | `xt600/raw/xt600ru-xt600z_1988_service-manual/XT600Z_1988_Service-manual.pdf`; `pages/3AJ-SE1_eng_p-*.png` | https://web.archive.org/web/20180419103959/http://xt600.ru:80/files/XT600Z_1988_Service-manual.pdf | archive.org |
| 3 | XT600 1983-89 parts-book drawings (43F/49N, "Bad Boy" compilation) | c. 2003 | `xt600/raw/xt600ru-xt600_1983-89_parts-catalogue/`, `text/XT600_1983-89_Parts-catalogue.txt` | https://web.archive.org/web/2018/http://xt600.ru:80/files/XT600_1983-89_Parts-catalogue.pdf | archive.org (community compilation of OEM drawings) |
| 4 | XT600Z Ténéré 1988-90 parts catalogue | | `xt600/raw/xt600ru-xt600z_1988-90_tenere_parts-catalogue/` | https://web.archive.org/web/2018/http://xt600.ru:80/files/XT600Z_1988-90_Tenere_Parts-catalogue.pdf | archive.org |
| 5 | XT600E 3TB parts list (later model, reference only) | | `xt600/raw/xt600ru-xt600_3tb_parts-catalogue/` | https://web.archive.org/web/2018/http://xt600.ru:80/files/XT600_3TB_Parts-catalogue.pdf | archive.org |
| 6 | **Official 2KF 1987-89 wiring diagram** (German) + 43F, 3AJ variants | scan | `xt600/raw/xt600de-schaltplan/*.jpg`; `pages/wiring_2KF_1987-89_xt600de.jpg` | https://www.xt600.de/xt_werkstatt/_technische-referenz/-schaltplan/xt600_87_90_2kf.jpg | owner-club hosted OEM scan |
| 7 | xt600.de "Wartungsdaten" table (the 2KF column is the **German G set-up**) | web | `xt600/raw/xt600de-wartungsdaten/` | https://www.xt600.de/xt_werkstatt/_technische-referenz/-wartungsdaten/wartungsdaten_xt600.htm | club / secondary |
| 8 | **CMSNL fiche XT600 1987 2KF Europe 272KF-300E2** (primary BOM, embedded qty data) | 1987 | `xt600/fiche/2KF-EUR87-00NN_*.gif`, `raw/cmsnl-xt600-1987-2kf-europe/` | https://www.cmsnl.com/yamaha-xt600-1987-2kf-europe-272kf-300e2_model37387/partslist/ | dealer fiche |
| 9 | CMSNL fiche 1989 2WJ2 Switzerland and 3PW1 France (1989 green/violet scheme, parts changes) | 1989 | `xt600/raw/cmsnl-xt600-1989-2wj2-switzerland/`, `raw/cmsnl-xt600-1989-3pw1-france/` | cmsnl.com (URLs in `parts.json` `catalogueSources`) | dealer fiche |
| 10 | XT600E 1990 English workshop manual; 3TB Italian service and part list (procedure order only) | 1990+ | `xt600/raw/angelofarina/`, `text/XT600E_workshop_manual_en.txt` | https://www.angelofarina.it/Public/Yamaha-XT-600E/Yamaha%20XT600E%20Workshop%20Manual_verysmall.pdf ; https://www.angelofarina.it/Public/Yamaha-XT-600E/XT-600-3tb-Part-List.pdf | personal site copy |
| 11 | xt600.de type photos and history | | `xt600/raw/xt600de-typenkunde-img/`, `raw/xt600de/` | https://www.xt600.de/ | club |

Derived files:
- `service-data.json`: 417 rows in 43 sections.
- `dimensions.json`: 294 entries.
- `parts.json`: 49 assemblies, 1,253 rows, with `appliesToTargetBike`.
- `colours.json`: colour types A/B/C, 42 target-bike coloured parts, the 1989 scheme.
- `assembly-order.md`, `MODELING-SHEET.md`, `VERIFICATION.md`.

### 5.2 Key gaps
1. **Base manual 2KF-ME1 never captured** (xt600.ru is dead). This is the biggest document gap for the XT.
2. **No studio side view of a 2KF**; only perspective photos (±5%). Every hard point beyond the OEM tables is EST: head tube, pivot (0.543, 0.430), swingarm 0.55, shock about 0.335, footpegs.
3. Fork tube OD, inner tube length, handlebar, tank and seat outline, engine envelope, exhaust ODs.
4. No owner's manual or brochure found.

---

## 6. Suzuki DR650SE / DR650S (SP46A, 1996-2027): `dr650se/`

**Identity.** Air/oil-cooled 644 cc SOHC 4-valve twin-plug single (100 × 82 mm), wet sump with oil cooler, electric start, steel semi-double cradle, aluminium swingarm. Mechanically unchanged from 1996 to 2027 (colours only). The 2022+ head 11100-32E30 and plug change (C8) are unresolved.

### 6.1 Original documents

| # | Document | Edition | Local path | URL | Nature |
|---|---|---|---|---|---|
| 1 | **Suzuki DR650SE Service Manual** 1996 base + supplements 97-00, K1, K2-K7, K9 (277 pp, OCR) | 1995-2009 | `dr650se/raw/enduroteam-sm-96-09/SuzukiDr650se96-09ShopManual.pdf`; `text/sm-96-09-enduroteam.paged.txt` | https://en.enduro.team/images/a/aa/SuzukiDr650se96-09ShopManual.pdf | owner-club wiki |
| 2 | Same SM, colour scan to K1 (264 pp) | 2003 scan | `dr650se/raw/enduroteam-sm-96-01/DR650manual.pdf` | https://en.enduro.team/images/f/fe/DR650manual.pdf | owner-club wiki |
| 3 | Owner's Manual 99011-32E63-03A (2009+) | June 2008 | `dr650se/raw/enduroteam-owners-96up/DR650_OwnersManual_96_up.pdf` | https://en.enduro.team/images/e/ef/DR650_OwnersManual_96_up.pdf | owner-club wiki |
| 4 | DR650S 2020 Owner's Manual (HTML pages) | 2020 | `dr650se/raw/manua-ls-dr650s-2020-owners/`, `text/owners-manual-dr650s-2020-manuals.txt` | https://www.manua.ls/suzuki/dr650s-2020/manual | manual archive |
| 5 | **Parts Catalogue DR650SEK6**, 1st ed., vector PDF (86 pp) | 2005-9 | `dr650se/raw/mxrob-partscat-05-09/DR650Parts_05-09.pdf`; `parts/partscat-K6-1st-ed-2005.json` | http://mxrob.com/DR650Parts_05-09.pdf | personal site copy of OEM book |
| 6 | **Parts Catalogue DR650 K7-L0**, 5th ed. (91 pp) | 2010-4 | `dr650se/raw/moto4ru-partscat-10-14/Suzuki-DR650SE-parts-catalog.pdf`; `parts/partscat-K7-L0-5th-ed-2010.json` | https://www.moto4.ru/downloads/Suzuki-DR650SE-parts-catalog.pdf | dealer/forum copy |
| 7 | **All-manuals compilation** (452 pp): SM + OM + **DR650SEM1 2021 E24 parts catalogue (primary BOM)** | 2020-5 1st ed. catalogue | `dr650se/raw/archive-org-suzuki-dr-650-s-se-all-manuals/all_manuals.pdf`; `text/partscat-M1-E24-2020-5-1st.paged.txt` | https://archive.org/details/suzuki-dr-650-s-se-all-manuals | archive.org |
| 8 | Suzuki USA 2025 and 2026 DR650S brochures (spec tables, side photo) | 2025, 2026 | `dr650se/raw/suzukicycles-brochure-2025/`, `raw/suzukicycles-brochure-2026/` | https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2025/dualsport/2025dualsportdr650sosr30.pdf ; https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2026/dualsport/2026dualsportdr650spbr20.pdf | oem-brochure |
| 9 | DR650SE 2013 brochure | 2013 | `dr650se/raw/archive-org-brochure-2013/brochure2013.pdf` | https://archive.org/details/suzuki-dr650se-motorcycle-brochure-2013 | archive.org |
| 10 | bike-parts-suz 2020 M0 E01 assembly pages | 2020 | `dr650se/raw/bike-parts-suz-2020-M0-E01/` | https://www.bike-parts-suz.com/suzuki-motorcycle/650-MOTO/DR/2020/DR650SE-M0-E01-/9179 | dealer fiche |
| 11 | Aftermarket: JT, EBC pad guide, Stopp disc, Bridgestone TW41/TW42, YTX9-BS, TracTive, Teknik stock-suspension data (shock 456 mm eye-to-eye) | | `dr650se/raw/jtsprockets/`, `raw/ebc-uk-pad-buyers-guide/` (others WebFetch only) | https://www.teknikmotorsport.com/bike-suspension-parts/suzuki/dr650se/2019/?pgnum=4 and others in `dimensions.json` | aftermarket-spec |

Derived files:
- `service-data.json`: 484 rows in 25 sections, including 141 catalogue-printed sizes.
- `dimensions.json`: 756 entries, including 513 `cat.*` catalogue-printed sizes and 22 `geometry.*`.
- `parts.json`: 53 assemblies, M1 2021, with cross-year notes.
- `colours.json`: about 20 model-year schemes and the M1 colour chart.
- `parts/*.json|csv`: K6 and K7-L0 transcriptions.
- `assembly-order.md`, `MODELING-SHEET.md`, `VERIFICATION.md`.
- `pages/dr650-sideview-2026-annotated.png`.

### 6.2 Key gaps
1. No frame drawing: pivot, head tube and shock mounts are photo estimates (±15-35 mm), the best of the five bikes but still estimates.
2. Lateral dimensions, exhaust Ø, tank and seat widths, fork outer-tube OD.
3. No SM after 2009, no fiche after 2021 (2022+ head and plug change).
4. Rear disc ID and spoke count are unverified.

---

## 7. Honda NX650 Dominator (RD02, 1988-94; RD08 1995-2002): `nx650/`

**Identity.** Air-cooled 644 cc RFVC (same family as the XR650L), twin exhaust ports with **twin silencers**, electric start, dry sump with oil in the frame. The US model has a rear **drum**; EU models have a rear **disc** (right side).

### 7.1 Original documents

| # | Document | Edition | Local path | URL | Nature |
|---|---|---|---|---|---|
| 1 | **Honda Service Manual NX650 '88-'89** (US), 234 pp (missing §11, §18, 17-5..7) | 1988 | `nx650/raw/enduro-team-sm-1988/Honda_NX650_1988-1989_Service_Manual.pdf` (copy in `raw/enduro-team-sm/`); `text/sm_1988-89_enduroteam.txt` | https://en.enduro.team/images/8/81/Honda_NX650_1988-1989_Service_Manual.pdf | owner-club wiki |
| 2 | Same SM per section (fills §11 Transmission and §18 Starter) | "1991" label | `nx650/raw/wayback-eikholt-sm-1991/*.pdf` (16 files) | https://web.archive.org/web/2004id_/http://www.eikholt.net/hpalt/download/<file> (orig. http://www.eikholt.net/hpalt/dommi/manual.htm) | archive.org |
| 3 | NX500/NX650 Owner's Manual (EU codes), pp. 1-85 | c. 1991 | `nx650/raw/enduro-team-owners-manual/Honda_NX500-650_Owners_Manual.pdf`; GIF pages `raw/wayback-eikholt-om-1991/` | https://en.enduro.team/images/9/9f/Honda_NX500-650_Owners_Manual.pdf | owner-club wiki / archive.org |
| 4 | Honda Deutschland power-version sheets RD02 '88/89, '90, '91, '92/93, '94, RD08 | | `nx650/raw/honda-de-leistungsumruestung/*.pdf`; `pages/hondade_leistungsumruestung_*.png` | https://www.honda.de/content/dam/local/germany/motorcycles/pdf/service/leistungsumruestung/NX650_RD02_88_89.pdf (and siblings) | oem (official Honda DE) |
| 5 | **Parts catalogue 1988 J England/MKH** (primary BOM, 50 assemblies) | 1988 | `nx650/fiche/nx650-1988-j-england/`, `parts-catalogue_1988J_england.{md,json}`, `raw/cmsnl-nx650-1988-j-england*/` | https://www.cmsnl.com/honda-nx650-dominator-1988-j-england-mkh_model3867/partslist/ | dealer fiche |
| 6 | Parts catalogue 1989 K USA (+ colour tables '88/'89, VIN and serial pages) | 1989 | `nx650/fiche/nx650-1989-k-usa/`, `parts-catalogue_1989K_usa.{md,json}` | https://www.cmsnl.com/honda-nx650-dominator-1989-k-usa_model7485/partslist/ | dealer fiche |
| 7 | **Parts catalogue 1991 M England** (white/blue bike) | 1991 | `nx650/fiche/nx650-1991-m-england/`, `raw/cmsnl-nx650-1991-m-england-3898/` | https://www.cmsnl.com/x_model3898/partslist/ | dealer fiche |
| 8 | Part-number tables for every England year 1988-1999, plus 1988 Germany and 1988 USA (`laterYearPartNumbers`) | | `nx650/raw/cmsnl-nx650-19xx-*` | https://www.cmsnl.com/x_model{3867,3870,1096,3879,3888,3898,3907,3917,3925,3932,3942,3953,3964,3976}/partslist/ | dealer fiche |
| 9 | Aftermarket: JT s619/s620, NG Brakes disc 046, ProX/Wössner pistons, Stopp | | `nx650/raw/jtsprockets/`, `raw/misc-aftermarket/` | https://www.jtsprockets.com/catalogue/model/s619 ; https://en.50factory.com/parts%20news/177021-front-brake-disc-honda-cb-350-450-nx-650-dominator-xl-700-v-transalp-o256-mm-ng-brakes.html | aftermarket-spec |
| 10 | cmsnl model photos (1988 J, 1991 M studio side photos) | | `nx650/fiche/model-photos/` | cmsnl.com | dealer site (OEM press photo) |

Derived files:
- `service-data.json`: 438 rows in 28 sections.
- `dimensions.json`: 389 entries.
- `parts.json`: 1,308 rows, plus 2,229 later-year rows.
- `colours.json` and `colours.md`: 5 curated schemes plus per-catalogue colours.
- `assembly-order.md`, `MODELING-SHEET.md`, `VERIFICATION.md`.
- `pages/verify_photo1991_measurement_points.png`.

### 7.2 Key gaps
1. No shock eye-to-eye (EST about 0.35) or linkage geometry; head tube and footpegs are EST.
2. Fork tube OD (41 is Wikipedia only), fork length, rim widths, rear disc Ø (about 220 EST), exhaust Ø.
3. No EU service manual and no 1990 or 1997 addenda (rear disc, 16 L tank, RD08).
4. Seat-height conflict (C10) and the target-year decision (E3).

---

## 8. Cross-cutting folders

| Folder | Content | Status |
|---|---|---|
| `_3d-references/` | `REPORT.md` (3D asset catalogue); `ortho/` (29 side images); `ortho/scales.json` (axle pixels, mm/px, checks); `_scripts/fitwheel.py`; `raw/` (Sketchfab/GrabCAD/Printables API metadata, CC-BY thumbnails) | No usable full-bike 3D base for any bike. **0 meshes downloaded** (login or captcha everywhere). Calibrated side views for 5 of 5 bikes; front/top/rear views only for the DR650 (watermarked the-blueprints preview). |
| `_methodology/` | `REPORT.md` (pipeline recommendation); `poc/` (build123d disc and sprocket, Blender variants, three.js load/bake checks, `out/*.glb|.step`); `raw/SOURCES.md` | Hybrid pipeline (build123d + Blender 5.3.1 + glTF-Transform), proven on placeholder parts only. |
| `_x-com/` | `REPORT.md` (3D models, workflows, document locations; written by Grok); `TRENDS.md` (browser-3D trends); `comparison.html` | Agrees: no dimensioned part-separated model exists anywhere. Recommends DR650SE as the first bike, then XR650L + NX650 (shared RFVC air-cooled engine). Adds document leads (§9). |

## 9. Document leads not yet obtained (from all reports)

| Bike | Document | Lead | Blocker |
|---|---|---|---|
| XR650R | US SM 61MBN00 / 61MBN04 / 61MBN06 | Helm, eBay; Scribd 215338230 (same ED scan) | paid / login |
| XR650R | OMs 2000-2004 | ManualsLib 581636 | captcha |
| XR650L | SM 61MY601 (2nd ed.), 61MY652/658/659 | CMSNL product `sm-xr650l-e_61my600`; ThumperTalk / ADVrider | paid / unverified |
| XR650L | 2007-2024 fiche, 2021-23 brochures | partzilla, bike-parts-honda.ca, powersports.honda.com | captcha / Akamai 403 |
| XT600 | **2KF-ME1 base service manual** (EN); 2KF-MG1 German microfiche | xt600.ru index (dead); haecker-motorsport.de (used microfiche for sale) | not archived / paid |
| XT600 | 2KF owner's manual, 1987-89 brochure | Yamaha EU CDN (404), eBay | not found |
| DR650SE | 2010+ SM; DRRiders corrected SM v2.1 | ManualsLib 960206 / 1232847; DRRiders (link by private message only) | captcha / private |
| DR650SE | 2022+ fiche (head 11100-32E30) | cmsnl, partzilla, bike-parts-suz | Cloudflare |
| NX650 | EU SM, 1990 and 1997 addenda; 252-pp EN SM at club-honda.eu | https://en.club-honda.eu/manual_download.php?id=375 (from `_x-com`) | not yet tried |
| NX650 | Revue Technique RD02 (46 pp), Spanish 1988 technical study | Scribd 833758931, SlideShare | login |
| All | Brochures with dimension drawings; forum owner measurements (shock length, pivot-to-axle, clamp offset, header OD) | — | **web-search budget exhausted in every verification pass** |
| All | Honda Common Service Manual 61CM000C (generic) | https://archive.org/details/service_manual_for_all_Honda_moto_common_parts | not needed for geometry |

## 10. Most important gaps (ranked for 3D work)

1. **Hard points with real measurements:** swingarm pivot, head-tube ends, shock eyes and engine mounts for all five bikes. Today they are ILL or photo estimates (±15-40 mm), or EST for the XT600. One tape-measure session per bike, or forum measurements, would lift chassis accuracy more than any document.
2. **Shock eye-to-eye:** missing for XR650L and NX650; EST for XR650R and XT600. The DR650SE value (456) is aftermarket-only.
3. **Lateral (Z) layout** for every bike: fork-leg spacing, chain line, footpeg span, muffler offset, crankcase width. Only overall widths and a few through-bolt lengths are sourced.
4. **Shapes with no numbers:** crankcases, heads, frames (tube ODs), tanks, seats, plastics, exhaust pipes. These must be fitted to calibrated side views and fiche drawings, with `estimated` tags.
5. **XT600 2KF:** no studio side view and no base manual. It is the weakest bike geometrically.
6. **Target-variant mismatches** E3 (NX650 white/blue year) and E4 (XR650L 2024 colour code). The XR650R side-layout error E1 must be fixed before any XR650R chassis work.
7. **Colour values:** no OEM RGB/Lab exists in any obtained document. Every `approxHex` is an estimate from photos.
8. **Con-rod centre-to-centre length** (needed for `pose()` kinematics) is sourced only for the XR650L/NX650 family: 132 mm from a ProX listing, unconfirmed because the page returned 403. It is missing for the XR650R, XT600 and DR650SE. Cylinder tilt is not printed for the DR650SE or XT600.
