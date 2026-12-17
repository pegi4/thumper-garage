# SOURCES: Tomos BT 50 / AT / ATX / NTX / CTX 80 and Cross 50, 5-speed sport and enduro (1973-1999)

**Members** (LINEUP ids): cross_50_junior, cross_50_senior, bt_50, at_50, atx_50, ntx_50, ctx_80, ts_50.

**Rules.**
- Only public sources were used. Nothing was logged into or paid for.
- Downloaded files were read only with poppler and ImageMagick, or with `python3 -I` scripts kept in `_scripts/`.
- No OCR engine was available. Every value was read from rendered page images.
- Large raw files are under `raw/`, which git ignores.

## A. Documents

| id | Document | Type | Lang | Pages | URL | Local | Used for |
|---|---|---|---|---|---|---|---|
| WM | **TOMOS Navodilo za popravilo / Workshop manual AT 50, BT 50, ATX 50, NTX 50** (factory) | oem-manual | sl+en | 62 | https://wiki.tomosforum.nl/images/8/83/Workshopmanual_NTX_ATX.pdf | raw/tomosforum/Workshopmanual_NTX_ATX.pdf | All service data: power by market, ratios, jets, timing, torques, tolerances, colours (p52). Page = pdf page - 2. **Best document of the family.** |
| OM | TOMOS AT 50 / ATX 50 Instruction manual | oem-manual | en | 11 | https://wiki.tomosforum.nl/images/d/d4/Instruction_manual_AT50%2CATX.pdf | raw/tomosforum/Instruction_manual_AT50,ATX.pdf | Wheelbase AT 1225 / ATX 1235; ATX travel 140/95; 18" ATX tyres |
| CAT_CTX | TOMOS CTX 80 (221.900) Rezervni deli | parts catalogue | sl | 38 | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20CTX%2080.pdf | raw/obnovi/katalog_CTX_80.pdf | 569 rows, groups 1-15; 15 diagrams in fiche/ |
| CAT_BT | TOMOS BT 50 S Rezervni deli | parts catalogue | sl | 32 | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20BT%2050%20S.pdf (same scan: https://wiki.tomosforum.nl/images/5/58/BT_50_S_Exploded_V.pdf) | raw/obnovi/katalog_BT_50_S.pdf | 493 rows, groups 1-15; 15 diagrams |
| CAT_ATX | TOMOS ATX 50 C Katalog rezervnih delov (models A 226100, B 226640/228840, C 226800, D 226820) | parts catalogue | sl/en/hr | 48 | https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20ATX%2050C.pdf (also https://wiki.tomosforum.nl/images/1/19/ATX_Exploded_V.pdf, 51 pp) | raw/obnovi/katalog_ATX_50C.pdf | 315 rows (groups 2, 8, 8a, 9, 10, 13, 14) with per-model qty; 19 diagrams |
| BT50N | TOMOS BT 50 N (Austria) exploded views | parts catalogue | de/sl | 17 | https://wiki.tomosforum.nl/images/e/e7/BT_50_N_Exploded_V.pdf | raw/tomosforum/BT_50_N_Exploded_V.pdf | downloaded and rendered (raw/render/tf_bt50n); **not transcribed** |
| L85 | BT 50 leaflet T-01-030-SH (1985) | oem-brochure | sr-hr | 2 | https://www.dlib.si/details/URN:NBN:SI:IMG-FLKE8JYG | raw/dlib/bt50_1985_T-01-030-SH.pdf | specs, colours (silver), photos |
| L88 | BT 50 S + ATX 50 C leaflet T-01-044-SL (1988) | oem-brochure | sl | 2 | https://www.dlib.si/details/URN:NBN:SI:IMG-WXYNCRAW | raw/dlib/bt50s_atx50c_1988_T-01-044-SL.pdf | side-by-side spec table |
| L73 | Cross 50 Junior launch leaflet (Primorski tisk Koper 1973) | oem-brochure | sh (sr-hr text) | 2 | https://www.dlib.si/details/URN:NBN:SI:IMG-MJEO4GJE | raw/dlib/cross50junior_1973.pdf | Junior specs plus the best side-view photo |
| L78 | Cross 50 Junior/Senior "Pot 3/1978" | oem-brochure | sl | 4 | https://www.dlib.si/details/URN:NBN:SI:IMG-DXZFWZHH | raw/dlib/cross50_junior_senior_1978.pdf | Junior and Senior specs, ratios, colour photos |
| NL89 | Tomos Nederland (Epe) brochure 1989: AT 50, ATX, NTX, A3 | importer brochure | nl | 7 | https://www.dlib.si/details/URN:NBN:SI:IMG-ARV7CDV6 | raw/dlib/nl_snorfiets_a3_atx_1989.pdf | NL specs (7:1), **KLEUR colour boxes**, type approvals K 0012 / 0013 / 0018 |
| TMS | Brovinsky (2015) *Motorcycles from Koper*, Technical Museum of Slovenia | secondary | en | - | https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S | ../raw/dlib/brovinsky.txt | History, appendix tables (Junior, Senior, BT, ATX 50 C, CTX 80), production years |
| WEB | Wikimedia Commons categories TOMOS BT 50 / ATX 50 / NTX 50 / CTX 80; files TOMOS 50 Cross senior, Tomos Cross 50 Junior | photos | - | - | https://commons.wikimedia.org/wiki/Category:TOMOS_BT_50 (and others) | raw/web/commons/ | references/ (CC0 / CC BY-SA 4.0) |

**Counts.**
- 13 primary documents: 2 factory manuals, 4 parts catalogues (3 transcribed), 5 brochures/leaflets, 1 museum book, and 1 photo set.
- 10 Commons photos listed; 9 downloaded.

## B. Derived outputs (this folder)

| File | What | Built by |
|---|---|---|
| parts.json | 1377 catalogue rows in 37 assemblies (CTX 80: 15, BT 50 S: 15, ATX 50 C: 7). Per-row applicability (ATX by model A-D). 290 part numbers shared across catalogues. | _scripts/build_parts.py from parts/*.tsv |
| parts/ctx80_221900.tsv, parts/bt50s.tsv, parts/atx50c.tsv | Hand transcriptions | manual |
| service-data.json | 173 rows in 11 sections, 73 verified by 2 or more documents, conflicts recorded | _scripts/build_data.py |
| dimensions.json | 54 entries with canonical keys (documented, derived tyre ODs, photo-estimated hard points with tol) | _scripts/build_data.py |
| colours.json | 12 model/year colour records, finish-coded part pairs, decal part numbers | _scripts/build_data.py |
| MODELING-SHEET.md | Hard points per member | manual |
| references/index.json | Photo metadata, licences, px points and mm/px | manual |
| fiche/ | 49 exploded diagrams (CTX 15, BT 50 S 15, ATX 19) | build_parts.py |
| pages/ | 49 page images (WM 24 key pages, OM 2, leaflets/brochures 20, catalogue covers/index 3) | _scripts/copy_pages_refs.py |
| text/ | pdftotext of the ATX catalogue. Its OCR layer is unusable; kept only as evidence. | pdftotext |

## C. Sound (licensed recordings)

**Files.** Downloaded files are in `research/tomos/sounds/raw/bt50_ctx/`. They are the Freesound "hq" mp3 previews, which carry the same licence.

| Recording | Licence | Details | File | Relevance |
|---|---|---|---|---|
| Freesound #378349 "13FMikovaA_simson motor.wav" by 13FPanska_Mikova_Adela | CC0 | 7.3 s, 48 kHz/24-bit stereo | fs_378349_7020243-hq.mp3 | **Proxy.** Simson: a manual-gearbox 50 cc air-cooled 2T of the same era and class |
| Freesound #378347 "13FMikovaA_simson volnoběh.wav" (idle) | CC0 | 9.5 s | fs_378347_7020243-hq.mp3 | Proxy idle |
| Freesound #675214 "S22-11 2-Stroke dirt bike; small motorcycle.wav" by craigsmith | CC0 | 2023-02-15; vintage Hollywood optical/mag effect, USC transfer | fs_675214_2524442-hq.mp3 | Generic small 2T dirt bike (vintage) |
| Freesound #553396 "motocross ambience NL160522_03.wav" by klankbeeld | CC BY 4.0 (credit "klankbeeld / freesound.org") | 36.5 s, 96 kHz/24-bit; tags 125cc/175cc | fs_553396_1648170-hq.mp3 | Ambience, larger bikes |
| Freesound #699628 "Old Tomos.wav" by dibko | CC BY 4.0 | - | already in sounds/raw/colibri_puch/ (not duplicated) | Generic old Tomos |
| Freesound #148855 "motorbike crm 250cc kick start rev engine.wav" by martian | CC BY 4.0 | - | link only | 250 cc, wrong class |
| Freesound #140384 Gilera Runner revs (lovretta) | CC0 | - | link only | Scooter |
| Freesound #587858/#587860 (Komar kick), #270/#271 "BROMMER" | CC BY-NC | - | not downloaded | NC licence |

**What is missing.**
- No freely licensed recording of an identified BT 50, ATX, NTX, CTX 80 or Cross was found on Freesound. A search on Wikimedia Commons audio was refused with "search too busy" and was not retried.
- YouTube and social media are links only, and none were collected in this pass. Search leads: `https://www.youtube.com/results?search_query=tomos+bt50`, `...=tomos+ctx+80`, `...=tomos+atx+50`, `...=tomos+cross+50+junior`.
- **Recommendation.** Record an owner's bike (the Slovenian clubs at obnovi.si / tomosforum.nl are the best contacts).

## D. Tuning (the factory route is documented; aftermarket fitment is NOT confirmed)

| Item | Source | Note |
|---|---|---|
| **Factory performance parts** (configurator options): the BT 50 top end 211640 (11:1, 4 kW, F100, BING 1/18 with main jet 88) also fits ATX model D. The CTX 80 kit 226005 (46 mm, BING 21/20/128) uses the same gear set (identical group-3 part numbers). | CAT_BT p6/16, CAT_ATX p11, CAT_CTX p6/16 | Cylinder-to-case fit of the CTX 80 kit on a 50 cc case was not verified (stud pattern and transfer ports unknown) |
| **Sprockets.** Factory rear options Z49/47/46/42 (CTX). Cross Junior: 6 extra sprockets giving 12 combinations, 15/50 standard. WM range Z10-15 front, Z30-33 rear. | CAT_CTX p36, L78, WM p8 | |
| **Main jets.** AT/ATX/NTX 56-68 (std 58). Cross Senior 95/100/105. | WM p36, L78 | |
| **Restriction removal** (NL 7:1, 1.3 kW to 9:1, 1.6 kW): the WM p6 table gives CR and power per market | WM p6 | |
| Aftermarket 65-74 cc kits (Airsal 44 mm A55/A35, Alukit 45 mm A35/A52, DMP 70 cc A3/A35, Gilardoni/Italkit 74 cc via Puch Maxi) | https://mopeddivision.com/tomos-a55-70cc-airsal-cylinder-kit-with-head ; https://www.tomoshop.nl/en-gb/cylinder/cylinder-tomos-a35-a52-70cc-45mm-alukit-aluminium.html ; https://www.maxiscoot.com/en/product/cylinder-dmp-alu-sport-70cc-tomos-a3-a35-296952 ; https://www.tomoshop.nl/en-gb/cylinder-puch-maxi-74cc-47mm-gilardoni-italkit-reed-valve-cylinder-head-for-tomos.html | **All for the A3/A35/A52/A55 automatic or 1-2 speed engines, NOT the 5-speed AT/BT/ATX engine.** No ATX/BT-specific kit or expansion chamber was found in nl/en/de/sl searches. |
| Mofakult Tomos exhausts 22/25 mm (Sito Plus etc.) | https://www.mofakult.de/en/exhaust-25-mm-angled-outlet-chrome-tomos-18409 | A3-type fitments, not confirmed for the 5-speed engine |

## E. Paid or not obtained

| Item | Price | Note |
|---|---|---|
| NTX 50, Cross 50 Junior/Senior and CTX 80 workshop manuals or parts catalogues | none listed for sale | eBay and marketplace searches found only A3/A35 manuals (A35 engine service manual reprint on eBay, about $17-50) |
| TMS archive ("Tomos technical documentation", photo collection) | on request | Contact the Technical Museum of Slovenia, curator B. Brovinsky. The most likely source of frame drawings and paint references. |

## F. Page images (C)

- **fiche/**
  - `ctx80_gNN_pPP.png`, `bt50s_gNN_pPP.png`: group NN, diagram on pdf page PP.
  - `atx50c_pPP_<content>.png`: the ATX catalogue uses its own group order, so files are named by content.
- **pages/**
  - `wm_at_bt_atx_ntx_pNN_<topic>.png`: NN is the manual page number.
  - `om_at50_atx50_en_p03/04.png`.
  - Leaflet and brochure pages.
- **references/**: see references/index.json.

## G. Verification

Adversarial verification pass (2026-12-17): see VERIFICATION.md. Marks are applied by `_scripts/verify_update.py` (run it after build_data.py / build_parts.py).
