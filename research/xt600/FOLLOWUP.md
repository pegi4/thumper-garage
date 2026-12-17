# xt600 research follow-up (2026-12-16)

Target: Yamaha XT600 2KF (UK 1988-89, white / Fire Red frame / gold Daido rims).
This file records what the follow-up research pass found. Nothing here has been applied to `dimensions.json` or `MODELING-SHEET.md` yet. Section 7 lists the suggested changes.

Provenance tags used: `aftermarket-spec`, `oem-manual`, `oem-parts-catalogue`, `owner-measured`, `oem-brochure`.
"DERIVED" means the number is my own calculation from a published value. The source does not publish it.

---

## 1. Summary

### What changed

- **Rear shock eye-to-eye length.** The MODELING-SHEET estimate of about 335 mm (row "Rear shock 2KF-22210", section 6 item 3) looks about 60 mm too short. Every 1984-89 XT600 replacement shock found is 393-400 mm long. Four independent sources agree on about 395 mm:
  - YSS MZ456-395TRL-02 (Wemoto, Parts Europe, Motorsport Goetz, Yambits);
  - the YSS German TÜV report;
  - the Works Performance 1999 application guide: 15.56 in = 395.2 mm.

  All are aftermarket figures, not OEM ones. The TÜV report does not list the 2KF type code, so the 2KF fitment rests on retailer year listings.
- **Fork stanchion OD of 41 mm is now confirmed.** There are three routes:
  - the 1988 UK brochure says so directly;
  - two fork-seal listings give 41x53x10.5, and the 2KF fiche uses that same seal 43F-23145-10;
  - a TNK inner tube is listed at 41 mm OD.

  `chassis.front_fork.stanchion_diameter` can move from `estimated` to `oem-brochure`.
- **Spoke count of 36 is now confirmed** for both wheels, from the hub and spoke-set part numbers in Cross-Center data. Spoke lengths are also known now:
  - front: 18 x 3.6x239 mm + 18 x 3.6x240 mm;
  - rear: 18 x 4x161 mm + 18 x 4x162 mm.
- **Brake disc mounting dimensions are new.**
  - Front: ID 132, bolt circle 150, bolt hole 6.4 mm.
  - Rear: ID 86, PCD 102, 6 holes. This comes from an exact OEM cross-reference to 2KF-25831-50.
- **Dry weight of 140 kg** now has a direct OEM brochure source. Before, `chassis.weight.dry` was tagged `estimated` from the motorcyclespecs HTML.
- **A calibrated side-view reference image was found.** It is the UK brochure MC-XT600-88E right-side studio photo, 1100x784 px, with a wheelbase of about 690 px, giving about 2.09 mm/px (DERIVED). It shows the red/white 2KF with gold rims. Perspective is moderate: the front images about 6% larger than the rear.
- **The brochure independently confirms these OEM values already in the repo:** wheelbase, overall dimensions, travel 255/235, rear disc 220, valve heads 37/32, tank 13.0 L, oil 2.4 L, power and torque, tyre sizes.
- **Connecting rod.** No 2KF rod length was found. The 3TB (XT600E 1990-on) rod is 135.5 mm centre-to-centre, from two independent makers. The 2KF rod is a different part (1VJ-11651) but shares the crankpin (1VJ-11681) and the wrist pin (1JK-11633). Use 135.5 only as a proxy.
- **Piston compression height of 28.0 mm** (aftermarket Wössner, all XT600 1984-2004) is a proxy for the 2KF.

### What is still estimated

- All side-view coordinates P6-P23: head tube, triple clamps, fork length, swingarm pivot and length, footpegs, handlebar, tank and seat outline. The brochure photo now makes these traceable, but no tracing has been done.
- Triple-clamp offset versus axle lead split. Only the total offset of 60 mm (DERIVED) is known.
- Cylinder tilt angle: nothing found.
- Exhaust header and link pipe ODs: not researched, because the search budget ran out.
- 2KF connecting rod centre-to-centre: only the 3TB proxy is known.
- 2KF piston compression height: only the aftermarket proxy is known.
- Tyre overall diameters: `chassis.tyre.front_overall_dia_est` and `rear_overall_dia_est`. The brochure pixel measurements are not good enough to replace them (see section 4).
- Frame tube ODs, handlebar width and rise, engine envelope.
- OEM 2KF shock eye-to-eye. The OEM figure is not published in any document reached. The 395 mm is the aftermarket replacement length.

---

## 2. Values found

Confirmed and corrected values come first. "Replaces key" uses the exact key names from `/home/pegi4/Documents/motors3d/research/xt600/dimensions.json`, or the row name in `MODELING-SHEET.md`. "(new)" means there is no key yet.

### 2a. Rear shock

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file path | Replaces key | Note |
|---|---|---|---|---|---|---|---|---|
| Rear shock eye-to-eye, YSS MZ456-395TRL-02 (Wemoto application list) | 395 (±5 adjustable) | mm | aftermarket-spec | confirmed | https://www.wemoto.fr/moto/yamaha/xt/600/1988/27403/mono-amortisseur-yss-z-series-arriere | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wemoto-yss-mz456/wemoto-fr_xt600-1988_yss-mz456-395trl-02.html (also wemoto-com_parts_ac9832.html, wemoto-fr_pieces_ac9832.html) | MODELING-SHEET row "Rear shock 2KF-22210 ... Eye-to-eye ≈0.335 m EST"; section 6 item 3; proposed new key `chassis.rear_shock.eye_to_eye` | Fitment rows: 43F 1984-86, **2KF 1987**, 2KF Italian 1987, Ténéré 34L/1VJ. There is no 2KF 1988/89 row. "Top 12x34mm, Bottom 14x36/38mm" is read as pin bore x eye width; that reading is mine. The M12 top bolt matches `chassis.fastener.rear_shock_to_frame` (M12 x 1.25). **Delta vs current estimate: +60 mm (395 vs 335).** Aftermarket replacement length, not OEM. |
| Rear shock overall length, Works Performance 1999 guide, "XT 600 86-89" | 15.56 in (= 395.2 mm, DERIVED) | in | aftermarket-spec | confirmed | http://web.archive.org/web/20010121060600/http://www.worksperformance.com:80/allapp99/Dirt_Bikes_A-D/Fantic/H_M_/Honda_Dirt/yamaha_dirt.html | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-worksperformance-appguide-1999/wayback-20010121_allapp99_yamaha_dirt.html | same as above | Independent of YSS. Within 0.2 mm of 395. This is a US listing with no type codes. The guide has no 84-85 or 90-95 XT600 rows. |
| YSS type-456 approval list, TÜV SÜD report 18-00047-CM-GBM-02 (ABE KBA 91522), Annex 5.2 p.56/59 (PDF p.66) | 43F (ABE D 391, 84-87): MZ456-395 TRL-02 (395 ±5, spring 56-85-260) **and** MZ456-415TR-04 (415 fixed, springs 56-110/130/150-230). 3TB/3UW/DJ02: MZ456-380 TRL-07 (380 ±5). Ténéré 34L/55W/1VJ/3AJ: one merged cell listing both 395 and 415 | mm | aftermarket-spec | corrected | https://admin-cms.weuk.net/storage/documents/productgroup/0ZT1383_MZ456 Homologation.pdf | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-tuev-yss-abe-kba91522/0ZT1383_MZ456_Homologation.pdf | supports proposed `chassis.rear_shock.eye_to_eye` | Legend p.2/9: digits 7-9 = total length in mm; "L" = length adjustable ±5 mm. **The 2KF type code is not listed.** The original finding mapped "34L = 395, 55W/1VJ/3AJ = 415", but that was a pdftotext layout artefact (see section 4). The YSS spring is 85 N/mm with 260 mm free length; OEM 2KF is 100 N/mm with 253.5 mm free length. 415 is probably a raised option. |
| YSS replacement for XT 600 N/H 1984-86 (43F), Motorsport Goetz | 395 ±5; upper eye 12; lower eye ID 14; spring 56 x 260, rate 85; piston 45; rod 16 | mm | aftermarket-spec | confirmed | https://www.motorsportgoetz.com/Federbein-fuer-Yamaha-XT-600-N-84-86-Stossdaempfer | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorsportgoetz-yss/Federbein-fuer-Yamaha-XT-600-N-84-86.html | proposed `chassis.rear_shock.eye_to_eye`; proposed new `chassis.rear_shock.eye_bore_upper` / `eye_bore_lower` | 43F only, not 2KF. The eye sizes agree with Wemoto. The same shop's Ténéré page reverses the eyes (see section 4). |
| YSS MZ456-395TRL-02-85, Parts Europe distributor data | Extended length 395.00 (15.55 in), height adj. ±5, bore 45 | mm | aftermarket-spec | confirmed | https://www.partseurope.eu/en/product/emulsion-mono-gas-shock-adjustable-length/13101791 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-partseurope-yss/partseurope_13101791_MZ456-395TRL-02-85.html | proposed `chassis.rear_shock.eye_to_eye` | Says outright that 395 is the EXTENDED length. The fitment table is JS-loaded and was not captured. The companion MZ456-380TRL-07-85 (XT600E 1990-on, 380 mm) is in partseurope_13101812_MZ456-380TRL-07-85.html. |
| YSS red-spring shock, Yambits listing XT600 1984-89 | 395 (eye centre) | mm | aftermarket-spec | confirmed | https://yambits.co.uk/xt600-rear-shock-absorber-yss-red-spring-p-204138.html | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-yambits-yss/xt600-rear-shock-absorber-yss-red-spring-p-204138.html | proposed `chassis.rear_shock.eye_to_eye` | Very likely the same YSS unit, so this is not an independent source. It is the only listing whose year selector covers 1988-89 (2KF years). No type codes. |

### 2b. Front fork

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file path | Replaces key | Note |
|---|---|---|---|---|---|---|---|---|
| Fork stanchion diameter and front travel (brochure callout) | 41 (stanchion); 255 (travel) | mm | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088__2.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg (repeated on Yamaha XT600 88__3.jpg) | `chassis.front_fork.stanchion_diameter` (now `estimated`, de.wikipedia); MODELING-SHEET row "Front fork 2KF-23102/23103" ("Ø41 mm EST"); section 6 item 5 | Value unchanged (41), provenance upgraded. Travel 255 matches `chassis.front_fork.travel_2kf` and `chassis.suspension.front_travel`. The brochure says "For 1987", so this is the 2KF generation. |
| Fork oil seal, Athena P40FORK455053 | 41 x 53 x 10.5 | mm | aftermarket-spec | confirmed | https://www.wrs.it/en/oil-seals/438472-athena-fork-oil-seal-mgr-rsd-yamaha-xt-600-l--lc--z--tenere-1984-1993-805568130766.html | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wrs-athena-xt600-fork-seal/page.html | `chassis.front_fork.stanchion_diameter` (supporting); proposed new `chassis.front_fork.oil_seal_size` | Seal ID 41 means inner tube OD 41 (DERIVED). The 2KF link comes from the CMSNL 2KF fiche (raw/cmsnl-xt600-1987-2kf-europe/0024.html), which lists OIL SEAL 43F-23145-10, shared with the 43F. |
| Fork oil seal, All Balls 55-116 | 41 x 53 x 10.5 | mm | aftermarket-spec | confirmed | https://www.xpsa.com.au/all-balls-55-116-yamaha-xt600-xt-600-1984-1985-for | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-xpsa-allballs-55-116/page.html | as above | Fitment is by year (XT600 1984-1995) with no type code. Second source for the seal size. |
| Fork inner tube OD, TNK replacement tube | 41 (OD only) | mm | aftermarket-spec | corrected | https://www.wrs.it/en/fork-tubes/194078-tnk-fork-tube-standard-chromed-yamaha-xt-600-dual-purpose-600-1984-1989.html | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wrs-tnk-xt600-1984-1989/page.html (also followup-wrs-tnk-xt600-1986/page.html) | `chassis.front_fork.stanchion_diameter` (supporting) | The tube replaces 43F-23110-10 (43F). The 2KF has its own tube, 2KF-23110-00. Only the OD carries over, through the shared seal. The listed 660 mm length is rejected for the 2KF (see section 4). |

### 2c. Wheels and brakes

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file path | Replaces key | Note |
|---|---|---|---|---|---|---|---|---|
| Rear hub spoke-hole count, hub 2KF-25311-00-98 | 36 | spokes | aftermarket-spec | corrected | https://www.oro2u.com/spoke-set-17-x36-yamaha-xt-500-88-02-cross-center-50-0230 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-oro2u-cc-50-0230/page.html | `chassis.wheel.spoke_count_each` (now `estimated`, "not confirmed by document"); MODELING-SHEET row "Front wheel" ("36 spokes EST") | The hole count is valid because the hub part is the same. This set's spoke lengths (17-inch, 4x146/147) do NOT apply to the 2KF 18-inch rear; see the next row. |
| Rear spoke set for 2KF 18-inch rear (OEM 5Y1-25304-00 > 1E6-25304-00), Cross-Center 50-0295 | 36 spokes: 18 x 4x161 outer + 18 x 4x162 inner; nipple 7.0x20 (8G/275) | count / mm | aftermarket-spec | found-by-verifier (single source) | https://www.cross-center.com/backend/jsonrpc/v1/?webshop=39518&language=en (Article.list search "50-0295") | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-crosscenter-jsonrpc-xt600-spokes/articlelist-search-50-0295.json | `chassis.wheel.spoke_count_each`; `chassis.wheel.rear_spokes`; proposed new `chassis.wheel.rear_spoke_length` | The OEM ref 5Y1-25304-00 is exactly the 2KF fiche part (`chassis.wheel.rear_spokes`). Cross-Center 50-0407 says that hub 2KF-25311-00-98 takes 50-0295. The 50-0295 listing names XT500/SR500/DT400, not the XT600; the 2KF link is through the OEM part numbers. |
| Front spoke set (hub 34L-25111-00-98, OEM set 34L-25104-00), Cross-Center 50-0563 | 36 spokes: 18 x 3.6x239 outer + 18 x 3.6x240 inner; nipple 6.5x20 (9G/250) | count / mm | aftermarket-spec | found-by-verifier (single source) | https://www.cross-center.com/backend/jsonrpc/v1/?webshop=39518&language=en (Article.list search "XT 600", article 50-0563) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-crosscenter-jsonrpc-xt600-spokes/articlelist-search-XT600-offset0.json | `chassis.wheel.spoke_count_each`; `chassis.wheel.front_spokes`; proposed new `chassis.wheel.front_spoke_length` | Hub and spoke-set numbers match the 2KF fiche p.0027 exactly. Fitment includes "XT 600 Dual Purpose 84-89". |
| Front brake disc: OD / thickness / inner clearance / bolt circle / bolt hole (Stopp DBFSXT684) | 267 / 4 / 132 / 150 / 6.4 | mm | aftermarket-spec | confirmed | https://www.s3performance.com.au/disc-rotor-front-xt600-84-95/DBFSXT684 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-s3performance-dbfsxt684/page.html | new keys `chassis.brake.front_disc_id`, `chassis.brake.front_disc_pcd`, `chassis.brake.front_disc_bolt_hole`; supports `chassis.brake.front_disc_od` / `front_disc_thickness` | OD and thickness agree with the OEM 267 / 4.0. The bolt count is not stated; use 6 from `chassis.brake.disc_bolts_front`. Fitment says "XT600 Front 1987-1990" (the URL slug says 84-95; the body wins). |
| Rear brake disc: OD / ID / bolt holes / PCD (OEM ref 2KF-25831-50, 3BN-2582W-00) | 220 / 86 / 6 x 6 / 102 | mm | aftermarket-spec | confirmed | https://www.motorcycleproducts.co.uk/brake-disc-rear-3bn-2582w-00-2kf-25831-50/1/001542 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcycleproducts-2kf-25831-50/page.html | new keys `chassis.brake.rear_disc_id`, `chassis.brake.rear_disc_pcd`, `chassis.brake.rear_disc_bolts`; supports `chassis.brake.rear_disc_od` | An exact OEM part-number match, listed for "XT600 2KF 1987-1989 (Rear)". "6mm bolt holes" probably means M6 bolts, not the hole diameter. No thickness given; keep the OEM 5.0 (`chassis.brake.rear_disc_thickness`). |
| Rear disc diameter (brochure text) | 220 | mm | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088__3.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__3.jpg | `chassis.brake.rear_disc_od` (confirmation only) | A 2KF-specific source for a value that until now came from the 3AJ manual. The brochure does not give the front disc diameter. |

### 2d. Overall dimensions, weight and capacities (UK brochure MC-XT600-88E)

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file path | Replaces key | Note |
|---|---|---|---|---|---|---|---|---|
| Wheelbase | 1440 | mm | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88.jpg | `chassis.dimensions.wheelbase` (confirmation; already `oem-manual` 2KF-SI1) | No change in value. Use it to scale the side-view photo. |
| Overall length / width / height / seat height / min. ground clearance | 2210 / 885 / 1230 / 885 / 265 | mm | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88.jpg | `chassis.dimensions.overall_length`, `overall_width`, `overall_height`, `seat_height`, `ground_clearance` (confirmation) | All match 2KF-SI1. The UK length is 2210, not the 2290 D/DK/N/S variant. The motorcyclespecs HTML width of 845 is a transcription error (section 4). |
| Dry weight | 140 | kg | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88.jpg | `chassis.weight.dry` (now `estimated`, motorcyclespecs secondary) | Value unchanged, provenance upgraded to oem-brochure. It is consistent with `chassis.weight.wet` 153 (OEM) minus about 13 L of fuel and oil. |
| Rear wheel travel; swingarm type | 235; box-section high-tensile steel, grease nipples at pivot | mm | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088__2.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg | `chassis.suspension.rear_travel`; `chassis.swingarm.material_2kf` (confirmation) | The caption is clipped at the left page gutter; the readable fragment is quoted as is. "Box-section" is a new detail for the swingarm modelling. |
| Valve head sizes | inlet 37 (x2), exhaust 32 (x2) | mm | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088__3.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__3.jpg | `engine.valve.intake_head_dia`, `engine.valve.exhaust_head_dia` (confirmation) | A 2KF-specific source for values that until now came from the 3AJ manual (36.9-37.1 / 31.9-32.1). |
| Tank / oil / tyres / engine headline specs | tank 13.0 L; oil 2.4 L; 3.00S-21 / 4.60S-18; 595 cc; 95.0 x 84.0; 8.5:1; 45.0 PS (33.0 kW) @ 6500; 5.1 kg-m (50.0 Nm) @ 5500; TK Y27PV; kick start | various | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88.jpg | `chassis.fuel_tank.capacity`, `engine.oil.total_capacity_2kf`, `chassis.tyre.front_size`, `chassis.tyre.rear_size`, `engine.power_2kf`, `engine.torque_2kf`, `engine.stroke`, `engine.compression_ratio` (confirmation) | All match the repo. Power and torque now have a direct OEM source; before they were an xt600.de transcription. The motorcyclespecs HTML power and torque figures differ and are wrong (section 4). |

### 2e. Engine internals (proxies)

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file path | Replaces key | Note |
|---|---|---|---|---|---|---|---|---|
| Stroke check, Wiseco 2003 catalogue | 84 (95 x 84) | mm | aftermarket-spec | confirmed | https://www.mpsracing.com/instructions/Wiseco/2003_CB.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog/2003_CB.pdf | `engine.stroke` (confirmation) | Covers XT600/SRX600/Ténéré 1984-96. Wiseco lists no rod ("Con. Rod: -"). |
| Piston compression height and pin (Wössner 8501 / 4044 / 4043) | CH 28.00; stroke 84.00; pin WP009-SP 22 OD x 14 ID x 51 L | mm | aftermarket-spec | confirmed | https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf (pp. 298-301); also /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wossner-uk-sb-2022-catalogue/Wossner-SB-Spring-2022-Cat.pdf (pp. 64-65) | proposed new `engine.piston.compression_height`, `engine.piston_pin.od` / `id` / `length` | Wössner lumps XT600 1984-2004 together. The OEM pistons differ (2KF 34L-11631-02, 3TB 3TB-11631-00), so 28.0 is only an approximation for the 2KF. |
| Connecting rod, ProX 03.2600 (OEM ref 3TB-11651-00-00) | c-c 135.50; big-end bore 43.00 x 22.00 wide; small-end bore 22.00 x 22.00 wide; overall 181.30; shaft 103.00 | mm | aftermarket-spec | confirmed | http://web.archive.org/web/20250217105409/https://www.pro-x.com/product/prox-complete-connecting-rod-kit-78/ | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-prox-wayback-rodkit-032600/web.archive.org_20250217105409_pro-x.com_prox-complete-connecting-rod-kit-78.html | proposed new `engine.conrod.center_distance_3tb_proxy` (no existing key) | **This is the 3TB rod (XT600 1990-99), not the 2KF rod** (2KF = 1VJ-11651-00/-01). They share crankpin 1VJ-11681 and wrist pin 1JK-11633, which explains the identical 43/22 eyes. Proxy only. DERIVED with this proxy: pin height at TDC = 135.5 + 42 = 177.5 mm above crank centre; crown about 205.5 mm. The quoted title string "Con.Rod Kit XT600 '90-99 + TT600E/RE '94-04" is not on the page; the page title is "XT600 + TT600E/RE". |
| Connecting rod, Chorng Ko aftermarket table, row "3TB XT600" | c-c 135.5; BE width 22; SE width 22; BE bore 43; SE bore 22 | mm | aftermarket-spec | confirmed | http://web.archive.org/web/20231004174139/https://www.con-rods.com/after-market.htm | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-con-rods-chorngko-wayback/web.archive.org_20231004174139_con-rods.com_after-market.htm | same as above | A second independent maker agreeing with ProX for the 3TB rod. The table has no 1VJ/2KF row. |
| ProX rod part-number mapping, Parts Europe 2026 catalogue p.1223 | XT 600 90-99 / TT 600 94-98 = 0923-0575; no 1984-89 XT600 entry | part number | aftermarket-spec | found-by-verifier (single source) | https://www.partseurope.eu/en/product/connecting-rod/09230241 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1223.jpg | none (fitment context) | Confirms that no aftermarket rod is catalogued for the 2KF. |

### 2f. Side-view reference image (DERIVED scale data)

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file path | Replaces key | Note |
|---|---|---|---|---|---|---|---|---|
| Calibrated right-side studio photo, UK brochure MC-XT600-88E inside spread | 1100x784 px; rear axle about (170,543), front axle about (858-860, 528-532); wheelbase about 688-690 px, so about 2.09 mm/px average (DERIVED) | px / mm per px | oem-brochure | confirmed | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088__2.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg | MODELING-SHEET section 2 points P6-P23 (all EST) and the section 6 closing note ("No OEM side-view drawing ... found") | Pixel positions and scale are my measurements (±5 px). This is a perspective photo, not an orthographic view: see the next row. Its md5 matches a re-fetch. |
| Perspective scale gradient in the same photo | front tyre about 323 px across, rear about 304 px (ratio about 1.06); suggested scale about 2.15-2.2 mm/px at the rear, about 2.03-2.1 mm/px at the front | px | oem-brochure | found-by-verifier (single source) | https://www.motorcyclespecs.co.za/Gallery%20%20A/Yamaha%20XT600%2088__2.jpg | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg | none (tracing method) | DERIVED. The camera is nearer the front. Apply a linear x-scale correction before tracing, or use the image for proportions only. |
| Newsletter reprint of the same photo, Yamaha Motor News 1987 No.2 p.8 | rendered at 212 dpi: bike about 650x362 px, wheelbase about 423 px, so about 3.4 mm/px (DERIVED); rear axle about (1020,2293), front about (1443,2283) | px | oem-brochure | corrected | https://global.yamaha-motor.com/jp/showroom/cp/library/yamaha_news_eng/pdf/index/231_YamahaNews_E_1987.pdf | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-yamaha-motor-news-1987-no2/231_YamahaNews_E_1987.pdf | none (cross-check only) | Correction: the front wheel is NOT cut off. Only the white mudguard and cowl disappear into the white page. It confirms an official Yamaha press image of the '87 2KF, in production from February 1987. Lower resolution than the brochure. |

---

## 3. Documents and images obtained

All paths are absolute. "Image use" notes say whether an image helps with orientation or scale.

| Document | Raw path | Content / image use |
|---|---|---|
| Yamaha XT600 UK sales brochure MC-XT600-88E (Mitsui Machinery Sales (U.K.) Ltd), 4 scans rehosted by motorcyclespecs, plus the host HTML | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcyclespecs-uk-brochure-88E/ | **`Yamaha XT600 88__2.jpg`** (1100x784): the best side view found. Right-hand side; bike faces right; red/white 2KF with red frame and gold rims. Exhaust, rear disc and caliper face the camera. A near-side studio shot from slightly above, with moderate perspective (front about 6% larger). Scale about 2.09 mm/px average from the 1440 mm wheelbase. The left page edge crops only callout text. **`Yamaha XT600 88__3.jpg`** (1100x779): text page with engine cutaway, cylinder-head inset and a close-up of the rear disc, caliper and "MONO" swingarm decal. Useful for detail and texture, not scale. **`Yamaha XT600 88.jpg`** (1100x783): spec table plus a 3/4 front-left studio shot and colour swatches. Use for data, not scale. **`Yamaha XT600 88__4.jpg`** (1100x781): cover with a blue bike and rider; not usable. **`yamaha_xt600 88.htm`**: host page; its spec table has transcription errors. Copyright Yamaha / Mitsui UK; reference use only, do not redistribute. Not saved: "Yamaha XT600 88  1.jpg" and "Yamaha XT600 89  2  .jpg" (blue scheme, not the target). |
| Yamaha Motor News (English) 1987 No.2, issue 231, p.8 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-yamaha-motor-news-1987-no2/231_YamahaNews_E_1987.pdf | Scanned, 8 pages, no text layer. Low-res reprint of the same right-side press photo (about 3.4 mm/px). Corroborates provenance and dates production to Feb 1987. Not for scaling. |
| Wikimedia Commons "Yamaha XT600 (1988).jpg" (SG2012, CC BY 2.0) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wikimedia-commons-xt600-2kf/Yamaha_XT600_(1988).jpg (+ File_Yamaha_XT600_(1988).jpg.html) | 2000x1325. Right side of a red/white 2KF on its side stand, shot slightly from the front at a 42 mm-equivalent focal length. Clear perspective; the front wheel looks larger. Real-world colour and detail reference only. |
| Wikimedia Commons "Yamaha XT600 - côté droit.jpg" (Gzen92, CC BY-SA 4.0) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wikimedia-commons-xt600-2kf/Yamaha_XT600_-_côté_droit.jpg (+ File_Yamaha_XT600_-_cote_droit.jpg.html) | 2592x1944. Right side of a red/white 2KF leaning on its side stand; wide angle (38 mm equivalent), shot slightly from the front. Colour and detail only; not for scale. |
| YSS TÜV SÜD report 18-00047-CM-GBM-02 (ABE KBA 91522) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-tuev-yss-abe-kba91522/0ZT1383_MZ456_Homologation.pdf | YSS part-number legend (p.2-3/9) and XT600 approval rows (Annex 5.2 p.56/59 = PDF p.66). Read the table from the rendered page image; pdftotext misplaces rows. |
| Wemoto YSS MZ456-395TRL-02 (AC9832) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wemoto-yss-mz456/ | Three HTML pages with the length, eye sizes and application list. |
| Works Performance application guide 1999 (Wayback) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-worksperformance-appguide-1999/wayback-20010121_allapp99_yamaha_dirt.html | OAL table: XT 600 86-89 = 15.56 in. |
| Horizons Unlimited HUBB XT600 shock threads (Wayback) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-hubb-xt600-shock/ (6432, 6487, 6153, 64116) | Forum relay of the WP guide (15.74 / 14.88 in). Rejected as a value; see section 4. |
| Motorsport Goetz YSS pages (XT600 N/H 84-86; XT600Z Ténéré) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorsportgoetz-yss/ | Shock length, eye sizes, spring, piston. The two pages contradict each other on eye orientation. |
| Parts Europe YSS MZ456-395TRL-02-85 / MZ456-380TRL-07-85 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-partseurope-yss/ | Extended length, bore, height adjustment. |
| Yambits YSS red-spring shock | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-yambits-yss/xt600-rear-shock-absorber-yss-red-spring-p-204138.html | 395 mm eye centre, XT600 1984-89. |
| Brixiamoto Bitubo Y0011XZE11 (Ténéré 83-87) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-brixiamoto-bitubo/bitubo-y0011xze11-1527846_xtz600-tenere.html | Ténéré shock, 393 mm / 90 mm stroke. Context only; not 2KF. |
| ProX 03.2600 rod kit (Wayback 2025-02-17) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-prox-wayback-rodkit-032600/web.archive.org_20250217105409_pro-x.com_prox-complete-connecting-rod-kit-78.html | 3TB rod dimensions. |
| Chorng Ko aftermarket rod table (Wayback 2023-10-04) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-con-rods-chorngko-wayback/web.archive.org_20231004174139_con-rods.com_after-market.htm | 3TB rod row. |
| Wössner UK SB Spring 2022 catalogue | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wossner-uk-sb-2022-catalogue/Wossner-SB-Spring-2022-Cat.pdf (pp. 64-65) | Piston 8501: stroke 84.0, CH 28.0. |
| Shared engine catalogues (stored under xr650r) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/ ; /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog/2003_CB.pdf ; /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1223.jpg | Wössner powersports 2022, Wiseco 2003, Parts Europe 2026 p.1223. |
| CMSNL fiches already in the repo (re-read, not re-downloaded) | /home/pegi4/Documents/motors3d/research/xt600/raw/cmsnl-xt600-1987-2kf-europe/0004.html ; /home/pegi4/Documents/motors3d/research/xt600/raw/xt600ru-xt600_3tb_parts-catalogue/XT600_3TB_Parts-catalogue.pdf | 2KF rod 1VJ-11651-00/-01 versus 3TB rod 3TB-11651-00-00; both use crankpin 1VJ-11681-00 and wrist pin 1JK-11633. |
| WRS Athena fork seal | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wrs-athena-xt600-fork-seal/page.html | 41x53x10.5. |
| XPSA All Balls 55-116 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-xpsa-allballs-55-116/page.html | 41x53x10.5. |
| WRS TNK fork tubes (1984-1989 and 1986) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wrs-tnk-xt600-1984-1989/page.html ; /home/pegi4/Documents/motors3d/research/xt600/raw/followup-wrs-tnk-xt600-1986/page.html | OD 41, length 660 (43F tube). |
| ORO2U Cross Center 50-0230 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-oro2u-cc-50-0230/page.html | 36-hole hub 2KF-25311; 17-inch spoke lengths (not 2KF). |
| Cross-Center JSON-RPC article lists | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-crosscenter-jsonrpc-xt600-spokes/ (articlelist-search-50-0295.json, articlelist-search-XT600-offset0/50/100.json) | Front and rear spoke sets, counts and lengths. |
| S3 Performance Stopp DBFSXT684 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-s3performance-dbfsxt684/page.html | Front disc 267/4/132/150/6.4. |
| Motorcycle Products 2KF-25831-50 | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-motorcycleproducts-2kf-25831-50/page.html | Rear disc 220/86/6 holes/PCD 102. |
| werkstatt-handbuch-archiv.de Yamaha stock list | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-werkstatt-handbuch-archiv-yamaha/werkstatthandbuch-motorrad_yamaha.html | Proves that a 2KF/2NF owner's manual (02.1987) and a full workshop manual (WHB/Hauptbuch, 06.1987) exist. A dealer list, not the documents. |
| 2KF-SI1 Italian Service Information (already in repo, listed so it is not searched again) | /home/pegi4/Documents/motors3d/research/xt600/raw/4shared-xt600-2kf-service-manual-ita/Manuale_yamaha_XT_600_2kf-service_manual_ITA.pdf | 60 pp, image-only. The Scribd copy (715243096) is probably the same document. |

Blocked: carlsalter.com 43F "Manuale Officina" (https://www.carlsalter.com/download.asp?p=3006) is behind a captcha and was not bypassed.

---

## 4. Rejected / unverifiable

| Item | Value claimed | Source | Reason rejected |
|---|---|---|---|
| XT600 shock OAL relayed on the HUBB forum: '84-'89 vs '90-'95 | 15.74 in (399.8 mm) vs 14.88 in (378.0 mm) | http://web.archive.org/web/20160101090820/http://www.horizonsunlimited.com/hubb/yamaha-tech/replcaement-shock-for-3aj-model-6432 (raw: followup-hubb-xt600-shock/wayback-20160101_replcaement-shock-for-3aj-model-6432.html) | The quote is genuine (post by Forschmiedt, 30 Sep 2005), but it was tagged `owner-measured` when it is a relay of the Works Performance guide. The only archived WP guide (1999) says 15.56 in for "XT 600 86-89" and has no '84-'89 or '90-'95 rows. The later guide version is not in Wayback. 15.74 in conflicts with both YSS sources (395). Use 15.56 in / 395 mm. 14.88 in is about 2 mm from YSS 380 for 3TB/3UW, but that is not relevant to the 2KF. |
| TÜV row mapping "Ténéré 34L = 395 TRL-02; 55W/1VJ/3AJ = 415TR-04" and "43F = 395 only" | per-type lengths | 0ZT1383_MZ456_Homologation.pdf | A pdftotext layout artefact. The rendered page shows the 43F row with two approved models (395 TRL-02 and 415TR-04), and all four Ténéré types share one merged cell holding both models. Corrected in section 2a. |
| TNK tube length for 2KF | 660 mm | WRS TNK 194078 | The part replaces 43F-23110-10 (43F tube). The 2KF tube is 2KF-23110-00. Only the 41 mm OD carries over (shared seal). Do not use 660 for the 2KF fork length (P11). |
| Spoke lengths from Cross Center 50-0230 for the 2KF rear | 18 x 4x146 + 18 x 4x147 mm | ORO2U 50-0230 | The set is for a 17-inch rim (OEM ref 3TB-25304-00, XT600E). The 2KF rear is 18-inch (RIM 2.50-18, 94425-18450). Use 50-0295 (4x161/162). The 36-hole count is kept. |
| True tyre ODs scaled from the brochure photo | front about 676 mm, rear about 630-640 mm | Yamaha XT600 88__2.jpg | Pixel values were reproduced, but the 40 mm front/rear difference is a perspective artefact (the camera is nearer the front). These are not usable as true ODs. Keep `chassis.tyre.front_overall_dia_est` 683 and `rear_overall_dia_est` 679. Note an existing repo inconsistency: MODELING-SHEET section 3 item 5 says front 686 DER, while dimensions.json says 683 est. |
| Yamaha Motor News claim "front wheel cut off by the box edge" | n/a | 231_YamahaNews_E_1987.pdf p.8 | Wrong. The front tyre edge is at x about 1547, inside the box border at about 1565. Only the white mudguard and cowl vanish into the white page. |
| motorcyclespecs HTML spec table values | width 845 mm; 46 hp / 34 kW; 4.5 kgf-m / 51 Nm @ 5750; travel 254 / 236 mm; wet 154 kg | https://www.motorcyclespecs.co.za/model/yamaha/yamaha_xt600%2088.htm (raw: followup-motorcyclespecs-uk-brochure-88E/yamaha_xt600 88.htm) | Transcription errors and inch round-trips relative to the brochure scans on the same page (885 mm; 45.0 PS / 33.0 kW; 5.1 kg-m / 50.0 Nm @ 5500; 255 / 235). Do not cite the HTML over the scans. Its 267 mm front disc agrees with the repo, but the brochure scans do not state it. |
| Motorsport Goetz Ténéré page eye orientation | top eye 14 x 37 wide, bottom 12 x 34; length 395-410; damper 50 mm | raw: followup-motorsportgoetz-yss/Suspension-shock-absorber-Yamaha-XT-600-Z-Tenere.html | Reverses the eyes relative to the same shop's XT600 N page and to Wemoto (top 12, bottom 14). The top-12 reading also matches the OEM M12 shock-to-frame bolt. Not used. |
| Bitubo Ténéré shock as 2KF data | length 393; stroke 90; spring 240 mm, 11.10 kg/mm | https://www.brixiamoto.com/en/bitubo-rear-shock-absorber-y0011xze11-1527846.html | Fitment is XT Z Ténéré 1983-87 only. The 90 mm stroke contradicts the OEM 2KF 82 mm (`chassis.rear_shock.travel_2kf`). Context only. |
| 3TB rod c-c used as a 2KF value | 135.5 mm | ProX 03.2600; Chorng Ko | Confirmed for the 3TB, but the 2KF rod is a different part (1VJ-11651). Kept in section 2e as a proxy only. It must not be entered as a 2KF value. |
| EPM / Hyperpro snippet "OEM length = 389 mm" for XT600Z YA06-0AX 1984-89 | 389 mm | epmperformance.com (search snippet only) | Page rate-limited (`local_rate_limited`) and no Wayback copy, so it is unverified. It is also for the XT600Z Ténéré, not the 2KF. |
| Firestorm listing of ProX 03.1660-4 as fitting the XR650R | n/a | firestormmotorcycles.com.au (search snippet) | Contradicts ProX's own fitment. Not an XT600 item; listed only so it is not reused. |

---

## 5. Paid options (listed only, nothing bought)

| Item | Vendor | Price | URL | Notes |
|---|---|---|---|---|
| Original Yamaha workshop manual WHB / Hauptbuch 06.1987, XT 600 codes 2KF/2NF | werkstatt-handbuch-archiv.de | on request ("Anfrage") | https://www.werkstatt-handbuch-archiv.de/werkstatthandbuch-motorrad/yamaha | The only known full 2KF workshop manual. It could hold the shock length, rod length and frame data. |
| Original Yamaha Betriebsanleitung (owner's manual) 02.1987, XT 600 2KF/2NF | werkstatt-handbuch-archiv.de | on request | https://www.werkstatt-handbuch-archiv.de/werkstatthandbuch-motorrad/yamaha | Likely contains a dimensioned side-view drawing. |
| Bucheli Reparaturanleitung Yamaha XT 600/600 Ténéré, types 43F, 2KF, 2NF, 1983-1990 (ISBN 978-3-7168-1789-6) | kfz-verlag.de | 39.90 EUR | https://www.kfz-verlag.de/yamaha-600600-tenere-1983-1990-reparaturanleitung/p-5665.html | Aftermarket book. |
| Haynes/Clymer Yamaha XT600 1984-1989 manual | Haynes | not checked | https://haynes.com/en-us/node/124703 | Aftermarket book. |
| Original period XT600 sales brochures | eBay.de | unknown | https://www.ebay.de/itm/157081663271 | Listings could not be read (eBay blocks scripted clients). |
| YSS MZ456-395TRL-02 rear shock (reference part only; buying it is not needed) | Wemoto | EUR 535.52 incl. VAT | https://www.wemoto.fr/moto/yamaha/xt/600/1988/27403/mono-amortisseur-yss-z-series-arriere | |
| Wilbers Ecoline ROAD 540 mono shock, XT 600 (89) type 2KF | biketeile-service.de / Wilbers | EUR 472.50 incl. 19% VAT | https://www.biketeile-service.de/en/motorcycleparts/accessoriesandattachments/landinggear/shockabsorber/wilbersecolinemonoshockabsorberroad540foryamahaxt60089typ2kf.html | Made to measure. The length is not published; Wilbers might give the 2KF stock length on request. |
| OEM 2KF connecting rod 1VJ-11651-01 | CMSNL | not recorded | https://www.cmsnl.com/ | Measuring it would give the true 2KF rod c-c. |
| ProX 03.2600 rod kit (3TB) | Parts Europe dealer network | EUR 212.17 incl. 19% VAT (suggested retail) | https://www.partseurope.eu/en/product/connecting-rods/09230575 | Would NOT settle the 2KF rod. Listed only for completeness. |

---

## 6. Dead ends (do not retry without a new approach)

### Rear shock

- **WebSearch budget.** The shared 200-call budget was exhausted. These were not run: Hyperpro YA06-0AX code searches; Nitron, K-Tech, Matris, Andreani, Elka and Ikon vendor pages; xt600.de forum, xt-freaks and xt-forum searches. A follow-up could cover them.
- **Louis OEM shock table** (cdn2.louis.de/.../10046018_INF_13.pdf) and the louis-moto.com 2KF bike-database page: Akamai "Access Denied". No Wayback copy.
- **HUBB live threads:** Cloudflare challenge. Threads 6432, 6487, 6153, 64116 and 27631 were read via Wayback. xt-suspension-question-27996 and tech/xt600-rear-shock-92239 have no Wayback snapshot.
- **ThumperTalk xt600-rear-shock-options (847995) and ADVrider xt600-rear-shock.242960:** Cloudflare challenge. No Wayback snapshot.
- **epmperformance.com Type 460 / Streetbox pages:** `local_rate_limited` on 3 retries. No Wayback copy.
- **Wilbers shop pages:** configurator only. No Einbaulänge or stroke published.
- **Parts Europe fitment tab for 13101791:** tokenised JS. The 9-vehicle table is not in the HTML.
- **Search "2KF-22210"** (OEM shock part number): zero relevant hits.
- **Hagon M62048 (XT600 1984-89) at omniaracing.net:** no length or stroke on the page.
- **Cogent Dynamics Mojave manual / ProCycle page:** no eye-to-eye or stroke, only an 85 mm sag recommendation.
- **Works Performance later "apps/" pages (2002+) via Wayback CDX:** only ATV pages are archived. The 15.74 in figure cannot be seen first-hand.
- **xt600.de raw pages already in the repo** (typenkunde, modellgeschichte 86-87/87-89, gebrauchtkauf): no shock length. The 2KF German ABE number (to check against YSS "D 391") was not found.
- **soupysperformance.com:** HTTP 429. Teknik catalogsearch: no XT600 hits relevant here. https://www.mecadata.com/pdf/ohlins_w/ has no directory listing.

### Connecting rod, piston, cylinder

- **pro-x.com live pages and the ?p=284189 / ?p=284201 dimension pages:** Cloudflare 403. No Wayback copy of the ?p= pages. Of the 138 product pages recovered via Wayback CDX, none is for the XT600 1VJ/2KF rod.
- **proxparts.com rod-dimension tables:** HTTP 403. No Wayback snapshots.
- **con-rods.com live:** HTTP 403. The Wayback 2023 copy was used instead.
- **Failed vendor sites:**
  - skroutz.mt TKRJ XT600 rod: 403.
  - motomentum.com 03.2600 .json/.oembed: 404.
  - athena.eu: 405.
  - wossnerpistons.com: 429.
  - jepistons.com and wiseco.com: 403.
  - vertexpistons.com site search: no product hits.
  - mitaka-rods.com, tecnium-pistons.com, kibblewhiteprecision.com: DNS failure.
- **Hot Rods (Wiseco) rods:** none listed for the XT600 (Wiseco 2003 shows "Con. Rod: -"; Parts Europe 2026 Hot Rods table has no XT600 row).
- **Parts Europe per-page PDFs** (blaetterkatalog/pdf/bk_NNNN.pdf): 404. The page JPGs work but list only fitment.
- **Service manuals in the repo:**
  - XT600E SM, XT600Z 1988 SM, 2KF ITA SM, Yamaha News 1987: no rod centre distance.
  - The XT600E SM only says "Forward inclined single cylinder".
  - The XT600Z 1988 and 2KF ITA PDFs are image-only.
- **Cylinder tilt angle:** not found in any source reached. Still open.
- **Suggested searches not yet run** (search budget): "Pleuel 1VJ-11651 Länge", "bielle XT600 2KF entraxe", "1VJ-11651 rod length".

### Chassis

- **Exhaust header and link pipe ODs:** NOT RESEARCHED. The search budget ran out before this part began. A follow-up run is needed.
- **Triple-clamp offset for the XT600 2KF:** no aftermarket clamps with a stated offset exist for the 2KF. No stock offset was found.
- **HUBB threads** (xt600 fork seals 39579, xt600 rear spokes 44923, 84-89 front wheel 56786, brake disc sizes 70680): Cloudflare. No Wayback copy of 39579 or 44923; the 56786 copy has no spoke or fork numbers.
- **Rate-limited sites:** rswracing.com, central-wheel.co.uk product pages, easyr.com.au, lutzkasgarage, smxoffroad and ghostbikes all returned `local_rate_limited`, even after about 90 s.
- **Cloudflare-blocked sites:** motorcyclespareparts.eu (1987 XT600 front fork), mpartz.com, schrems.org, motoblouz.com.
- **en.50factory.com product pages** (Braking YA02FI 267 mm etc.): the pages are empty shells. Figures known only from snippets: 6 holes, 6 mm, ID 132.
- **eBay item pages:** eBay error page for scripted fetches.
- **Part-number searches** "43F-23145-10", "34L-25104", "5Y1-25304": no listing gives sizes. Yamaha part names carry no dimensions.
- **2KF ITA SM and 3AJ 1988 SM in raw/:** scanned. pdftotext gives no text, so they cannot be searched for spoke count or fork tube size.
- **ORO2U flippingbook catalogue p.180 fork-seal table:** text extraction scrambles the columns. Not used; deleted.

### Side-view documents and manuals

- **Yamaha Communication Plaza product-history database:** the only XT600 entry is the 1983 Ténéré (34L). The /showroom/cp/collection/xt600/ page is the 1994 XT600, not the 2KF.
- **Yamaha Motor News English, issues 228-246 (1986-88):** only issue 231 has 2KF material (saved).
- **bikez.com 2KF pages (1987-89):** only 400x300 user photos. Unusable.
- **motorcyclespecs "Gallery C/Yamaha XT600 87.jpg":** this is a 43F (rear drum, aluminium swingarm), not a 2KF. The yamaha_xt600 87.htm and 89.htm pages are 404.
- **motorradonline.de "Kultbike Yamaha XT 600" images:** a 1984 43F, and not side views.
- **Wikimedia Commons "Yamaha XT 600 2KF.jpg" (Joschi71) and "Yamaha XT600 001.jpg" (Tux-Man):** front-3/4 views, not saved. The Commons API rate-limits; originals on upload.wikimedia.org work.
- **eBay brochure listings** (ebay.de/itm/157081663271, 325635585596, 286055498782, 375983891444, 226740074607, 156942566743, 205582541819): eBay error page.
- **archive.org advancedsearch** (xt600 / 2KF / 43F-28197 etc.): no 2KF or 43F manuals, only XT600E (1990+).
- **Wayback CDX for xt600.ru/files/*:** nothing beyond what is already in the repo. No 2KF owner's manual or parts catalogue was ever hosted there.
- **Yamaha Mexico parts catalogues via Wayback:** 1990-2002 models only. No 2KF.
- **HUBB 2KF manual threads (81556, 36302, 71718):** Cloudflare. The Wayback copies only point to 1990+ catalogues and the xt600.de 83-89 PDF. 2KF catalogue offers are by private email only.
- **xt-foren.de threads t=26482 and t=131168:** links lead to carlsalter (captcha), servis.offmoto.com (dead), ytcn.nl (Cloudflare), Rapidshare (dead) and Amazon.
- **Scribd 715243096, 597319252, 79622097:** "Client Challenge" bot check.
- **manualslib.com XT600 pages:** Cloudflare.
- **pieces-yam.com / bike-parts-yam.it owner's manuals:** XT600E (4PT) only. No 2KF-28199.
- **xt600.de literature pages:** only TT-600-84.pdf, xt-600-3tb-2.pdf and xt-600-83-89.pdf (already in the repo).
- **Web searches for a 2KF brochure / Prospekt / dépliant / 2KF-28199 / 43F-28197 / yumpu / Russian queries:** no public 2KF scan beyond the motorcyclespecs copy, and no public 2KF owner's manual, parts list PDF or full workshop manual. A final query for "2KF-SI1 / 2KF-28197" was not run (budget) and could be retried.

---

## 7. Recommended updates to dimensions.json keys (NOT applied)

1. **`chassis.front_fork.stanchion_diameter`**: keep 41. Change `source.type` from `estimated` to `oem-brochure`, with the source "Yamaha UK brochure MC-XT600-88E, inside spread callout ('41mm-diameter stanchions')". Add the Athena / All Balls 41x53x10.5 seal and the fiche seal 43F-23145-10 as cross-checks. Also update MODELING-SHEET row "Front fork 2KF-23102/23103" ("Ø41 mm EST" to OEM) and remove section 6 item 5.
2. **`chassis.wheel.spoke_count_each`**: keep 36. Change `source.type` from `estimated` to `aftermarket-spec`, with the source "Cross-Center 50-0563 (front, OEM ref 34L-25104-00) and 50-0295 (rear, OEM ref 5Y1-25304-00 > 1E6-25304-00); both 36 spokes". Update MODELING-SHEET row "Front wheel" ("36 spokes EST").
3. **New `chassis.wheel.front_spoke_length`**: "18 x 3.6x239 + 18 x 3.6x240 mm; nipple 6.5x20", `aftermarket-spec`.
4. **New `chassis.wheel.rear_spoke_length`**: "18 x 4x161 + 18 x 4x162 mm; nipple 7.0x20", `aftermarket-spec`.
5. **`chassis.wheel.rear_spokes`**: add the note "5Y1-25304-00 superseded by 1E6-25304-00".
6. **`chassis.weight.dry`**: keep 140. Change `source.type` from `estimated` to `oem-brochure` (MC-XT600-88E spec table).
7. **New `chassis.rear_shock.eye_to_eye`**: 395 mm, `aftermarket-spec`. Note: "YSS MZ456-395TRL-02 replacement length (±5 adjustable), Works Performance 1999 15.56 in for XT600 86-89; OEM 2KF-22210 length not published; TÜV list does not name the 2KF". Update the MODELING-SHEET row "Rear shock 2KF-22210" from "≈0.335 m EST" to "≈0.395 m (aftermarket-spec)". Re-check the rear linkage geometry (P13, relay arm), because the shock is about 60 mm longer than assumed.
8. **New `chassis.rear_shock.eye_bore_upper` / `chassis.rear_shock.eye_bore_lower`**: 12 / 14 mm, `aftermarket-spec` (YSS for 43F). The 12 mm upper matches `chassis.fastener.rear_shock_to_frame` M12.
9. **New `chassis.front_fork.oil_seal_size`**: "41 x 53 x 10.5 mm (43F-23145-10)", `aftermarket-spec`.
10. **New `chassis.brake.front_disc_id`** = 132 mm, **`chassis.brake.front_disc_pcd`** = 150 mm, **`chassis.brake.front_disc_bolt_hole`** = 6.4 mm, all `aftermarket-spec` (Stopp DBFSXT684, XT600 1987-1990).
11. **New `chassis.brake.rear_disc_id`** = 86 mm, **`chassis.brake.rear_disc_pcd`** = 102 mm, **`chassis.brake.rear_disc_bolts`** = 6, all `aftermarket-spec` (cross-reference to OEM 2KF-25831-50).
12. **New `engine.piston.compression_height`**: 28.0 mm, `aftermarket-spec`. Note: "Wössner 8501, all XT600 1984-2004; OEM 2KF piston 34L-11631-02 may differ". Optionally add `engine.piston_pin.od` 22 / `id` 14 / `length` 51.
13. **New `engine.conrod.center_distance_3tb_proxy`**: 135.5 mm, `aftermarket-spec`. Note: "3TB-11651 rod (XT600 1990-99); 2KF uses 1VJ-11651 (not measured); same crankpin 1VJ-11681 and wrist pin 1JK-11633; big-end 43 x 22, small-end 22 x 22". Do not name it as the 2KF rod.
14. **Add the brochure as a second source** (no value change) on these keys: `chassis.dimensions.wheelbase`, `overall_length`, `overall_width`, `overall_height`, `seat_height`, `ground_clearance`, `chassis.suspension.front_travel`, `chassis.suspension.rear_travel`, `chassis.brake.rear_disc_od`, `engine.valve.intake_head_dia`, `engine.valve.exhaust_head_dia`, `chassis.fuel_tank.capacity`, `engine.oil.total_capacity_2kf`, `engine.power_2kf`, `engine.torque_2kf`.
15. **`chassis.swingarm.material_2kf`**: add "box-section, high-tensile steel; grease nipples at pivot (brochure)".
16. **No change** to `chassis.tyre.front_overall_dia_est` (683) or `chassis.tyre.rear_overall_dia_est` (679). Resolve the existing mismatch with MODELING-SHEET section 3 item 5 (front 686 DER).
17. **MODELING-SHEET section 6 closing note**: replace "No OEM side-view drawing ... found" with a pointer to `raw/followup-motorcyclespecs-uk-brochure-88E/Yamaha XT600 88__2.jpg` (right side, about 2.09 mm/px average, apply perspective correction of about 6% front-to-rear) as the tracing reference for P6-P23.
