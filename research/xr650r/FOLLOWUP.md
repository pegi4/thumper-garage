# xr650r research follow-up (2026-12-16)

Scope: the follow-up research pass on rear shock geometry, connecting rod, front-end offsets, brake discs and spokes for the Honda XR650R (2000-2007). This file only records findings. Nothing in `dimensions.json` or `MODELING-SHEET.md` has been changed.

Provenance tags used: `aftermarket-spec`, `oem-manual`, `oem-parts-catalogue`, `owner-measured`, `oem-brochure`. Lines marked DERIVED are arithmetic from cited numbers, not published figures.

## 1. Summary

What changed:

- **Rear shock eye-to-eye now has a sourced value.** Teknik Motorsport's per-bike database gives 445 mm eye-to-eye and 104 mm travel for the stock KYB (all eight year pages, 2000-2007). Öhlins' own mounting instructions for the replacement shocks HO 086 and HO 286 give 442 mm length and 105 mm stroke. The current estimate `rear.shock.eye_to_eye_est` = 430 mm is 12-15 mm short. That is inside its stated ±30 mm, but it should be replaced. This also fills the gap `rear.shock.eye_to_eye`.
- **Connecting-rod centre-to-centre is now sourced.** The value is 140.25 mm from ProX 03.1661 and Wössner P4056, and 140.3 mm from a Carrillo dealer listing. This fills the gap `engine.conrod.cc_length_est`. The same sources give big-end bore 50.00, pin-end bore 23.00, big-end width 23.00 and overall length 190.00 (Motostorm: 189.90). A Wössner aftermarket piston gives compression height 29.00 mm.
- **The front offset split was wrong.** An owner who was designing replacement clamps measured a triple-clamp offset of 24 mm and an axle lead of about 37.75 mm. The current estimates are `chassis.triple_clamp_offset_est` = 45 (refuted, delta -21 mm) and `chassis.axle_lead_est` = 18.5 (refuted, delta +19.25 mm). The measured sum, 61.75 mm, is within 1-2 mm of the derived `chassis.total_fork_offset_us` = 63.5 (ED 62.7).
- **Brake-disc inner geometry is new.** Front disc: ID 118 (EBC 118.2), PCD 134, 4 × 6.5 mm holes. Rear disc: ID 105.2, PCD 125, 4 × 6.5 mm holes. Both are 240 mm OD, which matches the existing OEM keys.
- **Spoke lengths are new.** Front: 36 × 3.6 × 249 mm. Rear: 16 × 3.6 × 220 mm on the sprocket side and 16 × 3.6 × 223 mm on the disc side. These confirm that the "249" in the existing `front.wheel.spoke_marking` ("E10 x 249") is the spoke length.
- **Stroke check.** Wössner and Wiseco both give 82.6 mm. This agrees with the OEM `engine.stroke` = 82.6. The figure of 82.0 that appeared in the task text belongs to the XR650L and NX650, not the XR650R.
- **Spring-rate corroboration (side note).** Teknik's 2004 page lists "Spring Rate - Claimed 9.5 kg/mm" for the stock shock, and the Öhlins standard spring is 95.0 N/mm. Both support the existing `rear.shock.spring_rate` = 93.5 N/mm (from OM p.104), which currently carries a plausibility warning.

Still estimated (no new source found):

- Fork overall length (`chassis.fork_length_est`), swingarm pivot position and length (`chassis.swingarm_pivot_x`, `chassis.swingarm_pivot_y`, `chassis.swingarm_length_est`), and rear rim width (`rear.wheel.rim_width_est`).
- Crank centre and the engine envelope (`engine.crank_centre_est`, `engine.envelope_points_est`), steering head clamp heights (`chassis.steering_head_clamps_est`), and the other `*_est` layout points.
- Shock fully compressed length. It can only be derived: 445 - 104 = 341 (Teknik) or 442 - 105 = 337 (Öhlins).
- OEM rod-eye outer diameters, OEM piston compression height and OEM pin length. Only aftermarket parts were found, and the OEM rod is sold only inside crank assembly 13000-MBN-670.
- Exhaust header pipe OD. This was not researched because the search budget ran out.
- Shock-mount bushing widths, hub widths and disc lateral offsets. Nothing new was found for these.

## 2. Values found

### 2a. Confirmed or corrected (verifier re-read the source)

| item | value | unit | provenance | verdict | source URL | raw file path | replaces key / row | note |
|---|---|---|---|---|---|---|---|---|
| Rear shock eye-to-eye, stock KYB (extended) | 445 | mm | aftermarket-spec | confirmed | https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650r/2004/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-teknikmotorsport/ (tek_xr650r_2000.html to tek_xr650r_2007.html) | `rear.shock.eye_to_eye_est` (430); gap `rear.shock.eye_to_eye`; MODELING-SHEET row "shock lower eye (shock arm) ... eye-to-eye about **0.43 (EST)**" and the "rear shock" row in the parts table | The value is identical on all eight year pages (2000-2007), and the live page was re-fetched on 2026-12-16. Teknik's 145 psi gas pressure matches the OEM 981 kPa (142 psi), which suggests the data really is XR650R data. Delta against the estimate: +15 mm. Single aftermarket source, because Honda does not publish this length. The same page says a modified KYB 46x16 seal head can extend the shock by 6 mm, so some used shocks may not be stock length. |
| Rear shock stroke, stock KYB ("Shock Travel") | 104 | mm | aftermarket-spec | confirmed | https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650r/2004/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-teknikmotorsport/ | new key (e.g. `rear.shock.stroke`) | Agrees with Öhlins' 105. "Travel" in Teknik's database may not mean metal-to-metal stroke. DERIVED: 307 / 104 gives an average linkage ratio of about 2.95. DERIVED: compressed length about 341 mm. |
| Öhlins HO 086 replacement shock, length / stroke | 442 / 105 | mm | aftermarket-spec | confirmed | https://www.mecadata.com/pdf/ohlins_w/MI_HO086.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-ohlins-mi/MI_HO086.pdf (also /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-manualsnet-ho086/manualsnet_ho086.html) | supports `rear.shock.eye_to_eye_est` replacement | Öhlins' own sheet (issued 2000-03-14; 46PRC; preload 9 mm). It says to fit the shock "in the same way as the original unit" with the two original bolts, so it is a near-stock-length direct replacement. This is not the OEM length: it is 3 mm shorter than Teknik's 445 for the KYB. |
| Öhlins HO 286 replacement shock, length / stroke | 442 / 105 | mm | aftermarket-spec | confirmed | https://www.mecadata.com/pdf/ohlins_w/MI_HO286.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-ohlins-mi/MI_HO286.pdf | supports the replacement above | A second, independent Öhlins document (issued 2002-08-20; Teknik fitment 2000-2006). DERIVED: metal-to-metal compressed length 337 mm. |
| Öhlins HO086 / HO286 retailer spec (eye-to-eye, metal-to-metal stroke) | 442.0 / 105.0 | mm | aftermarket-spec | confirmed | https://www.teknikmotorsport.com/ohlins-ho286-stx-46-adventure-shock-rear-for-honda-xr-650-r-2000-2001-2002-2003-2004-2005-2006 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-teknik-ohlins/ (tek_ohlins_ho086.html, tek_ohlins_ho286.html) | none directly | Both are discontinued and listed for reference only (type code S46PR1C1, standard spring 95.0 N/mm). The page confirms that Öhlins' "stroke" means metal-to-metal. |
| Conrod centre-to-centre (ProX 03.1661) | 140.25 | mm | aftermarket-spec | confirmed | http://web.archive.org/web/20240416012533/https://www.pro-x.com/product/engine/bottom-end/connecting-rod-kit/prox-complete-connecting-rod-kit-31/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-prox-wayback-rodkit-031661/web.archive.org_20240416012533_pro-x.com_prox-complete-connecting-rod-kit-31.html | gap `engine.conrod.cc_length_est` | Table: big-end bore 50.00, big-end width 23.00, overall length 190.00, pin-end bore 23.00, pin-end width 23.00, shaft length 103.75. Internal check: 140.25 - 25 - 11.5 = 103.75. A 23 mm pin end fits the OEM pin OD of 22.994-23.000 and the small-end ID of 23.020-23.041. Only the Wayback copy is usable because the live site has a bot wall. Fitment XR650R '00-07. |
| Conrod centre-to-centre (Wössner P4056) | 140.25 (BE bore 50.00, SE bore 23.00, BE width 23.00) | mm | aftermarket-spec | confirmed | https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | gap `engine.conrod.cc_length_est` | Printed page 314. A second manufacturer, independent of ProX. Fitment XR 650 R 2000-2007. |
| Conrod length (Carrillo H-beam) | 140.3 (pin 23, BE bore 50.008) | mm | aftermarket-spec | confirmed | https://jsdmachineworks.com/00-07-honda-xr650r-carrillo-connecting-rod/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-jsdmachineworks-carrillo/jsdmachineworks.com_00-07-honda-xr650r-carrillo-connecting-rod.html | gap `engine.conrod.cc_length_est` (corroboration) | This is 140.25 rounded to 0.1 mm. H-beam shape is not OEM, so use only the c-c, pin and bore. The breadcrumb says "00-06" but the fitment line says 00-07. |
| Conrod lettered table (Motostorm, re-publishing ProX 03.1661) | A 23 / B 50 / C 140.25 / D 23 / E 23 / F 189.90 / G 103.75 / H 38 / I 65 | mm | aftermarket-spec | confirmed | https://www.motostorm.it/en/offroad/engine/prox-connetting-rods-honda-xr-650-r-0007-.html | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-motostorm-prox-031661/motostorm.it_prox-connetting-rods-honda-xr-650-r-0007-.html | gap `engine.conrod.cc_length_est` (same data as ProX, not independent) | The letter meanings come from the page's diagram: A small-end bore, B big-end bore, C c-c, D small-end width, E big-end width, F overall length, G shaft length between the bore edges, H crank-pin diameter, I crank-pin length. F is 189.90 here against 190.00 on ProX. |
| Piston compression height (Wössner 8575 10:1 / 8718 11:1) | 29.00 | mm | aftermarket-spec | confirmed | https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | new key (e.g. `engine.piston.compression_height`) | Printed pages 86-87. The rows were matched by order; the verifier checked the alignment. This is the aftermarket piston's height; the OEM 13101-MBN-670 may differ. DERIVED: pin centre at TDC is 140.25 + 41.3 = 181.55 mm above the crank axis, and the crown is about 210.5 mm above it. |
| Stroke consistency check | 82.6 | mm | aftermarket-spec | confirmed | https://www.mpsracing.com/instructions/Wiseco/2003_CB.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog/2003_CB.pdf | `engine.stroke` (82.6, OEM). No change needed. | Wiseco "XR650R 2000-03 100 x 82.6" and Wössner 82.60 for 2000-2007 both match the OEM value. Wiseco lists no Hot Rods rod for the XR650R ("Con. Rod: -"). |
| Triple-clamp offset (fork tube axis to steering axis) | 24 | mm | owner-measured | confirmed | https://thumpertalk.com/forums/topic/402662-need-help-with-dimensions-for-usd-conversion/ (Wayback 20210226162042) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-thumpertalk-402662-wayback/page.html | `chassis.triple_clamp_offset_est` (45); MODELING-SHEET section 2 item 4 "Clamp offset split (EST)"; row "fork tube axis, point at axle height ... 45 mm ahead of it"; "triple clamps" row "Offset about 45 mm **EST**" | Posted by jesusgatos on 9 Aug 2007 while designing clamps, with the stock XR650R and CRF450 front ends on hand. A separate forum says the 02 CRF offset is 24 mm, and Emig sells XR650R clamps "with a 24mm offset". Delta against the estimate: -21 mm, so the estimate is refuted. Single owner measurement; medium confidence. |
| Front axle lead (fork tube centreline to axle centreline, stock leg) | 37.75 (about; take as ±1) | mm | owner-measured | confirmed | https://thumpertalk.com/forums/topic/402662-need-help-with-dimensions-for-usd-conversion/ (Wayback 20210226162042) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-thumpertalk-402662-wayback/page.html | `chassis.axle_lead_est` (18.5) | Same post. The CR/CRF leg is 33.25 for comparison. Delta against the estimate: +19.25 mm, so the estimate is refuted. The verifier's note calls the stock leg a "46 mm Showa", but the repo's PRESS source says "46 mm KYB". The measurement does not depend on the brand; the brand conflict is open. |
| Front disc OD / inner clearance / PCD (Stopp DBFSXR284) | 240 / 118 / 134 | mm | aftermarket-spec | confirmed | https://www.s3performance.com.au/front-brake-disc-honda-xr250-xr250r-1996-2004/DBFSXR284.S19 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-s3performance-dbfsxr284/page.html | new keys `front.brake.disc_id`, `front.brake.disc_pcd`; `front.brake.disc_od` 240 unchanged | Fitment lists "XR650 R Front 00-07". The "Bolt Diameter 6mm" is the bolt size; EBC and TRW give a 6.5 mm hole. Stopp's 4 mm thickness is not OEM; keep the SM 2.8-3.2 (ED/DK) or 3.3-3.7 (U). |
| Front disc ID / PCD / holes (EBC MD6001D, TRW MST300) | ID 118.2 (EBC) / 118 (TRW); PCD 134; 4 × 6.5 | mm | aftermarket-spec | confirmed | https://www.brixiamoto.com/en/ebc-motorcycle-brake-disc-md6001d-290264.html ; https://www.brixiamoto.com/en/trw-motorcycle-brake-disc-mst300-297167.html | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-ebc-md6001d/page.html ; /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-trw-mst300/page.html | `front.brake.disc_id`, `front.brake.disc_pcd` (new) | Both list XR R 650 2000-2007. Brixiamoto gives no position; front is inferred from the shared XR250R/400R fitment and the S3 "Front" label. "Bolt hole spacing" is a PCD on Brixiamoto sheets. Thicknesses are TRW 3 and EBC 3.5, which match the OEM ED and U standards. |
| Rear disc OD / ID / PCD / holes / thickness (EBC MD6181D, MD6181CX) | 240 / 105.2 / 125 / 4 × 6.5 / 4 | mm | aftermarket-spec | confirmed | https://www.brixiamoto.com/en/ebc-motorcycle-brake-disc-md6181d-290383.html | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-ebc-md6181d/page.html (also /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-ebc-md6181cx/page.html) | new keys `rear.brake.disc_id`, `rear.brake.disc_pcd`; `rear.brake.disc_od` 240 unchanged | The disc fits only the XR650R (and XR R SM 650). Rear is inferred because no position is given; the front 240 disc is the 134-PCD family, so this one is most likely the rear. 4 mm matches the OEM ED/DK 3.8-4.2. The 4 holes match the OEM "6 x 17, 4 pcs". |

### 2b. Found by the verifier (single source, not independently re-checked)

| item | value | unit | provenance | verdict | source URL | raw file path | replaces key / row | note |
|---|---|---|---|---|---|---|---|---|
| Crank-pin diameter × length (Motostorm/ProX letters H and I) | 38.00 × 65.00 | mm | aftermarket-spec | found-by-verifier (single source) | https://www.motostorm.it/en/offroad/engine/prox-connetting-rods-honda-xr-650-r-0007-.html | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-verify-motostorm-prox-diagram/bielle_prox_misure.jpg ; /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-motostorm-prox-031661/ | new key (e.g. `engine.crank.pin_od_x_length`) | The letter meanings come from the page's diagram. Agrees with an earlier repo note ("big-end pin 38 × 65"). DERIVED: needle-roller diameter about (50 - 38) / 2 = 6 mm. OEM pin 13111-MBN-670 (now 13111-HN8-A60) dimensions are not published. |
| Piston pin (Wössner WP024-SP) OD × ID × length | 23 × 17 × 55.5 | mm | aftermarket-spec | found-by-verifier (single source) | https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | `engine.piston.pin_od` (22.994-23.000 OEM, unchanged); new ID and length keys optional | Catalogue page 327. The OD matches OEM. The ID and length belong to the aftermarket pin, and the OEM pin may differ. |
| Rod-eye outer radii sum (from overall length minus c-c) | 49.75 | mm | aftermarket-spec | found-by-verifier (single source) | http://web.archive.org/web/20240416012533/https://www.pro-x.com/product/engine/bottom-end/connecting-rod-kit/prox-complete-connecting-rod-kit-31/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-prox-wayback-rodkit-031661/web.archive.org_20240416012533_pro-x.com_prox-complete-connecting-rod-kit-31.html | modelling aid only | DERIVED: 190.00 - 140.25. For example, big-end OD 62-64 with small-end OD 35-37. With Motostorm's 189.90 the sum is 49.65. |
| Average rear linkage ratio (wheel travel / damper stroke) | about 2.95 (307 / 104) | ratio | aftermarket-spec | found-by-verifier (single source) | https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650r/2004/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-teknikmotorsport/ | new derived key (e.g. `chassis.rear_linkage_ratio_avg`) | DERIVED from the OEM `chassis.rear_travel` = 307 and Teknik's 104. Useful as a sanity check when placing Pro-Link pivots. Using Öhlins' 105 gives about 2.92. |
| Front spoke set, 21 in (hub 44635-MBN-670) | 36 × 3.6 × 249; nipple 7.0 × 20 (9G/275) | count / mm | aftermarket-spec | found-by-verifier (single source) | https://www.cross-center.com/backend/jsonrpc/v1/?webshop=39518&language=en (Article.list search "XR 650 R", article 50-0217) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-crosscenter-jsonrpc-xr650r-spokes/articlelist-search-XR650R.json | `front.wheel.spoke_marking` note ("likely gauge code x length 249 mm - unverified"); `front.wheel.spokes` 36 unchanged | Confirms that 249 is the length in mm. The OEM reference chain ends at 06440-KCY-670, which matches the repo partNo. Fitment: XR250R/400R/600R/650R. |
| Rear spoke set, 18 in (06420-MBN-670 / 06421-MBN-670) | 16 × 3.6 × 220 (sprocket side) + 16 × 3.6 × 223 (disc side); nipple 7.0 × 20 | count / mm | aftermarket-spec | found-by-verifier (single source) | https://www.cross-center.com/backend/jsonrpc/v1/?webshop=39518&language=en (article 50-0216) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-crosscenter-jsonrpc-xr650r-spokes/articlelist-search-XR650R.json | `rear.wheel.spokes` (32, unchanged); new spoke-length keys | Lengths are for the original WM rim. The OEM part numbers match the repo partNo. The JSON contains both "3.6x220 mm. Sprocket side." and "3.6x223 mm. Disc side." |
| Total front offset check (clamp offset + axle lead) | 61.75 | mm | owner-measured | found-by-verifier (single source) | https://thumpertalk.com/forums/topic/402662-need-help-with-dimensions-for-usd-conversion/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-thumpertalk-402662-wayback/page.html | cross-check of `chassis.total_fork_offset_us` (63.5; ED 62.7) | DERIVED sum. The 1.75 mm residual against the US figure is within tyre-radius and "about" tolerances. The same thread has hearsay of 80° lock-to-lock (40° each side), which is unverified. |
| ProX rod part-number mapping (Parts Europe 2026, p.1223) | XR650R 00-07 = 0923-0176 | part number | aftermarket-spec | found-by-verifier (single source) | https://www.partseurope.eu/en/product/connecting-rod/09230241 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1223.jpg | none (cross-reference only) | 0923-0176 is discontinued on partseurope.eu and has no dimensions (saved as partseurope_09230176_discontinued.html). Do not confuse it with 0923-0179 (XR600R, c-c 134.00). |

## 3. Documents and images obtained

| document | raw path | pages / size | use |
|---|---|---|---|
| Öhlins Mounting Instructions HO 086, Honda XR 650R (issued 000314) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-ohlins-mi/MI_HO086.pdf | 2 pages | Length 442, stroke 105, preload 9. Has a text layer. |
| Öhlins Mounting Instructions HO 286, Honda XR 650R (issued 02 08 20) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-ohlins-mi/MI_HO286.pdf | - | Length 442, stroke 105. |
| manualsnet copy of the HO086 text | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-manualsnet-ho086/manualsnet_ho086.html | HTML | Duplicate of the HO086 text. |
| Teknik Motorsport XR650R spec pages 2000-2007 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-teknikmotorsport/ | 8 HTML files | 445 eye-to-eye, 104 travel, 16 mm shaft, 145 psi, claimed spring 9.5 kg/mm (2004 page). |
| Teknik Öhlins HO086 / HO286 product pages | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-teknik-ohlins/ | 2 HTML files | 442.0 eye-to-eye, 105.0 metal-to-metal stroke. |
| ProX 03.1661 rod kit (Wayback 2024-04-16) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-prox-wayback-rodkit-031661/web.archive.org_20240416012533_pro-x.com_prox-complete-connecting-rod-kit-31.html | HTML | Rod spec table. |
| Motostorm ProX 03.1661 lettered table | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-motostorm-prox-031661/motostorm.it_prox-connetting-rods-honda-xr-650-r-0007-.html | HTML | Letters A-I. |
| **Image:** Motostorm/ProX rod dimension key diagram | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-verify-motostorm-prox-diagram/bielle_prox_misure.jpg | 600 × 600 JPEG | Generic schematic used only to decode letters A-I. It is not to scale and not XR650R-specific, so do not trace geometry from it. |
| JSD Machine Works Carrillo rod listing | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-jsdmachineworks-carrillo/jsdmachineworks.com_00-07-honda-xr650r-carrillo-connecting-rod.html | HTML | 140.3 / 23 / 50.008. |
| Wössner Powersports Catalogue 2022 v1.3 (14-10-2024) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | large PDF; relevant printed pages 86-87, 314, 326-327 | Rod P4056, pistons 8575/8718, pin WP024-SP. It also covers the other four bikes but is saved only here. |
| Wiseco 2003 catalogue (MPS Racing mirror) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog/2003_CB.pdf | PDF | Stroke check; no rod listed. |
| **Images:** Parts Europe Off-Road 2026 catalogue pages 1222-1223 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1222.jpg, bk_1223.jpg (plus partseurope_09230176_discontinued.html, partseurope_09230575_prox-03.2600.html) | 1200 × 1697 JPEG each | Catalogue table scans with part numbers and fitment only. No drawings, no scale; no use for geometry. |
| ThumperTalk 402662 "Need help with dimensions for USD conversion" (Wayback 2021-02-26) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-thumpertalk-402662-wayback/page.html | page 1 of 4 (pages 2-4 not archived) | Clamp offset 24, axle lead 37.75. |
| RSW Racing XR650R top triple clamp (Wayback) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-rswracing-xr650r-clamp-wayback/page.html | HTML | No offset stated; no value taken. |
| Brixiamoto EBC MD6001D | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-ebc-md6001d/page.html | HTML | Front disc. |
| Brixiamoto TRW MST300 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-trw-mst300/page.html | HTML | Front disc. |
| Brixiamoto EBC MD6181D | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-ebc-md6181d/page.html | HTML | Rear disc (XR650R only). |
| Brixiamoto EBC MD6181CX | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-brixiamoto-ebc-md6181cx/page.html | HTML | Same dimensions as MD6181D. |
| S3 Performance Stopp DBFSXR284 | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-s3performance-dbfsxr284/page.html | HTML | Front disc labelled "XR650 R Front 00-07". |
| Cross-Center JSON-RPC article search "XR 650 R" | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-crosscenter-jsonrpc-xr650r-spokes/articlelist-search-XR650R.json | JSON | Spoke sets 50-0216 (rear) and 50-0217 (front). |
| cmsnl XR650R 2004 ED fiche E-13 crankshaft/piston (re-read, not new) | /home/pegi4/Documents/motors3d/research/xr650r/raw/cmsnl-xr650r-2004-ed/E__1300.html | HTML | OEM identity: crank comp 13000-MBN-670, crank pin 13111-MBN-670 (now 13111-HN8-A60). |

## 4. Rejected / unverifiable

| item | value | reason |
|---|---|---|
| `chassis.triple_clamp_offset_est` (current estimate) | 45 mm | Refuted by the owner measurement of 24 mm and by Emig's 24 mm XR650R clamps. With a 63.5 mm total, 45 mm would leave an axle lead of only 18.5 mm, which contradicts the measured 37.75. |
| `chassis.axle_lead_est` (current estimate) | 18.5 mm | Refuted by the owner measurement of about 37.75 mm (delta +19.25). |
| Stroke 82.0 mm for the XR650R (from the task text) | 82.0 | Wrong for this bike. 82.0 is the XR650L/NX650 stroke. The XR650R is 82.6 (OEM SM, Wössner, Wiseco). |
| Firestorm (search snippet): ProX 03.1660-4 fits the XR650R | - | Contradicts ProX's own fitment (03.1661 is the XR650R kit). Ignored. |
| ProX/Parts Europe 0923-0179 and Wössner P4028 (XR600R / NX500 rod, c-c 134.00) | 134.00 mm | A different bike (XR600R). Do not use it for the XR650R. |
| Stopp DBFSXR284 thickness | 4 mm (front) | This is the aftermarket disc's thickness. OEM front is 2.8-3.2 (ED/DK) or 3.3-3.7 (U); model the OEM value. |
| Stopp "Bolt Diameter 6mm" read as hole size | 6 mm | It is the bolt size. The hole is 6.5 mm (EBC, TRW). |
| Galfer DF017W "fixing centers 95 mm and 134 mm" (50factory search snippet) | 95 / 134 | Page not retrievable. 95 × √2 = 134.4 (DERIVED), so 95 is the adjacent-hole spacing and not a second PCD. Only 134 is used, and that comes from EBC/TRW/S3. |
| Progressive Magnum O/R "17.5 in extended" closeout (jpcycles) | 444.5 mm | Appeared in an XR650R search, but its fitment was not visible. Not used, even though it is close to 445. |
| Hyperpro Type 460 HO06-0WL OEM length | - | The EPM page was rate-limited, so no length was seen. |
| "80 degrees lock-to-lock" (ThumperTalk, second-hand from BRP) | 80° | Hearsay; no primary source. Not proposed for any key. |
| Teknik "9.2 / 9.5 kg/mm" stock spring rate | 9.2-9.5 kg/mm | Only the 2004 page was spot-checked; it says "Claimed 9.5 kg/mm". Use it as corroboration of `rear.shock.spring_rate`, not as a new value. |

## 5. Paid options (listed only; nothing bought)

| item | vendor | price | URL |
|---|---|---|---|
| Hyperpro Type 460 emulsion shock HO06-0WL, XR 650 R 2000-2007 (would give a length; page rate-limited) | EPM Performance | USD 679.40 (per search snippet) | https://epmperformance.com/products/type-460-emulsion-shock-ho06-0wl-xr-650-r-2000-2007 |
| ProX 03.1661 XR650R rod kit (a physical rod to measure eye ODs, beam section and thickness) | Motostorm | EUR 164.29 ex VAT (non-EU) | https://www.motostorm.it/en/offroad/engine/prox-connetting-rods-honda-xr-650-r-0007-.html |

## 6. Dead ends (do not retry as-is)

Shocks:

- **OEM Honda manuals in the repo** (xr650r, xr650l and nx650 text directories). They have no rear damper length or stroke, only wheel travel (XR650R 307/308 mm) and shock spring lengths.
- **WebSearch.** The shared 200-call per-turn budget ran out. These were not searched: the Race Tech XR650L page, xr650r.co.uk, and ThumperTalk topic 1407955 ("XR650R hybrid/longer travel shocks").
- **Race Tech G3-S, Works Performance, Nitron, K-Tech, Elka, Tractive, Ikon/Koni, Progressive, Matris, Andreani.** None publishes an XR650R length; Race Tech and Nitron build to order.
- **Wilbers.** The configurator shows no Einbaulänge, and the ABE PDFs return 404.
- **Öhlins recommendation list 2015, the bikehps Öhlins application list and the OPP Racing 2009 Öhlins catalogue.** None has an XR 650 R row.
- **EPM Performance Hyperpro pages.** They return `local_rate_limited` (HTML and .json).
- **soupysperformance.com product page and its .json endpoint.** HTTP 429 twice.
- **Teknik guessed slugs and https://www.mecadata.com/pdf/ohlins_w/.** The guessed Teknik slug `...ohlins-ho602-stx-46-adventure-...` is 404. The mecadata directory has no listing and returns the shop home page.

Conrods:

- **pro-x.com live pages.** HTTP 403 Cloudflare. The `?p=284189` / `?p=284201` "Connecting Rod Dimensions" pages are not in Wayback. Product pages were recovered through a Wayback CDX list instead.
- **proxparts.com dimension tables.** HTTP 403, and Wayback has no snapshot.
- **con-rods.com live.** HTTP 403. The Wayback 2023-10-04 copy works.
- **happy-trail.com 03.1660 and firestormmotorcycles.com.au.** 403 and 404.
- **athena.eu.** HTTP 405.
- **wossnerpistons.com products.json.** HTTP 429. The woessner-kolben.de PDF was used instead.
- **jepistons.com and wiseco.com.** HTTP 403.
- **vertexpistons.com site search.** No product hits.
- **mitaka-rods.com, tecnium-pistons.com, kibblewhiteprecision.com (guessed domains).** DNS or connection failure.
- **cp-carrillo.com.** No per-application table in plain HTML.
- **Parts Europe per-page PDFs (`blaetterkatalog/pdf/bk_NNNN.pdf`).** 404. The page JPGs work.
- **Hot Rods (Wiseco).** No XR650R rod (Wiseco 2003 "Con. Rod: -"; Parts Europe p.1222 has no row). Hot Rods CR127 is the XR600R only.

Chassis:

- **ADVrider.** HTTP 202 bot-check, not bypassed.
- **ThumperTalk live pages.** Proof-of-work challenge. Wayback has only 402662 (used) and 798381 (no relevant numbers).
- **centralwheel.co.uk / central-wheel.co.uk product URLs and rswracing.com live.** No response or `local_rate_limited`, even after waiting about 90 s. RSW's Wayback page gives no offset.
- **en.50factory.com product pages (Galfer DF017W etc.).** No product data in the served page; figures are known only from snippets.
- **Exhaust header pipe OD.** Not researched; the search budget ran out before this topic started.

## 7. Recommended updates to dimensions.json keys (NOT applied)

1. **`rear.shock.eye_to_eye`** (currently in `gaps`): add an entry with value 445 mm, source type `aftermarket-spec`, the Teknik URL and raw path. In the note, give the Öhlins HO086/HO286 figure of 442 mm as corroboration and record the +15 mm delta from the old estimate. Then remove it from `gaps`.
2. **`rear.shock.eye_to_eye_est`** (430): retire it, or set it to 445 with a note pointing to item 1. Update the MODELING-SHEET row "shock lower eye ... eye-to-eye about **0.43 (EST)**" to 0.445 (aftermarket-spec), and update the "rear shock" parts-table row the same way.
3. **`rear.shock.stroke`** (new): 104 mm, `aftermarket-spec` (Teknik). Note Öhlins' 105 metal-to-metal.
4. **`rear.shock.compressed_length_est`** (new, derived): 341 mm (445 - 104). Note that the Öhlins figure gives 337.
5. **`chassis.rear_linkage_ratio_avg`** (new, derived): about 2.95 (`chassis.rear_travel` 307 / 104).
6. **`rear.shock.spring_rate`** (93.5 N/mm): keep the value. Add to `verifiedNote` that Teknik claims 9.5 kg/mm for the stock spring and the Öhlins standard spring is 95.0 N/mm, so the plausibility warning can be softened.
7. **`engine.conrod.cc_length_est`** (currently in `gaps`): add it as `engine.conrod.cc_length` = 140.25 mm, `aftermarket-spec`. Sources: ProX 03.1661 (Wayback) and Wössner P4056 (independent), with Carrillo 140.3 as corroboration. State in the note that these are aftermarket rods and that the OEM rod comes only inside crank comp 13000-MBN-670. Remove it from `gaps`.
8. **`engine.conrod.big_end_bore`** (new): 50.00 mm. **`engine.conrod.big_end_width`** (new): 23.00 mm. **`engine.conrod.overall_length`** (new): 190.00 mm (Motostorm 189.90). All three are `aftermarket-spec`, ProX/Wössner.
9. **`engine.crank.pin_od_x_length`** (new): 38 × 65 mm, `aftermarket-spec`, medium confidence. The letter meanings come from the Motostorm diagram.
10. **`engine.piston.compression_height`** (new): 29.00 mm, `aftermarket-spec` (Wössner 8575/8718). Note that the OEM piston may differ.
11. **`chassis.triple_clamp_offset_est`** (45): replace it with `chassis.triple_clamp_offset` = 24 mm, `owner-measured`, ThumperTalk 402662 Wayback, medium confidence.
12. **`chassis.axle_lead_est`** (18.5): replace it with `chassis.axle_lead` = 37.75 mm, `owner-measured`, same source. Keep `chassis.total_fork_offset_us` (63.5) and note that the measured sum is 61.75. In MODELING-SHEET, update section 2 item 4, the row "fork tube axis, point at axle height ... 45 mm ahead of it" (the axis moves to 24 mm ahead of the steering axis, so the stated x shifts by about 21 mm along the perpendicular), and the "triple clamps" row "Offset about 45 mm **EST**".
13. **`front.brake.disc_id`** (new): 118 mm (EBC 118.2). **`front.brake.disc_pcd`** (new): 134 mm, 4 holes of 6.5 mm. Both `aftermarket-spec` (S3/Stopp, EBC MD6001D, TRW MST300).
14. **`rear.brake.disc_id`** (new): 105.2 mm. **`rear.brake.disc_pcd`** (new): 125 mm, 4 holes of 6.5 mm. Both `aftermarket-spec` (EBC MD6181D/CX). Flag that "rear" is inferred because the listing gives no position.
15. **`front.wheel.spoke_marking`**: change the note from "likely gauge code x length 249 mm - unverified" to say that the length of 249 mm and gauge of 3.6 mm are confirmed by Cross-Center 50-0217. Optionally add **`front.wheel.spoke_size`** = 3.6 × 249 mm.
16. **`rear.wheel.spoke_size`** (new): sprocket side 16 × 3.6 × 220 mm and disc side 16 × 3.6 × 223 mm, `aftermarket-spec` (Cross-Center 50-0216, original WM rim).
17. **`engine.stroke`** (82.6): no change. Optionally add Wössner/Wiseco 82.6 to `verifiedAgainst`.
18. **Open conflict, not a key change.** The repo says the fork is "46 mm KYB" (PRESS), but the verifier's note on the axle-lead finding says "46 mm Showa". Check the press release before modelling fork-leg details.
