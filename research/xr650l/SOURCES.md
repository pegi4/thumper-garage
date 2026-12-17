# Honda XR650L: documents found, documents searched for but not found

Model: Honda XR650L (frame RD06), 1993 to 2024+. The engine is the RFVC 644 cc dry-sump single, related to the XR600R and NX650. It is essentially unchanged across its run; see `service-data.json` under `sections.model_year_changes`.
All paths are relative to `research/xr650l/`. Downloaded files are untrusted data. None of them were executed.

Nature codes: **oem-manual** (Honda service or owner's manual), **oem-brochure** (Honda press or spec material), **dealer-fiche** (parts-catalogue data shown on a dealer site), **aftermarket-spec**, **mirror** (a copy of an OEM document on a third-party host).

## A. Documents obtained
| # | Title | Edition / year | Lang | Pages | URL | Local path | Nature |
|---|---|---|---|---|---|---|---|
| 1 | **Honda XR650L Service Manual** (model-specific; refers to the Common Service Manual for basics) | 1993 MY, (c) Honda 1992. Publication code believed to be 61MY600; the code is not legible on the scanned cover | en | 210 | https://archive.org/details/honda-xr-650-l-service-manual | `raw/archive-org-honda-xr650l-sm/Honda_XR650L_Service_Manual.pdf` (image PDF). Also `..._text.pdf` (archive.org OCR layer), `_djvu.txt` and `_page_numbers.json`. Layout OCR text: `text/xr650l-sm-1993-ocr.txt` | oem-manual (archive.org scan) |
| 2 | Same 1993 service manual, split into 21 chapter PDFs (00 Front cover to 20 Index) | 1993 | en | 21 files | https://drive.google.com/open?id=0B-SYGAaTtZiuZEotc2RQX0RfMlk (linked from https://en.enduro.team/Honda_XR650:_manuals) | `raw/gdrive-enduroteam-xr650l-sm/56_Honda_XR650L-93.zip` and `extracted/` | mirror (duplicate of #1) |
| 3 | Honda XR650L Owner's Manual | 2002 (US) | en | 230 | https://drive.google.com/open?id=0B-SYGAaTtZiuaG14NnFVOEtVa3M (via en.enduro.team) | `raw/gdrive-enduroteam-xr650l-om/XR650L-2002.pdf` (scan, no text). Spec pages are rendered at `pages/om2002-p-185..191.png` | oem-manual (mirror) |
| 4 | Honda XR650L Owner's Manual 31MGW660 | 2018 MY (printed 2017-09) | en | 128 | https://2rom-prd-data.hondamotopub.com/om/AHM/XR650L/2018/XR650L_31MGW660_0.pdf (official Honda Motopub; index page https://www.hondamotopub.com/model/AHM/MGW181) | `raw/hondamotopub-om-2018/XR650L_31MGW660_0.pdf`. Text: `text/xr650l-om-2018-31MGW660.txt`. Parts-location pages: `pages/om2018-p-020..022.png` | oem-manual (official) |
| 5 | Honda XR650L Owner's Manual | 2021 MY (printed 2020-09) | en | 106 | https://s81b12f53dcca2766.jimcontent.com/download/version/1629092429/module/12848571926/name/'21%20Honda%20XR650L%20Motorcycle%20Owner's%20Manual%20PDF.pdf | `raw/jimdo-2021-owners-manual/2021-XR650L-owners-manual.pdf`. Text: `text/xr650l-om-2021.txt` | oem-manual (dealer-hosted copy) |
| 6 | Honda press "Specifications" sheets: 2008, 2012, 2017, 2020, 2021, 2024 | 2008-2024 | en | web | https://hondanews.com/en-US/powersports/releases/ (full URLs are in `service-data.json` sources HN08/HN12/HN17/HN24) | `raw/hondanews-spec-sheets/*.html`. Text: `text/hondanews-*.txt` | oem-brochure |
| 7 | CMSNL parts fiche XR650L 1998 (W) USA. Honda catalogue id 6771, which covers 1993-2000 (colour tables '93-'00). 67 assembly pages: E01-E19, F01-F32, gasket kits, bulk hose, serial/VIN, colour tables | 1993-2000 catalogue | en | 67 diagrams | https://www.cmsnl.com/honda-xr650l-1998-w-usa_model7794/partslist/ | Diagrams: `fiche/cms98_<code>_<name>.gif` (1500 px). Parts tables (ref no., part no., name, qty, supersession) for every assembly: `fiche/cmsnl-xr650l-1998-usa-partslist.json` (1229 lines). Raw HTML: `raw/cmsnl-xr650l-1998-usa/` | dealer-fiche |
| 8 | (Fetched by another agent working in parallel, listed here for completeness.) CMSNL fiche XR650L 2006 (6) USA, the 2001-2006 catalogue | 2001-2006 | en | ~67 | https://www.cmsnl.com/ (model 35344) | `data/cmsnl_2006.json`, `fiche/E_*.gif`, `fiche/F_*.gif`, `raw/cmsnl-2006-usa/` | dealer-fiche |
| 9 | Kibblewhite/KPMI cylinder-head kit 30-33490: valve head diameters, lengths, guide OD | 1993-2022 fitment | en | web | https://www.ramsheadservice.com.au/product/cylinder-head-service-kit-0-465-lift-honda-xr-650l-1993-2022-various-applications-30-33490/ | (values transcribed in `service-data.json`) | aftermarket-spec |
| 11 | (Other agent) Wayback copies of partzilla 2009 XR650L fiche pages | 2009 | en | web | web.archive.org (partzilla) | `raw/wayback-partzilla/` | dealer-fiche (archived) |
| 10 | (Other agent) JT sprocket pages JTF1309 (front) / JTR301 (rear) | | en | web | jtsprockets.com | `raw/jtsprockets/` | aftermarket-spec |

### CMSNL model list
These were obtained from the CMSNL public gateway `getModelsByParent(383)`. CMSNL has XR650L USA catalogues only for **1993 to 2006** (model ids 1160, 7790-7796, 35196-35200, 35344). Later years are not on CMSNL.

## B. Extracted page images (`pages/`)
| Files | What | Source page |
|---|---|---|
| `sm1993-p-010.png` to `-022.png` | **Spec and service-data tables, torque tables** (General, Lubrication, Fuel, Head, Cylinder, Crank, Transmission, Clutch, Wheels, Suspension, Brakes, Charging, Starter, Ignition, Lights, Torque) | SM93 1-4 .. 1-16 |
| `sm1993-p-027.png` to `-032.png` | **Cable and harness routing**: handlebar/headstock, frame left/right, rear brake hose, CDI/regulator, evap tubes (Calif.) | SM93 1-21 .. 1-26 |
| `sm1993-p-033..036.png` | Emission systems; **vacuum hose routing label** (p36) | SM93 1-27 .. 1-30 |
| `sm1993-p-037..200.png` (all non-MEMO pages) | Every exploded "Removal/Installation" and "Disassembly/Assembly" illustration, with torque callouts and procedure tables | SM93 sec. 2-17 |
| `sm1993-p-054.png` | Lubrication system (dry-sump) flow diagram | SM93 4-2 |
| `sm1993-p-067.png` | Carburetor tube routing (49-state / California) | SM93 5-8 |
| `sm1993-p-201.png`, `sm1993-wiring-diagram-0030Z-MY6-6700-300dpi-201.png` | **Wiring diagram** (110 dpi and 300 dpi) | SM93 18-1 |
| `sm1993-p-001..009, 023..026` | cover, contents, model ID/serial location, special tools (bearing driver sizes), lube points | SM93 |
| `om2002-p-185..191.png` | 2002 owner's manual specifications (dimensions, capacities, chassis, lights, torque) | OM02 175-181 |
| `om2018-p-020..022.png` | 2018 owner's manual parts-location views (L/R side, controls) | OM18 18-21 |
| `sm93_pdfp-0xx.png` | (rendered by the parallel agent: duplicates of the spec pages) | SM93 |

**Dimension drawings.** No dimensioned side-view drawing exists in any document obtained. The SM and owner's manuals give only tabulated overall dimensions. Those values are in `service-data.json` under `general_dimensions`: L 2185 mm (1993) or 2190 mm (2002+), W 855, H 1245, WB 1455, seat 950 mm (1993) or 37.0 in (2008+), footpeg 415, ground clearance 330, caster 63deg35' / 27deg, and trail 97 / 102 mm.

## C. Searched for but NOT obtained
| Document | Result |
|---|---|
| Later XR650L service manual editions: **61MY658 = 2018 XR650L Service Manual** (cited in OM18 `text/xr650l-om-2018-31MGW660.txt`). Web search snippets also cite 61MY652 (2012 SM) and 61MY659 (2019 SM) from the 2012/2019 owner's manuals; these could not be verified because the PDFs return 403. Any 2nd-edition or supplement manuals were also searched for. | Sold only through Honda/Helm. No public copy was found. Commercial scans exist (servicemanualwarehouse "2022 XR650L SM"); they were not bought. |
| Honda Common Service Manual (61CSM00) | Not searched in depth; it is a generic Honda manual |
| Owner's manuals 2012 (31MGW600), 2019 (31MGW670), 2023, 2025 on cdn.powersports.honda.com | **HTTP 403 (Akamai bot block)** for automated clients. Not bypassed. The Wayback Machine was "temporarily offline" during this session. ManualsLib has 1995/2005/2008/2019-2025 owner's manuals viewable online, but download needs a captcha, so it was not bypassed. |
| Honda brochures 2021/2022/2023 (powersports.honda.com/-/media/.../xr650l-brochure.pdf) | 403 Akamai block, same as above |
| Parts fiche for 2007-2024 (bike-parts-honda.ca 2014 XR650LE, partzilla, ronayers, babbitts, bikebandit) | Captcha / 403. Not bypassed. CMSNL stops at 2006. |
| Official parts-catalogue PDF (Honda parts list book) | No public PDF found. hondamotopub.com offers only the 2018 owner's manual for the XR650L. |
| Dealer set-up / pre-delivery manual | Not found |
| Factory dimension drawing (side/front view with dimensions) | Not found. A brochure search was started but the session's web-search budget ran out before it finished. |
| Service bulletins | Only aggregator listings were found: a 2005 oil-pressure TSB 10881 (vehicleflaws.com) and a 2023-24 engine TSB MCMSN01182024901 (recallcheck.net). No bulletin text is public. |
| Haynes and Clymer XR600R/XR650L manuals (Clymer: XR600R 1991-2000 / XR650L 1993-2019) | Commercial; not obtained (secondary sources only) |
| German / French / Italian / Spanish editions | The XR650L was a North American model (USA/Canada, also sold in AUS), so no EU-language manuals are expected. None were found. |
| OEM valve head diameters, rim width, disc dimensions in the SM | Not in the SM93 tables. Disc Ø comes from the Honda press sheets, valve Ø from the Kibblewhite kit, and rim size from aftermarket listings (low confidence). |

## D. Added by the verification pass (verify-xr650l, 2026-12-16)
| What | Local path | Nature |
|---|---|---|
| Live re-download of CMSNL 2006 assembly pages F10, F22, E07, F08, F14, E05 and 1998 pages F13, F06, F22 (used to check parts rows) | `raw/verify-cmsnl-refetch/` | dealer-fiche |
| 600-dpi render of the OM18 p.16 right-side "Parts Location" illustration (vector) and a mm-grid overlay scaled to wheelbase 1455 mm, with the steering axis and derived points drawn on | `pages/om2018-p-020_rightside_600dpi_crop.png`, `pages/om2018-p-020_rightside_mmgrid.png` | derived from oem-manual (OM18) |
| WRS HO03FI front disc listing, re-fetched (256/144/4 mm, 4 x 10.5 holes, 166) | https://www.wrs.it/en/used-showcase/186760-ho03fi-left-braking-front-disc-r-fix-honda-xr-l-650-1993-2017.html | aftermarket-spec |
| Re-fetch attempts that failed: oro2u ProX rod (403), lutzkasgarage Kibblewhite (429), firestorm MTX rear disc (404) | - | values stay unconfirmed |
See `VERIFICATION.md` and `MODELING-SHEET.md`. The web-search budget was exhausted during this pass, so no new documents were searched for.
