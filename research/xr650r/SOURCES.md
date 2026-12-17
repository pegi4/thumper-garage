# Honda XR650R (2000-2007) - documentation sources

Model facts from the documents: frame code **RE01** (VIN prefix `JH2RE01A*`, engine number prefix `RE01E`), model code / part-number
prefix **MBN** (e.g. 15510-MBN-670; Honda uses `MBN` for all XR650R-specific parts. No `MY6` prefix found: parts carrying other prefixes,
such as 43108-MY6-671 brake-pad spring or 44701-MN1-671 rim, are shared with other models). Model-year suffixes: Y=2000, 1=2001 ... 7=2007
(base model names XR650RY, XR650R1 ... XR650R7). Market type codes: ED European direct sales, U Australia, DK/KPH general export,
CM Canada, USA (A/AC California). The SM covers ED, U, DK only; the US-only types are covered by the owner's manuals and the USA fiche.

Nature tags: **oem-manual**, **oem-brochure** (press/spec sheet), **dealer-fiche** (online dealer mirror of the Honda parts catalogue),
**manual-archive** (third-party upload of an original Honda document), **archive.org**.

## 1. Documents found and downloaded

| # | Title | Edition / year | Language | Pages | URL | Local path | Nature |
|---|---|---|---|---|---|---|---|
| 1 | Honda XR650R Service Manual (shop manual), types ED/U/DK | Feb 2000, Honda Motor Co. Service Publication Office. Scanned 2002 by "batboy", OCR'd 2019 | English | 325 | https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf | `raw/cyclechaos-sm/Honda_XR650R_service_manual.pdf` (byte-identical copy also at `raw/cyclechaos-service-manual/`, downloaded by a parallel agent) | manual-archive (original Honda doc) |
| 2 | Same scan, earlier non-OCR upload with higher image quality (150 ppi, less compressed). Used for the wiring and routing images | 2002 | English | 325 | http://web.archive.org/web/20161110220113id_/http://xr650r.barbershack.com/downloads/XR650R/Honda_XR650R_manual.pdf (originally xr650r.barbershack.com) | `raw/barbershack-wayback-sm/Honda_XR650R_manual.pdf` | archive.org (Wayback) |
| 3 | 2005 Honda XR650R Owner's Manual, 31MBN650 | USA/Canada, 2004 print | English | 205 | https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2005/2005_XR650R.pdf | `raw/honda-owners-om-2005/2005_XR650R.pdf`, text `text/owners-manual-2005.txt` | oem-manual (official Honda site) |
| 4 | 2006 Honda XR650R Owner's Manual, 31MBN660 | USA/Canada, 2005 print | English | 205 | https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2006/2006_XR650R.pdf | `raw/honda-owners-om-2006/2006_XR650R.pdf`, `text/owners-manual-2006.txt` | oem-manual |
| 5 | 2007 Honda XR650R Owner's Manual, 31MBN670 | USA/Canada, 2006 print | English | 205 | https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2007/2007_XR650R.pdf | `raw/honda-owners-om-2007/2007_XR650R.pdf`, `text/owners-manual-2007.txt` | oem-manual |
| 6 | 2004 Honda XR650R Specifications (press release) | 2004 MY | English | web | https://hondanews.com/en-US/powersports/releases/release-a7ce51a7682d3f2ab47fbb004c34c554-2004-honda-xr650r-specifications | `raw/hondanews-press/2004-specs.html` | oem-brochure (American Honda) |
| 7 | 2005 Honda XR650R Specifications (press release) | 2005 MY | English | web | https://hondanews.com/en-US/releases/release-830e7f8b6c3ae5cc542e50004c34c3f1-2005-honda-xr650r-specifications | `raw/hondanews-press/2005-specs.html` | oem-brochure |
| 8 | 2005 Honda XR650R Features (press release). Body text did not extract (JS-rendered) | 2005 | English | web | https://hondanews.com/en-US/releases/release-533e17f94e7d1c5d77232e004c34c3f2-2005-honda-xr650r-features | `raw/hondanews-press/2005-features.html` | oem-brochure |
| 9 | Honda parts catalogue XR650R 2004 (4) **European Direct Sales**: 48 assemblies with diagrams and full part tables (ref, part no., name, qty, serial range) | catalogue 6031 | English | 48 diagrams | https://www.cmsnl.com/honda-xr650r-2004-4-european-direct-sales_model6946/partslist/ | `fiche/xr650r-2004-ed/` (`parts.json`, `parts.md`, `*.gif` 1500 px), raw HTML `raw/cmsnl-xr650r-2004-ed/` | dealer-fiche |
| 10 | Honda parts catalogue XR650R 2006 (6) **Australia** (road-registrable U type with turn signals) | | English | 51 diagrams | https://www.cmsnl.com/honda-xr650r-2006-6-australia_model8196/partslist/ | `fiche/xr650r-2006-aus/`, `raw/cmsnl-xr650r-2006-aus/` | dealer-fiche |
| 11 | Honda parts catalogue XR650R **USA** (2004 page; the catalogue contains colour tables '00-'06, so it is the cumulative US book) | | English | 62 assemblies | https://partscatalog.eu/en/honda/oem/motorcycle-parts/xr650r-2004-4-usa | `fiche/xr650r-2004-usa/` (64 files incl. colour tables, serial-number locations, VIN table), `raw/partscatalog-eu-xr650r-2004-usa/` | dealer-fiche (diagrams hosted by cmsnl) |
| 12 | Parts tables only (no images): 2000 ED (model 6953), 2007 ED (20207), 2000 AUS (6954), 2000 Canada (6951), 2003 Canada (6937), 2004 General Export KPH (6945) | | English | | https://www.cmsnl.com/x_model{ID}/partslist/ | `fiche/xr650r-*/parts.json`/`parts.md`, `raw/cmsnl-*` | dealer-fiche |
| 13 | Variant comparison (assembly presence and part numbers that differ from 2004 ED) | generated | | | | `fiche/VARIANTS.md` | derived |

Other cmsnl XR650R model IDs exist but were not scraped: 6929-6936, 6938-6944, 6947-6950, 8188-8195 (all years 2000-2007, Canada/GE/ED/AUS).
The full list is in the "cmsnl model IDs" note at the end.

**Material from a parallel agent in this folder (not written by this task):** `scripts/scrape_suncity.py`, `scripts/suncity_*.json`,
`raw/suncity-fiche-2000..2006/`, `fiche/<year>_<assembly>.png` (Sun City Motorcycles, Honda Australia fiche,
https://shop.suncitymotorcycles.com.au/partFinder/fiche/honda-motorcycles/<year>/xr650r/<assembly>), `raw/bike-parts-honda-2004-13MBNY41/`
(bike-parts-honda fiche webp images), and `text/service_manual.txt`.

## 2. Extracted outputs

- `service-data.json`: about 430 entries in 18 sections (general dimensions, frame, engine, drive train, electrical, lubrication, fuel,
  cooling, head/valves, cylinder/piston, clutch/kick/shift, crankcase, transmission, front, rear, brakes, maintenance, and 122 torque rows
  with thread diameter and quantity). Every row carries `source.doc` + printed page + PDF page.
- `assembly-order.md`: chapter structure and the outer-to-inner removal sequence.
- `text/service-manual-2000.txt` (pdftotext -layout of #1). `text/sm2000-pagemap_pages.txt` (same text with `#### PDF PAGE n ####` markers).
  `text/sm2000-pagemap.tsv` (PDF page to printed page labels). PDF page = printed page + 4 in section 1.
- `_scripts/`: scraper and builder scripts (cmsnl_scrape.py, pceu_scrape.py, build_service_data.py, fiche_diff.py, pagemap.py).

## 3. Page images (`pages/`)

| file | content | source |
|---|---|---|
| `sm2000_p007_model-identification-007.png` | SM 1-3: ED vs U type photos, frame/engine/carb serial locations | #1 |
| `sm2000_p008..p019_specs-*.png` | SM 1-4..1-15: all spec and torque tables (used to check the OCR) | #1 |
| `sm2000_p017_specs-017.png` | also has 2 small dimension drawings: carb insulator clamp gap 12 ± 1 mm, cylinder stud projection 167 ± 1 mm | #1 |
| `sm2000_p022/p023_lubrication-seal-points-*.png` | SM 1-18/1-19: lubrication and seal points | #1 |
| `sm2000orig_cable-harness-routing-024/025/026.png` | **SM 1-20..1-22 cable & harness routing** (ED, DK, U types: throttle/clutch/decompressor cables, brake hose, speedometer cable, regulator, relay, harness, breather/vent tubes) | #2 |
| `sm2000orig_p313..p317_wiring-diagram-*.png` | **SM section 18 wiring diagrams**: ED (313-314), DK (315-316), U (317, diagram no. 0030Z-MBN-6500) | #2 |
| `sm2000_p066_sec4-lubrication-system-diagram` | dry-sump oil flow (frame down-tube tank) | #1 |
| `sm2000_p076_sec5...p296_sec17-*` | the "N-0" assembly illustration of each section (fuel, cooling flow, engine mounts, head, cylinder, clutch/kick/shift, alternator, crankcase, transmission, front end, rear suspension, brakes, electrical) | #1 |
| `sm2000_p265/p266_shock-linkage-bearings-*.png` | shock arm/link needle-bearing press depths and collar layout | #1 |
| `om2007_p021..p023-*.png` | OM "Operation Component Locations": side views, line art | #5 |
| `om2007_p064..p066-*.png` | OM "Maintenance Component Locations": LH/RH side views | #5 |
| `om2007_p110..p113-*.png` | OM sub-frame/muffler removal and rear spring preload procedure (spring length 230.5-244 mm) | #5 |
| `om2007_p166-166.png` | OM VIN / engine number locations | #5 |

**Dimension drawings:** none of the downloaded documents has a dimensioned side-view drawing (overall length/height/wheelbase drawing).
The numbers are given only in tables (SM 1-4, OM "Specifications"). Fiche diagrams `F__2600 FRAME BODY` / `F-25 FRAME` are the best
geometry references for the frame.

## 4. Key differences between documents/markets (for the configurator)

| item | ED/DK/U SM (2000) | USA OM 2005-07 / press |
|---|---|---|
| Overall length | 2,255 mm | 2,195 mm |
| Overall height | 1,245 mm | 1,240 mm |
| Wheelbase | 1,485 (ED/DK), 1,490 (U) | 1,475 mm (OM); 58.3 in = 1,481 mm (press) |
| Seat height | 939 mm | 36.8 in = 935 mm (press) |
| Caster / trail | 27°32' / 108 mm | 27°47' / 111 mm |
| Tyres | 3.00-21 51P / 4.50-18 70P IRC TR8 | 80/100-21 51M / 110/100-18 64M |
| Final drive | 48/14 (ED/DK), 41/15 (U) | 48/14 |
| Chain links | 110 (ED/DK), 108 (U) | 41-pin length 635 new / 638 limit |
| Main jet | #175 (ED/DK, PE78C), #112 (U, PE78D) | not in OM (California "AC" version adds an air-suction valve, USA fiche E-18) |
| Brake discs | front 3.0 mm (ED/DK) / 3.5 mm (U) nominal; rear 4.0 / 4.5 mm | - |
| Lights | headlight 35/35W, tail/brake 21/5W, turn signals (DK/U), position light (ED), horn | headlight 12V-35W, taillight 12V-3.4W, no battery |
| Dry weight | 131 kg (ED/DK), 133 kg (U) | 125.5 kg (127 kg California) |
| Fuel reserve | 4.5 L (as printed) | 2.0 L |

## 5. Searched for but NOT found / not downloadable

| document | result |
|---|---|
| US Service Manual **61MBN00** (2000) and later editions 61MBN04 / 61MBN06 | Only sold on eBay or as paid PDFs (emanualonline, emanuals.com, heydownloads, retromotorcyclemanuals). The Scribd upload "Honda XR650R Shop Manual" (325 pp, https://www.scribd.com/doc/215338230/Honda-XR650R-Shop-Manual) appears to be the same batboy ED/U/DK scan; Scribd requires login, so it was not downloaded. |
| Owner's manuals 2000-2004 (31MBN600..640) | Not on owners.honda.com (404 for 2000-2004 URL patterns). A 2004 OM is viewable on ManualsLib (https://www.manualslib.com/manual/581636/Honda-Xr650.html, 135 pp, specs on p.129). Its download needs a captcha and the page text is image-only, so it was not captured. |
| European / Australian owner's manual (ED/U), other languages (DE/FR/IT/ES) | not found (web-search budget for this session ran out before multilingual searches) |
| Dealer set-up / pre-delivery instructions | not found |
| Parts catalogue as PDF (Honda 13MBN/14MBN parts book; Helm sells the paper "2000-2007 XR650R Parts Catalog" 14MBNYE1, https://www.helminc.com/helm/product2.asp?class_2=AHC&Sku=14MBNYE1) | Not freely available. Replaced by dealer fiche scrapes (same content: diagrams, ref no., part no., qty). |
| Brochures with dimension drawings, press kit 2000 | 2000 launch article on off-road.com (https://off-road.com/dirtbike/2000-honda-offroad-motorcycles-22438.html) is behind a bot paywall (tollbit) and is not in the Wayback Machine; not read. Honda Global / Honda Europe brochures not found. |
| Honda R&D Technical Review paper on XR650R | none found (the 014-1 paper is about the CRF450R and was discarded) |
| Service bulletins / recalls / supplements for model-year changes | not found (search budget exhausted). Year changes can be inferred from `fiche/VARIANTS.md`. |
| Haynes manual (2000-2007 XR650R, 318 pp), Clymer M225, Cyclepedia online | commercial only, not downloaded |
| motorcyclespareparts.eu fiche | HTTP 403 to scripted and WebFetch access |
| xr650r.barbershack.com other files (Honda_Common_Service_Manual.pdf, 7.4 MB) | in the Wayback CDX (http://xr650r.barbershack.com/downloads/XR650R/Honda_Common_Service_Manual.pdf, snapshot 20121203004251). Not downloaded: generic, not XR650R-specific. |

## 6. cmsnl model IDs for XR650R (all on https://www.cmsnl.com/x_model{ID}/partslist/)
6929 2001 CANADA · 6930 2001 GE KPH SSW · 6931 2001 ED · 6932 2001 AUS CSW · 6933 2002 CANADA · 6934 2002 GE KPH SSW · 6935 2002 ED ·
6936 2002 AUS CSW · 6937/6938 2003 CANADA · 6939 2003 GE KPH CSW · 6940 2003 GE CSW · 6941/6942 2003 ED · 6943/6944 2003 AUS SSW ·
6945 2004 GE KPH CSW · 6946 2004 ED · 6947 2004 AUS SSW · 6948 2005 GE KPH CSW · 6949 2005 ED · 6950 2005 AUS SSW · 6951 2000 CANADA ·
6952 2000 GE KPH SSW · 6953 2000 ED · 6954 2000 AUS CSW · 8188/8189 2005 GE CSW · 8190/8191 2005 ED SSW · 8192/8193 2005 AUS SSW ·
8194 2006 GE KPH · 8195 2006 ED · 8196 2006 AUS · 20206 2007 GE KPH · 20207 2007 ED.

## 7. Verification pass (verify-xr650r, 2026-12-16)
See `VERIFICATION.md` and `MODELING-SHEET.md`. New page renders: `pages/om2007_p065_LH_400dpi.png`, `pages/om2007_p066_RH_400dpi.png`
(OM 2007 PDF pages 65/66 = printed p.56/57, rendered at 400 dpi for scaled measurement; source #5). Scripts in `verify/`.
