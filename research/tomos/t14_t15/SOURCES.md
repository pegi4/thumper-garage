# Tomos t14_t15 family: sources

This file covers Colibri 14 / 15 (new generation), 14 TL/TLS/TLC, 15 TL/SL/SLH, 15 Sprint, 15 SLC, PTT '77, 90 Electronic and the Dutch 4L / ST50 (1969-1983).

**Collection rules.** All material is public. No logins, payments, captchas or headless browser were used. Downloads are kept under `raw/` and were read only with `python3 -I` scripts from `_scripts/`.

**Fact records.** Every number in `dimensions.json` and `service-data.json` carries `source{doc, loc, quote}`, `tag`, `verified` and `confidence`. The doc ids below are used throughout.

## 1. Documents by type

| type | count | documents |
|---|---|---|
| OEM parts catalogues, text layer (transcribed to parts.json) | 5 | PC14TL80, PC15SLC80, PCE90, PC14TLS, PCC15 |
| OEM parts catalogues, image only (downloaded, NOT transcribed) | 4 | 15 Sprint (78 pp), Colibri 14 VN (85 pp), 14 M (48 pp), ST50 (45 pp) |
| OEM owner/technical manuals | 6 | OM14VN, OM14TLS, OMC15, OM15SL, OMSPRINT, TN14M |
| OEM wiring diagrams | 2 | 90 Electronic: battery version and dry-cell version |
| OEM brochures, leaflets, posters, ads | 10 | BR1976, LF14TL80, LFPTT77, LF15SL73, LFMET73, Colibri 15 Sport leaflet, Colibri 15/14 Touring leaflet, Sprint poster, 90E poster, Colibri 14V ad, plus the 1971 calendar |
| Secondary / museum | 1 | TMS: Brovinsky 2015, Table 3 |
| Community (NL) | 1 wiki page + 79 images + 8 tuning pages | WIKI4L, 4L werkplaatsboek/onderhoud scans, tomosforum Opvoeren pages |
| Sound | 2 freely licensed (generic Tomos, not family-specific) + 33 YouTube links | see SOUND-TUNING.md |

## 2. OEM parts catalogues

Source: obnovi.si. The PDFs are Canon scans with an OCR text layer, saved in `raw/obnovi/`.

| id | file | pp | edition | models (lineup ids) | URL |
|---|---|---|---|---|---|
| PC14TL80 | tomos_14TL.pdf | 56 | 1980, sl/en/fr | tomos_14tl_1980 | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%2014TL%20.pdf |
| PC15SLC80 | tomos_15_SLC.pdf | 51 | 1980 | tomos_15slc | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%2015%20SLC.pdf |
| PCE90 | tomos_90_Electronic.pdf | 71 | 1st ed., sl/sr | tomos_90_electronic | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%2090%20Electronic.pdf |
| PC14TLS | tomos_14TL_15TL_14TLS.pdf | 82 | 2nd ed., sl/sr | colibri_14tl, colibri_15tl, colibri_14tls | https://obnovi.si/katalogi/ (14TL 15TL 14TLS) |
| PCC15 | tomos_Colibri_15.pdf | 79 | 6th ed. 1970 ("6 NMP") | colibri_15_touring_sport | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Colibri%2015.pdf |

Derived files:
- Per-page text is in `text/*.paged.txt`.
- All 339 pages are rendered at 100 dpi in `raw/render/<cat>/p-NN.png`.
- The diagram pages are in `fiche/` (138 PNG + 20 4L GIF/JPG), indexed by `fiche/index.json`.

Pages verified against the page image: PC14TL80 p.24, p.28, p.44; PC15SLC80 p.46, p.48; PCE90 p.26, p.56; PCC15 p.66 (8 pages, 197 rows); see VERIFICATION.md.

The dvotaktol.com flipbooks were downloaded as page images (`<flipbook>/files/page/N.jpg`) into `raw/dvotaktol/<slug>/NNN.jpg`. The matching PDF downloads ask for an email address, so they were NOT used. Flipbook catalogues, image only:
- `katalog-nadomestnih-delov-tomos-15-sprint`: tomos_15_sprint
- `katalog-rezervnih-delov-tomos-colibri-14-vn`: colibri_14vn_14
- `katalog-nadomestnih-delov-tomos-14-m`: 14 M, the 1980s successor of 14 TL, useful for tomos_14tl_1980
- `katalog-rezervnih-delov-tomos-st50`: st50_nl

## 3. OEM manuals

Source: dvotaktol.com flipbooks, base URL `https://dvotaktol.com/<slug>`.

| id | slug | pp | covers | key pages |
|---|---|---|---|---|
| OM14VN | navodila-za-uporabo-in-vzdrzevanje-tomos-colibri-14-vn | 55 | 14 VN, Colibri A-ON, Colibri 15 Touring | 004-007: tech data, drawing |
| OM14TLS | navodila-za-uporabo-in-vzdrzevanje-14tls-14tlc-apn4-apn4H | 47 | 14 TLS, 14 TLC, APN 4/4H | 006-011: description, tech data, ratios, drawing |
| OMC15 | navodila-za-uporabo-in-vzdrzevanje-motornega-kolesa-Colibri-15 | 27 | Colibri 15 (5.3 KM) | 004-007: tech data; 005: dimensioned side view |
| OM15SL | navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-colibri-15-sl | 49 | same text as OMC15, plus a 15 SLC supplement | 005-008, plus the supplement at the end |
| OMSPRINT | navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-sprint | 25 | 15 Sprint (typewritten) | 003-007: tech data; 007: side view with numbered controls |
| TN14M | tehnicno-navodilo-tomos-14-m-15-slc | 43 | 14 M and 15 SLC (sl/sr/en/de) | 003: tech data (printed p.4); 005: side views sl.2/sl.3 |

Resized copies of pages 001-014 of each manual are in `pages/` (index: `pages/index.json`).

## 4. OEM brochures and leaflets

| id | document | where |
|---|---|---|
| BR1976 | Tomos range brochure, POT 5/1976 | dLib IMG-0MZHJFCF (OCR text in `../raw/dlib/items/IMG-0MZHJFCF.txt`); images from dvotaktol `brosura-tomos-1976`, copied to `references/brochure1976_00N.jpg` |
| LF14TL80 | 14 TL leaflet, Pot 8/1980 | dLib https://www.dlib.si/details/URN:NBN:SI:IMG-VCL7IJQH (OCR only) |
| LFPTT77 | PTT '77 leaflet | dLib https://www.dlib.si/details/URN:NBN:SI:IMG-X3F9TXED (OCR only) |
| LF15SL73 | Colibri 15 SL leaflet, POT 3/73 | dvotaktol `letak-colibri-15-sl` |
| LFMET73 | Metalia Commerce 1973 range leaflet | dvotaktol `letak-metalia-commerce-tomos-1973` |
| LFC15S / LFC15T | Colibri 15 Sport leaflet; Colibri 15 / 14 Touring leaflet (LFC15T has the only factory spec of the 15 Touring and Colibri 14 Touring; ids added by the verifier) | dvotaktol `colibri-15-sport`, `letak-colibri-15-14-touring`; copies in `references/leaflet_c15sport_*`, `references/leaflet_c15_14touring_*` |
| - | Sprint electronic poster; 90 electronic poster | dvotaktol `poster-tomos-sprint-electronic`, `poster-tomos-90-electronic` |
| - | Colibri 14 V advertisement; Tomos calendar 1971 | dvotaktol `tomos-koper-moped-colibri-14V-reklama`, `tomos-koledar-1971` |
| - | 90 Electronic wiring diagrams (battery / dry cell) | dvotaktol `elektroshema-tomos-90-electronic-izvedba-*`, copied to `pages/e90_wiring_*.jpg` |

## 5. Secondary and community sources

- **TMS.** Brovinsky, *Motorcycles from Koper*, Tehniški muzej Slovenije 2015, Appendix Table 3, on dLib PDF pp.72-73. Local copy: `../raw/dlib/brovinsky-2015-motorcycles-from-koper.pdf`. Page renders: `pages/tms-72_table3.jpg`, `pages/tms-73_table3.jpg`. The table is transcribed in full in `dimensions.json` under `tmsTable3`. It contains errors; see VERIFICATION.md.
- **WIKI4L.** https://wiki.tomosforum.nl/index.php?title=4L_Exploded_View_en_technische_gegevens is a community transcription of the 4L tech data and parts lists. It holds 495 rows, saved as catalogue TF4L in parts.json, plus 18 exploded views. Werkplaatsboek and onderhoud scans are in `pages/4l_*.jpg`.
- **tomosforum tuning pages.** Saved in `raw/tomosforum/wt_*.json`; see SOUND-TUNING.md.
- **NL type approvals.** NL B 1133 (1971) and NL B 9102 (1979), per `../LINEUP.md`. The approval sheets themselves were not found.

## 6. Known but not downloaded

Available on dvotaktol, but not needed or duplicates:
- duplicate 14TL/90E/C15/15SLC catalogues;
- *20 let Tomosa* 1974 (99 pp);
- *Podmazivanje* (lubrication, 63 pp);
- *Servisni pravilnik* (service rules, 33 pp).

## 7. Paid or closed options

| item | price / barrier | value |
|---|---|---|
| dvotaktol PDF downloads (same content as the flipbooks) | free, but requires an email address | none (the flipbook images are already here) |
| asoundeffect.com "Tomos APN-4 1973" sound pack | about USD 55 | other family (APN-4); same 38x43 engine base |
| Original workshop manual for the 14/15 engine (Tomos "Navodila za popravila") | not found online; second-hand print only (price not checked) | port timing, assembly tolerances |
