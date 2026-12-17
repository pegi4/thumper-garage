# Honda NX650 Dominator (RD02) — document sources (task docs-nx650, retrieved 2026-12-16)

All paths are relative to `research/nx650/`. Every scanned manual is image-only (no text layer, no OCR tool available),
so numeric data were transcribed visually from page images into `service-data.json` (each entry carries doc + page).
Doc ids used in `service-data.json`: SM88, SM91, OM, PC88E, PC89US, HDE.

> Note: other folders in this directory (`raw/cmsnl-nx650-19xx-*-NNNN`, `raw/enduro-team-sm`, `raw/jtsprockets`,
> `raw/misc-aftermarket`, `work/`, `text/sm_1988-89_enduroteam.txt`) were created at the same time by a parallel
> research process; they are not described here.

## 1. Documents found and downloaded

| id | Title | Edition / year | Lang | Pages | URL | Local path | Nature |
|---|---|---|---|---|---|---|---|
| SM88 | Honda **Service Manual NX650 '88-'89** (sections 1-22) | Honda Motor Co. Service Publications Office, 1988; US/California market (VE81A/VE82A carb, rear drum brake) | EN | 234 pdf pages, A4 scan | https://en.enduro.team/images/8/81/Honda_NX650_1988-1989_Service_Manual.pdf (file page https://en.enduro.team/File:Honda_NX650_1988-1989_Service_Manual.pdf) | `raw/enduro-team-sm-1988/Honda_NX650_1988-1989_Service_Manual.pdf` | oem-manual, scan on enduro.team wiki. **Missing in this scan:** all of §11 Transmission, §18 Electric starter, pages 17-5…17-7 |
| SM91 | Same Honda NX650 shop manual, split per section (uploader labelled it "NX 650 1991") | identical layout/pages to SM88 | EN | 16 section PDFs (2…23 pp each) | originally http://www.eikholt.net/hpalt/dommi/manual.htm (site gone); retrieved via https://web.archive.org/web/2004id_/http://www.eikholt.net/hpalt/download/<file> | `raw/wayback-eikholt-sm-1991/` | oem-manual, fan-site upload preserved by archive.org. **Fills the gaps**: §11 Transmission (9 pp), §18 Electric starter (9 pp). Sections 3, 5, 6, 12, 19, 22 could not be retrieved (rate-limited / truncated) — they are present in SM88 anyway |
| OM | Honda **NX500/NX650 Owner's Manual** (codes IG, IIG, E, F, BR, SW, AR, ND, SP, U, ED) | c. 1991 (eikholt label "1991"); covers NX650 + NX500 | EN | 46 pdf pages = 2-page spreads, manual pp. 1-85 | https://en.enduro.team/images/9/9f/Honda_NX500-650_Owners_Manual.pdf ; duplicate as GIF pages: https://web.archive.org/web/2004id_/http://www.eikholt.net/hpalt/download/Only%20Pages%20.zip | `raw/enduro-team-owners-manual/Honda_NX500-650_Owners_Manual.pdf`; `raw/wayback-eikholt-om-1991/extracted/*.GIF` (46 GIFs) | oem-manual |
| PC88E | Honda parts catalogue **NX650 Dominator 1988 (J) England/MKH** — 50 assemblies (E__0100…E__1700, F__0100…F__3200, gasket kits), 1308 part rows | 1988 J, catalogue figure ids MN93-xxxx | EN | 50 diagrams | https://www.cmsnl.com/honda-nx650-dominator-1988-j-england-mkh_model3867/partslist/ | diagrams `fiche/nx650-1988-j-england/<code>_<name>.gif`; HTML `raw/cmsnl-nx650-1988-j-england/`; transcription `parts-catalogue_1988J_england.md` / `.json` | dealer fiche site (CMSNL) reproducing OEM parts book |
| PC89US | Honda parts catalogue **NX650 1989 (K) USA** — 49 assemblies, 1311 part rows + front matter (how-to-use, colour label instructions, colour tables '88/'89, serial numbers, VIN table, bulk hose) | 1989 K USA | EN | 49 diagrams + 8 front-matter pages | https://www.cmsnl.com/honda-nx650-dominator-1989-k-usa_model7485/partslist/ | `fiche/nx650-1989-k-usa/` (incl. `FRONTMATTER_*.gif`); `raw/cmsnl-nx650-1989-k-usa/`; `parts-catalogue_1989K_usa.md` / `.json` | dealer fiche site reproducing OEM parts book |
| HDE | Honda Deutschland **"Unterschiedliche Motorleistungen"** power-version conversion sheets: NX650 RD02 '88/'89, '90, '91, '92/'93, '94; NX650 RD08 | Honda Deutschland GmbH / TÜH | DE | 2 pp each (12) | https://www.honda.de/content/dam/local/germany/motorcycles/pdf/service/leistungsumruestung/NX650_RD02_88_89.pdf ; …/NX650_RD02_90.pdf ; …/NX650_RD02_91.pdf ; …/NX650_RD02_92_93.pdf ; …/NX650_RD02_94.pdf ; …/NX650_RD08.pdf | `raw/honda-de-leistungsumruestung/*.pdf`; images `pages/hondade_leistungsumruestung_*.png`; text `text/hondade_*.txt` (only headers; content is image) | oem official (Honda Germany). Gives intake-joint and main-jet part numbers (#155/#162/#148/#150), rear sprocket 47T/50T (RD02) 46T/48T (RD08), chain 110/112 links, VIN ranges, Vmax 160/135 km/h |
| — | CMSNL front-matter colour tables, cross-check of tank colours in 1988 J Germany (model 3870), 1988 J France (3869), 1989 K Belgium (3878) | — | EN | — | https://www.cmsnl.com/x_model3870/partslist/F__1500.html etc. | summarised in `colours.md` | dealer fiche site |

## 2. Extracted page images (`pages/`) — 110 dpi PNG unless noted

**Dimension drawings:** none of the obtained OEM documents contains an overall dimension drawing (side/front view with
length/height/wheelbase arrows). Dimensions exist only as tables: SM88 1-3 (`service-data.json` → `general_dimensions`)
and OM p.81. Closest "drawings with dimensions":
- `sm88_12-8_front_wheel_assembly_hub_offset.png` — front wheel stack + lacing offset 22.25 mm (disc face → rim side)
- `sm88_13-7_rear_wheel_hub_offset.png` — rear lacing offset 8 mm (hub right face → rim side)
- `sm88_13-15_shock_spring_length.png` — shock spring installed length 237.5 mm
- `sm88_13-14_shock_assembly.png` — shock exploded + drill point 16 mm
- `sm88_5-0_engine_mounting_torque.png` — engine hanger plate/bolt layout with torques
- `sm88_1-2_model_identification.png` — side photos '88 / after '88, VIN / engine no. / carb no. locations

**Cable / hose / wire routing (task item 5):** `sm88_1-9_cable_harness_routing.png` … `sm88_1-17_cable_harness_routing.png`
(SM88 pp. 1-9…1-17 = pdf 11-19: harness rules, handlebar cables, throttle/choke/clutch, brake hose, speedometer cable,
fuse box, ignition coil, purge valve, air intake hose, rear brake light switch, vacuum tube, air cleaner drain, rear shock
drain, separator drain, carburetor overflow, tail/turn harness, after-'88 variants), `sm88_1-18_emission_vacuum_hose_routing.png`,
`sm88_1-19_emission_info.png`, `sm88_2-1_lubrication_system_diagram.png` (oil tank/lines), `sm88_4-6_crankcase_breather.png`,
`sm88_4-7_crankcase_breather_after88.png`.

**Wiring:** `sm88_20-1_wiring_diagram_88.png` (+ `_hires` 160 dpi), `sm88_20-2_wiring_diagram_after88.png` (+ `_hires`),
`sm88_16-0_charging_system_diagram.png`, `sm88_17-0_ignition_system_diagram.png`, `sm91_18-0_starter_system_diagram.png`.

**Exploded / assembly drawings:** `sm88_2-10_oil_pump_exploded`, `sm88_2-14_lubrication_points`, `sm88_4-0_fuel_system_exploded`,
`sm88_4-5_air_cleaner_exploded`, `sm88_4-12_carburetor_exploded`, `sm88_6-0_cylinder_head_exploded`, `sm88_6-18_head_cover_assembly`,
`sm88_7-0_cylinder_piston_exploded`, `sm88_8-0_clutch_exploded`, `sm88_9-0_alternator_starter_clutch_exploded`,
`sm88_10-0_crankcase_exploded`, `sm91_11-0_transmission_exploded`, `sm91_11-6_transmission_assembly` (gear tooth counts),
`sm88_12-0_front_wheel_suspension_exploded`, `sm88_12-14_fork_exploded`, `sm88_13-0_rear_wheel_suspension_exploded`,
`sm88_13-6_rear_hub_assembly`, `sm88_13-10_rear_brake_panel_exploded` (US drum), `sm88_13-12_rear_brake_pedal_linkage`,
`sm88_13-16_shock_linkage`, `sm88_13-20_swingarm_exploded`, `sm88_14-0_hydraulic_brake_exploded`, `sm88_15-4_fairing_exploded`,
`sm88_15-5_rear_fender_exploded`, `sm88_15-6_rear_fender_after88`, `sm88_15-7_exhaust_exploded`, `sm88_19-6_meter_assembly`,
`sm91_18-3_starter_motor`, `sm91_18-5_starter_motor_assembly`.
Owner's manual spreads (parts location, controls): `om_spread_p4.png` … `om_spread_p7.png`.
Honda DE sheets: `hondade_leistungsumruestung_*.png`.

Parts-catalogue diagrams (100 GIFs, 1500 px wide): `fiche/nx650-1988-j-england/` and `fiche/nx650-1989-k-usa/`.

## 3. Other deliverables

- `service-data.json` — 438 entries / 28 sections (schema per task; extra keys `source.kind`, `note`).
- `assembly-order.md` — Honda chapter structure + exact removal sequences (5-2, 6-3, 6-9, 7-2, 8-2, 9-2, 10-3 …).
- `colours.md` — OEM colour application charts (US '88/'89 Astro blue metallic B-123M-U) and EU 1988 paint codes R134 / NH1 / PB198 / YR158M + graphic types.
- `parts-catalogue_1988J_england.{md,json}`, `parts-catalogue_1989K_usa.{md,json}` — full transcription (ref, part no., name, qty, serial range).
- `_scripts/` — parser/builder scripts and `data_sm.psv` (raw transcription table).

## 4. Searched for but NOT obtained

| Document | Result |
|---|---|
| European NX650 service manual / supplement covering rear disc brake, 1990-91 changes, 16 L tank, RD08 (1995-2002, Italian-built) — e.g. "NX650 '97 addendum" mentioned on https://www.xrv.org.uk/threads/nx650-service-manual-newer-than-88-89.157826/ | not found publicly; only sold commercially (retromotorcyclemanuals.com "1988-2003 … plus 1990 and 1997 addendums", emanualonline, eBay CD "1996 to 2003") — not downloaded (paywall) |
| German "Werkstatthandbuch" NX650 (Honda) | only eBay listings (used paper copies); not online |
| Bucheli Reparaturanleitung Nr. 5206 (DE), Revue Moto Technique NX650 (FR) | commercial; a 46-page "Revue Technique Honda NX650 RD02" exists on Scribd (https://www.scribd.com/document/833758931/Revue-Technique-Honda-NX650-RD02) — Scribd requires login to download, not taken |
| Scribd copies of the service manual (252 pp, https://www.scribd.com/doc/307464820/…; https://www.scribd.com/document/454564594/…) and owner's manual "NX650 Dominator 36MN9810" (https://www.scribd.com/document/620469813/…) | login-gated; not taken (36MN9810 = Honda owner's manual publication no. — possibly a different edition from OM) |
| ManualsLib "Honda NX650 Service Manual" (29 pp) and "Honda NX500/NX650 Owner's Manual" (92-93 pp, https://www.manualslib.com/manual/2842363/Honda-Nx500.html) | viewable online only, download behind captcha; not taken (OM above is the same owner's manual family) |
| SlideShare Spanish magazine technical study NX650 J (Feb 1988), https://www.slideshare.net/slideshow/moto-tecnica-honda-nx650_copia-manual-usuario-y-mantenimiento-basico-pdf/285245245 | login-gated download; not taken |
| vdocuments.mx "honda-nx-650-dominator-service-manual" | no direct file link found |
| Haynes / Clymer manual | none exists for NX650 (confirmed by HUBB forum thread https://www.horizonsunlimited.com/hubb/honda-tech/haynes-repair-manual-for-dominator-8844) |
| Brochure / press kit with dimension drawing (1988 Dominator Prospekt) | not found (web-search budget exhausted before a deeper search) |
| Dealer set-up / pre-delivery manual, service bulletins | not found |
| Honda parts catalogue as original PDF/microfiche | not found; CMSNL fiche used instead (also megazip.net, ghmparts.com, oem-parts.hu offer the same diagrams) |
| SM pages 17-5…17-7 (ignition coil / pulse generator / timing detail) | missing from both copies |

## 5. Verification pass (verify-nx650, 2026-12-16)

| What | URL | Local path | Nature |
|---|---|---|---|
| CMSNL 1988 J England pages re-fetched for BOM check: F__0800, F__1000, F__1400, F__2900, F__2300, E__1200, F__2400, F__1500 | https://www.cmsnl.com/honda-nx650-dominator-1988-j-england-mkh_model3867/partslist/<code>.html | `raw/verify-cmsnl-refetch/` | dealer fiche site reproducing OEM parts book |
| JT Sprockets NX650 J 1988 (re-check) | https://www.jtsprockets.com/catalogue/model/s619 | (WebFetch, not saved) | aftermarket-spec |
| NG Brakes disc 046 listing (re-check) | https://en.50factory.com/parts%20news/177021-front-brake-disc-honda-cb-350-450-nx-650-dominator-xl-700-v-transalp-o256-mm-ng-brakes.html | (WebFetch, not saved) | aftermarket-spec |
| Wikipedia NX650 Dominator (re-check of the 41 mm fork claim, which has no citation) | https://en.wikipedia.org/wiki/Honda_NX650_Dominator | (WebFetch) | secondary web, treated as estimated |
| Photo measurement of the 1991 M England studio side photo | (cmsnl model photo, already in `fiche/model-photos/`) | `pages/verify_photo1991_measurement_points.png` | estimated (photo-derived, OEM-calibrated) |

See `VERIFICATION.md` and `MODELING-SHEET.md`.
