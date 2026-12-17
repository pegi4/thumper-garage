# Suzuki DR650SE / DR650S (SP46A): sources

This file was compiled by the `docs-dr650se` research task on 2026-12-16. All paths are relative to `research/dr650se/`.
Nature codes: oem-manual (Suzuki service manual or parts book), oem-brochure, aftermarket-spec, owner-measured, derived, estimated.

## A. Documents found and downloaded

| # | Title | Edition / doc no. | Lang | Pages | URL | Local path | Nature / host |
|---|---|---|---|---|---|---|---|
| 1 | **Suzuki DR650SE Service Manual**. Base 1996 (DR650SET) manual, (c) Suzuki Motor Corp. 1995. Bound-in supplements: sect. 9 DR650SEV/W/X/Y ('97-'00), sect. 10 DR650SEK1 ('01), sect. 11 DR650SEK2-K7 ('02-'08), sect. 12 DR650SEK9 ('09). | Doc no. not printed in this copy (the base manual is commonly catalogued as 99500-42110-01E). Compiled PDF with OCR text layer; sect. 10-12 are born-digital text. | EN | 277 | https://en.enduro.team/images/a/aa/SuzukiDr650se96-09ShopManual.pdf (wiki page https://en.enduro.team/File:SuzukiDr650se96-09ShopManual.pdf) | `raw/enduroteam-sm-96-09/SuzukiDr650se96-09ShopManual.pdf`. Text: `text/sm-96-09-enduroteam.txt`, `text/sm-96-09-enduroteam.paged.txt` (has `==== PDF PAGE n ====` markers) | oem-manual, owner-club wiki (enduro.team) |
| 2 | **Suzuki DR650SE Service Manual**, high-quality colour scan. Base manual plus supplements 9 and 10 (to '01 K1). | Scan dated 2003-07-19, "Paper Capture" with no text layer | EN | 264 | https://en.enduro.team/images/f/fe/DR650manual.pdf | `raw/enduroteam-sm-96-01/DR650manual.pdf` | oem-manual, owner-club wiki. Use it for cleaner photo pages. The pdf page offset vs #1 is about -2 in chapter 3. |
| 3 | **Suzuki DR650SE Owner's Manual** | Part No. 99011-32E63-03A, June 2008 (covers 2009+ US/CA) | EN | 116 | https://en.enduro.team/images/e/ef/DR650_OwnersManual_96_up.pdf | `raw/enduroteam-owners-96up/DR650_OwnersManual_96_up.pdf` (scan, no text) | oem-manual, owner-club wiki |
| 4 | **Suzuki DR650S (2020) Owner's Manual**, served as pdf2htmlEX HTML pages with page background images | 2020 MY, part no. not shown | EN | 129 | https://www.manua.ls/suzuki/dr650s-2020/manual (`?p=1..129`) | `raw/manua-ls-dr650s-2020-owners/` (HTML pages plus `bg_p*.webp`). Text: `text/owners-manual-dr650s-2020-manuals.txt` | oem-manual, manual archive site |
| 5 | **Suzuki Parts Catalogue (SP46A) DR650SEK6** | 2005-9 1st edition | EN | 86 (vector PDF, text extractable) | http://mxrob.com/DR650Parts_05-09.pdf | `raw/mxrob-partscat-05-09/DR650Parts_05-09.pdf`. Text: `text/partscat-05-09-K6.paged.txt`. Tables: `parts/partscat-K6-1st-ed-2005.json` and `.csv` (59 assemblies, 1024 rows) | oem parts catalogue, personal site |
| 6 | **Suzuki Parts Catalogue DR650 K7/K8/K9/L0** (Latin-America issue, Spanish preface, English tables). Frame no. ranges K7 JS1SP46A72100001~ … L0 JS1SP46AA2100001~ | 2010-4 5th edition | ES/EN | 91 (vector) | https://www.moto4.ru/downloads/Suzuki-DR650SE-parts-catalog.pdf | `raw/moto4ru-partscat-10-14/Suzuki-DR650SE-parts-catalog.pdf`. Text: `text/partscat-10-14-5thed.paged.txt`. Tables: `parts/partscat-K7-L0-5th-ed-2010.json` and `.csv` (66 assemblies, 1131 rows) | oem parts catalogue, Russian dealer/forum site |
| 7 | **Suzuki Motor USA 2025 DR650S brochure / spec sheet** | 2025 | EN | 4 | https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2025/dualsport/2025dualsportdr650sosr30.pdf | `raw/suzukicycles-brochure-2025/`. Text: `text/brochure-2025-us.txt`. Pages: `pages/brochure-us-2025-p-*.png` | oem-brochure, official |
| 8 | **Suzuki Motor USA 2026 DR650S brochure / spec sheet** | 2026 | EN | 4 | https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2026/dualsport/2026dualsportdr650spbr20.pdf | `raw/suzukicycles-brochure-2026/`. Text: `text/brochure-2026-us.txt`. Pages: `pages/brochure-us-2026-p-*.png` | oem-brochure, official |
| 9 | WRP fork seal kit WY-55-122 listing, "DR650SE 1996-2020, 43x55x10.5". Not downloaded, cited only. | retail | EN | – | https://www.threepiece.us/bikemaster-fork-seal-43-x-55-x-10-5-429022 (seen in search results) | – | aftermarket-spec |

### Also present in `raw/`, downloaded by a parallel agent (not by this task)
These directories appeared during the run. They are listed here so nothing is double-counted.
- `raw/archive-org-suzuki-dr-650-s-se-all-manuals/all_manuals.pdf`: 452-page compilation. It contains the same SM (with K1), OM 99011-32E63-03A, and a **DR650SEM1 (2021) E24 parts catalogue**. This is the best source for 2021+ part numbers. Text: `text/archive-all-manuals.txt`, `text/partscat-M1-E24-2020-5-1st.paged.txt`.
- `raw/archive-org-brochure-2013/brochure2013.pdf`: 2-page 2013 DR650SE brochure (specs only).
- `raw/bike-parts-suz-2020-M0-E01/`: bike-parts-suz.com 2020 DR650SE M0 E01 assembly pages.
- `raw/ebc-uk-pad-buyers-guide/`, `raw/jtsprockets/`: aftermarket data.
- `parts.json` in the bike root, written by the parallel parts agent.

## B. Derived outputs written by this task
- `service-data.json`: 25 sections, 483 entries. Each value carries a doc id plus manual page and pdf page. It includes `parts_catalogue_dimensions`: 141 fastener, bearing, seal, O-ring and tooth-count rows auto-extracted from PC-K6. Builder: `_scripts/build_service_data.py`.
- `assembly-order.md`: SM chapter structure, engine removal (14 steps), engine disassembly (28 steps), chassis order, and a 24-step exploded-view sequence mapped to parts-catalogue figure codes.
- `parts/*.json|csv`: transcribed parts tables (ref, part no., description with size, qty, remarks). Each figure links to its fiche image.
- `fiche/`: 125 diagram and parts-table page images at 150 dpi, named `<assembly-code>_<name>_<K6|K7-L0>.png`. That is 59 from PC-K6 and 66 from PC-K7L0. Note that PC-K7L0 codes are shifted by one page from B-4 onward, and some of its titles are mislabelled in the source (G-8 is really REAR FENDER, H-6 FRONT CALIPER, H-7 FRONT MASTER CYLINDER).
- Scripts (run outside `raw/`): `_scripts/paged_text.sh`, `parse_partscat.py`, `check_unparsed.py`, `manuals_text.py`, `build_service_data.py`.

## C. Page images (`pages/`) at 110 dpi

### Dimension, specification and setup pages
- `om2008-p110_specifications-1.png`, `om2008-p111_specifications-2.png`: OM 2008 spec tables, including the low-seat dimension variants.
- `om2008-p37_seat-height-change.png`: OM 3-17, damping adjuster position and 40 mm lowering.
- `sm9609-p160_5-47_lowering-seat-height.png`, `sm9609-p161_5-48_lowering-front-fork.png`, `sm9609-p169_5-56_rear-shock-lowering.png`: low-seat conversion. Optional kits 42300-32820 / 42300-32810.
- `sm9609-p159_5-46_shock-spring-setting.png`: shock spring set lengths 253.5 / 247.5 / 238.5 mm.
- `sm9609-p43_3-6_engine-mounting-bolts.png`: engine mount exploded view with bolt lengths (53/100/235/235/130 mm) and spacers (27/65 mm).
- `sm9609-p229..p236_*`: SERVICE DATA tables (7-28..7-35). `sm9609-p233/p259/p271_*carb-data*`: carburetor tables for 1996, 2001 and 2002-08.
- `brochure-us-2025-p-*.png`, `brochure-us-2026-p-*.png`: 2025/2026 side-view photos, colours and spec tables.
- **No dimensioned side-view drawing** (length, height, wheelbase arrows) was found in any document. See section E.

### Wire, cable and hose routing
- `sm9609-p213_7-12_wire-routing-1.png`, `p214_7-13_wire-routing-2.png`, `p215_7-14_wire-routing-3.png`
- `sm9609-p216_7-15_cable-routing-1.png`, `p217_7-16_cable-routing-2.png`
- `sm9609-p218_7-17_carb-airbox-hose-routing.png`, `p219_7-18_PAIR-hose-routing.png`
- `sm9609-p220_7-19_front-brake-hose-routing.png`, `p221_7-20_rear-brake-hose-routing.png`
- `sm9609-p222_7-21_heat-shield-sidestand-spring.png`
- `sm9609-p239_8-2_evap-system.png`, `p240_8-3_evap-hose-routing-california.png`
- Wiring diagrams: `sm9609-p209..p212_7-8..7-11_wiring-diagram-96-*.png` (1996, 4 rotated part pages) and `sm9609-p252_9-11_wiring-diagram-97-00.png`. Wire colour legend is on the same pages. Re-render from the PDF at higher dpi if the wire labels are needed.
- `sm9609-p174_6-3_electrical-component-locations.png`

### Exploded views and procedures from the service manual
Pages p32, 38, 63, 68, 71, 73, 77, 80, 81, 86, 96-99, 110-112, 114, 115, 119, 124, 127, 133, 140, 146, 152, 158, 166, 170, 183, 193, 195, 196, 238 (file names carry the manual page and subject).

### Owner's manual (2008 scan, 2020 HTML backgrounds)
- `om2008-p22/23/24_location-of-parts-*.png`, `om2020-p23/p24_location-of-parts-*.png`
- `om2008-p109_label-locations.png`, `om2020-p122_label-locations.png`, `om2020-p123_labels.png` (tyre and tune-up labels)
- `om2020-p97/98_bulb-replacement*.png`, `om2020-p101_fuse-box.png`, `om2020-p120_serial-number-location.png`

## D. Key facts and conflicts noticed
- **Twin spark plugs.** The head has 2 plugs and one coil with two HT leads (SM 3-9; PC B-3 #20 qty 2).
- **Main jet.** The OCR of SM 7-32 reads "#JLIO". The page image of 10-6 confirms **#140** (E-03), pilot **#42.5** and needle jet **Y-5M**.
- **Drive chain by year.** DID525V9 in 1996-2000. DID525V8 in 2001-08 (and in PC-K6). DID525V9 in 2009 (SM 12-2) and BR2025/2026. DID525V11 in OM2020. All are 110 links.
- **Spark plug.** SM, OM2008 and OM2020 give NGK CR10E / DENSO U31ESR-N. BR2025/2026 list NGK DR8EA / DENSO X24ESR-U. This is probably a brochure error; it is unverified.
- **Fuel tank.** It is 13.0 L (12.0 L California). BR2026 lists 12.0 L for the US 2026 model, while BR2025 lists 13.0 L.
- **Rear caliper.** Brochures say "two-piston", but the SM gives a single 30.23-30.28 mm bore and a sliding caliper (5-34). Treat it as single-piston unless proven otherwise.
- **Disc diameters.** Front 290 mm and rear 240 mm come from the brochure only. They are not in the SM.
- **Overall height.** 1205 mm in 1996-2001; 1195 mm from 2002 (marked as changed in 11-2).
- **2024+.** No mechanical or service-data change was found. The US brochures (2025, 2026) and press (Rider Magazine 2024, Gear Patrol 2027) report colour and graphics changes only.

## E. Searched for but NOT found (or not accessible)
| Searched | Result |
|---|---|
| Service manual for 2010+ (DR650SEL0..., DR650S 2017+, any 2015-2024 supplement) | Not found as a free download. Resellers (servicemanualwarehouse, themotorbookstore) list 1996-2016 and 2020 versions. ManualsLib has "DR650S Service Manual, 188 pages" (https://www.manualslib.com/manual/960206/Suzuki-Dr650s.html) and "DR650SE Shop Manual" (https://www.manualslib.com/manual/1232847/Suzuki-Dr650se.html). ManualsLib downloads need a captcha, so they were not downloaded; both are probably the same 1996-2009 content. |
| Suzuki SM document number (99500-42110-xxE) confirmation | The number is not printed on the pages of the copies obtained. |
| German, French, Italian or Spanish SM | Not found. suzukiclub.cz lists RO-labelled and duplicate EN copies (ids 512, 765, 164). These were not downloaded because they duplicate #1/#2. |
| Owner's manuals for 1996-2007, 2017-2026 (official PDF) | Not found apart from #3 and #4. Suzuki USA does not post them publicly. A 1994-95 DR650 OM (99011-12E61-03A) is a different model. |
| Dealer set-up / pre-delivery manual | Not found. |
| Service bulletins | Not found publicly. |
| Press kit or brochure with a dimensioned side-view drawing | Not found. Brochures have spec tables only. |
| Parts catalogue 1996-2004 (V-K4) and 2011-2020 (L1-L9, M0) as PDF | Scribd has DR650SEL2 (2011-12 1st ed.), K6 Spanish, and K6-K8 3rd edition uploads. They need a login to download, so they were not downloaded. The M1 2021 E24 catalogue is in the archive.org compilation (parallel agent). |
| Online fiche: cmsnl.com, partzilla, babbittsonline, ronayers, bikebandit, revzilla OEM, motorcyclespareparts.eu, bike-parts-suz.com, oem-parts.hu / oem-bike-parts.hr | All returned Cloudflare or "verification required" bot challenges (HTTP 403) to curl and WebFetch. They were not bypassed. |
| Haynes / Clymer DR650 manuals | Paid only (Clymer and Cyclepedia DR650SE titles). Not downloaded. |

## F. Added by the verify-dr650se pass (2026-12-16)
| Source | URL | Local | Nature |
|---|---|---|---|
| Teknik Motorsport stock suspension data, DR650SE 2019: KYB 43 mm fork; stock KYB shock 456 mm eye-to-eye, 123 mm travel, 14 mm shaft, 40 mm body ID | https://www.teknikmotorsport.com/bike-suspension-parts/suzuki/dr650se/2019/?pgnum=4 | (WebFetch only) | aftermarket-spec (suspension shop data) |
| 2026 US brochure side-view image (embedded JPEG plus alpha mask), used for photo-scaled geometry | see A-8 | `pages/brochure2026-img/img-00*.jpg`; overlay `pages/dr650-sideview-2026-annotated.png` | oem-brochure (estimated geometry) |
| 2013 brochure embedded photos (3/4 views; not used for scaling) | see the archive.org brochure | `pages/brochure2013-img/` | oem-brochure |
| Re-fetched to verify: s3performance Stopp DBFSDR696, totalmotorcycle TW41/TW42, YTX9-BS datasheet, TracTive shock page | as cited in dimensions.json | – | aftermarket-spec |
| Dead or blocked on re-check: firestormmotorcycles.com.au rear disc (404), wemoto AB9560 (403) | – | – | values flagged `verified: false` |
See `VERIFICATION.md` and `MODELING-SHEET.md`.
