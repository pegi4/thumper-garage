# Colibri (Puch licence era) and Puch / Norton cooperation models: sources

**Family:** `colibri_puch` plus `puch_licence`. These are the 17 members from `research/tomos/lineup.json`.

**Research date:** 2026-12-17.

**Rules followed:**
- Public sources only. No logins, purchases or captchas.
- No downloaded file was ever executed.
- Every page was read by eye. There was no OCR, because tesseract is not installed.
- The only machine text used is the uploader's OCR layer in the obnovi.si PDF. It is flagged wherever it is used.

## 1. Source ids used in the JSON files

| id | Document | Where | Notes |
|---|---|---|---|
| `CAT61-EN` | *Spare Parts Catalogue - Moped Colibri 03 (+ equipment), 12, T03 (+ equipment), T12*, Tomos Koper, March 1961, English, 154 pp | [dvotaktol](https://www.dvotaktol.com/katalog-rezervnih-delov-tomos-moped-colibri-03-12-T03-T12-en) | All 154 viewer pages fetched. Printed page "1 MP - n" = viewer page - 3. 19 sections transcribed by hand into `data/cat1961_en.txt`. |
| `CAT72-T12` | *Katalog nadomestnih delov Moped Colibri T12 in T12-N*, 1st edition 1972, SL/SR, 105 pp | [obnovi.si/katalogi](https://obnovi.si/katalogi/) | Free PDF, kept in `raw/obnovi/` (gitignored). Figures are on even pdf pages 8-96 and lists on odd pages 9-97. 10 list pages were verified by hand; the rest are auto-parsed from the uploader's OCR. |
| `OM1965` | *Navodila za uporabo in vzdrževanje mopeda Colibri*, 6th edition 1965, SL + SR, 96 pp | [dvotaktol](https://www.dvotaktol.com/navodila-za-uporabo-in-vzdrzevanje-mopeda-tomos-colibri-1965) | Viewer pages 1-16 fetched. Printed page = viewer page - 1. Tech data is on printed pages 9-14. Silhouettes of T-03, T-11, T-12 and T-13 are on viewer pages 6-9. |
| `LF-VS50` | *Colibri VS, K, S, MS 50*, Tomos Koper leaflet (SR), 6 pp | [dvotaktol](https://www.dvotaktol.com/colibri-vs-k-s-ms-50-tomos-koper-zlozenka) | Full spec block is on p.6. The MS 50 side drawing on p.5 is the calibration image. |
| `LF-COL50-EN` | *Moped Colibri 50 ccm*, English export leaflet, 2 pp | [dvotaktol](https://www.dvotaktol.com/moped-colibri-50-ccm) | Spec and variants 01, 02, 03, 04, 11 and 12 are on p.2. Colour photo on p.1. |
| `LF-AOS` | *Colibri A-OS / A-ON, kolo s pomožnim motorjem*, 1972, 2 pp | [dvotaktol](https://www.dvotaktol.com/zlozenka-colibri-aos-aon-kolo-s-pomoznim-motorjem) | |
| `LF-SG250-EN` | *Tomos Motorcycle SG-250*, English leaflet, 2 pp | [dvotaktol](https://www.dvotaktol.com/tomos-motorcycle-sg-250) | Full spec on p.2. |
| `LF-SG-YU` | *Tovarna motornih koles Koper SG, SGA, SGS, SGSA*, leaflet, 8 pp | [dvotaktol](https://www.dvotaktol.com/zlozenka-tovarna-motornih-koles-koper-sg-sga-sgs-sgsa) | Spec on p.6. |
| `LF-SV175-EN` | *Tomos Motorcycle SV 175 ccm*, English leaflet, 2 pp | [dvotaktol](https://www.dvotaktol.com/tomos-motorcycle-sv-175-ccm) | Spec on p.2, including wheelbase 1265 mm. |
| `PUCH-PROG-1956` | Steyr-Daimler-Puch programme leaflet, Werk Freilassing, print code VII.56 (DE), 8 pp | [dvotaktol](https://www.dvotaktol.com/puch-ms-50l-rl-rla-125-sv-175-svs-175-sg-250-sgs-250-zlozenka) | Covers MS 50 L, RL/RLA 125, 175 SV/SVS and 250 SG/SGA/SGS/SGSA. Gives named factory colours. Near-side photos are on pp.4-7, printed rotated 90° (p.4 MS 50 L + RL/RLA 125, p.5 175 SV/SVS, p.6 250 SG/SGA, p.7 SGS/SGSA; verify pass). |
| `LF-RL125` | *Puch RL-RLA 125*, leaflet (DE), 8 pp | [dvotaktol](https://www.dvotaktol.com/puch-rl-rla-125-zlozenka) | Tech data on p.8. |
| `OM-PUCH-ROLLER` | Puch Roller R/RL/RLA 125, SR/SRA 125/150 Betriebsanleitung, 4th edition (DE), 83 pp | [dvotaktol](https://www.dvotaktol.com/navodilo-za-uporabo-in-vzdrzevanje-puch-r-rl-125-rla-125-sr-sra-125-150) | Viewer pages 1-12 fetched. Tech data on printed pages 8-11. |
| `TMS` | Brovinsky, *Tomos* (Tehniški muzej Slovenije 2015), appendix Tables 1-2 | [dLib URN:NBN:SI:DOC-8N2BUC8S](https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S) | Museum secondary source. Tables 1-2 were read in full. |
| `WIKI-COMMANDO` | Wikipedia, *Norton Commando* | https://en.wikipedia.org/wiki/Norton_Commando | Secondary source, Norton only. |
| `P66H`, `P66F` | Puch66 club: Tomos history (NL) and frame-number list | https://www.puch66.nl/artikelen/geschiedenis-tomos/ , https://www.puch66.nl/tomos-framenummers-bouwjaar-model/ | Secondary club source for the Dutch models. The frame list gives years but no models. |
| `SLWIKI` | sl.wikipedia *Tomos* model list | https://sl.wikipedia.org/wiki/Tomos | Only used for "Colibri Mosco", which is unverified. |

**Access note for dvotaktol.com:** each item page embeds a FlipBuilder viewer.
- Page images are public at `/images/katalogi/2025/<doc>/files/page/N.jpg`, about 1360×1920 px.
- The "PDF download" button is an e-mail form (`data-require-email="1"`). It was not used.
- Scripts: `_scripts/dvt_index.py` builds the index and `_scripts/dvt_fetch.py` fetches pages, with a 0.3 s delay between requests.
- Downloads are kept in `raw/dvotaktol/` (gitignored).

## 2. Documents found for this family, by type

These are 58 public documents in total. "Read" means the page images were fetched and used.

| Type | Count | Documents (viewer pages; status) |
|---|---|---|
| Parts catalogues | 11 | Colibri MS/VS 50 (MS 50 L, VS 50 L/S/K/SK), 152 pp<br>Colibri 03/12/T03/T12 SL, 167 pp<br>Colibri 03/12/T03/T12 EN 1961, 154 pp (read)<br>Colibri T12/T12-N 1972 obnovi PDF, 105 pp (read)<br>tomosforum `Colibri_T12_Exploded_V.pdf`, a 19-page fax copy of the same 1972 catalogue<br>Puch 250 SG/SGA/SGS/SGSA 1956, 113 pp<br>the same, 1959, 101 pp<br>Puch R/RL/RLA 125, SR/SRA 125/150 Galeb, 151 pp<br>Puch 125/175 SV/SVS (EN, Feb 1955), 60 pp<br>special-tool catalogue Colibri 1964, 17 pp<br>Tomos/Puch special service tools list, 61 pp |
| Repair / technical manuals | 8 | Priročnik za popravilo Colibri VS 50 1959, 66 pp (thumbs only)<br>Uputstva za opravku Colibri 01-04, 11-12 (1959), 71 pp<br>Puch 250 SG/SGS repair, 58 pp<br>Puch R/RL/RLA/SR/SRA repair, 39 pp<br>Opis in delovanje Puch 250 SG, 3rd edition, 124 pp<br>Puchov dvobatni dvotaktni motor, 16 pp<br>Električne komponente Puch 125/150/250, 22 pp<br>Moped Colibri tehnična knjiga, 124 pp |
| Owner's manuals | 9 | Kratek opis Colibri MS 50, 6 pp<br>Puch MS 50 / MS 50 L 4th edition, 77 pp<br>Colibri 1960 (93 pp), 1963 (94 pp), 1964 (103 pp), 1965 (96 pp, read), 1966 (51 pp)<br>Puch R/RL/RLA/SR/SRA, 83 pp (read pp.1-12)<br>Sears Allstate 250 SGS (EN), 37 pp |
| Leaflets / brochures | 14 | VS/K/S/MS 50 (read)<br>Colibri 50 ccm EN (read)<br>A-OS/A-ON (read)<br>Puch programme 1956 (read)<br>SG/SGA/SGS/SGSA YU (read)<br>Puch SG 250<br>SV-SVS 175<br>RL-RLA 125 (read)<br>SG-250 EN (read)<br>SV 175 EN (read)<br>factory leaflet<br>Zloženka Tomos Koper<br>Brošura Tomos Koper<br>postcard 1959 |
| Other factory print | 7 | Warranty booklets 1963 and 1967<br>SV 175 warranty letter<br>*Podmazivanje motornih vozila Tomos* (lubrication), 63 pp<br>*Vozimo moped* 1963, 84 pp<br>Koledar 1971<br>*20 let Tomosa* 1974, 99 pp |
| Secondary | 9 | TMS book<br>dLib *Sa Tomosom na Arktik* 1968<br>Muzej novejše zgodovine Celje Colibri VS 50 (1957) page<br>Wikipedia Norton Commando<br>Puch66 ×2<br>sl.wiki<br>dvotaktol articles on the 3-speed Colibri build and the SG 2×6 V battery box |

The full index, with flipbook URLs and page counts, is in `raw/dvotaktol/dvt_index.json`, which is gitignored and holds 50 item pages.

**Not in this era:** "Tomos Colibri tehnično navodilo", dated 1989, belongs to the later Colibri families.

## 3. Committed images

**`fiche/t12_t12n_1972_obnovi/`:** 45 grey JPEGs, `grpNN_<name>_pdfpNNN.jpg`, covering all 22 groups of `CAT72-T12`.

**`fiche/colibri_03_12_T03_T12_1961_en/`:** 53 grey JPEGs, `secXX_viewerpNNN.jpg`, covering all exploded views of `CAT61-EN`.

**`pages/`:** 21 spec pages:
- VS/MS 50, Colibri 50 ccm EN and A-OS/A-ON leaflet pages
- OM1965 viewer pages 10-15
- SG-250 EN, SG YU, SV-175 EN and RL 125 leaflet pages
- Puch Roller manual viewer pages 9-12
- CAT61 cover and index pages

**`references/`:** 16 images. The calibration status of each is in `dimensions.json` under `calibrations`, and is summarised in MODELING-SHEET §3.

## 4. Sound

All recordings are listed in `sounds/RECORDINGS.json`. Files are under `research/tomos/sounds/raw/colibri_puch/`, which is gitignored.

Downloaded: 8 Freesound HQ previews (MP3, 128 kbps), all CC BY 4.0. Attribution must be given as `"<title>" by <author> (freesound.org), CC BY 4.0`.

| Recording | What it is | Length |
|---|---|---|
| dibko "Old Tomos" #699628 | Tomos moped, model unknown, Slovenia | 27.9 s |
| roman_cgr #415037 | Old Norton, ride | 105.9 s |
| roman_cgr #415038 | Old Norton, start | 38.5 s |
| YleArkisto #255128 | Norton 4-stroke racer, analogue tape | 40.4 s |
| BockelSound #488695 | Simson Schwalbe 50 cc 2T, running (analogue) | 58 s |
| BockelSound #488696 | Simson Schwalbe 50 cc 2T, start/stop (analogue) | 25 s |
| extrafonia #198614 | Italian vintage 50 cc moped | 69 s |
| JustinBW #78651 | Trac moped, idle | 39.8 s |

Links only, not downloaded:
- Non-commercial licences: 1andraco1 #587858 and #587860 (Komar), aspergineering #39656 (British show including Norton), Tuben #161399, tim.kahn #276966 (Vincent) and hanstimm #270.
- CC BY but off-target: Charel Sytze #22041 (BY 3.0) and klankbeeld #787922 (Tomos automatic).

YouTube: 35 links, never downloaded, in `RECORDINGS.json → youtube`. They cover:
- 13 for the T12, including the 1966 factory-condition and 1967 restoration videos
- 03 (1959) and T13 (1967)
- VS 50 (1957)
- Puch MS 50
- 5 for SG 250 / SGS
- 3 for SV / SVS 175
- Galeb SR 150 and RL 125
- Norton Fastback
- the Dutch 3L engine

**Gap:** there is no freely licensed recording that is identified as a Colibri, SG, SV or Galeb.

## 5. Tuning

Kept in `service-data.json → tuning`.

**Factory options (catalogue-verified):**
- Rear sprocket z = 34 / 31 / 35
- Chain with 94 or 92 rollers
- Bing/SRB 12 mm carburettor: main jet 50 (spare 48)
- Dell'Orto T 7 12D: main jet 48 (spares 46 / 50)
- SGS = factory sport version of the SG

**Aftermarket parts for the Puch MS/VS 50 engine type.** All come from search listings and are not checked against Tomos-built engines:
- Maxiscoot 60 cc 40 mm cast-iron cylinder (IP39701)
- Schmitt "Sportfreund" 60 cc cylinder
- GPO 41 mm "Sombrero" 57 cc kit (mofakult 37468)
- PSR 6-port 50 cc set with Bing 15 mm carburettor
- Bing 1/15 carburettor

**Club build:** the dvotaktol 3-speed Colibri build article (2023-03-29) uses:
- 40 mm piston and aluminium cylinder
- main jet 60
- CKR con-rod
- Champion L82C plug

**Video:** an RL 125 tuned to 8.5 hp (YouTube, link only).

## 6. Paid options (not bought)

Prices are from search snippets dated 2026-12. Check the seller page before buying.

| Item | Where | Price |
|---|---|---|
| Werkstatthandbuch Puch Typ 250 SG/SGS (German repair manual, USB file) | [eBay.de 197983666801](https://www.ebay.de/itm/197983666801) | 24.99 EUR |
| Puch Type 250 repair manual, used booklet | [finn.no 455327439](https://www.finn.no/455327439) | 390 NOK |
| Large repair manual 1955 Puch, 206 pp (covers MS 25/50, VS 50) | [mofakult 30436](https://mofakult.de/en/large-repair-manual-1955-puch-30436) | 70.00 EUR |
| Puch MV / VS / DS parts catalogue (reprint) | [puchshop.de](https://www.puchshop.de/en-gb/puch-mv-vs-ds-parts-catalogue-nts.html) | 14.90 EUR |
| Puch VS 50 R/RS parts catalogue | [mofakult 34386](https://www.mofakult.de/en/spare-parts-catalog-puch-vs-50-r-rs-34386) | price not captured |
| Puch M50 parts catalogue (Austria) reprint, as an analogue | [mofakult 30790](https://www.mofakult.de/en/spare-parts-catalog-puch-m50-at-30790) | 46.40 EUR |
| Haynes Puch MS/MV/M2/M3/VS manual (used) | [eBay.de 126814329453](https://www.ebay.de/itm/126814329453) | about 16-70 EUR, varies by listing |
| Puch Wieser 2026 parts catalogue (sells new and used SG/MS parts, e.g. MS front fork 279 EUR, used SG swingarm 150 EUR) | [PDF](https://a.storyblok.com/f/293807513162067/x/b91f8cede4/puchwieserkatalog_2026.pdf) | free catalogue; parts are paid |
| dvotaktol PDFs of all the documents above | dvotaktol.com | free, but behind an e-mail form (not used) |

## 7. Scripts

All scripts are in `_scripts/`, run with `python3 -I`, and read downloaded files only as data.

| Script | Purpose |
|---|---|
| `dvt_index.py`, `dvt_fetch.py` | dvotaktol viewer index and page fetch |
| `sheet.py`, `crop.py`, `rot.py`, `grid.py` | Contact sheets, crops and pixel grids used for reading and calibration |
| `wheelscan.py` | Experiment; inconclusive on halftone images |
| `build_parts.py` | Builds `parts.json` from `data/cat1961_en.txt`, `data/t12_1972_verified.txt` and `text/obnovi_t12_t12n_1972.paged.txt`. That text file is the uploader's OCR layer, extracted with `pdftotext -layout`. |
| `build_specs.py` | Builds `service-data.json`, `dimensions.json`, `colours.json` and `sounds/RECORDINGS.json` |
