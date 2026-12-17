# Modelling sheet: Tomos Automatic A3 / A35 / Colibri family

What exists to build each member part by part, the shared hard points, and what is still missing.

- Units are mm.
- Coordinates follow DATA-MODEL.md: x forward of the rear axle, y up from the ground, z to the right.
- Every number is traceable in `dimensions.json` or `service-data.json` (doc id and page). "est." means scaled from an image (tag `estimated`, with a tolerance).
- Independently re-checked by verify-automatic_a3 (2026-12-17); results and corrections are in `VERIFICATION.md` and in the `verifierCheck` field of each checked JSON row. Note: the US-BULLET-OM fig. 4 drawing shows the LEFT side (front to the left), not the right.

## 1. Members and what documents each has

| member | years | frame / engine | catalogue (fiche) | manual / specs | images |
|---|---|---|---|---|---|
| automatic_t_tt | 1968-70 | tubular; Anker Laura 40x38, 1 speed | **none** | lineup facts only | none |
| automatic_n_nt | 1971-77 | tubular; Laura 40x38, CR 6.7, 1 speed | **none** (dvotaktol lists "Automatic N", not fetched) | KOK-1976 (spec paragraph) | none |
| automatic_c | 1970-71 | Piaggio Ciao (catalogue only) | none | lineup only | none |
| automatic_1 | 1973 | A3 pressed-steel frame, single-speed A3 engine | none | lineup only | none |
| automatic_a3 (A3, A3K) | 1973-78 (engine to 1991) | **pressed-steel open frame, tank inside**; A3 2-speed | use A3MS/ML 1985 (same frame family) | WPB-A3-NL (specs p.6), KOK-1976 | commons Tomos_Automatic_1973 |
| automatic_a3m_ms_ml | 1982-87 | same | **OBN-A3MS-1985** (16 groups, 424 rows; groups 6-14 verified) | WPB-A3-NL, UK leaflets 1984-87 | 6 leaflet photos, commons Tomos_A3_MS_Automatic, Tomos_Automatic_1986 |
| automatic_a3s_l_sl | 1989 | same; 12 V 50 W | **OBN-A3SLLS** (347 rows, OCR only) | - | none |
| automatic_a3_it | 1987 | same; AR spoked/pedal, AL alloy, BK/BS/GB kick plus fairing; GB oil pump | use OBN-A3MS-1985 / A3SLLS | KOK-A3-IT-1987, KOK-A3ENS-IT-1987 (dims, colours) | a3_it_1987_models_p2 |
| automatic_a3_nl | 1980s | A3 B (2 speed, K 0014); DG Disco | use A3MS-1985 | WPB-A3-NL, KOK-NL-1989 | a3b_snorfiets_nl_p2..p5 |
| s1_nl | late 1970s | single-speed snorfiets (S 0004; CR 6:1 per KOK-NL-1989). Verifier: the KOK-NL-1989 Snorfiets is a late-1980s A3-frame bike (the same leaflet shows the 1988+ ATX), so it documents a late-1980s snorfiets, not necessarily the 1970s S1 | none | KOK-NL-1989 "Snorfiets" | a3b_snorfiets_nl_p2..p3 |
| us_a3_automatic | 1975-78 | A3SP (30 mph, Ø26 pipe, Z22, 50 mm piston) / A3GM (25 mph, Ø22, Z24, 52.5 mm piston) | use A3MS-1985 | **US-A3-ERM** | - |
| us_bullet | 1979-93 | A3 frame; TT/Golden Bullet TT LX with separate 6.7 l tank and oil pump | use A3MS-1985 | **US-BULLET-OM** (specs, 3 side-view drawings) | **fig. 4 scaled drawing**, commons Tomos_Automatic_Bullet |
| colibri_1989 | 1989-97 | **rectangular steel-tube frame; engine carried in the swinging arm with a monoshock**; A5 reed-valve engine | OBN-COLIBRI-A5 (fiche only, not transcribed), TF-COLIBRI | **WM-A35** | KOK-COLIBRI-1989, commons Tomos_Colibri, catalogue covers |
| targa, sprint_a35, st_lx_a35 | 1993-2006 | A3 frame + A35 engine (WM-A35 p.51) | **OBN-SPRINT-TARGA-2001** (544 rows, OCR) | WM-A35 | commons Tomos_Targa, Tomos_A35 (x3) |
| tt_classic, classic_1999 | 1998-99 | A35 | none specific (Sprint/Targa is the closest) | WM-A35 | commons TOMOS_Classic2 |
| revival_a35 | 2002-04 | A35, retro bodywork | TF-REVIVAL (16 exploded-view jpgs, not transcribed) | WM-A35 | commons Tomos_Revival(_02) |
| funky_a35 | c.1994 | A35 (catalyst, unverified) | none | WM-A35 | commons Tomos_A35 (labelled "A35 funky ... 1994") |
| tx50_super_tom | 1997-2002 | off-road A35 | TF-TX50 (fiche tx50_tf_p01..p20, not transcribed) | WM-A35 | commons Tomos_TX_50, Tomos_TX-50_Super_Tom |
| A35 S / L / SL | 1990s | A3 frame + A35 engine | **OBN-A35SLSL** (386 rows; exhaust and frame pages verified) | WM-A35 | commons A35 side views |

**Best base model.** Build **A3MS/A3ML (1985)** first. It has a verified frame, fork, wheels, exhaust, carrier and decals, plus leaflet photos and colours. Then:
- A35 = the same chassis with the A35 engine and exhaust 227571.
- Sprint and Targa = an A35 with plastics and colour codes from the 2001 catalogue.
- Colibri is a different chassis and needs its own build.

## 2. Shared hard points (A3 pressed-steel frame family)

| point | value [x, y] | tol | source |
|---|---|---|---|
| rear axle | [0, 259] | 10 | convention; y = ½ tyre OD |
| front axle | [1080, 259] | 10 | wheelbase 1080: KOK-A3-IT-1987 p.1, US-BULLET-OM p.8, RDW |
| tyre | 2¼-16 (= "20 x 2.25 in"), OD ≈ 520 | 10 | OBN-A3MS-1985 p.34; US-BULLET-OM p.7 |
| rim | 16 in (406 bead seat), 36 spokes (spoked); cast 6-spoke alloy on the UK-market A3ML (1984, 1987 leaflets) and IT AL/BK/BS/GB. The 1985 catalogue and the 1986 export A3ML are spoked with chrome mudguards (verifier) | - | OBN-A3MS-1985 pp.34-36; leaflets |
| hub / brake | 90 mm drum, 18 mm shoes; bearings 6001 Z (A3) / 6201-Z (A35) | - | US-BULLET-OM p.7; WM-A35 p.7 |
| steering head top / bottom | [814, 784] / [866, 616] | 30 | est. from US-BULLET-OM fig. 4 (3.50 mm/px) |
| steering axis | about 25° from vertical | 5 | est. |
| swingarm pivot | [429, 259] (low confidence) | 40 | est.; pivot bolt M12x1.25x120 (OBN-A3MS-1985 p.26) |
| cylinder head centre | [674, 354], cylinder near-horizontal, pointing forward | 30 | est. |
| seat front / rear | [394, 788] / [-51, 760]; seat top 788-800 above ground | 30 | est. (fig. 4 and A3ML 1987 photo) |
| handlebar grip | [700, 941] | 40 | est. |
| headlamp centre | [954, 756] | 30 | est. |
| carrier rear end | [-322, 630] | 30 | est. |
| tail lamp | [-298, 451] | 30 | est. |
| overall length × width × height | 1640 × 620 (680 IT AR..GB) × 1020-1050 | - | WPB-A3-NL p.6; IT leaflets |
| fork travel / shock travel | 60 (1976) or 70 (US) / 40 | - | KOK-1976; US-BULLET-OM p.7 |
| chain | ½ x 3/16 in (415), 90 rollers (A3MS) / 91 links (NL); sprockets 26/22 (A35; A3MS rear Z22) | - | see dimensions.json |
| tank | 4 l inside the frame spine (A3); 6.7 l separate tank (Golden Bullet / TT LX) | - | WPB-A3-NL; US-BULLET-OM |

Cross-checks on the scale:
- The fig. 4 overall length scales to 1657 mm, against 1640 specified.
- The front tyre scales to 520 mm, against 520 nominal.

## 3. Part-by-part sources (A3MS/A3ML 1985, `parts.json`)

| group | assembly id | verified | key parts |
|---|---|---|---|
| 6 carburettor | a_obn_a3ms_1985_6_carburettor_intake_silencer | yes | Dell'Orto SHA 14-12 219.370, jet 51, filter 219.376, intake silencer 219.373 |
| 7 exhaust | a_obn_a3ms_1985_7_exhaust_silencer | yes | silencer 209.180, baffle tube 207.102, cord 207.103, gasket 203.862 |
| 8 frame/seat/mudguard | a_obn_a3ms_1985_8_frame_seat_rear_mudguard | yes | frame 219.006/.007, seats 217.492 (MS) / 217.494 (ML), shields, footboards, stand, decals |
| 9 swinging arm | a_obn_a3ms_1985_9_swinging_arm_rear_shock_absorber | yes | arm 209.150/.151, shocks 207.049 x2, chain guard 209.173/.174 |
| 10 fork | a_obn_a3ms_1985_10_front_fork_front_mudguard | yes | fork 213.226, sliders 209.228/.229, ML chrome mudguard 213.486 |
| 11 handlebar | a_obn_a3ms_1985_11_handlebar_twist_grips_control_cables | yes | bar 214.810, ML speedometer 217.678 |
| 12 / 13 wheels | a_obn_a3ms_1985_12_front_wheel, _13_rear_wheel | yes | hub 209.856, rim 207.059, tyre 044.924, sprocket 209.261 Z22, chain 207.012 |
| 14 pipe carrier | a_obn_a3ms_1985_14_pipe_carrier_brake_lever | yes | carrier 211.542, footrests 206.109 |
| 1-5 engine, 15 electrics, 16 tools | a_obn_a3ms_1985_1..5, 15, 16 | OCR (`ocrConfidence`, `inCatalogueIndex`) | crankcase, piston 207.403, crank, clutches, starter, magneto, lamps |

The drawings are in `fiche/a3ms1985_pNN.png` (diagram page = list page − 1).

For the **A35** engine use `a_obn_a35slsl_*` and `fiche/a35slsl_*`, which have the part numbers printed in the drawing.
For **Sprint/Targa** plastics and finishes use `a_obn_sprint_targa_2001_*`.

## 4. Engine internals (for kinematics and sound)

- **Bore and stroke:** 38 x 43 mm. CR 8.5 (A3) / 9.1 (A35).
- **Port durations (A35):**
  - 50 km/h version: exhaust 135°, transfer 94°, intake 180°, ignition 20° BTDC.
  - 40 km/h version: 130° / 88° / 141°, ignition 17° BTDC.
  - Source: WM-A35 pp.38-39.
- **Port heights (A35 port map):** exhaust 10.0, transfer 7, blowdown step 5.5; cylinder height 67.0 (WM-A35 p.38).
- **Rod length:** not published. About 85 mm reproduces the port step (estimated).
- **Gearbox:**
  - 1st 66/17, 2nd 53/24, then 72/11, then chain 26/22.
  - Totals 21.50 / 13.63 (WM-A35 p.5).
  - Road speed about 7.1 km/h per 1000 rpm in 2nd (derived).
- **Bearings:** crank 6203-C3 ×2 plus 608; mainshaft 6006; countershaft 6201 (WM-A35 p.7).

## 5. Look (colours and finishes)

See `colours.json`:
- factory colour lists per model and year (UK, IT and NL leaflets);
- US colours per year (Myron's, secondary);
- the 2001 finish-suffix system;
- chrome vs painted parts per catalogue;
- decals.

No paint codes are available.

## 6. Missing / to do

1. **No catalogue at all** for Automatic T/TT, N/NT, C, 1 and S1. dvotaktol.com lists Automatic N and A3 catalogues (public, not fetched).
2. **Hard points are drawing-scaled (±30-40 mm).** There is no OEM steering-head, swingarm-pivot or engine-mount drawing. Next steps:
   - scale fig. 2 and fig. 5 (US-BULLET-OM);
   - photograph or measure a real bike;
   - the swingarm pivot location is the weakest point.
3. **Unverified rows.** A3 S/L/SL, Sprint/Targa and most A35 rows are OCR-only, so check them against the fiche before relying on part numbers. A3 S/L/SL group 3 (countershaft/mainshaft) has only 1 OCR row, and group 12 (front wheel) gave 0 rows on its main page (12a: 21 rows).
4. **Not transcribed at all:** Colibri A5, TX 50, Revival 2003 and the US Targa parts book (no text layer).
5. **Tyre conflict.** TMS lists "17 x 2.25" for A3 S/L/SL, while the catalogue gives 2¼-16. The catalogue is preferred.
6. **Colibri chassis** (rectangular-tube frame, monoshock, engine in the swinging arm) has no dimensions beyond the leaflet (seat adjustable by 45 mm). It needs its own scaled drawing; the catalogue cover line drawings are not yet scaled.
7. **The A35 workshop-manual photos** (tomosforum A35p001-044.jpg) have not been read yet.
