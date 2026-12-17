# Modeling sheet: Colibri (Puch MS 50 licence) family and the Puch / Norton cooperation models

This sheet lists what is needed to model each member part by part. Values come from `dimensions.json`, `service-data.json` and `parts.json`. Source ids are explained in `SOURCES.md`.

**Tags used below:**
- **[M]** oem-manual
- **[B]** oem-brochure
- **[D]** derived
- **[E]** estimated (has a `tol`)

**Coordinates for photo-scaled points** are in mm:
- x = distance rearward from the front axle centre
- z = height above the ground

## 0. Recommended build order

1. **Colibri T12, 1962-71.** It is the icon of the family and the best documented: OM1965 dimension table, both parts catalogues (1961 EN and 1972 SL/SR with full fiche), and many YouTube walk-arounds.
2. **Colibri 03 / T03 / 12 / T13.** These are variants on the same frame, wheels, fork and engine. They differ in equipment (pedals or kick start, silencer under-slung or aside, tank, saddle, legshield). The 1961 catalogue holds all four in parallel quantity columns.
3. **VS 50, 1956-58.** Use the MS 50 side drawing; it is the only near-true-scale side view found (an advertising line drawing of the MS 50, not a VS 50 photo; it reproduces the 1160 mm wheelbase to -0.8 %, see VERIFICATION.md).
4. **Puch SG 250 / SV 175.** Leaflet specs are good. The SV has a known wheelbase (1265 mm). Frame and engine geometry need the 1956/1959 SG catalogue fiche, which is public but not yet fetched.
5. **Galeb RL 125 / SR 150 scooters, then the Colibri Scooter.** Specs are good; there is no geometry yet.
6. **Norton TN 750 Fastback.** This is a Norton Commando. Use Norton sources, which are outside the Tomos archive.

## 1. Shared Colibri chassis (03, 12, T03, T12; T11 and T13 assumed the same)

| Hard point | Value | Source |
|---|---|---|
| Wheelbase | **1160 mm** [M] | OM1965 printed p.14 "Odstojanje točkova 1160" (columns 03/T03, 12, T-12) |
| Length × width × height | 1810 × 725 × 1003 mm [M] | OM1965 p.14. The EN leaflet for 01-04 prints 1810 × 625 × 990. The width difference is probably the handlebar; not reconciled. |
| Ground clearance | 145 mm (03/T03), 130 mm (12, T12) [M] | OM1965 p.14 |
| Steering head angle | **63°** to the horizontal, so caster is 27° [M/D] | OM1965 p.11 "Vpadni kot krmila 63°" |
| Trail | **85 mm** [M] | OM1965 p.11 "Konvergenca (zatur) prednjeg točka 85 mm" ("zatur" = trail) |
| Suspension travel | front 60 mm (telescopic, hydraulic); rear 40 mm (swinging arm, 2 spring units) [M] | OM1965 p.11 |
| Tyres | 23" × 2.25 front and rear; dynamic OD **584 mm** [M] | OM1965 p.12 |
| Rim | 19" nominal, from the 19" rim ribbon 044.507; BSD about 482.6 mm [E ±10] | CAT61 1 MP-88 |
| Spokes | 36 per wheel, Ø 2.5 × 190 mm [M] | OM1965 p.12. CAT61 prints 198 / 189 for part 201.047, a conflict. CAT72 uses a single spoke 206.716 with nipple 206.637 for both wheels. |
| Hubs and bearings | full-width drum, Ø 105 mm, lining 25 mm wide [M]; 2 × 6002 (15/32/9) per wheel [M]; knock-out (plug-in) axles | OM1965 p.11; CAT61 1 MP-88; CAT72 pdf p.77 and 83 |
| Steering head bearings | 42 balls Ø 5 mm (044.535); cups 200.558 (top) and 200.471 (bottom); cones 200.714 | CAT61 1 MP-70; CAT72 pdf p.61 |
| Swingarm pivot | through-bolt **195 mm** long (200.520, silencer under-slung) or **228 mm** (203.139, silencer aside; also T12 1972). Silentblocs 200.518/200.519, bushes 200.517. | CAT61 1 MP-66; CAT72 pdf p.55 |
| Chain and sprockets | chain 1/2" × 3/16" (12.7 mm pitch), 94 rollers (92 for model 12). Rear sprocket z = 34 (03/T03/T12) or 31 (12), plus a z = 35 option in 1972. Front sprocket z = 11 on the 2-speed models [D]; on the 3-speed it is not printed. | CAT61 1 MP-92/94; CAT72 p.83/87; VS 50 leaflet 34:11 |
| Seat | lowest saddle position **830 mm** [M]; sprung saddle (Assmann or Bategue, CAT61 §16). The T12 has twin seat 202.472. | OM1965 p.12 |
| Frame | welded pressed-steel closed-section (monocoque-style) spine frame. Part numbers: 203.000 / 201.186 / 202.888 (03 variants), 201.140 (12), 202.901 (T03/T12, 1961), 205.776 (T12, 1972), 204.937 (T12-N, 1972) | OM1965 p.11; CAT61 §14; CAT72 p.51 |
| Tank | 5.5 l saddle tank (03/12/T03/T13) or 8.5 l horizontal tank (T11/T12, CAT61 §13b, 202.890; 1972: 204.950) | OM1965 p.12; TMS |
| Engine | Puch MS-type 49 cc, 38 × 43 mm; fan-cooled with cylinder forward and nearly horizontal; 2-speed (03/12) or 3-speed (T-models) twist-grip shift; flywheel magneto with 17 W lighting coil | §3 below for position |

### Hard points with no printed value

Estimate these per model from photos:
- head-tube top and bottom
- swingarm pivot position
- engine crank centre
- shock eye positions
- tank and seat outline
- handlebar and grip position

**Best basis: the MS 50 / VS 50 true side drawing.** The image is `references/colibri_vs50s_ms50_leaflet_p5.jpg` at **1.718 mm/px** (584 mm tyre / 340 px). Check: axle-to-axle 670 px = 1151 mm against the printed 1160 (−0.8 %), and the seat top reproduces 828 mm against the printed 830.

| Point (VS 50 / MS 50 drawing) | x, z (mm) | tol |
|---|---|---|
| Head-tube bottom (fork crown) | 172, 622 | ±30 |
| Head-tube top | 220, 734 | ±30 |
| Fork-leg angle | 63.4° (matches the printed 63°) | ±2° |
| Swingarm pivot (front end of chain case) | 713, 338 | ±40 |
| Fan-cover centre (engine) | 593, 313 | ±25 |
| Saddle top | 859, 828 | ±20 |
| Tank box (front-top, rear-bottom) | (326, 768) – (610, 639) | ±30 |
| Grip top | 412, 1008 | ±30 |

**Applying these to the 1959-71 Colibris:**
- Re-measure on `references/colibri_03_12_T12_side_views_cat1961_p13.jpg`, which shows the 12 in a mild 3/4 view. Use the vertical tyre height of 290 px, about 2.01 mm/px, ±5 %.
- `references/colibri_vs50_photo_leaflet_p6.jpg` is a near side view: 1.46 mm/px from the rear tyre, wheelbase check +1 %.
- The OM1965 silhouettes of the T-03, T-11, T-12 and T-13 are **not to scale**: their wheelbase/OD ratio is about 2.2 against a real 1.99. Use them only for outlines.
- YouTube restoration videos of the T12 (13 links in `sounds/RECORDINGS.json`) show frame details.

## 2. Per member

| Member | Specifics to model | Main data | Missing |
|---|---|---|---|
| `colibri_vs50` (1956-58) | Puch MS 50 / VS 50 L clone. Pedals; 2-speed. Single sprung saddle (VS 50 S: long seat and elongated tank). Under-slung silencer. 4.6 l tank. Telescopic fork. 90 mm brakes with 20 mm shoes (leaflet), against 105 mm for the later models. | L 1790, W 625, H 990, clearance 140, seat 830 [B]; 43 kg with fuel; ratios 58:16, 28:10 / 23:16, 34:11 [B]; hard points in §1 | Printed wheelbase. The 152-page MS/VS 50 parts catalogue (public) has not been fetched yet. |
| `colibri_01_04` (1958-62) | Equipment variants: 01 one colour, bell, under-slung muffler, low sport bar, no carrier or mudguard; 02 two-colour; 03 + horn, chromed carrier; 04 two-colour + horn, carrier, mudguards, exhaust aside | §1; CAT61 column "03"; EN leaflet | Mudguard-less 01 front-end detail |
| `colibri_11_12` (1958-62) | Kick start; legshield; 12 = "many-coloured", chromed carrier; rear sprocket z = 31 | §1; CAT61 column "12"; OM1965 column 12 | 2-speed gear teeth for the 12, whose overall II of 13.5 is unexplained |
| `colibri_t03` (1963-70) | 3-speed; pedals | §1; CAT61 column T03 | |
| `colibri_t11` (1963-65) | 3-speed; kick start; footrests ("oporami za noge"); horizontal 8.5 l tank | TMS 1810 × 725 × 1003, 55 kg; OM1965 silhouette p.6 | Its own parts list (use T12) |
| `colibri_t12` (1962-71) | 3-speed; kick; horizontal 8.5 l tank; twin seat; legshield; cigar silencer aside (203.138) | §1. Full 1972 fiche, 22 groups. CR 8.5:1 (OM1965) or 1:8 head (CAT61). 58 kg dry. | Post-1964 tank/seat/legshield and post-1969 handlebar changes: compare CAT61 (1961) with CAT72 (1972) figures. T12-N differs in front wheel, axle, mudguard and frame part numbers (CAT72 p.51 and 77). |
| `colibri_t13` (1963-70) | 3-speed; kick; single height-adjustable seat; after 1969 an exhaust pipe instead of the silencer | TMS 1810 × 625 × 990, 43 kg; OM1965 silhouette p.8 | Parts list |
| `colibri_scooter` (1960-61) | 12 × 3 wheels; legshield; banana saddle; open engine; chain drive | TMS 1680 × 580, 63 kg, 50 km/h | Any photo or drawing. **Not found in the public archive.** |
| `colibri_mosco` | Unverified (sl.wiki only) | none | Everything. It may not exist. |
| `colibri_a_os` (1972) | "Kolo s pomožnim motorjem": Colibri with pedals, 3-speed, single seat, light green | LF-AOS photos (side view centre panel), 43 kg | Dimensions |
| `nl_standaard_supersport` | Puch VS50L-based. The 1964 Supersport has a square tank, fat cigar exhaust, foam buddy seat and foot shift. | P66H text | Photos and dimensions. RDW type-approval records not fetched. |
| `nl_silverstreak_2l_3l` | 03/T03-derived. High handlebar, small headlamp, pressed-steel carrier, no side panels. Silver and black. | P66H text; 3L engine video | Photos and dimensions |
| `puch_sg_250` (1955-61) | Split-single (2 × 45 × 78), shell frame, telescopic fork (120 mm), swinging arm (90 mm), 3.50-16 wheels, knock-out axles, sidecar-capable | L 1985, W 645, H 920, seat 735 [B]. Side photos: Puch 1956 p.6-7, rotated. | Wheelbase. The SG parts catalogues (1956: 113 pp; 1959: 101 pp) are public but not fetched. |
| `puch_sv_175` (1956-60) | Split-single (2 × 42 × 62); shell frame; 3.25-16 | **Wheelbase 1265** [B]; L 1925, W 685, H 925, clearance 120, seat 705 [B]. Side photo: Puch 1956 p.5 at 1.79 mm/px. | SV/SVS parts catalogue (60 pp, EN) not fetched |
| `puch_rl_125_galeb` (1955-57) | Single-tube frame with legshield; 3.25-12; spare wheel; front travel 70, rear 80 | TMS 1970 × 700 × 905; LF-RL125 tech page; side photo `references/puch_rla125_leaflet_side_p5.jpg` (perspective) | Wheelbase. The Galeb catalogue (151 pp) is not fetched. |
| `puch_sr_150_galeb` (1958-60) | As the RL, with 57 × 57 bore and stroke, 120/90 mm travel and 160 mm drums | TMS 1900 × 650 × 940; Puch Roller manual | Wheelbase; side reference |
| `norton_tn750_fastback` (1970) | Norton Commando Fastback: Isolastic tubular frame, 19" wheels, fastback seat tail | Wheelbase 1441 (Wikipedia); TMS 2210 × 650 | Use Norton factory literature (not Tomos). Tomos-specific badging not documented. |

## 3. Reference images and calibration (`references/`)

| Image | View | Scale |
|---|---|---|
| `colibri_vs50s_ms50_leaflet_p5.jpg` (top half, yellow MS 50 drawing) | true side view | **1.718 mm/px** (tyre 584 / 340 px); wheelbase check −0.8 % |
| `colibri_vs50_photo_leaflet_p6.jpg` | near side photo, lens perspective | 1.46 mm/px from the rear tyre (400 px); wheelbase check +1 % |
| `colibri_03_12_T12_side_views_cat1961_p13.jpg` | upper image (03/T03): strong 3/4; lower image (12): mild 3/4 | lower image: about 2.01 mm/px vertical, ±5 % |
| `colibri_T03/T11/T12/T13_silhouette_om1965_p5..p8.jpg` | stylised silhouettes | not to scale; outline only |
| `puch_graz_1956_programme_p4/p5/p6/p7.jpg` (p4 = MS 50 L + RL 125, added in the verify pass) | near side photos, rotated 90° (rotate clockwise) | p5 SV: 1.79 mm/px from the 1265 mm wheelbase (crop at y 520-1600, rotated). SG / SGS images are not yet calibrated. |
| `puch_rla125_leaflet_side_p5.jpg` | 3/4 perspective | outline only |
| `tomos_sg250_en_leaflet_colour_p1.jpg`, `tomos_sv175_en_leaflet_colour_p1.jpg`, `colibri_50ccm_en_leaflet_colour_photo_p1.jpg`, `colibri_50_leaflet_cover_colour_p1.jpg`, `colibri_a_os_leaflet_colour_p1.jpg` | perspective or colour photos | colour references only |

## 4. Exploded diagrams (`fiche/`)

**`t12_t12n_1972_obnovi/grpNN_*`** has 22 groups, numbered as in `parts.json` (`a_cat72_NN_*`):

| Group | Contents | Group | Contents |
|---|---|---|---|
| 01 | crankcase | 12 | frame, front mudguard, toolbox |
| 02 | blower | 13 | swingarm, stand |
| 03 | cylinder, crank | 14 | shock |
| 04 | clutch | 15 | front fork, headlamp shell |
| 05 | gearbox | 16 | handlebar |
| 06 | starter | 17 | cables |
| 07 | shift | 18 | front wheel |
| 08 | magneto | 19 | rear wheel |
| 09 | carb | 20 | legshield |
| 10 | intake/exhaust | 21 | lights |
| 11 | tank/seat | 22 | tools |

**`colibri_03_12_T03_T12_1961_en/secXX_viewerpNNN.jpg`** covers the 1961 sections 1-30. Transcribed lists exist for:
- 3, 4, 10, 10a, 12, 12a, 13, 13b
- 14-19, 20 (03/12 columns)
- 23, 24, 26 (part), 30

## 5. Parts coverage (`parts.json`)

**CAT61-EN:** 19 assemblies, 559 rows. 555 are verified by eye; 4 carry flags (saddle quantity out of register, and the spoke-length conflict). Quantities are given per model in four columns: 03, 12, T03, T12.

**CAT72-T12:** 22 assemblies, 607 rows.
- 183 rows are hand-verified. These are pdf pages 47, 51, 55, 61, 77, 79, 81, 83, 85 and 87: tank, front mudguard and frame, swingarm and stand, front fork, and both wheels.
- The rest come from the uploader's OCR layer and are marked `verified: false`. 99 of them have an unresolved part number.
- 174 part numbers appear in both catalogues.

**Not transcribed from CAT61:** engine internals (sections 1, 2, 5-9), the remainder of the lights, 20a, 21-22, 25, 27-29, and the Colibri 11P addendum. The figures for all of these are committed under `fiche/`.

## 6. Paint (`colours.json`)

- No paint codes were found. Every hex value is an estimate.
- **Named colours exist for the Puch originals (1956 programme):**
  - MS 50 L: rot, türkis, lindgrün
  - SV: lindgrün; SVS: rot
  - SG: schwarz or türkis; SGS: rot with chromed rims
  - SGA / SGSA: sepia-metallic
  - RL: lindgrün with beige wheels
- **Tomos photos show:**
  - SG-250: maroon red
  - SV-175: light blue
  - Colibri 1959-61: red-orange with cream, or turquoise-green with cream
  - A-OS: light green; A-ON: red
- **NL Silverstreak:** silver and black.
- **Decals:**
  - CAT61 tank decals 044.690 to 044.693
  - CAT72 204.569 "Nalepka TOMOS – par"
  - headlamp badge 202.438 "Zaščitni znak TOMOS"

## 7. Gaps (what to fetch next)

1. **Port timing and port maps** for any member: no factory source found. Likely in the 1959 repair manuals (VS 50: 66 pp; 01-04 / 11-12: 71 pp; public viewer, not read) or the "Moped Colibri tehnična knjiga" (124 pp).
2. **Swingarm pivot, head tube and engine mounting coordinates.** Only photo estimates exist. The frame figures in CAT61 §14 and CAT72 grp12 show the shape but carry no dimensions.
3. **Wheelbase of the SG 250 and the Galeb scooters.** Try the SG 1956 parts catalogue or the "Opis in delovanje SG" (124 pp, German Puch description).
4. **Colibri Scooter:** no images. Mosco: probably does not exist.
5. **NL models:** RDW type-approval documents (NL B 0027, NL B 6029) and photos.
6. **Factory paint codes:** none anywhere. Colour names exist only for the Puch originals.
