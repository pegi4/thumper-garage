# Tomos automatic_modern: sources (late automatic mopeds A52 / A55, 1998-2018)

Family members (lineup ids): flexer, standard, luxe, quadro, classic_xl, pack_r, sport_r, youngst_r, funtastic, revival_ts, streetmate, arrow, racing, sprint_a55, st_lx_a55, roadie, street_soul, xl45_taxxity.

All downloads are under `raw/` (gitignored). Text extracts are in `text/`. The parsing and build scripts are in `_scripts/` and run with `python3 -I`. Every file was accessed publicly, with no login, paywall or captcha. Wayback URLs for the tomos.si PDFs need `id_` + `?x80001`.

Tag legend (research/DATA-MODEL.md): `oem-manual`, `oem-brochure`, `aftermarket-spec`, `owner-measured` (community), `derived`, `estimated`.

## 1. Factory parts catalogues (oem-manual): the core of `parts.json`

These are 2010-2012 digital PDFs with a text layer. Columns are `No. | * | Part No. | Denomination | qty per model letter`. Each catalogue has an exploded diagram page before every parts table. The diagrams are rendered in `fiche/<id>/pNN_<section>.png` at 120 dpi, greyscale, 165 images in total.

| id | Catalogue | Type code(s) / VIN type | Model columns | Pages | Rows parsed | Local | URL |
|---|---|---|---|---|---|---|---|
| TSI-SM45 | STREETMATE 45 (EN) | 236260 A26BBC | A | 36 | 482 | raw/tomos-si-prenosi/236260-A26BBC-STREETMATE-45-Spare-parts-manuals.pdf | https://web.archive.org/web/20180820134151/http://www.tomos.si:80/wp-content/uploads/2016/12/236260-A26BBC-STREETMATE-45-Spare-parts-manuals.pdf?x80001 |
| TSI-REV | REVIVAL TS 45 (EN) | 236360 A26BBB | A | 36 | 475 | raw/tomos-si-prenosi/TOMOS-236360-A26BBB-REVIVAL-TS-45-...pdf | https://web.archive.org/web/20180820134502/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-236360-A26BBB-REVIVAL-TS-45-Spare-parts-manuals.pdf?x80001 |
| TSI-RACSI | RACING 45 / RACING 25 (SI) | 236810 / 236815 A26BAF | A / B | 35 | 479 | raw/tomos-si-prenosi/TOMOS-A26BAF00-RACING-SLO.pdf | https://web.archive.org/web/20180820134208/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A26BAF00-RACING-SLO.pdf?x80001 |
| TSI-RAC45 | RACING AT 45 (SI/EN bilingual) | 237320 A26BAF00 | A | 34 | 466 | raw/tomos-si-prenosi/237320-A26BAF00-RACING-45.pdf | https://web.archive.org/web/20180820134020/http://www.tomos.si:80/wp-content/uploads/2016/12/237320-A26BAF00-RACING-45.pdf?x80001 |
| TSI-FLX25 | FLEXER 25 (SI, (c)2012) | 236820 A24D | - | 34 | 464 | raw/tomos-si-prenosi/TOMOS-236820-A24D-FLEXER-25-SI-...pdf | https://web.archive.org/web/20180820134048/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-236820-A24D-FLEXER-25-SI-Spare-parts-manual.pdf?x80001 |
| OBN-FLXXL | FLEXER 25-XL (EN) | 237210 A24D | E | 40 | 458 | raw/obnovi/Katalog_Flexer_25_XL.pdf | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Flexer%2025%20XL.pdf |
| TSI-YXL | YOUNGST'R 45-XL / 25-XL / 20-XL PEDAL | 237385 A26BAC / 237390 A26DAC / 237395 A26DAC | B / C / D | 40 | 512 | raw/tomos-si-prenosi/TOMOS-A26BAC-YOUNGSTR-XL-...pdf | https://web.archive.org/web/20180820133915/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A26BAC-YOUNGSTR-XL-Spare-parts-manual.pdf?x80001 |
| TSI-CXL | CLASSIC-XL 45 K / 25 P / 20 P ("NEW LIGHT") | 237340 A34BAE / 237355 A34DAE / 237360 A34DAE | B / C / E | 37 | 441 | raw/tomos-si-prenosi/TOMOS-A34BAE-CLASSIC-XL-...pdf | https://web.archive.org/web/20180820133920/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34BAE-CLASSIC-XL-Spare-parts-manuals-NEW-LIGHT.pdf?x80001 |
| TSI-STD | STANDARD 25-XL | 237270 A34DAA | D | 37 | 447 | raw/tomos-si-prenosi/TOMOS-A34DAA-STANDARD-25-XL-...pdf | https://web.archive.org/web/20180820134054/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34DAA-STANDARD-25-XL-Spare-parts-catal.pdf?x80001 |
| TSI-QDR | QUADRO 25-EX | 237285 A34DAG | C | 37 | 474 | raw/tomos-si-prenosi/TOMOS-A34DAG-QUADRO-25-EX-...pdf | https://web.archive.org/web/20180820134308/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34DAG-QUADRO-25-EX-Spare-parts-catalgue.pdf?x80001 |

Duplicates and related catalogues:
- OBN-RAC (obnovi "Racing") has text identical to TSI-RACSI.
- OBN-YNG (obnovi "Youngster") has text identical to TSI-YXL.
- OBN-SPT is the 2001 Sprint / Targa / Targa LX catalogue, an A35-era OCR scan of poor quality. It is the frame lineage of the US Sprint/ST/LX A55. Not parsed.
- TF-FLXEXP is `Flexer_Exploded_V.pdf` (31 image-only pages) from https://wiki.tomosforum.nl/images/f/f0/Flexer_Exploded_V.pdf.
- The tomosforum wiki also holds image sets "Tomos_streetmate_parts_manual_*" and "Tomos_revival_2003_exploded_view_*" (A35 Revival). These were listed via the API (`raw/tomosforum/api_*.json`) and are not duplicated here.

## 2. Owner's manuals (oem-manual): `pages/`

| id | Document | Local | URL |
|---|---|---|---|
| OM-SM | Tomos **Streetmate** User's/Owner's manual (US, A55), 25 scanned pages. The wiki files it as "workshop manual". p.24-25 tech specs, p.11 gearbox oil, p.16 chain/levers, p.17 schedule, p.21-22 wiring. **p.5 Fig.3: left and right side-view line drawings** | pages/streetmate_workshop_manual/ | https://wiki.tomosforum.nl (files `Tomos_streetmate_workshop_manual_NN.jpg`) |
| OM-REV | Tomos **Revival** User's manual (US, "REVIVAL Standard, Full optional", A35-era Revival with the same 1195 mm chassis as the Revival TS), 26 pages. p.4-5 specs, **p.7-8 side views**, wiring diagrams (full-optional and standard) | pages/revival_owners_manual/ | https://wiki.tomosforum.nl (files `Tomosrevivalom0NN.jpg`) |

No A55/A52 **workshop manual** (port timing, clearances, torque table) was found in any public source.

## 3. Factory brochures and web pages (oem-brochure)

| id | Document | Content used | Local | URL |
|---|---|---|---|---|
| TSI-KAT16 | TOMOS product catalogue **2016** (SI, 11 pp) | Spec table p.18-19 (Flexer SM, Standard, Standard XL, Funtastic, Classic XL); colour list; model pages with colour dots | raw/tomos-si-prenosi/KATALOG-2016.pdf; references/katalog2016/ | https://web.archive.org/web/20180820134026/http://www.tomos.si:80/wp-content/uploads/2016/12/KATALOG-2016.pdf?x80001 |
| NL-KAT11 | Tomos Nederland catalogue **2011/12** (NL, 19 pp) | Model pages with colours (p.4-14), spec table p.16 (11 models), colour overview p.17 | raw/nl-katalog/Katalog_NL_2011_LR.pdf; references/katalog_nl_2011/ | https://web.archive.org/web/2014/http://admin.tomos.si/static//Content/DownloadItem/Katalog_NL_2011_LR.pdf |
| TSI-WEB12 | tomos.si model pages 2012-16 (old CMS): classic-xl-25, flexer-25-sm, funsportr-25, funtastic-25, racing-25, racing-tt-25, revival-ts-45, standard-25, streetmate-45, youngstr-full--25--45, nl/luxe-ex-25 | Full spec blocks | ../raw/wayback/models/*.txt (hub) | web.archive.org captures of http://www.tomos.si/modeli/moped/<slug> |
| TSI-WEB17 | tomos.si WordPress model pages 2017-18: classic, flexer, flexer-delivery, funtastic, luxe, quadro, racing-tt, **roadie**, **sprint-sport**, standard | Spec tables including EURO 2 / EURO 4 power, variants (XL = oil pump, EX = e-start), colour tabs with studio photos | raw/tomos-si-2017/en_*.html, img/; references/tomos_si_2017/ | e.g. https://web.archive.org/web/20170105005102/http://www.tomos.si/en/moped/roadie/ |
| TNL-WEB | tomos.nl model pages 2005-2012, 55 captures of 27 slugs (incl. **taxxity**, sportr, funsportrestart, packrex, luxeex ...) | Spec block (tank, brakes, start, speed, tyres, weight, price), colour sentences, photos | raw/tomos-nl/; _work/nl_pages.json; references/tomos_nl/ | https://web.archive.org/web/*/http://www.tomos.nl/pages/model/* |
| TUSA-04 | tomosusa.com 2004 Street Line (Arrow, Revival TS, Streetmate, ST): techdata, colors, features | A55 2.3 kW / 4.7 Nm, weights, seat heights, colours | raw/tomosusa/*_2004.html | e.g. https://web.archive.org/web/20041113094156/http://www.tomosusa.com:80/models/street/index.php?area=techdata&model=streetmate |
| TUSA-07 | tomosusa.com 2007 model pages (Arrow R, LX, Revival TS, Sprint, ST, Streetmate, Streetmate R) | Brakes, tyres, weights, tank, colours | raw/tomosusa/*_2007.html | https://web.archive.org/web/2007*/http://www.tomosusa.com/pages/model/* |
| TUSA-BRO04 | Tomos USA Street Line brochure 2004-05 (10 pp) | Photos, colours | raw/tomosusa/streetline_brochure_2004.pdf; references/usa_brochure_2004/ | https://web.archive.org/web/20050224040708/http://www.tomosusa.com:80/models/street/streetline_brochure.pdf |
| press | "24 ur s Tomosom TT 50" (magazine test, 2 pp); Moto-TEST Tomos Classic (2 pp); Scooterxpress Mega eco test (5 pp) | Context only | raw/tomos-si-prenosi/ | tomos.si Prenosi (Wayback 20180820…) |

## 4. Community and aftermarket (aftermarket-spec / owner-measured)

| id | Document | Use | URL |
|---|---|---|---|
| TF-SMTUNE | *Tomos Streetmate A52/A55 Information & Tuning Manual* v1.3.1 (Marctraider, tomosforum.nl, 29 pp) | Jets, needle, timing, intake/exhaust diameters, recalls, colour numbers 070/064, piston data | https://www.tomosforum.nl/uploads/Pim/Tomos_Streetmate_A55_-_Information_and_Tuning_Manual.pdf |
| MYR-VIN | Myron's Mopeds: Tomos VIN numbers (US models and colours per VIN code 2002-2018, tyre/carb/brake table) | US colours, model codes, A55 history | https://www.myronsmopeds.com/2018/01/tomos-vehicle-identification-numbers/ |
| MYR-A55V | Myron's Mopeds: Tomos parts (16 A55 engine versions with part numbers and years; priced A55 top-end list) | Engine-number map, piston/pin data | https://www.myronsmopeds.com/2020/11/tomos-parts/ |
| MYR-BASICS | Myron's Mopeds: owner's manual supplement | Tank sizes, premix, 30 mph/2 hp | https://www.myronsmopeds.com/2010/01/owners-manual-supplement/ |
| MD-A55 | Moped Division: Tomos A55 Technical and Tuning | PHVA 14 jets, ATF, BR8ES 0.85, 26/31 sprockets, 415x104 chain | https://www.mopeddivision.com/tomos-a55-technical-and-tuning/ |
| MD-AIRSAL | Moped Division: A55 70cc Airsal kit with head, **$225.00** | Tuning | https://www.mopeddivision.com/products/tomos-a55-70cc-airsal-cylinder-kit-with-head.html |
| CC-SM | CycleChaos Tomos Streetmate (aggregator, low trust; claims "twin") | Cross-check only | https://www.cyclechaos.com/wiki/Tomos_Streetmate |
| tomoshop.nl | A55 PHVA tuning / Airsal 65 cc 44 mm / cylinders | Returned 162-byte block pages to the automated client. Known only from search snippets and not used for numbers | https://www.tomoshop.nl |

Tuning exhausts named in search results (links only, no prices fetched): Biturbo A55, Tecno Bullet, Tecnigas Next R, RS cigar, Tecno STD Speedy (josdijkman.nl / tomoshop.nl listings), Imperial Blitz (1977mopeds.com), Tecno Funtastic (TF-SMTUNE p.23).

## 5. Sound recordings

Files were downloaded only where the licence allows. They are in `research/tomos/sounds/raw/freesound/`, and the metadata is also in `research/tomos/sounds/automatic_modern.json`.

| Recording | Author | Licence | Length | Place / date / gear | Relevance | Local file |
|---|---|---|---|---|---|---|
| https://freesound.org/people/klankbeeld/sounds/787922/ "moped tomos automatic passing 259 PM 170218_1087" | klankbeeld | CC BY 4.0 | 58.6 s | 's-Hertogenbosch NL (51.68099, 5.30802), 2017-02-18 | **Best match**: a Tomos automatic in NL, so very likely an A52/A55-era snorfiets or bromfiets passing by | 787922_1648170-hq.mp3 (HQ preview) |
| https://freesound.org/people/dibko/sounds/699628/ "Old Tomos.wav" | dibko | CC BY 4.0 | 27.9 s | Slovenska Bistrica SI, 2023-08-17, ZOOM H5 | "Old" Tomos, probably an older model (A3/A35); use as family-adjacent | 699628_10152894-hq.mp3 (HQ preview) |
| https://freesound.org/people/Charel%20Sytze/sounds/22041/ "brommer.mp3" | Charel Sytze | CC BY 3.0 | 48 s | NL, make unknown | Generic Dutch moped | not downloaded (unknown make) |
| https://freesound.org/people/hanstimm/sounds/270/ and /271/ "BROMMER" | hanstimm | CC BY-NC 4.0 | - | - | Non-commercial licence | **not downloaded** |

Full-quality originals on Freesound need a free login, so only the public HQ previews (mp3) were saved. Attribution is required: "<title> by <author> (freesound.org), CC BY 4.0".

YouTube, links only (never downloaded):
- Stock or near-stock:
  - "Tomos Flexer Cold Start" https://www.youtube.com/watch?v=pxVqUuprVDs
  - "A ride with Tomos Flexer SM 25" https://www.youtube.com/watch?v=9L1SzgsXtrc
  - "Tomos Flexer upp för Johannelundstippen" https://www.youtube.com/watch?v=n2dOeVf7dAY
  - "Tomos Streetmate" https://www.youtube.com/watch?v=qHSnIV9fIQc
  - "Fred takes the Tomos A55 powered Streetmate R for a spin" https://www.youtube.com/watch?v=VhJu-dwzwes (heavily modified per its description)
  - "Rollerbank Tomos flexer" (dyno) https://www.youtube.com/watch?v=ShIb6alnhnY
- Exhausts:
  - Biturbo A55 https://www.youtube.com/watch?v=I_PalmqDXaA
  - Tecnigas on Streetmate https://www.youtube.com/watch?v=n1O1rlOjNpE
  - Imperial Blitz A55 https://www.youtube.com/watch?v=VIAsFgNNAwM
  - Streetmate Racing + Biturbo top speed https://www.youtube.com/watch?v=T4DZZFZElKs
  - Sprint A55 + Biturbo https://www.youtube.com/watch?v=fL_PO8M0xWU
  - Sprint A55 + Tecnigas Next https://www.youtube.com/watch?v=aovaNczWmvs

Factory noise figure: Streetmate 25 km/h 77 dB (TF-SMTUNE p.1, community).

## 6. Paid or blocked items (not bought or accessed)

- **No factory A55/A52 workshop manual** was found free or for sale online. ManualsLib lists Tomos A3/A35 manuals (https://www.manualslib.com/brand/tomos/); downloading needs a form/captcha, so it was not used, and it has no A55.
- **Physical parts for measuring the missing data.** Prices are from Myron's Mopeds A55 list (MYR-A55V):
  - 233711 cylinder with piston A55 (A56-B): **$190**
  - 233702 head: **$68**
  - 233709 piston: **$65**
  - 233714 base gasket: $4
  - Port timing, port shapes and the combustion chamber could be measured from these.
- Tuning parts (for the "tuned" config only):
  - Airsal 70cc A55 kit with head: **$225.00** (MD-AIRSAL)
  - Earlier session snapshot of MopedDivision: kit without head $155, 44 mm head $65, Speed Package Airsal 70 + Biturbo $325 (not re-verified)
- tomoshop.nl and maxiscoot (Airsal 65cc 44 mm A55, exhausts): prices were not retrieved because the site blocked automated access.

## 7. Resolved naming conflict: "A52" vs "A55" vs "A56"

- The factory catalogues name the Nikasil piston-port top end **A56** (A56-B = 45 km/h, A56-D = 25 km/h). This is TSI-SM45 p.5: "CYLINDER WITH PISTON A56-B CPL", and TSI-RACSI: "BAT A56-D".
- Tomos USA and the forums call the same engine **A55** (TUSA-04: "A55 single cylinder"; MYR-VIN: first on the 2004 Revival TS, by 2007 on all US models).
- The A24/A34-type mopeds (Flexer, Standard XL, Quadro, Classic XL) and the Youngst'R XL use a **cast A5/Colibri-type cylinder with reed valve**:
  - 229402/229404, piston 227868 38.0 x 50 mm
  - spark plug Bosna F75, SHA carburettor
  - The dealer/forum name for this engine is **"A52"**.
- Both share the A35 bottom end (crankshaft 223421, gear set, Z26 engine sprocket 209078) and 38 x 43 mm.
- See `parts.json` -> `engineTopEnds`.
