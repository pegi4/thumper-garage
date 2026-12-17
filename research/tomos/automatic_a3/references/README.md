# references/: calibration images

Coordinates follow the project convention (DATA-MODEL.md):
- mm;
- x forward from the rear axle;
- y up from the ground.

"mm/px" is computed from the OEM wheelbase of 1080 mm (KOK-A3-IT-1987 p.1, US-BULLET-OM p.8 and RDW all agree). The 2¼-16 tyre (about 520 mm OD) is used as a cross-check.

## Best for modelling

| file | view | size px | scale | notes |
|---|---|---|---|---|
| us_bullet_om_fig4_a3_bullet_sideview_RH.png | **orthographic-looking line drawing**, A3 Bullet (spoked, pedals, carrier), front to the left, so this is the bike's **LEFT (chain) side** despite the "_RH" file name (verifier) | 563x453 | **3.50 mm/px** (front hub 89,338; rear hub 397.5,336; ground y=411) | Front tyre 148.5 px = 520 mm. Tyre front to carrier end 1657 mm vs 1640 spec. Hard points are in dimensions.json (`hp.*`, ±30-40 mm). Source: US-BULLET-OM fig. 4. |
| us_bullet_om_fig2_golden_bullet_ttlx_sideview_RH.png | line drawing, Golden Bullet TT LX (separate tank, alloy wheels) | 586x523 | not yet scaled | same OM |
| us_bullet_om_fig5_a3_bullet_tt_sideview_LH.png | line drawing, Bullet TT; faces right, so this is the **RIGHT side** with the exhaust silencer, despite the "_LH" file name (verifier) | 609x523 | not yet scaled | same OM |
| leaflets/a3ml_1987_uk_p1.jpg | factory photo, RH side, slight 3/4 | 1231x1742 | **1.36 mm/px** (rear axle ~235,1340; front ~1030,1382; ground y~1560) | Front tyre 372 px = 505 mm. Seat top about 800 mm. Accuracy about ±5 %. Good for colour and decals (red A3ML). |

## Factory leaflets (© Tomos; dLib.si / Osrednja knjižnica Koper; internal reference only)

All files are 60 dpi renders from the dLib PDFs in raw/dlib/.

| file | content |
|---|---|
| a3m_1984_uk_p1, a3ms_1984_uk_p1, a3ml_1984_uk_p1 | UK leaflets with one hero photo each, RH side |
| a3ms_1986_uk_p1, a3ms_1986_export_p1, a3ml_1986_export_p1 | 1986 leaflets |
| a3ml_1987_uk_p1 / p2 | A3ML 1987 (red), with specs and colours |
| a3_it_1987_models_p2 | Italy 1987: AR, AL, BK, BS, GB side by side (wheel and equipment differences) |
| a3_e_n_s_it_1987_p1 / p2 | Italy A3 E/N/S |
| a3b_snorfiets_nl_p2..p5 | NL A3 B / A3 DG Disco / Snorfiets / ATX |
| colibri_1989_sl_p3 / p4 | Colibri 1989 (Giugiaro) |

## Wikimedia Commons (free licences; attribution required except CC0)

| file | subject | author, year | licence | usable for |
|---|---|---|---|---|
| commons/Tomos_A3_MS_Automatic.jpg | A3 MS | Shabicht | CC BY-SA 4.0 | look, 3/4 view |
| commons/Tomos_Automatic_1973.jpg | early Automatic (A3 1973) | Shabicht | CC BY-SA 4.0 | early frame look |
| commons/Tomos_Automatic_1986.jpg | Automatic 1986 | Zupec | CC BY-SA 3.0 | look |
| commons/Tomos_Automatic_Bullet.jpg | US Bullet | Shabicht | CC BY-SA 4.0 | portrait 3/4 |
| commons/Tomos_A35.jpg | A35 (described as "A35 funky, type A35-2A, 1994") | Shabicht, 2025 | CC0 | look |
| commons/Tomos_A35_50cc_moped_(black,_with_high-rise_handlebars)_-_left_side_view.jpg | A35, side | Sebastiaan Broekhoven, 2020 | CC BY-SA 4.0 | near-side view (camera high) |
| commons/Tomos_A35_50cc_moped_(black,_with_high-rise_handlebars)_-_right_side_view.jpg | A35; actually shows the LH chain side | Sebastiaan Broekhoven, 2020 | CC BY-SA 4.0 | about 1.36 mm/px at the hubs (front ~490,680, rear ~1285,615). Strong perspective; proportions only, ±10 %. |
| commons/Tomos_Colibri.jpg | Colibri | Shabicht | CC BY-SA 4.0 | look (portrait) |
| commons/Tomos_Targa.jpg | Targa | Shabicht | CC0 | look (small) |
| commons/TOMOS_Classic2.jpg | Classic | Vishal Soniji, 2007 | CC BY-SA 2.0 | look |
| commons/Tomos_Revival.jpg, Tomos_Revival_02.jpg | Revival | Shabicht | CC0 | look |
| commons/Tomos_TX_50.jpg, Tomos_TX-50_Super_Tom.jpg | TX 50 / Super Tom | Shabicht | CC0 | look |

Commons source URLs are in raw/web/commons/list.txt. They are thumbnails 1600-1920 px wide, from https://commons.wikimedia.org/wiki/File:<name>.

## Catalogue covers

- colibri_50kmh_catalogue_cover_tf.png
- colibri_a5_catalogue_cover_obnovi.png

Both are Colibri side-view line drawings at 827x1170 and are not yet scaled.
