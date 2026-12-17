# Modelling sheet: Tomos misc_special family

This family covers the scooters, electric, kids off-road, 125 4T, racing and prototype members. For each member, this sheet lists what exists to build it part by part, its hard points, and what is still missing.

- **Units and axes.** Units are mm. Axes follow `research/DATA-MODEL.md`: x forward from the rear axle centre, y up from the ground, z to the rider's right.
- **Traceability.** Every number is in `dimensions.json` or `service-data.json` with its doc id, PDF page, quote, tag and `verified` flag.
- **Codes used in the tables:**
  - **M**: owner's manual.
  - **W**: factory or importer web page.
  - **B**: brochure.
  - **T**: Technical Museum of Slovenia book (TMS-2015).
  - **D**: derived by calculation.
  - **E**: estimated, with tolerance.
- **Not sourced anywhere.** No public source found gives steering-head angle, trail, swingarm-pivot position, engine position, or seat/tank outline coordinates for any member. Those rows are marked **GAP**. Where a modelling default is suggested, it is a placeholder, not data, and is not written to `dimensions.json`.
- **Axle heights** are nominal tyre OD / 2. The tyre ODs are derived from the size strings, so tyre squash is ignored.

## 1. Members and what exists for each

| member | years | parts catalogue (fiche) | manual / spec | usable images |
|---|---|---|---|---|
| `nitro_twister` Nitro 50 / 125, Twister 50 / 125 | 2010-2016 | **Nitro 125** (44 pp, 477 rows); **Twister 50** (36 pp, 424 rows); **Twister 125** (36 pp, 398 rows). Diagram and table share a page, see `fiche/<model>/`. No Nitro 50 catalogue. | **OM-NITRO, OM-TWISTER**: EN spec pp.54-55, maintenance pp.43-53. tomos.si 2012 pages. | Factory 3/4 PNGs only (`raw/img/prod_*.png`, 603x387). No side view. |
| `e_lite` E-lite 25/45 | 2011-2018 | none | tomos.si 2012/2014 tech data, catalogue SLO, Avto magazin 12/2011 | `references/commons_TOMOS_E-lite.jpg` (rear 3/4); factory `raw/img/up_elite_*.jpg` (3/4) |
| `tsr_50` | 1997 | none | TMS Table 1 (p.69), tomos.si archive list | none (the factory photo TSR-50.jpg was never archived as an image) |
| `mc_series` MC36, MC50 Junior/Senior/Senior X/Senior Pro, MC80 | 2003-2010 | none | **US-OFFROAD-2003** p.7 (inch data); **SI-OFFROAD-2005** p.10 (metric table); NL web pages | brochure pages `pages/mc_offroad_2003/*`, `pages/offroad_brochure_2005/*` (3/4 views); Commons MC50 Cross (front 3/4, museum) |
| `se_sm_125` SE 125 F, SM 125 F, SM 125 Replica Cup | 2005-2008 | none (tomos.si 2008 linked an xls catalogue that was not archived) | SI-OFFROAD-2005 pp.4-5, 10; SM 125 F and Replica Cup brochures p.2; tomos.si 2008 articles | brochure pages `pages/se_sm_125_brochures/*`, `pages/offroad_brochure_2005/offroad-04/05.jpg` |
| `racer_colibri_special_d3_d5` | 1959-61 | none | TMS Table 6 (p.78) | Commons Colibri D3 (front 3/4, museum) |
| `racer_d5s` | 1962 | none | TMS Table 6 (p.78) | none found (Grom museum page has photos, not downloaded) |
| `racer_d6_d7_d9_dm` D7, D9, D6, DMS, DM GP | 1962-80 | none | TMS Table 6 (pp.78-79) | **Commons D6S 50 GP (left side, near side-on)**, D6S (3/4), D6 GP 1972 (front 3/4) |
| `proto_scooter_1961`, `proto_mobi`, `proto_175_twin` | 1961-76 | none | TMS text pp.27-29, 56-59 | Figures exist only in the TMS book (PDF pp.27-29, 56-59). They were not extracted (copyright TMS). |
| `meri_4`, `whizzrd_50` | ? | none | sl.wiki / bikez only (low confidence) | none (Commons "Tomos Meri 6" is a different model) |

## 2. Hard points per member

### 2.1 Nitro 50 / Nitro 125 (same chassis)
| point | value | basis |
|---|---|---|
| Wheelbase | 1300 | M p.54-55; W |
| Rear axle | (0, 236.4) | D: 120/70-12, OD 472.8 |
| Front axle | (1300, 236.4) | D |
| Overall L x W x H | 1800 x 700 x 1125 | M |
| Seat height | 760 | W 2012 |
| Tyres | 120/70-12 56J front and rear. Rims 2.75x12 front, 3.00x12 rear (aluminium). | M |
| Brakes | 180 disc front. Rear drum 110 (Nitro 50) or 130 (Nitro 125). | M |
| Rear suspension | single shock (50), twin shocks (125) | M (the web pages say single for both) |
| Mass | 96 kg (50) / 106 kg (125). Web: 92 / 102. | M; W |
| Fuel tank | 5.11 l (1.35 gal) | M |
| Steering head, rake, trail, engine/swingarm pivot | **GAP**. Placeholder for a 12-inch scooter: rake 26° ±2, trail 80 ±15 (E, not data). | none |
| Body panels | Part by part from the Nitro 125 catalogue. Frame body and engine hanger p.43; front cover p.27, floor panel p.28, rear grip p.29, rear body cover p.30, seat p.34, rear fender p.41. | `parts.json`, `fiche/nitro125/` |

### 2.2 Twister 50 / Twister 125
| point | value | basis |
|---|---|---|
| Wheelbase | **1355** (M). The web says 1300, probably copied from the Nitro page. | M p.54-55 |
| Rear / front axle | (0, 275.2) / (1355, 275.2) | D: 90/80-16, OD 550.4 |
| Overall L x W x H | 1986 x 690 x 1137 (1340 with the optional visor) | M (the web gives length 2000) |
| Seat height | 780 | W 2012 |
| Centre of mass, x ahead of rear axle | 542 (Twister 50) / 535 (Twister 125) | D from the M axle loads 40/60 and 43/66 kg |
| Brakes | 226 disc front / 130 drum rear | M |
| Rims | 1.85x16 aluminium | M |
| Steering head, swingarm, engine | **GAP**. Placeholder for a 16-inch scooter: rake 27° ±2, trail 85 ±15 (E, not data). | none |
| Parts | Twister 50 and 125 catalogues. 215 part numbers are shared. Twister 50 body-panel rows list colours. | `parts.json` |

### 2.3 E-lite (25 / 45 km/h)
| point | value | basis |
|---|---|---|
| Wheelbase | 1170 | W 2012/2014 |
| Rear / front axle | (0, 207) / (1170, 207) | D: 80/100-10, OD 414 |
| Overall length / width | 1665 / 630 | W |
| Handlebar height above ground | 1005 | W; AM 12/2011 |
| Brakes | drum 80 front / 95 rear | W |
| Mass | 63 kg (gross 163). Battery pack 8.5 kg each (catalogue; the 2017 page says 10). | W; B |
| Frame | steel tube | AM |
| Suspension | telescopic fork; swingarm with single shock | W |
| Seat height, steering geometry | **GAP** | none |

### 2.4 TSR 50 (1997, "from cooperation")
| point | value | basis |
|---|---|---|
| Overall L x W x H | 1770 x 660 x 1080 | T p.69 |
| Tyres | 10" x 3.5" (3.50-10), OD ~432. Axle y ≈ 216. | T; D |
| Engine | 49.4 cm3, 41 x 37.4, forced air, CVT | T |
| Mass | 78 kg dry | T; tomos.si archive |
| Wheelbase, seat, everything else | **GAP**. There is no photo, and the supplier (OEM scooter maker) is not named. | none |

### 2.5 MC series (kids off-road)
| point | MC36 | MC50 Junior | MC50 Senior / Senior X / Senior Pro | MC80 | basis |
|---|---|---|---|---|---|
| Wheelbase | 950 | 1029 | 1110 | **GAP** | B US 2003 (inches converted) |
| Seat height | 546 | 625 (US) / 630 (SI, NL) | 719 (US) / 720 (SI, NL) | 820 | B; W |
| Ground clearance | 147 | 208 | 305 | **GAP** | B US |
| Front tyre / OD | 3.00-10 / 406 | 2.50-10 / 381 | 2.50-14 / 483 | 2.50-16 / 533 | B; D |
| Rear tyre / OD | 3.00-10 / 406 | 2.50-10 / 381 | 3.00-12 / 457 | 3.00-14 / 508 | B; D |
| Fork / rear travel | 51 / 0 | 114 / 43 | 124 / 43 | **GAP** | B US |
| Brakes | drum 90/90 | drum 95/95 (US) / 80 (SI) | drum 95 (US) / 80 (SI). Pro: disc 180/180 (US) or 180/160 (SI). | drum 105 | B |
| Mass | 44.0 kg | 48 (SI) / 44 (NL). The US figure of 197 lb is a misprint. | 45.8 / 49 / 50 (Pro 46.7 US) | 60 | B; W |
| Final drive | chain, 94 rollers | chain, 94 rollers | chain, 107 rollers | ? | B US |

- **Engine.** 2-stroke, 38 x 43 (MC36: 36.5 x 34). No brochure names the engine; 38 x 43 is the A35 bore and stroke, so an A35-type bottom end is an inference (verify-misc_special). If that holds, the A35 crankcase from the `automatic_a3` family model can be reused.
- **Brakes, MC50 Senior Pro.** The front disc is 180 mm. The rear is 180 mm in US 2003 and 160 mm in SI 2005 (see the dimensions.json conflicts).
- **Axle heights** for the Senior differ front and rear (241 / 229). Model with the rear axle at y = 229 and the front at y = 241.
- **Steering head and swingarm pivot.** **GAP**: the US brochure has only 3/4 photos.

### 2.6 SE 125 F / SM 125 F / SM 125 Replica Cup
| point | SE 125 F | SM 125 F | Replica Cup | basis |
|---|---|---|---|---|
| Front tyre / OD | 90/90-21 / 695 (alt. 80/90-21) | 100/90-17 / 612 (brochure: 100/80-17 / 592) | 120/70-17 / 600 | W 2008; B |
| Rear tyre / OD | 110/80-18 / 633 (2005: 120/80-18 / 649) | 130/70-17 / 614 | 150/60-17 / 612 | W; B |
| Front / rear disc | 260 (2005: 240) / 220 | 300 radial / 220 | 315 floating / 220 | W; B |
| Fork | USD 35 (2005) | USD 40 | USD 40 | B |
| Seat height | 950 (2005) | 880 (2007-08 brochure) | 880 | B |
| Mass | 108 (web) / 116 dry (brochure) / 107 (2005) | same | same | W; B |
| Wheelbase, rake, swingarm, engine position | **GAP** | **GAP** | **GAP** | none |

The engine is Yamaha YBR 125 E based (factory brochure 2005). The 54 x 54 bore and stroke is an E value (it matches 123.7 cm3) and needs a Yamaha source.

### 2.7 Racers (TMS Table 6)
| model | tyres F / R (OD) | brakes F / R | bore x stroke | frame | basis |
|---|---|---|---|---|---|
| D3 1959 | 2.00/19 / 2.00/19 (584) | drum 105 / 105 | 38.5 x 43.0 | serial metal plate (Colibri pressed steel) | T p.78 |
| D5 1960-61 | 2.00/19 both | drum 105 / 105 | 38.5 x 43.0 | serial remodelled | T |
| D7 1962 | 2.00/19 both | drum 140 / 105 | 42.0 x 36.0 | tube, ultra-light | T |
| D5S 1962 | 2.00/19 / 2.25/19 (597) | drum 105 / 105 | 38.0 x 43.0 | serial metal plate | T |
| D9 1965 | 2.00/18 both (559) | double inner-grip mechanical disc | 42.0 x 36.0 | fibreglass monocoque | T |
| D6 1967-69 | 2.00/18 both | drum 105/105; 3rd version 140/125 | 38.0 x 43.0 | serial metal plate, remodelled | T p.79 |
| D6 1971-72 (GP71/72) | 2.00x18 both | drum 140 / 125 | 40.0 x 39.6 | fibreglass monocoque | T |
| DMS 1976-77 / DM GP2 1977 | 2.00/18 / 2.25/18 (572) | double hydraulic disc 180 / drum 125 | 38x43 / 40x39.7 | tube | T |
| DM GP 1978-80 | 2.00/18 / 2.25/18 | hydraulic disc 200 / 200 | 40.0 x 39.7 | fibreglass monocoque, wind-tunnel shell (3rd version) | T |

- **Wheelbase.** The only scale value is the D6 3rd version (Parlotti 1969-70, `references/commons_Tomos_D6S_50_GP.jpg`): about **1220 ±120 (E)**.
  - Method: the axle centres are about 790 px apart on the 1280 px image.
  - Scale: 1.51 mm/px at the front wheel (tyre 370 px tall) and 1.57 mm/px at the rear (355 px), using the 558.8 mm OD of a 2.00/18.
  - The view is oblique (front wheel nearer the camera), so treat this only as a sanity value.
- **Weights.** All racers are about 39-55 kg ("gross weight" as printed; probably dry).
- **Not found for any racer.** Steering-head, swingarm-pivot and seat/tank outline coordinates are not published.
  - Best next sources: the Grom museum (Vransko) photo pages, and the book *Skozi zgodovino z 204 km/h* (paid, see `SOURCES.md`).

### 2.8 Prototypes
| member | what is known (TMS) | modelling status |
|---|---|---|
| `proto_scooter_1961` | 50 or 100 cm3 2-stroke, CVT belt, electric starter, metal or plastic legshields. Context: the Colibri Scooter it was meant to replace had 470 mm tyres. | **GAP** in all dimensions. The book photo (PDF p.27) is the only image. |
| `proto_mobi` | Mobi 1: Velosolex-type, motor over the front wheel, ceramic friction roller. Mobi 2 (1965): rear-wheel drive via centrifugal clutch and chain, Automatic-like. | **GAP**. Book photos PDF pp.28-29. |
| `proto_175_twin` | T175 Touring 13.7 kW / Sport 16.2 kW. 174 cm3 modular twin from the T90 Electronic. Built 1975-76, shown at Belgrade 1977, held by TMS. | **GAP**. Book photos PDF pp.56-57. Reuse the T90 Electronic cylinder from the `t14_t15`/90 family when modelled. |

## 3. Calibration references (`references/`)
| file | subject | view | licence / author | mm/px |
|---|---|---|---|---|
| commons_Tomos_D6S_50_GP.jpg (1280x875) | D6 3rd version, Parlotti 1969-70 | left side, slightly oblique | CC BY-SA 3.0, Midnight bird, 2007 | front wheel ≈1.51, rear ≈1.57 (E, from a 2.00/18 tyre at 558.8 OD) |
| commons_Tomos_D6S.jpg (1280x962) | D6S, Grom museum, #10 | left front 3/4 | CC BY-SA 4.0, Shabicht, 2022 | not usable |
| commons_Tomos_D6_GP_1972.jpg (1280x1350) | D6 GP 1972, white/blue | front 3/4 | public domain, Midnight bird, 2007 | not usable |
| commons_Tomos_Colibri_D3.jpg (1280x960) | Colibri D3, red, museum | front 3/4 from above | CC0, Shabicht, 2026 | not usable |
| commons_TOMOS_E-lite.jpg (1280x1703) | E-lite, white/beige | rear 3/4 | CC0, Shabicht, 2024 | not usable |
| commons_Tomos_MC50_Cross.jpg (1280x1703) | MC50 Cross (blue), museum | front 3/4, crowded | CC BY-SA 4.0, Shabicht, 2023 | not usable |
| commons_Tomos_MS_80_Senior.jpg (1280x960) | yellow "80" enduro, Tomos tank (probably an 80 cc Senior/enduro relative of MC80, not confirmed) | right side, near side-on | CC0, Shabicht, 2026 | could be scaled once its tyre sizes are confirmed |
| commons_Tomos_Meri_6.jpg (1280x2173) | Meri 6 (Tori-built), not Meri 4 | front | CC BY-SA 4.0, Shabicht, 2023 | not usable |
| commons_Tomos_Tori1.jpg, commons_Tomos_Tori_motorcycle.jpg | Tori mini-moped and Tori minicross with Tomos engine | 3/4 | CC0 / CC BY-SA 4.0 (TMOS125, 2026) | context for meri_4 only |
| brochure_tomosusa2003_mc50_senior_pro_side_R.jpg (1653x950) | MC50 Senior Pro | right 3/4 | (c) Tomos USA 2003, research copy | not usable |

Exploded diagrams:
- `fiche/nitro125/nitro125-01..44.jpg`, `fiche/twister50/twister50-01..36.jpg`, `fiche/twister125/twister125-01..36.jpg` (100 dpi). Page NN = PDF page = `src.pdfPage` in `parts.json`.
- The Twister catalogues have the colour palette on p.1, body panels F-05..F-08 on pp.20-23, and the frame (F-21) on p.35.
- The Nitro 125 frame body is on p.43.

## 4. Build order suggestion (scooters, the only members with a BOM)
1. **Frame.** Use the catalogue frame-body pages: Nitro p.43; Twister F-21 (p.35). Wheelbase and axle heights are as above.
2. **Front.** Fork, wheel, disc and handlebar: Twister F-03 handle pipe, F-04 front brake, F-09 steering stem and fork, F-10 front wheel; Nitro pp.24-26 and 31-32.
3. **Engine and CVT.** Twister E-01..E-14 (pp.2-15); Nitro 125 pp.5-20. Model the engine as a swingarm unit pivoting at the front engine hanger (pivot position **GAP**). Rear wheel: Twister F-11; Nitro p.33.
4. **Body panels.** Twister F-05..F-08, F-12 seat, F-19 rear fender; Nitro pp.27-30, 34 and 41. Use `colourVariant` for panel colours (Twister 50 only) and `colours.json` for codes.
5. **Fuel, exhaust and electrical.** Twister F-13..F-16, F-18, F-20; Nitro pp.35-38, 40, 42. Head lamp and speedometer: Twister F-01/F-02; Nitro pp.21-22.

## 5. Gaps that block a faithful model
- **All members:** steering-head angle and position, trail, swingarm pivot, engine mounting points, seat/tank outline. No side-view drawing or true side photo was found.
- **Nitro 50:** no parts catalogue (Nitro 125 chassis rows can be reused; the 50 engine cannot).
- **E-lite, MC, SE/SM 125, TSR:** no parts catalogue.
- **SE/SM 125 and MC80:** no wheelbase.
- **Racers:** one oblique scalable photo only (D6). Fairing outlines need museum photos.
- **Prototypes:** only book photos. Meri 4 and Whizzr'd 50 identity is unverified.
