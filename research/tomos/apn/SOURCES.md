# Tomos APN family: sources

Family: Colibri A-ON, APN 4 (4 H, 4 K/KS, 4 M/MS), APN 6, APN 6 NL, APN 6S, Alpino (1988-1998), Alpino 45 / A6G (2006-2016), Hip Hop (2005-2017), Tricikel 1976, APN 7.

All downloads are under `raw/` (gitignored, untrusted, never executed). Text was read with `python3 -I` scripts in `_scripts/`. Scanned books with no usable OCR were read visually from page images.

## 1. Factory documents (primary)

| id | Document | Type | Pages | Where | What it gives |
|---|---|---|---|---|---|
| TN-APN6 | *Tehnično navodilo Tomos APN 6* (6 V points, 18 in.) | owner technical manual | 15 | [dvotaktol flipbook](https://dvotaktol.com/images/katalogi/tehnicno_navodilo_tomos_apn_6/tehnicno_navodilo_tomos_apn_6.html), `raw/dvotaktol/apn6_tn/` | Full spec table, **wheelbase 1180**, gear speeds, fluids, intervals, wiring (Sl. 7), side figure. Facts in `text/facts_TN_APN6.jsonl`. Key pages in `pages/tn_apn6_p004/006/009/010/014.jpg` |
| OM-APN6S-ALP | *Navodilo za uporabo APN 6S Alpino* (12 V electronic, 17 in.) | owner manual | 27 | [dvotaktol](https://dvotaktol.com/images/katalogi/2025/navodilo_za_uporabo_tomos_apn_6s_alpino/navodilo_za_uporabo_tomos_apn_6s_alpino.html) | CR 9:1, **wheelbase 1175**, tanks 5.8 l (APN) / 4.8 l (Alpino), travel 70/56, wiring + wire colours. `pages/om_apn6s_alpino_p009/010/020.jpg` |
| OM-APN4 | *Navodila … 14 TLS, 14 TLC, APN 4, APN 4H* | owner manual | 47 | [dvotaktol](https://dvotaktol.com/images/katalogi/2025/navodila_za_uporabo_in_vzdrzevanje_motornega_kolesa_tomos_14tls_14_tlc_apn4_apn4h/navodila_za_uporabo_in_vzdrzevanje_motornega_kolesa_tomos_14tls_14_tlc_apn4_apn4h.html) | Bing 1/12/226 MJ 64, overall gear ratios, 12/34 sprockets, **tyre dynamic OD 570 mm**, spokes 2.75x178, clutch plates. `pages/om_apn4_p007-010,018.jpg` |
| PC-APN6 | *Katalog nadomestnih delov Tomos APN 6* (late 12 V / 17 in. APN 6) | parts catalogue, scan | 44 | [obnovi.si](https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6.pdf) | **Full transcription, 473 rows, 17 groups** (`text/pc_apn6_transcription.tsv`); 19 diagrams in `fiche/apn6_g*.jpg` |
| PC-APN6S-ALP | *Katalog rezervnih delov APN 6 S / ALPINO*, **1998**, SL/EN/SR, models A-E | parts catalogue | 57 | [obnovi.si](https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6S%20Alpino.pdf) | Model codes: APN6S 226 600 (A) / 226 660 (B), ALPINO 226 730 (C) / 226 740 (D), APN 6 S PTT 226 700 (E). 535 OCR rows plus model applicability read by eye for frame, tank/seat/decals, carb, exhaust, controls and electrics. 25 diagrams + cover line art (`fiche/apn6s_alpino_1998_*.jpg`, `references/apn6s_alpino_1998_catalogue_cover_lineart.jpg`) |
| PC-A6G-ALPINO-2010 | *A6G-ALPINO Katalog rezervnih delov* © 2010 | parts catalogue, born-digital | 34 | [obnovi.si](https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Alpino.pdf) | 445 rows parsed. Finish-suffix legend (LAK/S91/C51/Z51); A56 cylinder; PHVA 14; INEL CDI 12 V 80 W; sprockets 12/33 |
| PC-A8-HIPHOP-2010 | *A8-HIP HOP PTT Katalog rezervnih delov* © 2010 | parts catalogue, born-digital | 42 | [obnovi.si](https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Hip%20Hop.pdf) | 504 rows parsed. **Colour-code table with RAL equivalents** (M71 = RAL 9006, S91 = RAL 9017, S01 = RAL 9003 …); disc D230; 16 in.; 12/37 |
| PC-APN4-4H | *Katalog nadomestnih delov Tomos APN-4, APN-4 H* | parts catalogue, flipbook | 83 | [dvotaktol](https://dvotaktol.com/images/katalogi/2025/katalog_nadomestnih_delov_tomos_apn_4_apn_4_h/katalog_nadomestnih_delov_tomos_apn_4_apn_4_h.html) | Downloaded. Only the tank page is transcribed (tank 204.975, TOMOS decal 206.717). 16 diagrams in `fiche/apn4_4h_flipbook_*.jpg` |
| PC-COLIBRI-APN4 | *Katalog nadomestnih delov za moped Colibri APN 4* | parts catalogue, flipbook | 82 | [dvotaktol](https://dvotaktol.com/images/katalogi/2025/katalog_nadomestnih_delov_za_moped_colibri_apn_4/katalog_nadomestnih_delov_za_moped_colibri_apn_4.html) | Downloaded (`raw/dvotaktol/colibri_apn4_cat/`); not transcribed |
| PC-APN4-OBNOVI | *Katalog rezervnih delov Tomos APN4* | parts catalogue, scan | 56 | [obnovi.si](https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN4.pdf) | Downloaded (`raw/obnovi/APN4.pdf`, page JPEGs in `raw/img/apn4/`); not transcribed |
| TF-APN6S-EXPL / TF-APN4-EXPL | tomosforum wiki *APN_6_Exploded_V.pdf* (= "APN 6 S (227.110) REZERVNI DELI") and *APN_4_Exploded_V.pdf* | parts catalogue, CCITT scan | 42 / 56 | [APN 6](https://wiki.tomosforum.nl/images/7/7b/APN_6_Exploded_V.pdf), [APN 4](https://wiki.tomosforum.nl/images/7/70/APN_4_Exploded_V.pdf) | Downloaded. A third APN 6S model code, 227.110 |
| LF-APN6-1986-SL | Leaflet *Tomos APN 6*, T-01-038-SL, Gorenjski tisk Kranj 1986 | brochure | 2 | [dLib IMG-TRJJISDI](https://www.dlib.si/details/URN:NBN:SI:IMG-TRJJISDI) | Spec table (CR 6,5, 1,85 kW, 4 l, 18x2,50, 1820, 55 kg) |
| LF-APN6-1986-POSTER | Same leaflet, SH edition, colour photos | brochure | 2 | [dvotaktol](https://dvotaktol.com/images/katalogi/2025/tomos_apn_6_poster/tomos_apn_6_poster.html) | **Factory colour photo of the APN 6** (`references/apn6_1986_leaflet_rightside_colour.jpg`), carries a DVOTAKTOL watermark |
| LF-APN4M-1981 | *Tomos vozila: APN 4 M / 4 MS*, Pot 1/1981 | brochure | 2 | [dLib IMG-MN9BGCRL](https://www.dlib.si/details/URN:NBN:SI:IMG-MN9BGCRL) | Spec table; 4 M 55 kg / 4 MS 61 kg |
| BR-1976 | Range brochure *Tomos* 1976, Pot 5/1976 | brochure | – | [dLib IMG-0MZHJFCF](https://www.dlib.si/details/URN:NBN:SI:IMG-0MZHJFCF) | APN 4 / 4 H / 4 K and **Tricikel** full table (wheelbase 1450, tyres 8x3,5 / 16x2,75) |
| LF-AOS-AON | Leaflet *Colibri A-OS, A-ON* | brochure | 2 | [dvotaktol](https://dvotaktol.com/images/katalogi/2025/colibri_aos_aon_kolo_s_pomoznim_motorjem/colibri_aos_aon_kolo_s_pomoznim_motorjem.html) | A-ON spec + red colour photo (`references/colibri_aon_aos_leaflet_p1/2.jpg`) |

The best documents are TN-APN6 (the only factory spec sheet for the user's APN 6), PC-APN6 (every part of the APN 6, with diagrams), PC-APN6S-ALP 1998 (all 5 later variants, with model-by-model applicability and a near-orthographic side line drawing), and the 1986 colour leaflet.

## 2. Secondary and community

| id | Source | Use |
|---|---|---|
| TMS-2015 | Brovinsky, *Motorcycles from Koper* (Tehniški muzej Slovenije 2015), text p.32 and Appendix Table 4 (`research/tomos/raw/dlib/brovinsky-2015-motorcycles-from-koper.text`) | Model years, variant differences (APN 6 → 6S → Alpino), A-ON dimensions 1810x625x990 |
| TFW-4L-TECH | [wiki.tomosforum.nl: 4L Exploded View en technische gegevens](https://wiki.tomosforum.nl/index.php?title=4L_Exploded_View_en_technische_gegevens) | Sibling engine (Dutch 4L): CR 7,0, ratios 59,91/31,34/21,99/17,14, bearings, end-float, rear sprocket 34 or 32. Cross-check only (`text/facts_TFW_4L.jsonl`) |
| TFW-4L-WHB | [wiki.tomosforum.nl: 4L Werkplaats Handleiding](https://wiki.tomosforum.nl/index.php?title=4L_Werkplaats_Handleiding) | Scanned 4L workshop manual (images). Not downloaded. The nearest thing to an APN-engine workshop manual |
| SLWIKI-APN6 | [sl.wikipedia Tomos APN 6](https://sl.wikipedia.org/wiki/Tomos_APN_6) | CR 5.5 (unsourced, rejected), Bing 12 → Dell'Orto 14-12 (confirmed by PC-APN6S-ALP) |
| COMMONS | Wikimedia Commons, 9 photos by Shabicht (CC BY-SA 4.0 / CC0) and Mich973 (CC BY-SA 2.5 si), downloaded at 1920 px to `references/commons/` | APN 4, 4M (1981), 4MS, Colibri APN4, APN 6, "APN 4 Alpino", **APN 7 ×3 (CC0 as uploaded; "APN 7" decal visible; Tomos_APN7.jpg is only 664x458 and looks copied from a sales ad, so its CC0 claim is doubtful, see VERIFICATION.md)**. Files: `File:Tomos APN 6.jpg`, `File:Tomos APN - 4MS.jpg`, `File:Tomos APN 4M.JPG`, `File:Tomos APN4.jpg`, `File:Tomos Colibri APN4.jpg`, `File:Tomos APN 4 Alpino.jpg`, `File:Tomos APN7.jpg`, `File:Tomos APN - 7.jpg`, `File:Tomos APN7-1.jpg` |
| MOPEDRICH | [mopedrich.com: Moped of the day Tomos APN 6](https://mopedrich.com/moped-of-the-day-tomos-apn-6/) (all rights reserved; link only) | Owner build: Airsal 74 cc kit, Dell'Orto PHBG 21, LeoVince exhaust, HPI CDI, Polini filter |

## 3. Tuning parts (aftermarket; prices seen Dec 2026, availability varies)

| Item | Source | Note |
|---|---|---|
| Cylinder Tomos 4L / APN-4 50 cc, 38 mm, cast iron, square type, 10 mm inlet, €44.95 (out of stock); replica 48.8 cc with pin-10 or pin-12 piston | [tomoshop.nl](https://www.tomoshop.nl/en-gb/cylinder-tomos-4l-apn-4-50cc-38mm-cast-iron-without-piston.html) | Shop: does not fit the 1969-71 round-cylinder 4L |
| HP cylinder head 4L / APN-4 38 mm "tuned by de Klein", €32.50 | [tomoshop.nl](https://www.tomoshop.nl/en-gb/cylinderhead-tomos-4l-apn-4-50cc-38mm-high-pressure-by-de-klein.html) | Shop: "no upgrades can be found for Tomos 4L / APN-4 cylinders" |
| Exhausts 4L/APN-4: Laser-model 28 mm black/chrome; Homoet P4 €159.90 | [tomoshop.nl black](https://tomoshop.nl/en-gb/exhaust-tomos-4l-apn-4-28mm-black.html), [Homoet P4](https://www.tomoshop.nl/en-gb/exhaust-tomos-4l-4tl-28mm-homoet-p4-black.html) | |
| 70 cc cylinders: Airsal for A55; Alukit 45 mm for A35/A52 (~€150); DMP 65/70 cc for A3/A35 | [mopeddivision Airsal A55](https://mopeddivision.com/tomos-a55-70cc-airsal-cylinder-kit-with-head), [tomoshop Alukit](https://www.tomoshop.nl/en-gb/cylinder/cylinder-tomos-a35-a52-70cc-45mm-alukit-aluminium.html), [josdijkman DMP 65](https://josdijkman.nl/en/cylinder-set-dmp-tomos-a35-65cc-aluminum.html) | **Not APN fitments**: different engines. Fit to the A6G/A56-cylinder Alpino 45 and Hip Hop is unverified |
| 74 cc: the only APN-specific example is the owner build above (Airsal 74 cc); kit part number not published | MOPEDRICH | unverified fitment |
| Sprockets: factory options 12/34 (APN 4), 13/32 (APN 6), 12/33 (Alpino 2010), 12/37 (Hip Hop), rear 34, 32 or 30 (4L wiki: 205.759 / 207.797 / 207.777) | catalogues above | |

## 4. Sound (licensed recordings)

| Recording | Licence | File | Relevance |
|---|---|---|---|
| Freesound #699628 "Old Tomos.wav" by dibko, Lokanja vas SI, 2023-08-17, ZOOM H5, 27.9 s | CC BY 4.0 (credit "dibko / freesound.org") | already in `research/tomos/sounds/raw/colibri_puch/fs_699628_preview-hq.mp3` (not duplicated) | Unknown old Tomos; generic 2T |
| Freesound #787922 "moped tomos automatic passing" by klankbeeld, 's-Hertogenbosch NL, 2017-02-18 | CC BY 4.0 | already in `sounds/raw/automatic_a3/` | Automatic, **not APN** |
| Freesound #166717 "Moped driving by" by Bradovic, Zoom H2n, 14.6 s | CC0 | `research/tomos/sounds/raw/apn/fs_166717-hq.mp3` | Generic moped |
| Commons "File:Moped driving by.ogg" by stephan, 2007, 19.2 s | Public domain | `research/tomos/sounds/raw/apn/commons_Moped_driving_by.ogg` | Generic moped |
| Freesound #22041 "brommer.mp3" by Charel Sytze | CC BY 3.0 | link only: https://freesound.org/people/Charel%20Sytze/sounds/22041/ | Generic Dutch moped |
| Freesound #587860 (Komar kick), #270/#271 hanstimm "BROMMER" | CC BY-NC | not downloaded | NC licence |

No freely licensed recording of an identified APN 4/6/6S/Alpino was found on Freesound or Wikimedia Commons. YouTube/social: links only, not collected in this pass.

## 5. Paid / not obtained

| Item | Price | Note |
|---|---|---|
| Haynes manual A3 (Tomos) | out of print | not APN |
| eBay "Tomos A3 Ersatzteilkatalog" | $49.99 | not APN |
| Tomos A35 manual reprint | $16.95 | not APN |
| eManuals Tomos collection | membership | contents unknown |
| Grom (2013) Tomos book | price not found | history |
| Archive reproductions of factory APN material (dvotaktol klub prints) | not listed | contact the club |

The obnovi.si and dvotaktol archives cover APN parts catalogues and owner manuals for free, so no paid item is needed for them.

## 6. Gaps
- **Port timing**: no factory or published figures for any APN cylinder. The tomosforum *Opvoeren* pages are generic. A measurement is needed (degree wheel on a real cylinder: 38 x 43, rod length unknown).
- **Workshop manual** for the APN 6/6S: none online (owner manuals only). The 4L workshop scans are the nearest substitute.
- **Paint codes / factory colour charts** for 1972-1998: none. Colours come from factory photos only. Codes (with RAL) exist only for 2010.
- **Homologation / type approval** (YU, NL APN-6, EU A6G): nothing found. NL APN-6 differences (bottom bracket/pedals, tank per puch66) are unconfirmed.
- **APN 7**: existence now supported by three CC0 photos with an "APN 7" decal, but no year, document or spec.
- **Geometry**: no head angle, trail, seat height or swingarm length in any factory source; values in `dimensions.json` are estimated from line art (tagged `estimated`, with tol).

## 7. Verification
The verify-apn pass (2026-12-17) re-checked these sources and corrected the JSON; see `VERIFICATION.md`. Page numbers for PC-APN6 / PC-APN6S-ALP in the JSON are 1-based PDF pages (image `raw/img/<book>/p-NNN.jpg` is PDF page NNN+1).
