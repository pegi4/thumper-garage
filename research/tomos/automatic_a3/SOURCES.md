# Tomos Automatic A3 / A35 / Colibri: sources

Family: `automatic_a3` (members automatic_t_tt, automatic_n_nt, automatic_c, automatic_1, automatic_a3, automatic_a3m_ms_ml, automatic_a3s_l_sl, automatic_a3_it, automatic_a3_nl, s1_nl, us_a3_automatic, us_bullet, colibri_1989, targa, sprint_a35, st_lx_a35, tt_classic, classic_1999, revival_a35, funky_a35, tx50_super_tom).
Compiled 2026-12-17. Every value in `service-data.json`, `dimensions.json`, `colours.json`, `parts.json` and `sound-tuning.json` cites one of the doc ids below.

Rules followed:
- Public sources only.
- Downloads are kept under `raw/`, which is gitignored by `research/**/raw/`. They were read only with `python3 -I` scripts from `_scripts/`, or with `pdftotext`/`pdftoppm`.
- Nothing downloaded was executed.

## A. Factory documents downloaded and used (the backbone)

| id | document | pp | local | url | how read |
|---|---|---|---|---|---|
| OBN-A3MS-1985 | **TOMOS A3MS / A3ML spare parts catalogue, ed. 1985** (sl/en/fr/it, 16 groups, index) | 45 | raw/obnovi/A3MS_A3ML.pdf | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A3MS%20A3ML.pdf | groups 6-14 transcribed by eye (`transcriptions/a3ms_*.json`, verified); the rest from the embedded OCR layer, with the index used as a check |
| OBN-A3SLLS | TOMOS A3SL (227 150) / A3L (227 140) / A3S (227 130) catalogue | 46 | raw/obnovi/A3_SL_L_S.pdf | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A3%20SL%20L%20S.pdf | OCR layer only (unverified) |
| OBN-A35SLSL | A 35 S (227 760) / A 35 L (227 610) / A 35 SL (227 615) catalogue; part numbers printed on the drawings, index on pp.17-19 | 19 | raw/obnovi/A35S_A35L_A35SL.pdf | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20A35S%20A35L%20A35SL.pdf | pp.9-10 by eye (verified); others from the OCR of the labels |
| OBN-SPRINT-TARGA-2001 | Sprint / Targa / Targa LX catalogue 2001 (kick- and pedal-start versions A-F; colour-suffix system) | 47 | raw/obnovi/Sprint_Targa_Targa.pdf | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Sprint%20Targa%20Targa.pdf | OCR layer (clean print, unverified) |
| OBN-COLIBRI-A5 | Colibri A5 catalogue | 19 | raw/obnovi/Colibri_A5.pdf | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Colibri%20A5.pdf | rendered to fiche/ only; no text layer and not transcribed |
| WM-A35 | **Tomos COLIBRI / A 35 workshop manual** (EN): specs, ratios, torques, bearings, port maps and timing for 50 and 40 km/h, wiring | 52 | raw/archiveorg/colibri_a35_wm.pdf (text: text/colibri_a35_wm.txt) | https://archive.org/download/manualzilla-id-6026062/6026062.pdf | text layer, plus pages read by eye (pp.5, 37-39 saved to pages/) |
| WPB-A3-NL | Werkplaatshandboek TOMOS A3 (Tomos Nederland B.V.) | 19 spreads | raw/tomosforum/Tomos_A3_werkplaatsboek.pdf | https://wiki.tomosforum.nl/images/5/5f/Tomos_A3_werkplaatsboek.pdf | by eye (p.6 technical data, in pages/) |
| US-A3-ERM | Workshop manual Automatic Bullet A3 SP / Silver Bullet A3 GM (US) | 31 | raw/lucky/TomosA3EngineRepairManual.pdf | http://www.luckymopedmanuals.com/manuals/tomos/TomosA3EngineRepairManual.pdf | by eye (pp.5, 10) |
| US-BULLET-OM | Owner's manual A3 Bullet / Bullet TT / Golden Bullet / Golden Bullet TT LX (US) | 25 | raw/lucky/TomosBulletOwnersManual.pdf | http://www.luckymopedmanuals.com/manuals/tomos/TomosBulletOwnersManual.pdf | by eye (pp.7-8 and side-view figures) |
| L2S-TARGA | Tomos Targa spare parts (US) | 21 | raw/lucky/TomosTargaSpareParts.pdf | http://www.luckymopedmanuals.com/manuals/tomos/TomosTargaSpareParts.pdf | downloaded, not transcribed |
| L2S-ADS | Tomos moped advertisements (US) | 36 | raw/lucky/TomosMopedAdvertisements.pdf | http://www.luckymopedmanuals.com/manuals/tomos/TomosMopedAdvertisements.pdf | downloaded, skimmed only |
| TF-COLIBRI | Colibri (50 km/h) exploded views (second copy of the Colibri book) | - | raw/tomosforum/Colibri_ATM_Exploded_V.pdf | wiki.tomosforum.nl (see raw/tomosforum/urls.txt) | cover in references/ |
| TF-TX50 | TX 50 exploded views | 20 | raw/tomosforum/TX_50_Exploded_V.pdf | wiki.tomosforum.nl | rendered to fiche/tx50_tf_p01..p20 |
| TF-A35WM-JPG | A35 workshop manual, 44 page photos (NL wiki) | 45 jpg | raw/tomosforum/A35p001..044.jpg | wiki.tomosforum.nl | downloaded, **not yet read** (overlaps WM-A35) |
| TF-REVIVAL | Revival 2003 exploded views | 16 jpg | raw/tomosforum/Tomos_revival_2003_exploded_view_*.jpg | wiki.tomosforum.nl | downloaded, not transcribed |
| TF-ELEC | Wiring diagrams A3 (colour and plain), A35, A35 Quadro E-start; A3 current loop | 6 jpg | raw/tomosforum/Elektrische_Schema_*.jpg, Stroomkring_A3_01.jpg | wiki.tomosforum.nl | downloaded |
| TF-TUNING | Community photo guides: port-map making (Poortmap*), timing measurement (Timing_opmeten*), exhaust internals (Tomos_binnenkant_uitlaat*.jpg, Bullet_uitlaat.jpg), reed (Membraan_A35, Cilinder_Membraan), A52 crankcase, A55 crank | 25 jpg | raw/tomosforum/ | wiki.tomosforum.nl | downloaded (community, not OEM) |

## B. Factory brochures (dLib.si, Osrednja knjižnica Koper collection)

Each brochure exists as a PDF plus the library's OCR .txt in `raw/dlib/`. Page renders at 60 dpi are in `references/leaflets/`.
These are © Tomos; the library makes them publicly viewable. Use them for internal reference and calibration only.

| id | content | dLib URN |
|---|---|---|
| KOK-1976 | 1976 range brochure (sr-hr): Automatic 3, 3 K, Automatic NT and others | IMG-0MZHJFCF (txt only) |
| KOK-A3M-1984 / KOK-A3MS-1984 / KOK-A3ML-1984 | UK leaflets (Dwek International), T-01-026-A / 023-A / 024-A | IMG-NDHROROQ, IMG-PMBP4IWB, IMG-16W0GYAI |
| KOK-A3MS-1986UK / KOK-A3ML-1987UK | UK leaflets (Tomos Nederland UK Division): colours | IMG-2F0YMPIT, IMG-OARWCZET |
| KOK-A3MS-1986EX / KOK-A3ML-1986EX | export leaflets T-01-036-A / 037-A | IMG-HVEFETHT, IMG-SIPK2BWW |
| KOK-A3-IT-1987 | Italy A3 AR / AL / BK / BS / GB, with dimensions and colours | IMG-5BETKIIO |
| KOK-A3ENS-IT-1987 | Italy A3 E / N / S | IMG-RKFMUU9N |
| KOK-NL-1989 | NL Snorfiets / A3 B / A3 DG Disco / ATX, with colours | IMG-ARV7CDV6 |
| KOK-COLIBRI-1989 | Colibrì (Giugiaro) | IMG-EPZCKUKE |

URL pattern: `https://www.dlib.si/details/URN:NBN:SI:<id>`.

## C. Registers and secondary sources

- **RDW**: Dutch open vehicle data. Aggregated by the hub task in `../_hub/raw/rdw/tomos_type_variants.json`. It gives type-approval numbers, wheelbase 108 cm, masses and registration counts.
- **LINEUP**: `../lineup.json`, the family lineup (TMS Brovinsky 2015 Table 5 and the 2004 tomos.si archive). It is the source for the Colibri, Targa LX, Sprint and Classic power and mass figures.
- **MYRONS**: US dealer pages. Colours by year and VIN codes.
  - https://www.myronsmopeds.com/2018/01/tomos-vehicle-identification-numbers/
  - https://myronsmopeds.com/category/tomos-models
- **mopeddivision**: https://www.mopeddivision.com/tomos-a35-technical-and-tuning/ (A35 SHA 14/12 #53, CR 9.1).
- **Aftermarket (tuning, prices)**:
  - tomoshop.nl:
    - https://www.tomoshop.nl/en-gb/tomos-a35-cylinders
    - https://www.tomoshop.nl/en-gb/tomos-a3-a35-exhausts
    - https://www.tomoshop.nl/en-gb/info-center/tomos-sprocket-ratio
  - mofakult.de, maxiscoot.com, mopeddivision.com.
  - All are listed per item in `sound-tuning.json`.

- **Verifier re-fetches (2026-12-17)**: `raw/verify/tomos_si_arhiv_2004.html` (Wayback copy of the tomos.si model archive) and `raw/verify/fs_787922.html`, `fs_699628.html`, `fs_22041.html` (Freesound pages, licence check). See VERIFICATION.md.

## D. Images (calibration and look). See `references/README.md`

- Wikimedia Commons: 14 images, licences CC0, CC BY-SA 2.0/3.0/4.0. Authors and licences are listed in references/README.md.
- US Bullet owner's manual line drawings: 3 side views.

## E. Sound

See `sound-tuning.json`.
- Freesound 787922 (klankbeeld, CC BY 4.0) was downloaded to `research/tomos/sounds/raw/automatic_a3/`.
- Freesound 699628 (dibko, CC BY 4.0) is already in `../sounds/raw/colibri_puch/`.
- No YouTube or social media audio was downloaded.

## F. Known but not fetched (public, for a next pass)

- **dvotaktol.com/tomos-katalogi** lists these catalogues: Automatic N, A3, A3M, Colibri 1995, Targa LX, Classic XL. It also lists "Automatic 3 tehnično navodilo" and "Navodilo za popravilo agregata Tomos A3". These were not fetched; they are the best candidates for filling the Automatic N/NT and early A3 gaps.
- **Wayback tomos.si wp-content (2016) spare-parts PDFs**: Classic XL (A34BAE), Standard 25 XL (A34DAA), Quadro 25 EX (A34DAG), Revival TS 45 (A26BBB). These are later A34/A26 models, mostly outside 1968-2006.
  - https://web.archive.org/web/20180820133920/http://www.tomos.si:80/wp-content/uploads/2016/12/TOMOS-A34BAE-CLASSIC-XL-Spare-parts-manuals-NEW-LIGHT.pdf
- **obnovi.si** also hosts Colibri 15 and ATX 50C catalogues; these belong to other families.
- **tomos.si archive 2004**: https://web.archive.org/web/20040625130621/http://www.tomos.si:80/arhivTomosovihMopedov.asp (already used by the lineup task).

## G. Paid / restricted (not bought; for the user)

| item | where | price / status |
|---|---|---|
| Haynes "Tomos A3K, A3M, A3MS & A3ML Mopeds Owners Workshop Manual" (ISBN 9781850108252, by Pete Shoemark) | archive.org/details/tomosa3a3ma3msa30000pete (borrow-only, requires login); used copies | out of print; second-hand prices vary |
| German Tomos A3 Ersatzteilkatalog (paper) | eBay.de item 126827318436 | US$ 49.99 |
| A35 engine service manual reprint | eBay (US sellers) | about US$ 16.95 |
| eManuals.com Tomos manuals | emanuals.com | membership required |
| Myron's Mopeds 44 US Tomos parts catalogues | in-house only | not public |
