# xr650l research follow-up (2026-12-16)

Scope: Honda XR650L. This file records the results of the 2026-12-16 follow-up pass on these topics: rear shock and Pro-Link, connecting rod and piston, triple-clamp offset, and the 2022+ colour and fiche. Findings marked "multiple" are included only where they apply to the XR650L. Nothing in `dimensions.json`, `MODELING-SHEET.md`, `colours.json` or `parts.json` has been changed. Section 7 lists the proposed updates.

Provenance tags: `aftermarket-spec`, `oem-manual`, `oem-parts-catalogue`, `owner-measured`, `oem-brochure`. "DER" means a value I calculated myself; no source publishes it.

---

## 1. Summary

### What changed

- **Rear shock eye-to-eye length found (single source).** Teknik Motorsport lists the stock Showa as 375 mm eye-to-eye with 83 mm stroke, the same on every saved year page from 1993 to 2005. This fills the MODELING-SHEET gap "eye-to-eye length NOT FOUND" (section 4, Rear shock row, and section 6, known unknown #1). Confidence is medium: there is only one source, and its gas pressure (285 psi) does not match the OEM 1471 kPa (213 psi).
- **Conrod centre-to-centre of 132 mm is now confirmed** from two readable pages: ProX 03.1660 on Wayback, and Parts Europe 09230241, which is the same ProX kit. `engine.conrod.c2c`, `engine.conrod.small_end_bore` (24.00) and `engine.conrod.end_width` (23.00) can change from `verified: false` to verified as aftermarket-spec. The crankpin Ø36 (`engine.crank.crankpin`) is still **not** confirmed, because these pages give the big-end *bore* (45.00), not the pin.
- **Piston compression height found:** 29.00 mm (Wössner 8564D200, XR650L 1993-2021). It is not in `dimensions.json` yet. With the rod, it gives a crown height at TDC of about 202 mm above the crank centre (DER).
- **Stroke 82.0 mm confirmed again** by Wiseco 2003 and Wössner 2022. No change is needed.
- **2022+ colour resolved.** The 2022 Honda parts-catalogue submodel label (via RevZilla) is "ROSS WHITE" (XR650L2A and XR650L2AC). Honda press sheets give "White" for 2022, 2023, 2024 and 2025, and 2021 is still "Red", so the change was in MY2022. The colour code is NH196, the white shrouds use suffix ZC (19030/19040-MY6-700ZC), and the rims are black for 2022-2025. The tank stripes were red and black in 2022-23 and red and blue in 2024.
- **R134 per-year catalogue confirmation** for 2008, 2011, 2012, 2017 and 2019 (bike-parts-honda model pages).
- **Triple-clamp offset:** one forum post says the stock offset is "22 mm from what I have read". That is hearsay and low confidence. The current `geometry.triple_clamp_offset_est` is 24.0, so the delta is -2 mm, well inside the ±10 mm estimate band.

### What is still estimated or unknown

- Shock mount positions (top frame mount and the Pro-Link lower mount). The eye-to-eye length is now known, but the mount coordinates are still guesses from the illustration.
- The Pro-Link link and arm geometry. Only a rounded owner figure exists for the dog-bone (3 1/4 in), and the page does not say whether it is a centre-to-centre measurement. The shock-arm (rocker) dimensions were not found.
- `geometry.triple_clamp_offset_est` and `geometry.fork_axle_lead_est` are still estimates. The 20.5 mm + ~38 mm owner measurement could not be fetched.
- Crankpin diameter (Ø36 is still unconfirmed AM data).
- Exhaust header pipe OD was not researched; the search budget ran out first.
- The 2024 tank-set part number (17520-MGW-AB0ZA), the white front-fender suffix (770ZC) and the white headlight-shroud number (A80ZA or A80ZB) are unverified. The 2022-25 decal (mark) part numbers were not obtained.
- The 2007 base colour is still not sourced (no new data).

---

## 2. Values found

Confirmed and corrected values come first, then single-source values found by the verifier. Refuted and unverifiable values are in section 4.

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file | Replaces / fills | Note |
|---|---|---|---|---|---|---|---|---|
| Rear shock eye-to-eye length (stock Showa) | 375 | mm | aftermarket-spec | confirmed (single source, medium) | https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650l-electric-start/1995/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-teknikmotorsport/ (tek_xr650l_1993/1994/1995/1998/2000/2005.html) | MODELING-SHEET section 4 "Rear shock" row ("eye-to-eye length NOT FOUND") and section 6 item 1. No `dimensions.json` key exists; new key proposed. | All six year pages, "XR650L (ELECTRIC START)" 1993-2005, are identical. The 2010/2015/2020/2023 pages are "Page Not Found", so there is no coverage after 2005. ADVrider snippets (not saved; behind a bot-check) say 93-94 = 14.5 in (368 mm) and 95-on = 14.88 in (378 mm), and one owner measured a '93 shock at about 14.8 in (376 mm). These are unverified, but they support about 375 mm, with a possibly shorter 1993-94 shock. Caveat: Teknik lists N2 at 285 psi (about 1965 kPa), but the OEM value (`shock.gas_pressure`) is 1471 kPa (about 213 psi), so Teknik's entry is not fully OEM-consistent. |
| Rear shock stroke (stock Showa) | 83 | mm | aftermarket-spec | confirmed (single source, medium) | https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650l-electric-start/1993/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-teknikmotorsport/tek_xr650l_1993.html | No existing key; new key proposed. MODELING-SHEET Rear shock row. | Same page also gives a 14 mm shaft OD, a 46 mm body ID, and "Wheel Travel 280 mm", which matches `shock.travel` = 280 (OEM SM93). No Öhlins/YSS sheet was found for a cross-check. |
| Average rear linkage ratio (DER) | about 3.37 (280 / 83) | ratio | aftermarket-spec (stroke) + oem-manual (wheel travel) | derived; no source publishes it | https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650l-electric-start/1993/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-teknikmotorsport/tek_xr650l_1993.html | None (sanity check for Pro-Link pivot placement) | My calculation: OEM wheel travel / aftermarket stroke. Use it to check that the modelled linkage compresses the shock about 83 mm over 280 mm of wheel travel. For comparison, the same method gives XR650R 307/104 ≈ 2.95. |
| Stock Pro-Link connecting rod (dog-bone) length | 3 1/4 (≈82.6, DER conversion) | in | owner-measured | confirmed quote; low confidence | https://thestebbins.com/michael/which-is-the-best-lowering-link-for-xr650l/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-thestebbins/stebbins.html | No existing key; MODELING-SHEET "Pro-Link" row (no lengths given now). New key proposed. | Quote: "Soupy's extends to a full four inches whereas the others are set at about 3 3/4″ (Stock link is 3 1/4″)." The page does not say whether this is centre-to-centre or overall length; centre-to-centre is likely, because it is compared with adjustable-link settings, but this is unstated. The figure is rounded and no year is given. The Soupy's product page cross-check was blocked (HTTP 429). |
| Connecting rod centre-to-centre (ProX 03.1660) | 132.00 | mm | aftermarket-spec | confirmed (high) | http://web.archive.org/web/20240916032300/https://www.pro-x.com/product/engine/bottom-end/connecting-rod-kit/prox-complete-connecting-rod-kit-30/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-prox-wayback-rodkit-031660/web.archive.org_20240916032300_pro-x.com_prox-complete-connecting-rod-kit-30.html | `engine.conrod.c2c` (132.0, verified: false) and MODELING-SHEET section 4 "Conrod" row "(AM ProX, unconfirmed)". The value does not change; only its status does. | Fitment: "Con.Rod Kit XR650L '93-20 + FMX650 + SLR650 + NX650", year list 1988-2022. Same page: big-end bore 45.00, big-end width 23.00, overall length 179.00, pin-end bore 24.00, pin-end width 23.00, shaft length 97.50. Internal check: 132 - 45/2 - 24/2 = 97.5. Big-end bore 45 is the rod eye for the needle bearing, not the crankpin. |
| Connecting rod centre-to-centre (Parts Europe 09230241 = ProX 03.1660) | 132.00 | mm | aftermarket-spec | confirmed (high) | https://www.partseurope.eu/en/product/connecting-rod/09230241 | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-partseurope-prox-031660/www.partseurope.eu_en_product_connecting-rod_09230241.html | `engine.conrod.c2c` (second source) | Same numbers as ProX: 45.00 / 23.00 / 179.00 / 132.00 / 24.00 / 23.00 / 97.50. "Thrust washers not included." The Offroad 2026 catalogue p.1223 lists 0923-0241 for "XR 650L 93-16", FMX 650 05-07, NX 650 Dominator 88-02 and SLR 650 97-00. Catalogue image: /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1223.jpg |
| Conrod small-end bore (ProX) | 24.00 | mm | aftermarket-spec | confirmed (high) | same two URLs as above | same two raw files as above | `engine.conrod.small_end_bore` (24.0, verified: false) | Consistent with the OEM small-end ID (about 24.02-24.04) and the OEM pin OD of 23.994 (`engine.piston.pin_od`). |
| Conrod eye width, both ends (ProX) | 23.00 | mm | aftermarket-spec | confirmed (high) | same two URLs as above | same two raw files as above | `engine.conrod.end_width` (23.0, verified: false) | No change in value. |
| Piston compression height (Wössner 8564D200) | 29.00 | mm | aftermarket-spec | confirmed (medium) | https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | No xr650l key; new key proposed. It affects MODELING-SHEET section 3.5 "Cylinder deck / head top ≈0.215 along the axis (EST)". | Printed pages 86-87 (rows matched by order): "XR 650 L 1993-2021 8564D200 8.3:1 ... 82.00 29.00 WP057-SP CW24 FLAT TOP DXXXX PXXXX". PXXXX means Wössner makes no rod for this engine. Fitment also covers XR650C 93-99, NX650 1996-2002, FMX650 05-07 and SLR650 97-00. Aftermarket piston, so the OEM compression height may differ slightly. DER: the pin is 132 + 41 = 173 mm above the crank at TDC (= `engine.crank.piston_deck_height_est`), and the crown is about 173 + 29 = 202 mm. The sheet's deck estimate of about 215 mm is 13 mm above that crown. That gap is larger than a normal piston-to-deck clearance, so the deck estimate is probably too high (my inference). |
| Piston pin (Wössner WP057-SP) | 24 OD × 9 ID × 56 L | mm | aftermarket-spec | confirmed as printed | same Wössner URL | same Wössner PDF (pin table p.327) | Compare `engine.piston.wiseco_pin` [24, 63.5, 4.0] | A 9 mm ID is unusual for a 24 mm pin and may be a catalogue typo; it is recorded as printed. The length (56) differs from the Wiseco pin (63.5); these are different aftermarket pins, not a conflict with OEM. |
| Stroke (consistency check) | 82.0 | mm | aftermarket-spec | confirmed (high) | https://www.mpsracing.com/instructions/Wiseco/2003_CB.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog/2003_CB.pdf | `engine.stroke` (82.0, OEM SM93): no change | Wiseco 2003: "XR650C 1993-99 / XR650L 1996-98 100 x 82 644 ... Con. Rod: -". Wössner also gives 82.00. Both agree with the OEM value. |
| Damper stroke or length in the OEM manuals | not published | n/a | oem-manual | confirmed (high) | file:///home/pegi4/Documents/motors3d/research/xr650l/text | /home/pegi4/Documents/motors3d/research/xr650l/text/ (incl. service_manual_93_ocr.txt) | None (explains why section 2 uses aftermarket data) | The SM93 gives only "Rear wheel travel 280 (11.0)" and the spring free/installed lengths. Shock length and stroke can only come from aftermarket or owner data. |
| Triple-clamp offset (stock) | 22 | mm | owner-measured (downgraded by the verifier: second-hand hearsay, not a measurement) | quote confirmed; value low confidence | https://www.twtex.com/forums/threads/rsw-xr650l-conversion-triples-complete.110554/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-twtex-rsw-conversion-triples/page.html | `geometry.triple_clamp_offset_est` (24.0, EST ±10) and MODELING-SHEET section 3.3 split table (≈0.024) and section 4 "Triple clamps" row (offset ≈24 EST) | Post #6, "bluffskier", Aug 9 2016: "Stock XRL offset. Which is 22mm from what I have read." Delta vs the current estimate: -2 mm. With `geometry.fork_total_offset` = 65.3 (DER), 22 mm implies an axle lead of about 43 mm, versus `geometry.fork_axle_lead_est` = 41. This is consistent but not independent. A conflicting unverified snippet (ThumperTalk 850724: 20.5 mm clamp + about 38 mm axle lead = 58.5 mm total) would mean the 65.3 total needs rechecking, but that page could not be fetched. |
| US model colour 2022 (catalogue submodel label) | ROSS WHITE (XR650L2A 49-State, XR650L2AC California) | colour name | oem-parts-catalogue | confirmed (high) | https://web.archive.org/web/20230606063325/https://www.revzilla.com/oem/honda/2022-honda-xr650l | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-revzilla/20230606063325_revzilla_oem_honda_2022-honda-xr650l.html | `colours.json` byYear "2022-2023" (baseColour null) | Each submodel is listed twice, as "White" and as "ROSS WHITE". Only 2022 is archived. 2023-2025 RevZilla pages return 403 and were not archived. |
| Honda colour code, 2022 side covers | NH196 Ross White (83520-MY6-920ZB R, 83620-MY6-920ZB L) | colour code | oem-parts-catalogue | corrected | https://web.archive.org/web/20230330214049/https://www.partzilla.com/catalog/honda/motorcycle/2022/xr650l2-a-xr650l2/side-cover | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-partzilla-2022/ (pz2022_xr650l2-a-xr650l2_side-cover_20230330214049.html, pz2022_xr650l2-ac-xr650l2_side-cover_20230330202054.html) | `colours.json` colourCodes NH196 (adds a 2022 citation) | Correction: these are carry-over parts. The same NH196 side covers appear on the red 2009 and 2015 bikes (raw/wayback-partzilla/2009__..side-cover.html, 2015__..side-cover.html) and, per the verifier, 2021. So the side covers alone do **not** prove the 2022 base colour. That proof comes from the RevZilla label (above) plus the ZC shrouds (below). Honda writes the code as "NH196". |
| White fuel-tank shrouds R/L, 2022+ | 19030-MY6-700ZC (R), 19040-MY6-700ZC (L), NH196 Ross White | part number | aftermarket-spec (seller listing) | confirmed (medium) | https://mxlocker.com/product/honda-right-side-shroud-fender-ross-white-nh196-2001-2024-xr-ke6uM | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-mxlocker/ (mx_honda-right-...-ke6uM.html, mx_honda-left-...-FYony.html) | `parts.json` shroud entries 19030-MY6-700 / 19040-MY6-700 (colour suffix); `colours.json` partColours (add ZC row) | "COLOR MATCHED TO THE 2022-2024 MODELS"; the seller says it physically fits 2001-2024. The suffix pattern matches the OEM numbers: the 2009 fiche has 700ZB = R134 Fighting Red, and the 1998 entry (CMSNL) has 700ZA = NH138 Shasta White. A second sighting exists only in a dealer-fiche search snippet (2024 XR650L2A fuel tank; 403). No OEM 2022-24 fuel-tank fiche was fetched. |
| Inner shroud panels R/L (black) | 19050-MY6-700ZB (R), 19060-MY6-700ZB (L), NH1 Black | part number | oem-parts-catalogue | corrected (verified for 2009 only) | https://web.archive.org/web/2023/https://www.partzilla.com/catalog/honda/motorcycle/2009/xr650l-a-xr650l/fuel-tank | /home/pegi4/Documents/motors3d/research/xr650l/raw/wayback-partzilla/2009__xr650l-a-xr650l__fuel-tank.html | `parts.json` "PANEL, R./L. SHROUD (INNER)"; `colours.json` NH1 | The original claim was for 2024, based only on a snippet of hondapowersportsparts.com (403). Verified on the 2009 OEM fiche. 2024 use is plausible (carry-over) but not proven. |
| Rear fender, white | 80100-KV6-000ZE, NH196 Ross White | part number | oem-parts-catalogue | corrected (verified for 2009 only) | https://web.archive.org/web/2023/https://www.partzilla.com/catalog/honda/motorcycle/2009/xr650l-a-xr650l/rear-fender | /home/pegi4/Documents/motors3d/research/xr650l/raw/wayback-partzilla/2009__xr650l-a-xr650l__rear-fender.html | `parts.json` 80100-KV6-000 (suffix); `colours.json` partColours | "FENDER, RR. *NH196* (ROSS WHITE) 80100-KV6-000ZE". The rear fender was already white on the red bikes, so this is not a 2022 change. Earlier suffixes per colours.json/CMSNL: 000ZA NH138 Shasta White (1998) and 000ZD (2006, colour not named). The $67.36 price and the 2022 page (kawasakipartshouse, 404) are not verified. |
| US model colour 2022, 2023, 2025 (press spec sheets) | White | colour name | oem-brochure | confirmed (high) | https://hondanews.com/en-US/powersports/releases/2025-honda-xr650l-specifications | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-hondanews-2022-2025/ (2022-, 2023-, 2025-honda-xr650l-specifications.html) | `colours.json` byYear "2022-2023" and "2024"; add 2025 | "Color / White" on each sheet. 2024 is already in raw/hondanews-spec-sheets/2024-honda-xr650l-specifications.html. No 2026 sheet exists (404). |
| US model colour 2021 (last red year) | Red | colour name | oem-brochure | found by verifier (single source, existing repo file) | https://hondanews.com (2021 Honda XR650L specifications) | /home/pegi4/Documents/motors3d/research/xr650l/raw/hondanews-spec-sheets/release-6863b02537c7e48379ea3d103c05f327-2021-honda-xr650l-specifications.html | `colours.json` byYear "2008-2021" (end year) | With the 2022 "White" sheet, this places the colour change at MY2022. The 2017 sheet in the same folder also says "Red". |
| 2024 US brochure colour | WHITE | colour name | oem-brochure | confirmed (high) | https://library.rvusa.com/brochure/2024-Honda-XR.pdf | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-rvusa-honda-2024-brochure/2024-Honda-XR.pdf | `colours.json` byYear "2024" | A third-party mirror of the Honda MY24 dual-sport brochure (InDesign title "001217_Honda_MY24_Digital_Brochures_DualSport..."; "©2024 American Honda Motor Co."). It repeats the specs: bore and stroke 100.0 × 82.0, rake 27.0°, trail 4.0 in, wheelbase 57.3 in, curb weight 346 lb. |
| 2022+ livery details | Black rims front and rear; black seat, tool bag and fork boots; white-on-white bodywork; XR heritage tank graphic | description | oem-brochure (Honda copy reproduced by third parties) | confirmed (high) | https://www.totalmotorcycle.com/motorcycles/2022/2022-honda-xr650l | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-totalmotorcycle/ (2022/2023/2025) and /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-advpulse/hondas-beloved-xr650l-gets-fresh-new-look-for-2022.html | `colours.json` gaps "Rim colour: not given in parts book ..." (for 2022+ only) | "Black rims match the black seat, tool bag, and fork gaiters; the white-on-white bodywork ..." The text is Honda marketing copy on third-party sites, not a Honda-hosted brochure, but the 2024 brochure photos (section 3) also show black rims. This applies to 2022-2025, not only 2023-2025. |
| Tank stripe change 2023 to 2024 | 2022-23 red and black stripes; 2024 red and blue stripes | description | aftermarket-spec (actually a press/magazine source) | confirmed (medium) | https://www.cycleworld.com/bikes/honda-xr650l-first-look/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-cycleworld/honda-xr650l-first-look.html | `colours.json` decalsAndEmblems (MARK, R./L. FUEL TANK: add 2022-23 and 2024+ variants) | "For 2024, the Honda XR650L receives only a minor styling update: red and blue stripes on the tank replace red and black." The 2024 brochure studio photos show red and blue stripes on the tank. The decal (mark) part numbers for 2022-25 were not obtained. |
| Base colour code 2008-2019 (catalogue) | R134 (Fighting Red); model codes XR650L8 (2008), XR650LB (2011), XR650LC (2012), XR650LH (2017), XR650LK (2019) | colour code | oem-parts-catalogue | confirmed (high) | https://web.archive.org/web/20191212063835/https://www.bike-parts-honda.com/honda-motorcycle/650-MOTO/XR/2019/XR650LK/36579 | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-bike-parts-honda/ (5 files) | `colours.json` byYear "2008-2021" (adds catalogue confirmation per year) | These pages give the code only. The name "Fighting Red" comes from the 2009 Partzilla fiche ("SHROUD, R.*R134*(FIGHTING RED)"). No exterior-plastics diagrams are archived. |
| Model codes 2022+ | XR650L2 A (49-State) / XR650L2 AC (California) for 2022, 2023 and 2024 | model code | oem-parts-catalogue | corrected (2025 removed: not verified) | https://web.archive.org/web/20240916071456/https://www.partzilla.com/catalog/honda/motorcycle/2023/xr650l2-a-xr650l/carburetor | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-partzilla-2023-2024/ | `colours.json` byYear "2022-2023" note ("model code XR650L2 from 2022") | 2023: "Honda XR650L2 A - XR650L". 2024: "Honda XR650L2 AC - XR650L". The 2025 claim comes only from a RevZilla snippet. The "XR650L2R WHITE" frame-letter claim (Autotrader snippet) is not verified. |
| Partzilla model slugs by year | 2000-2021 xr650l-a / xr650l-ac (2004: -a, -a-a, -a-b; 2005: -a, -a-a); 2022 xr650l2-a-xr650l2 / xr650l2-ac-xr650l2; 2023-2024 xr650l2-a-xr650l / xr650l2-ac-xr650l; no 2025 entry (Oct 2025 snapshot); 2010-2011 missing from the list | model code | oem-parts-catalogue | found by verifier (single source) | https://web.archive.org/web/20251017045821/https://www.partzilla.com/catalog/honda/motorcycle/2024/xr650l2-ac-xr650l/air-injection-control-valve | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-partzilla-2023-2024/20251017045821_2024_xr650l2-ac-xr650l_air-injection-control-valve.html | None (helps build future fiche URLs) | Use these slugs for any later Wayback or Partzilla lookup. |
| Red shrouds R/L, 2009 (suffix reference) | 19030-MY6-700ZB (R), 19040-MY6-700ZB (L), R134 Fighting Red | part number | oem-parts-catalogue | found by verifier (existing repo file) | https://web.archive.org/web/2023/https://www.partzilla.com/catalog/honda/motorcycle/2009/xr650l-a-xr650l/fuel-tank | /home/pegi4/Documents/motors3d/research/xr650l/raw/wayback-partzilla/2009__xr650l-a-xr650l__fuel-tank.html | `colours.json` partColours (red shroud row) | Suffix scheme: ZA = NH138 (1998), ZB = R134 (2001-2021), ZC = NH196 (2022+, seller data). |
| Fuel tank set, 2009 | 17520-MY6-A90ZB, "TANK SET, FUEL (TYPE1) (WL)" | part number | oem-parts-catalogue | found by verifier (existing repo file) | https://web.archive.org/web/2023/https://www.partzilla.com/catalog/honda/motorcycle/2009/xr650l-a-xr650l/fuel-tank | /home/pegi4/Documents/motors3d/research/xr650l/raw/wayback-partzilla/2009__xr650l-a-xr650l__fuel-tank.html | `parts.json` fuel tank (currently 17520-MY6-A60 / A60-ZA) | The tank has a different base number in 2009 (A90) than the A60 in parts.json (2001-06 catalogue), which probably reflects a supersession. Useful as a comparison if the 2024 MGW number is ever verified. |

---

## 3. Documents and images obtained

### Documents (downloaded)

| Document | URL | Raw path | Use |
|---|---|---|---|
| Teknik Motorsport spec pages XR650L (electric start) 1993-2005 | https://www.teknikmotorsport.com/bike-suspension-parts/honda/xr650l-electric-start/1995/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-teknikmotorsport/ | 375 mm eye-to-eye, 83 mm stroke. The 2010-2023 files are kept as "Page Not Found" proof. |
| Stebbins blog: best lowering link for XR650L | https://thestebbins.com/michael/which-is-the-best-lowering-link-for-xr650l/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-thestebbins/stebbins.html | Stock link 3 1/4 in. |
| ProX 03.1660 rod kit (Wayback 2024-09-16) | http://web.archive.org/web/20240916032300/https://www.pro-x.com/product/engine/bottom-end/connecting-rod-kit/prox-complete-connecting-rod-kit-30/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-prox-wayback-rodkit-031660/web.archive.org_20240916032300_pro-x.com_prox-complete-connecting-rod-kit-30.html | Rod spec table. |
| Parts Europe 09230241 (= ProX 03.1660) | https://www.partseurope.eu/en/product/connecting-rod/09230241 | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-partseurope-prox-031660/www.partseurope.eu_en_product_connecting-rod_09230241.html | Rod spec table (second source). |
| Parts Europe Offroad 2026 catalogue p.1222-1223 (stored under xr650r) | https://www.partseurope.eu/ | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1223.jpg (also bk_1222.jpg) | ProX rod fitment table. |
| Wössner Powersports Catalogue 2022 (stored under xr650r) | https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | Piston compression height 29.00 (pp.86-87) and pin table (p.327). |
| Wiseco 2003 catalogue (stored under xr650r) | https://www.mpsracing.com/instructions/Wiseco/2003_CB.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-mpsracing-wiseco-2003-catalog/2003_CB.pdf | 100 × 82 check. |
| Two Wheeled Texans RSW conversion triples thread | https://www.twtex.com/forums/threads/rsw-xr650l-conversion-triples-complete.110554/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-twtex-rsw-conversion-triples/page.html | "22mm from what I have read". |
| RevZilla OEM 2022 XR650L root page (Wayback) | https://web.archive.org/web/20230606063325/https://www.revzilla.com/oem/honda/2022-honda-xr650l | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-revzilla/20230606063325_revzilla_oem_honda_2022-honda-xr650l.html | ROSS WHITE submodel label and the list of assembly slugs. The assembly pages themselves are not archived. |
| Partzilla 2022 XR650L2 A / AC side cover (Wayback) | https://web.archive.org/web/20230330214049/https://www.partzilla.com/catalog/honda/motorcycle/2022/xr650l2-a-xr650l2/side-cover | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-partzilla-2022/ | NH196 side covers (carry-over). |
| Partzilla 2023 carburetor and 2024 air-injection pages (Wayback) | https://web.archive.org/web/20240916071456/https://www.partzilla.com/catalog/honda/motorcycle/2023/xr650l2-a-xr650l/carburetor | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-partzilla-2023-2024/ | Model codes and the slug list. No exterior parts. |
| bike-parts-honda.com/.ca model pages 2008/2011/2012/2017/2019 (Wayback) | https://web.archive.org/web/20191212063835/https://www.bike-parts-honda.com/honda-motorcycle/650-MOTO/XR/2019/XR650LK/36579 | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-wayback-bike-parts-honda/ | R134 per year. The 2008 E_05 front-brake master cylinder page includes its part list. |
| Honda press spec sheets 2022, 2023, 2025 and the 2022 release | https://hondanews.com/en-US/powersports/releases/2023-honda-xr650l-specifications | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-hondanews-2022-2025/ | "Color / White". |
| Honda MY24 dual-sport brochure (RVUSA mirror) | https://library.rvusa.com/brochure/2024-Honda-XR.pdf | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-rvusa-honda-2024-brochure/2024-Honda-XR.pdf | WHITE, specs, and two studio photos (see Images). |
| MX Locker shroud listings (R and L) | https://mxlocker.com/product/honda-left-side-shroud-fender-ross-white-nh196-2001-2024-xr6-FYony | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-mxlocker/ | 19030/19040-MY6-700ZC NH196. |
| Total Motorcycle 2022/2023/2025 model pages | https://www.totalmotorcycle.com/motorcycles/2023/2023-honda-xr650l | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-totalmotorcycle/ | Black rims, white-on-white bodywork. The 2024 URL is 404. |
| ADVPulse 2022 new-look article | https://www.advpulse.com/adv-news/hondas-beloved-xr650l-gets-fresh-new-look-for-2022/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-advpulse/hondas-beloved-xr650l-gets-fresh-new-look-for-2022.html | Livery confirmation. |
| Cycle World 2024 first look | https://www.cycleworld.com/bikes/honda-xr650l-first-look/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-cycleworld/honda-xr650l-first-look.html | Red and blue stripes for 2024. |
| CMSNL XR650L 1998 USA E14 crankshaft fiche (already in repo, re-read) | https://www.cmsnl.com/ | /home/pegi4/Documents/motors3d/research/xr650l/raw/cmsnl-xr650l-1998-usa/E14.html | OEM crank comp 13000-MN9-000, shared with the NX650. |

### Documents found but blocked (not obtained)

| Document | URL | Status |
|---|---|---|
| ADVrider "Rear Shock needed for a XRL650. What fits?" | https://www.advrider.com/f/threads/rear-shock-needed-for-a-xrl650-what-fits.857578/ | Bot-check; no Wayback copy. Values are known only from snippets. |
| ThumperTalk "xr650l shock specifications????" | https://www.thumpertalk.com/forums/topic/732735-xr650l-shock-specifications/ | Bot-check. A snippet says the 15.25 in figure there is for the XR600R. |
| Dealer fiche 2024 XR650L2A/2AC fuel tank (RevolutionParts) | https://www.hondapowersportsparts.com/oemparts/a/hon/6596f594e46f6b84d2582ade/fuel-tank | Cloudflare 403; not in Wayback. AC variant id: 6596f59ee46f6b84d2582b16. |
| RevZilla OEM 2025 XR650L | https://www.revzilla.com/oem/honda/2025-honda-xr650l | 403; no Wayback capture for 2023-2025. |

### Images

- **2024 brochure, page 1** (in /home/pegi4/Documents/motors3d/research/xr650l/raw/followup-rvusa-honda-2024-brochure/2024-Honda-XR.pdf, embedded JPEG 1905×1346 at 244 ppi). Studio cut-out of the 2024 bike from the **right side**, slightly front-three-quarter. It is a good livery reference (white bodywork, red and blue tank stripes, XR tank graphic, black rims, seat and fork boots). It is **not** usable for scale or measurements because of the perspective and the angle. A riding shot behind it is not usable.
- **2024 brochure, page 2** (same PDF, embedded JPEG 652×354). A near-profile **left-side** studio view, small. It is useful for livery placement on the left side and rough proportions only. At low resolution and with no stated scale, it should not replace the 2018 owner's-manual illustration as the geometry reference.
- **Parts Europe catalogue p.1223** (/home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1223.jpg). A part-number table only; no geometry.
- No new side-view drawing or dimensioned image of the XR650L was obtained in this pass.

---

## 4. Rejected / unverifiable

| Item | Claimed value | Verdict | Reason |
|---|---|---|---|
| Fuel tank set, white, 2024 | 17520-MGW-AB0ZA, $625.58 | unverifiable | Seen only in a search-engine summary of yamahapart.com (403, not archived). The search budget was gone, so no second source was found. "MGW" is a real later-XR650L code (OM 31MGW660, 2023 carburettor 16100-MGW-...), so the number is plausible but unproven. Do not add it to parts.json. |
| Front fender, white | 61105-MY6-770ZC (Ross White) | unverifiable | eBay snippet only (403). Part of the original finding is misleading: in the repo CMSNL data, 770ZA is NH138 **Shasta** White (1993-2000), not Ross White, and 770ZB is R134 Fighting Red (2006). A "2016" listing with 770ZA would be a superseded or cross-listed number. |
| Headlight shroud (number plate), white | 87125-MY6-A80ZA or A80ZB | unverifiable | The eBay snippets contradict each other (A80ZA vs A80ZB), and eBay returns 403. The seller fitment "2001-2008 ... White A80ZA" conflicts with OEM data: in 2006 the US visor was 87125-MY6-A20ZA R134 red, and in 1993-2000 it was 87125-MY6-880ZA NH138. The red A20ZA is consistent with OEM data. |
| NH196 side covers as proof of the 2022 base colour | NH196 = 2022+ bodywork colour | corrected (see section 2) | The side covers 83520/83620-MY6-920ZB were already NH196 on red 2009/2015/2021 bikes. Use the RevZilla ROSS WHITE label and the ZC shrouds as the evidence instead. |
| Inner shroud panels "2024" | 19050/19060-MY6-700ZB NH1 on 2024 | 2024 fitment unverifiable | Verified on the 2009 fiche only. The 2024 claim rests on a 403 page seen as a snippet. |
| Rear fender "2022 change" / $67.36 | 80100-KV6-000ZE new for 2022 | corrected | It is a carry-over part already on the 2009 fiche. The price and the 2022 page (404) are not verified. |
| 2025 model code XR650L2 A/AC | 2025 included | not verified | The Oct-2025 Partzilla slug list has no 2025 entry. The claim rests on a RevZilla snippet only. |
| "XR650L2R WHITE" 2024 frame-letter suffix | R | not verified | Autotrader search snippet only. |
| Teknik shock pressure "matches the SM" | 285 psi = SM 1471 kPa | refuted | 285 psi is about 1965 kPa, while 1471 kPa is about 213 psi. The finding's note was wrong; this is a mismatch. It lowers confidence in Teknik's other XR650L figures (375/83). |
| ADVrider shock lengths 14.5 in (93-94) / 14.88 in (95-on); owner '93 shock about 14.8 in | 368 / 378 / 376 mm | unverifiable | Search snippets only; the page sits behind a bot-check and has no Wayback copy. Mentioned as weak support only. |
| ThumperTalk 732735 "15.25 in" | 387 mm | rejected for XR650L | A snippet says this figure is for the XR600R. |
| ThumperTalk 850724: 20.5 mm clamp offset + about 38 mm axle lead (58.5 mm total) | 20.5 / 38 / 58.5 mm | unverifiable | Snippet only (anti-bot challenge). It would conflict with `geometry.fork_total_offset` = 65.3, so it is worth fetching in a later pass. |
| Firestorm (AU) listing "03.1660-4 fits XR650R" | XR650R fitment | rejected | It contradicts ProX's own fitment (03.1660 = XR650L/NX/FMX/SLR; XR650R is a different rod, 0923-0176). Snippet only. |
| Progressive Magnum O/R "17.5 in extended" closeout (jpcycles) | 445 mm | rejected | It appeared in an XR650R search with no visible fitment. Not used for the XR650L. |
| Crankpin Ø36 as confirmed by the ProX pages | 36 mm | not confirmed | The ProX/Parts Europe pages give the big-end **bore** of 45.00 (rod eye), not the crankpin. `engine.crank.crankpin` stays unconfirmed. |

---

## 5. Paid options (listed only, nothing bought)

| Item | Vendor | Price | URL | Note |
|---|---|---|---|---|
| Cogent Dynamics XR650L rear shock | ProCycle | not recorded | https://procycle.us/product/2978 | No length published. A "Low Shock" option is 1.5 in lower. Buying one would not give the stock length unless the vendor is asked. |
| ProX 03.1660 rod kit (XR650L/NX650) | Parts Europe (dealer network) | EUR 259.57 incl. 19% VAT (suggested retail) | https://www.partseurope.eu/en/product/connecting-rod/09230241 | The dimensions are already published free (section 2), so there is no reason to buy it for data. A physical rod could confirm the crankpin Ø. |

---

## 6. Dead ends (do not retry without a new approach)

### Rear shock and Pro-Link

- ADVrider thread 857578 and ThumperTalk topic 732735: POW bot-check. The archive.org availability API shows no snapshots, and the Wayback CDX was "Temporarily Offline" at the time.
- xrv.org.uk thread 87593 "XR650L rear shock spring": 4.6 kB page with no content (likely a bot-check).
- Teknik Motorsport XR650L pages for 2010/2015/2020/2023: "Page Not Found". Coverage under slug xr650l-electric-start ends at about 2005-2009.
- Teknik guessed Öhlins URL "...ohlins-ho602-stx-46-adventure-..." returns 404 (the real slug is "...stx-46-street-..."); catalogsearch ?q=HO837 returns no results.
- Öhlins fitment for the XR650L: there is no Öhlins HO part for the XR650L (only XR650R HO086/HO286 and XR600R HO111). The Öhlins recommendation list 2015, the bikehps.com Öhlins application list and the OPP Racing Öhlins 2009 catalogue have no XR 650 L rows.
- https://www.mecadata.com/pdf/ohlins_w/ has no directory listing (it returns the shop home page).
- Wilbers: the configurator shows no Einbaulänge or Hub (made to order), and the ABE PDFs return 404.
- procycle.us/product/2978 (Cogent): gives spring rates of 10.71 / 12.50 kg/mm and the 1.5 in low option only; no eye-to-eye.
- soupysperformance.com XR650L lowering-link page and its .json endpoint: HTTP 429 twice, 25 s apart.
- koubalink.com /links: no XR650L link dimensions.
- Race Tech G3-S, Works Performance, Nitron, K-Tech, Elka, Tractive, Ikon/Koni, Progressive, Matris, Andreani: no bike-specific length is published (Race Tech and Nitron build to order). The Race Tech XR650L product page was never searched because the budget ran out.
- OEM Honda manuals in the repo (xr650l/text incl. service_manual_93_ocr.txt): no damper length or stroke, only wheel travel and spring lengths.

### Connecting rod and piston

- pro-x.com live pages and the ?p=284189 / ?p=284201 "Connecting Rod Dimensions" pages: Cloudflare 403. The ?p= pages have no Wayback copy. The product pages were recovered through Wayback CDX (kit-30 = XR650L/NX).
- proxparts.com rod-dimension tables: 403, and there are no Wayback snapshots.
- happy-trail.com 03.1660: 403. firestormmotorcycles.com.au: 404 (and its XR650R fitment claim is wrong).
- athena.eu: HTTP 405. wossnerpistons.com products.json: 429 (the woessner-kolben.de PDF was used instead). jepistons.com and wiseco.com: 403. vertexpistons.com site search: no product hits.
- mitaka-rods.com, tecnium-pistons.com and kibblewhiteprecision.com (guessed domains): DNS or connection failure.
- Parts Europe per-page PDFs (blaetterkatalog/pdf/bk_NNNN.pdf): 404. The page JPGs work.
- Hot Rods (Wiseco) rods: Wiseco 2003 lists "Con. Rod: -" for the XR650L, and Parts Europe 2026 p.1222 has no XR650L row.
- WebSearch: only 4 queries ran in this topic before the shared 200-call budget ran out.

### Triple-clamp offset and chassis

- ThumperTalk 850724 "650L USD forks triple clamp offset?" (the 20.5 mm + ~38 mm post), 798381 and 652051: anti-bot challenge. Wayback has only 798381, which has no useful numbers.
- rswracing.com: 18-byte "local_rate_limited" responses that persisted after a 90 s wait. RSW pages give bar-mount offsets only.
- (e) Exhaust header pipe OD (FMF, Pro Circuit, White Brothers, Yoshimura, Leo Vince, Sebring, Remus, Akrapovic, SuperTrapp, Big Gun, Doubletake, Sudco): **not researched**, because the search budget ran out. This is still open for the XR650L (MODELING-SHEET "pipe Ø NOT FOUND").

### 2022+ colour and fiche

- RevZilla live OEM pages (2025 root, /mark, /cylinder-head-cover): Cloudflare 403. Wayback has no 2023-2025 captures and only the 2022 root page. Direct Wayback id_ fetches of the 2022-2025 fuel-tank, front-fender, mark and frame pages: 404.
- Partzilla live: 403. Wayback CDX: 2022 has only side-cover A/AC and carburetor AC; 2023 has carburetor, gearshift-drum and rear-brake-master-cylinder; 2024 has air-injection-control-valve only; 2025 has nothing. Partzilla /product/ pages for 19030/19040/17520/61100/80100/87125-MY6*: none archived. A brute-force Wayback probe of the 2023-2025 exterior assemblies found no hits before it was stopped.
- Babbitts, Honda Partshouse and Ronayers: 403. Ronayers 2022-2025 Wayback CDX: empty.
- BikeBandit: connection failed. Wayback: empty.
- RevolutionParts dealer sites (hondapowersportsparts.com, polarispartshouse.com, yamahapart.com, canampartsking.com): Cloudflare 403. kawasakipartshouse.com: 404. None of the fiche ids are archived.
- ARI/PartSmart dealer pages (justforfunhonda.com, hondasuzukiofsanford.com, tomwoodpowersportsindy.com): 403, not in Wayback.
- bike-parts-honda.com / .de / .ca live: redirects to /captcha/unlock. Wayback has only 2008/2011/2012/2017/2019 model pages.
- CMSNL: the XR650 year list loads through /api/ (disallowed in robots.txt), and search returns a captcha. US XR650L coverage there ends at 2006.
- motorcyclespareparts.eu part pages: Cloudflare 403.
- MotoSport OEM: geo-redirect to static.backcountry.com/eu. Wayback: empty.
- Fortnine, Dennis Kirk, PartsFish, Cycle Gear, JP Cycles, hondapartsonline.net, boats.net: 403 or bot block. Rocky Mountain ATV/MC: Incapsula challenge.
- eBay (p/12066367900, itm/272243391341, p/1623787060): 403, not in Wayback.
- hondapartsnow.com: car-parts site, irrelevant. megazip.net: guessed URLs return 404 and its search did not find the XR650L.
- Paint suppliers (ColorRite ?q=NH196, PaintScratch, automotivetouchup): no NH196 motorcycle listing.
- Honda Canada (honda.ca/en/motorcycle/xr650l, motorcycles.honda.ca): 404 or connection failed.
- hondanews 2026 XR650L specifications: 404.
- The web-search budget ran out before these searches: "site:cmsnl.com xr650l", "\"17520-MGW-AB0ZA\"", paint-code and forum colour-label queries, and German, French and Italian phrasings. A follow-up run could try these, plus 2023-2025 fiche on dealer domains that are not behind Cloudflare.

---

## 7. Recommended updates (NOT applied)

`dimensions.json` (xr650l):

1. `engine.conrod.c2c` = 132.0: keep the value. Set `verified: true` and change the source URL to the ProX Wayback page, with Parts Europe 09230241 as the second source. Add the raw paths.
2. `engine.conrod.small_end_bore` = 24.0 and `engine.conrod.end_width` = 23.0: same as item 1.
3. `engine.crank.crankpin` [36, 71.0]: leave it `verified: false`. Add a note that the ProX big-end bore is 45.00 (rod eye), so Ø36 for the pin is still unconfirmed.
4. `engine.crank.piston_deck_height_est` = 173.0: keep the value. Its basis (132 c-c) is now confirmed, so update the source note to the ProX Wayback page.
5. New key `engine.conrod.length_overall` = 179.00 mm and `engine.conrod.big_end_bore` = 45.00 mm (aftermarket-spec, ProX 03.1660).
6. New key `engine.piston.compression_height` = 29.00 mm (aftermarket-spec, Wössner 8564D200, XR650L 1993-2021). Add a DER note: crown at TDC ≈ 202 mm from the crank centre.
7. New key `shock.length_eye_to_eye` = 375 mm (aftermarket-spec, Teknik, 1993-2005 pages, medium confidence). Note the 285 psi vs 1471 kPa mismatch and the unverified owner reports (368/378/376 mm; 1993-94 may be shorter).
8. New key `shock.stroke` = 83 mm (aftermarket-spec, Teknik; same caveats). Optionally add `linkage.avg_ratio_der` = 3.37 (derived: `shock.travel` 280 / 83).
9. New key `linkage.link_length_est` = 82.6 mm (3 1/4 in, owner blog, low confidence, centre-to-centre not stated).
10. `geometry.triple_clamp_offset_est` = 24.0: optionally move it to 22 mm, or keep 24 and add a note citing the twtex "22 mm from what I have read" hearsay. Either way it stays `estimated`. If it changes to 22, `geometry.fork_axle_lead_est` becomes about 43 to keep `geometry.fork_total_offset` = 65.3.
11. `engine.stroke` = 82.0: no change. Optionally add Wiseco 2003 and Wössner 2022 as cross-checks.

`MODELING-SHEET.md` (xr650l):

12. Section 4 "Rear shock" row: replace "eye-to-eye length NOT FOUND" with "eye-to-eye 375, stroke 83 (AM Teknik, single source)".
13. Section 4 "Conrod" row: change "(AM ProX, unconfirmed)" to "(AM ProX 03.1660, confirmed on two pages); crankpin Ø36 unconfirmed".
14. Section 3.5 "Piston pin at TDC": change "(AM, unconfirmed)" to "(AM, confirmed)". Add "piston crown at TDC ≈0.202 along the axis (AM Wössner CH 29)". Review "Cylinder deck / head top ≈0.215" against the 0.202 crown.
15. Section 6 item 1: the shock length is known (0.375). 375 is the fully extended length, so the mounts must be closer than 0.375 at static sag. The guessed mounts at (0.58, 0.80) and (0.47, 0.40) are about 0.415 apart (my calculation: sqrt(0.11² + 0.40²)). That is 40 mm longer than the fully extended shock, so at least one mount guess is off. Re-place the mounts.

`colours.json` (xr650l):

16. byYear "2022-2023": set baseColour to "NH196 Ross White", with modelCodes "XR650L2 A / XR650L2 AC". Sources: RevZilla 2022 Wayback (ROSS WHITE submodel label) and hondanews 2022/2023 "White". Note the red and black tank stripes.
17. byYear "2024": replace "Honda colour code not obtained" with "NH196 Ross White". Sources: press, the 2024 brochure, and MX Locker ZC shrouds "colour matched to 2022-2024". Note the red and blue tank stripes.
18. byYear: add "2025" with "White" (press). Keep the colour code as inferred (no catalogue for 2025).
19. byYear "2008-2021": add the bike-parts-honda R134 confirmation for 2008/2011/2012/2017/2019 and the 2021 press "Red" as the end year.
20. partColours: add shrouds 19030/19040-MY6-700ZC NH196 (2022+, seller source, medium), rear fender 80100-KV6-000ZE NH196 (2009 fiche, carry-over), and inner panels 19050/19060-MY6-700ZB NH1 (2009 fiche).
21. colourCodes NH196: add the 2022 side-cover and RevZilla citations. Note that NH196 side covers were already on the red bikes.
22. gaps: for 2022-2025, add "rims black (Honda marketing copy, totalmotorcycle/advpulse; brochure photos)". The pre-2022 rim colour gap stays open.
23. decalsAndEmblems: add a note that the 2022-23 and 2024+ tank marks differ (red/black vs red/blue). Part numbers not obtained.
24. Do **not** add 17520-MGW-AB0ZA, 61105-MY6-770ZC or 87125-MY6-A80ZA/ZB until a fiche page is fetched.
