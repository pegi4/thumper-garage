# dr650se research follow-up (2026-12-16)

Scope: Suzuki DR650SE (SP46B, 1996-on). This file only records findings from the 2026-12-16 follow-up and verification passes. Nothing here has been applied to `dimensions.json` or `MODELING-SHEET.md`. Section 7 lists the suggested changes.

Abbreviations: E2E = eye-to-eye; SM = Suzuki DR650SE service manual (already in the repo); AM = aftermarket.

---

## 1. Summary

### What changed

- **Rear shock length and stroke now have saved raw sources.** The stock KYB data block on Teknik Motorsport (456 mm E2E, 123 mm travel, Ø14 shaft, 40 mm body ID) is saved for the 1996, 1997, 2010 and 2019 DR650SE pages. Independent aftermarket shocks agree with it: TracTive 455.0 / 126.0, Öhlins SU602 455.0 / 128.0, and YSS 450-465. The existing keys `suspension.rear.shock.eye_to_eye` (455.0) and `suspension.rear.shock.eye_to_eye.stock` (456) are confirmed. The values do not change.
- **The source URL for `suspension.rear.shock.eye_to_eye` is corrected.** The X-CITE page cited earlier is dead (404), and its saved raw file is a "Page Not Found" page. The live TracTive X-PERIENCE page carries the same 455.0 and is now saved.
- **New shock details for modelling:** upper eye ID 10 mm and lower clevis width 30 mm (YSS replacement), shaft blank Ø14 × 230, N2 142 psi, and standard sag 85 mm.
- **Spoke count is now sourced: 36 front and 36 rear**, with spoke gauges and lengths per side. Cross-Center data was retrieved through the shop's JSON-RPC backend and saved.
- **Rear disc ID 118 mm is now verified** from a saved Stopp page (`brakes.rear.disc_id` is currently `verified: false`). The rear disc bolt circle (142 mm) is new.
- **Piston compression height is 28.70 mm** (Wössner 8591, aftermarket). This also confirms stroke 82.00 and the 23 mm pin.
- **Fitment guard:** three independent sources show that the 1990-95 DR650 (SP41-45) shock is about 385 mm E2E, about 70 mm shorter than the SE's. Never use pre-1996 DR650 shock data for the SE.

### Still estimated or unknown

- Conrod centre-to-centre length: not found.
- Cylinder tilt angle: not found.
- Exhaust header OD: not researched (search budget ran out). It is still the photo estimate of 0.038-0.042 m.
- Stock triple-clamp offset: not found. Only the derived total offset of 69.1 mm exists (`geometry.fork_offset_total.derived`).
- Rear shock eye positions in the frame (MODELING-SHEET row "Rear shock: lower eye / upper eye") are still photo estimates. Their spacing (about 0.457 m by my arithmetic) agrees with the confirmed 455-456 mm E2E.
- The OEM shape of the lower shock mount (clevis or eye) is not confirmed by an OEM source. The 30 mm clevis comes from a YSS replacement.
- Shock values are all shop or aftermarket data. No Suzuki document gives the shock length or stroke.

---

## 2. Values found

Column "Replaces" names the existing `dimensions.json` key (or MODELING-SHEET row) that the value confirms or replaces. "new" means there is no key yet.

### 2a. Confirmed / corrected

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file | Replaces | Note |
|---|---|---|---|---|---|---|---|---|
| Stock KYB rear shock E2E | 456 | mm | aftermarket-spec | confirmed | https://www.teknikmotorsport.com/bike-suspension-parts/suzuki/dr650se/2019/?pgnum=4 | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-stockdata/dr650se-2019-pgnum4.html | `suspension.rear.shock.eye_to_eye.stock`; MODELING-SHEET "Rear shock" row | Same as the current value (delta 0). Shop data, not Suzuki. The only source that describes the stock KYB unit. |
| Stock shock travel | 123 | mm | aftermarket-spec | confirmed | same as above | same as above | `suspension.rear.shock.stroke.stock` | Delta 0. Aftermarket strokes differ: 126 (TracTive) and 128 (Öhlins). |
| Stock shock shaft OD | 14 | mm | aftermarket-spec | confirmed | same as above | same as above | `suspension.rear.shock.shaft_od.stock` | Delta 0. Agrees with the Teknik OEM-replacement shaft (Ø14 × 230). |
| Stock shock body ID | 40 | mm | aftermarket-spec | confirmed | same as above | same as above | `suspension.rear.shock.body_id.stock` | "KYB 40 mm ID". Delta 0. |
| Stock shock nitrogen pressure | 142 | psi | aftermarket-spec | confirmed | same as above | same as above | new | Not geometry. Record it for completeness only. |
| Standard rear sag | 85 | mm | aftermarket-spec | confirmed | same as above | same as above | new | Cogent Dynamics Mojave manual also says "for the DR this works out to about 85 mm" (raw: /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-procycle-cogent/mojave-shock-manual.pdf). Useful for posing a loaded bike. |
| Stock shock block 456 / 123 / 14 on separate year pages | 456 / 123 / 14 | mm | aftermarket-spec | found-by-verifier (single source) | https://www.teknikmotorsport.com/bike-suspension-parts/suzuki/dr650se/1996/ (also /1997/ and /2010/) | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-verify-teknik-stockdata-years/dr650se-1996.html, dr650se-1997.html, dr650se-2010.html | `suspension.rear.shock.eye_to_eye.stock` (corroborates across years) | Three distinct pages (different titles and checksums) with identical values. It is still one shop. The same block says "Fork Travel 240 mm", which conflicts with OEM 260 (see Rejected). |
| TracTive X-PERIENCE 46SU96-T4115-TR E2E | 455.0 | mm | aftermarket-spec | corrected (source only; value holds) | https://www.teknikmotorsport.com/46su96-t4115-tr-suzuki-dr650-se-rear-shock | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-verify-teknik-xperience-live/46su96-t4115-tr-suzuki-dr650-se-rear-shock.html | `suspension.rear.shock.eye_to_eye` | Delta 0. The earlier X-CITE URL is 404, and its raw file is a "Page Not Found" page. TracTive's own page gives Model Year 1996-2000 and no length (raw: /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-tractive/suzuki-dr650-se-rear-shock-x-perience.html). The current key note says "1995-2026", which is wider than TracTive's own statement. |
| TracTive X-PERIENCE stroke (metal to metal) | 126.0 | mm | aftermarket-spec | found-by-verifier (single source) | same as above | same as above | `suspension.rear.shock.stroke` | Delta 0. |
| TracTive X-PERIENCE spring ID / free length | 59 / 235 | mm | aftermarket-spec | found-by-verifier (single source) | same as above | same as above | `suspension.rear.shock.spring_id`, `suspension.rear.shock.spring_free_length` | Delta 0 for both. This is the TracTive spring, not the OEM spring. The OEM spring set length is `suspension.rear.spring_preset_length` = 247.5. |
| Öhlins SU602 STX 46 Adventure E2E | 455.0 (+0 / −12) | mm | aftermarket-spec | confirmed | https://www.teknikmotorsport.com/ohlins-su602-stx-46-adventure-shock-rear-for-suzuki-dr-650-se-1996-1997-1998-1999-2000-2001-2002-2003 | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-ohlins/ohlins-su602_dr650se-1996-2003.html | `suspension.rear.shock.eye_to_eye` (corroborates) | A second brand at 455.0. The +0/−12 means the length can only be shortened. The 1996-2003 fitment comes from the page title and URL only. |
| Öhlins SU602 stroke (metal to metal) | 128.0 | mm | aftermarket-spec | confirmed | same as above | same as above | `suspension.rear.shock.stroke` (conflict) | +2 vs TracTive 126 and +5 vs stock 123. Keep 123 for the stock shock. |
| YSS TÜV-approved variants for DR 650 SE SP46B (ABE KBA 91522) | MZ456-460 TR-03 = 460 fixed; MX456-450 TRCL-02 = 450 ±5 | mm | aftermarket-spec | confirmed | https://admin-cms.weuk.net/storage/documents/productgroup/0ZT1383_MZ456 Homologation.pdf | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-tuev-yss-abe-kba91522/0ZT1383_MZ456_Homologation.pdf (PDF page 49, annex 39/59; saved under xt600, covers both bikes) | `suspension.rear.shock.eye_to_eye` (brackets 455) | Row: "DR 650 SE / SP 46 B / H 169 / 95-00". Lengths 450-460 bracket 455. The same table lists the DR650 R/RE/RS (SP42-45) at 385 mm. |
| YSS TÜV spring code for DR650SE | 56-65-245 (ID 56, 65 N/mm, free length 245) | mm, N/mm | aftermarket-spec | confirmed | same as above | same as above | none | YSS spring, not OEM. |
| YSS MZ456-460TRL-10-X / MX456-460TRCL-11 length | 455-465 (adjustable) | mm | aftermarket-spec | confirmed | https://www.brixiamoto.com/en/yss-rear-shock-absorber-mz456-460trl-10-x-357855.html | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-brixiamoto-yss-bitubo/yss-mz456-460trl-10-x-357855.html and yss-mx456-460trcl-11-858-1099253.html | `suspension.rear.shock.eye_to_eye` (corroborates) | Compatibility "SUZUKI DR SE 650 1996-2000". These suffixes (-10, -11) differ from the TÜV-listed TR-03 / TRCL-02. Teknik sells the same family as SKU MZ456-460-TRL-1 with no length printed (raw: /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-yss-mz456/mz456-mono-shock-suzuki-dr650-96.html). |
| Shock upper mount eye ID (YSS) | 10 | mm | aftermarket-spec | confirmed | same as above | same as above | new (relates to `suspension.rear.shock.mount_bolt` = M10 × 48) | Consistent with the OEM M10 mount bolt. |
| Shock lower mount clevis ("fork") width (YSS) | 30 | mm | aftermarket-spec | confirmed | same as above | same as above | new | This is the YSS replacement. A drop-in part should match the OEM lower mount, but no OEM source confirms whether the stock lower end is a clevis or an eye. Check the SM p.5-53 exploded view before modelling. |
| YSS piston / shaft / spring | piston 45; shaft 16; spring 56 × 260 | mm | aftermarket-spec | confirmed | same as above | same as above | none | YSS internals. The shaft (16) differs from stock (14), so do not use it for the stock model. |
| OEM-replacement shock shaft blank | Ø14 × 230 | mm | aftermarket-spec | confirmed | https://teknikmotorsport.com/Suzuki-DR650-SE-new-replacement-shock-shaft | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-shock-shaft/Suzuki-DR650-SE-new-replacement-shock-shaft.html | new (diameter corroborates `suspension.rear.shock.shaft_od.stock`) | SKU 22-004-38, "DLC coated OEM Replacement". Fitment list DR650SE 1995-2026. 230 is the overall blank length, not the exposed length. |
| Piston compression height (Wössner 8591) | 28.70 | mm | aftermarket-spec | confirmed | https://www.woessner-kolben.de/fileadmin/Downloads/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf (printed pages 244-245) | new; MODELING-SHEET "Engine" row | Fitment "DR 650 SE 1996-2009". The same row gives stroke 82.00 (matches `engine.stroke` = 82) and pin WP024-SP (23 OD × 17 ID × 55.5 L), which matches `engine.piston.pin_od`. This is an aftermarket piston, so the OEM compression height may differ slightly. The DR650 1990-95 piston (8503) is a different part. |
| Spoke count, front and rear | 36 / 36 | spokes | aftermarket-spec | confirmed | https://www.cross-center.com/en/spokes-and-spoke-sets/all-spoke-sets/spoke-set-suzuki-dr-650-se-17x250-96-rear-wheel.html (data via the shop's JSON-RPC backend) | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-crosscenter-jsonrpc-dr650-spokes/article-161952235-rear-17x250-96.json and articlelist-search-50-0213.json | new; MODELING-SHEET "Front wheel" / "Rear wheel" rows | The original finding was based on search snippets. The verifier retrieved the published data. The front URL in the original finding was wrong (see Rejected). The correct front set is 50-0213. |
| Rear spoke set 50-0235 (17×2.50, hub 64111-15D10, 4-bolt disc) | 18 × 4×161 left + 18 × 4×171 right; nipple 7.6×20 (8G/300) | mm | aftermarket-spec | found-by-verifier (single source) | same rear URL as above (JSON-RPC Article.get 161952235) | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-crosscenter-jsonrpc-dr650-spokes/article-161952235-rear-17x250-96.json | new | Fitment "DR 650 SE 96->, DR 650 SEU 96-00". OEM ref 65320-32E00. The page also says a 6-bolt rear hub needs a different set (50-0140), so the 96+ hub is 4-bolt. This matches `brakes.rear.disc_bolts` = 4. Left/right lengths differ because of hub dish. |
| Front spoke set 50-0213 (21-inch, hub 54111-31D00/31D01/31D10, 6-bolt disc) | 18 × 3.6×225 outer + 18 × 3.6×227 inner; nipple 7.0×20 (9G/275) | mm | aftermarket-spec | found-by-verifier (single source) | https://www.cross-center.com/backend/jsonrpc/v1/?webshop=39518&language=en (Article.list search "50-0213") | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-crosscenter-jsonrpc-dr650-spokes/articlelist-search-50-0213.json | new | Fitment "DR 650 SE 92->, DR 650 SEU 96-00" (also DR650 R/RE/RSE, DR800S, XF650). OEM ref 55320-31D00. 6-bolt matches `brakes.front.disc_bolts` = 6. |
| Rear brake disc OD (Stopp DBRSDR696) | 240 | mm | aftermarket-spec | confirmed | https://www.s3performance.com.au/disc-rotor-rear-dr650-96-08/DBRSDR696 | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-s3performance-dbrsdr696/page.html | corroborates `brakes.rear.disc_od.brochure2025` / `.brochure2026` (240) | Delta 0. Fitment "DR650 SE-T,V,W,X,Y,K1-K8 Rear 1996-2012". |
| Rear brake disc ID | 118 | mm | aftermarket-spec | confirmed | same as above | same as above | `brakes.rear.disc_id` (currently `verified: false`); MODELING-SHEET "Rear brake disc (550A)" row ("ID 0.118 unverified") | Delta 0. Now verified from a saved page. |
| Rear brake disc bolt circle | 142 | mm | aftermarket-spec | confirmed | same as above | same as above | new | "Bolt Centre: 142mm". Same PCD as the front (`brakes.front.disc_bolt_circle` = 142). |
| Rear brake disc bolt hole | 8 | mm | aftermarket-spec | confirmed | same as above | same as above | new | "Bolt Diameter: 8mm". It is not clear whether this is the hole or the bolt. The front Stopp page says "10mm" for M8 bolts, so the two pages may not use the term the same way. OEM bolts are M8 × 20. |

### 2b. Contrast values (pre-SE DR650, 1990-95). Do NOT use these for the SE

| Item | Value | Unit | Provenance | Verdict | Source URL | Raw file | Replaces | Note |
|---|---|---|---|---|---|---|---|---|
| Öhlins SU106 for DR650 R / RSE 1990-95 | 385.0 E2E; stroke 95.0 | mm | aftermarket-spec | confirmed | https://www.teknikmotorsport.com/ohlins-su106-stx-46-adventure-shock-rear-for-suzuki-dr-650-r-1990-1991-1992-1993-1994-1995 | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-ohlins/ohlins-su106_dr650r-rse-1990-1995.html | none (fitment guard) | About 70 mm shorter than the SE shock. |
| Works Performance DR 650 91-92 OAL | 15.13 in (= 384.3 mm, my conversion) | in | aftermarket-spec | found-by-verifier (single source) | http://web.archive.org/web/20001109120500/http://www.worksperformance.com:80/allapp99/Dirt_Bikes_A-D/Fantic/H_M_/Honda_Dirt/body_suzuki_dirt.html | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-worksperformance-appguide-1999/wayback-20001109_allapp99_body_suzuki_dirt.html | none (fitment guard) | The 1999 guide has no DR650SE row. |
| Bitubo S0025XZE01 for DR R 650 1992-93 | 383.5 length; 100 travel | mm | aftermarket-spec | confirmed (cited in verification of the SU106 row) | https://www.brixiamoto.com/ (product 1527303) | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-brixiamoto-yss-bitubo/bitubo-s0025xze01-1527303_dr650r.html | none (fitment guard) | Agrees with 385. |
| YSS MZ456-385 TR-05 (TÜV) for DR 650 R/RE/RS SP42-45 | 385 | mm | aftermarket-spec | confirmed | https://admin-cms.weuk.net/storage/documents/productgroup/0ZT1383_MZ456 Homologation.pdf | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-tuev-yss-abe-kba91522/0ZT1383_MZ456_Homologation.pdf | none (fitment guard) | Annex pages 38-39/59. |

### 2c. Items searched, nothing found

| Item | Result | Note / dead ends |
|---|---|---|
| Conrod centre-to-centre length | **not found** | Wössner has no DR650SE rod ("PXXXX"). Wiseco 2003 lists "Con. Rod: -". The Parts Europe 2026 ProX/Hot Rods/Moose tables (p.1222-1223) have no DR650 row; the only DR rod is DR-Z400 0923-0164. None of 138 archived ProX rod pages is for the DR650. The Chorng Ko table has no Suzuki 650 row. The SM gives only small-end ID, big-end width and side clearance (already in `engine.conrod.*`). |
| Cylinder tilt angle | **not found** | Not in the SM text, the brochures (2013, 2025) or any source reached. The web-search budget ran out after 4 queries. |
| Exhaust header pipe OD | **not researched** | The shared search budget ran out before this part began. The MODELING-SHEET photo estimate of 0.038-0.042 m stands. |
| Stock triple-clamp offset | **not found** | Searches for a DR650 stock offset, a German "Gabelversatz" query, and RSW / Ride Engineering / Xtrig clamp pages gave only bar-mount offsets. A husaberg.org hit was about the Husaberg 650. The derived total offset of 69.1 mm stays. |
| OEM (Suzuki) rear shock length / stroke | **not published in any OEM document reached** | All shock values above are shop or aftermarket data. |

---

## 3. Documents and images obtained

All paths are absolute. None of these is an image useful for side-view orientation or scale: this pass obtained no side-view photos or drawings of the DR650SE. The only image file is a catalogue page scan (fitment table, no geometry).

| Document | Status | Raw path | Use |
|---|---|---|---|
| Teknik DR650SE stock suspension data, 2019 page 4 | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-stockdata/dr650se-2019-pgnum4.html | Stock KYB shock block (456 / 123 / 14 / 40 ID / 142 psi / sag 85). |
| Teknik "X-CITE shock for Suzuki DR650SE 1996" | downloaded, **but the file is a 404 "Page Not Found" page** | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-stockdata/x-cite-shock-for-suzuki-dr650se-1996.html | None. Do not cite it. |
| Teknik stock data, 1996 / 1997 / 2010 pages | downloaded (verifier) | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-verify-teknik-stockdata-years/ (dr650se-1996.html, dr650se-1997.html, dr650se-2010.html) | Confirms the same stock block across years. |
| Teknik TracTive X-PERIENCE 46SU96-T4115-TR (live) | downloaded (verifier) | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-verify-teknik-xperience-live/46su96-t4115-tr-suzuki-dr650-se-rear-shock.html | E2E 455.0, stroke 126.0, spring 59 × 235. |
| TracTive DR650 SE X-PERIENCE (manufacturer page) | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-tractive/suzuki-dr650-se-rear-shock-x-perience.html | Model Year 1996-2000; piston 46; spring 75 N/mm; preload 14 mm. No length. |
| Teknik Öhlins SU602 (DR650SE) and SU106 (DR650R/RSE) | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-ohlins/ | SE length and stroke, plus the pre-SE contrast. |
| Brixiamoto YSS MZ456-460TRL-10-X, MX456-460TRCL-11, Bitubo S0025XZE01 (DR650R) | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-brixiamoto-yss-bitubo/ | Length range, upper eye 10 mm, lower clevis 30 mm. |
| Teknik YSS MZ456 Mono Shock Suzuki DR650 96- | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-yss-mz456/mz456-mono-shock-suzuki-dr650-96.html | SKU MZ456-460-TRL-1. No length printed. |
| Teknik DR650 OEM-replacement shock shaft 14 × 230 | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-shock-shaft/Suzuki-DR650-SE-new-replacement-shock-shaft.html | Shaft Ø14, blank length 230. |
| Cogent Dynamics Mojave shock manual + ProCycle product page | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-procycle-cogent/ (mojave-shock-manual.pdf, procycle-product-149.html) | Sag about 85 mm only. No length or stroke. |
| YSS MZ456 TÜV homologation report (ABE KBA 91522) | downloaded (stored under xt600) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-tuev-yss-abe-kba91522/0ZT1383_MZ456_Homologation.pdf | DR 650 SE SP46B rows on PDF page 49 (annex 39/59). |
| Works Performance 1999 application guide, Suzuki dirt (Wayback) | downloaded (stored under xt600) | /home/pegi4/Documents/motors3d/research/xt600/raw/followup-worksperformance-appguide-1999/wayback-20001109_allapp99_body_suzuki_dirt.html | Pre-SE DR650 OAL only. No SE row. |
| Wössner Powersports catalogue 2022 | downloaded (stored under xr650r) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-woessner-powersports-catalogue-2022/Wossner005-Powersports-Catalogue-2022-v1-3-14-10-2024-.pdf | DR650SE piston 8591, printed pages 244-245. |
| Parts Europe 2026 off-road catalogue, page 1223 (scan) | downloaded (stored under xr650r) | /home/pegi4/Documents/motors3d/research/xr650r/raw/followup-partseurope-offroad2026-catalogue/bk_1223.jpg (and bk_1222.jpg) | Image of a table page. Shows that ProX / Hot Rods list no DR650 rod. No orientation or scale use. |
| S3 Performance Stopp DBRSDR696 rear disc | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-s3performance-dbrsdr696/page.html | Rear disc 240 / 118 / 4 / PCD 142 / 8. |
| Central Wheel Components search-suggest JSON "DR 650 SE" | downloaded | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-central-wheel/search-suggest-DR650SE.json | Hub part numbers: rear 64111-15D10 (4-bolt disc), front 54111-31D01 (6-bolt). No spoke count. Product pages then returned "local_rate_limited". |
| Cross-Center spoke sets via JSON-RPC | downloaded (verifier) | /home/pegi4/Documents/motors3d/research/dr650se/raw/followup-crosscenter-jsonrpc-dr650-spokes/ (article-161952235-rear-17x250-96.json, articlelist-search-50-0213.json, article-89438763-front-21-90-95.json, articlelist-search-DR650.json, articlelist-search-DR650SE-offset50.json, url-front-21.json, url-front-21-moved.json) | Spoke count, gauge and length per side. article-89438763 is the wrong front set (50-0298, DR250SE etc.). It is kept only as evidence of the redirect. |
| Cross-Center product pages (HTML) | link-only | (none) https://www.cross-center.com/en/spokes-and-spoke-sets/all-spoke-sets/spoke-set-suzuki-dr-650-se-17x250-96-rear-wheel.html | The served HTML is a JS shell with no product data. Use the JSON files above instead. |

---

## 4. Rejected / unverifiable

| Claim | Value | Provenance | Verdict | Reason |
|---|---|---|---|---|
| TracTive **X-CITE** page as the source of 455.0 mm | 455.0 mm | aftermarket-spec | rejected (source only) | The URL https://www.teknikmotorsport.com/x-cite-shock-for-suzuki-dr650se-1996 returns HTTP 404. The saved raw file is a "Page Not Found" page with no "455" or "Eye to Eye" in it. The value holds through the X-PERIENCE page (section 2a). |
| DRRiders owner measurements of the stock shock | ~453 E2E / 123 travel; "455 eye to eye with 128 travel" | owner-measured | unverifiable | Known only from search-engine snippets. drriders.com (t9586, t24124, viewtopic p=302055) returns a Cloudflare challenge (HTTP 403). There is no Wayback snapshot and no raw file. Model years are not visible. The numbers are plausible but must not be used as owner-measured data. |
| Cross-Center front spoke URL `spoke-set-dr-250350650-21-front-wheel.html` as the DR650SE front set | 36 spokes | aftermarket-spec | rejected (wrong part) | The URL now redirects to set 50-0298 (DR250SE / DR350 / DR600 / early DR650, hub 54111-14A00 etc.), which does not list the DR650SE 96+. The correct set is 50-0213 (section 2a). The count of 36 is still right. |
| ADVrider Kezza DR650 thread: "There are 36 spokes in all." | 36 | owner-measured | unverifiable | The page returned a bot check (HTTP 202). It was not re-read. The count is confirmed by Cross-Center instead. |
| Teknik stock block "Fork Travel 240 mm" | 240 mm | aftermarket-spec | rejected | Conflicts with the OEM SM value of 260 mm (`suspension.front.stroke` = 260, `suspension.rear.wheel_travel` = 260). Keep the OEM value. Treat the rest of this shop block with care for the same reason. |
| Stopp DBRSDR696 thickness as the OEM rear disc thickness | 4 mm | aftermarket-spec | rejected for OEM use | The SM gives OEM 4.5 mm (±0.2, limit 4.0) (`brakes.rear.disc_thickness` = 4.5). 4 mm is the Stopp part. |
| EPM Performance / Hyperpro "OEM length = 455mm" for DR650SE SU06-0WC 1996-2012 | 455 mm | aftermarket-spec | unverifiable | Known from search snippets only. The site replied "local_rate_limited" on 3 retries, and there is no Wayback copy. It agrees with 455 but is not counted. |
| Task note "stroke 80.0?" | 80.0 mm | n/a | rejected | Wössner gives 82.00, matching the OEM `engine.stroke` = 82. |

---

## 5. Paid options (listed only, nothing bought)

| Item | Vendor | URL | Price | Why it might help |
|---|---|---|---|---|
| YSS MZ456-460TRL-10-X rear shock (455-465 mm), DR SE 650 1996-2000 | Brixiamoto | https://www.brixiamoto.com/en/yss-rear-shock-absorber-mz456-460trl-10-x-357855.html | EUR 455.90 (special), EUR 542.70 regular | A physical replacement shock that could be measured. It is not the stock KYB, so it would not settle stock body or reservoir shape. |

---

## 6. Dead ends (do not retry without a new approach)

### Rear shock

- **drriders.com** stock-dr650-shock-length-t9586, shock-size-t24124, viewtopic.php?p=302055: Cloudflare challenge. Wayback availability and CDX return nothing.
- **thumpertalk.com** 2005 DR650SE dog-bone topic (1099102): Cloudflare challenge page (~4.6 KB). No Wayback snapshot.
- **epmperformance.com** Hyperpro Type 460 / Streetbox pages (DR650SE SU06-0WC): "local_rate_limited" on 3 retries spaced 8-15 s apart. No Wayback copy.
- **ohlins.eu** SU 602 product page and site search: no hit (discontinued). The Teknik (Öhlins Australia distributor) table was used instead.
- **tractivesuspension.com** DR650 SE X-PERIENCE: no E2E or stroke on the manufacturer page.
- **Cogent Dynamics Mojave** manual and ProCycle page: no E2E or stroke, only sag of about 85 mm.
- **Teknik X-CITE** URL (x-cite-shock-for-suzuki-dr650se-1996): 404.
- **Teknik YSS MZ456** page: no length printed.
- **WebSearch budget** (shared 200 calls per turn) ran out. Not run: Hyperpro SU06-0WC code searches, further DR650 owner-measurement searches, and Nitron / K-Tech / Matris / Andreani / Elka / Ikon vendor pages.

### Conrod, piston and cylinder

- **pro-x.com** live pages (product pages and ?p= "Connecting Rod Dimensions" pages): HTTP 403 Cloudflare. 138 product pages recovered from Wayback; none is for the DR650.
- **proxparts.com** rod-dimension tables: HTTP 403. No Wayback snapshots.
- **Parts Europe 2026** ProX / Hot Rods / Moose rod tables (p.1222-1223): no DR650 row. Per-page PDFs (bk_NNNN.pdf) are 404. Page JPGs work.
- **Wiseco 2003 catalogue**: "Con. Rod: -" for the DR650. jepistons.com and wiseco.com: HTTP 403.
- **Hot Rods (Wiseco)**: no DR650 rod in Wiseco 2003 or Parts Europe 2026. hotrodscranks.com is an affiliate site, not Hot Rods.
- **Wössner** wossnerpistons.com products.json: HTTP 429. The catalogue PDF shows no DR650SE rod (PXXXX).
- **Chorng Ko** rod table: no Suzuki 650 row.
- **vertexpistons.com** site search "DR 650": no hits (the catalogue is not indexed by site search).
- **athena.eu**: HTTP 405.
- **mitaka-rods.com, tecnium-pistons.com, kibblewhiteprecision.com** (guessed domains): DNS or connection failure.
- **DR650 SM text and the 2013 / 2025 brochures** in the repo: no rod centre distance and no cylinder tilt.
- **Cylinder tilt angle**: not found anywhere reached. Web search was unavailable after 4 queries.
- Queries suggested for a future run with search budget: "DR650 conrod 12161-32E", "DR650 stroker crank rod length", "biella DR 650 interasse".

### Wheels, brakes, chassis

- **DR650SE parts catalogue** (archive.org djvu.txt) and **2020 owner's manual**: list "SPOKE SET, FRONT/REAR WHEEL" and the nipple torque only. No spoke count.
- **ProCycle DR650 wheel pages** (procycle.us/product/1800, 1803): rim sizes only, no hole count.
- **cross-center.com** product HTML: JS shell with no data. Solved by using the JSON-RPC backend (section 3).
- **central-wheel.co.uk** product pages, **rswracing.com**, **easyr.com.au**: 18-byte "local_rate_limited" responses that persisted after waiting about 90 s.
- **schrems.org**: Cloudflare challenge.
- **ADVrider** Kezza DR650 rim/Tubliss thread: bot check.
- **Stock triple-clamp offset**: DR650 offset searches, a German Gabelversatz query, RSW / Ride Engineering / Xtrig and RSW DR650 clamp pages (Wayback) gave only bar-mount offsets. A husaberg.org hit was about the Husaberg 650.
- **Exhaust header OD** (FMF, Pro Circuit, White Brothers, Yoshimura, Leo Vince, Sebring, Remus, Akrapovic, SuperTrapp, Big Gun, Doubletake, Sudco): not researched. The search budget ran out first. Needs a follow-up run.

---

## 7. Recommended updates to dimensions.json keys (NOT applied)

Existing keys:

1. `suspension.rear.shock.eye_to_eye` (455.0): keep the value. Change `source.url` to https://www.teknikmotorsport.com/46su96-t4115-tr-suzuki-dr650-se-rear-shock and add raw `/home/pegi4/Documents/motors3d/research/dr650se/raw/followup-verify-teknik-xperience-live/46su96-t4115-tr-suzuki-dr650-se-rear-shock.html`. Change the fitment note from "1995-2026" to "TracTive: Model Year 1996-2000". Add corroboration: Öhlins SU602 455.0 (+0/−12), YSS TÜV 450-460, YSS MZ456-460TRL-10 455-465.
2. `suspension.rear.shock.stroke` (126.0): keep. Add a note on the spread: 123 stock (Teknik), 126 TracTive, 128 Öhlins.
3. `suspension.rear.shock.eye_to_eye.stock` (456), `suspension.rear.shock.stroke.stock` (123), `suspension.rear.shock.shaft_od.stock` (14), `suspension.rear.shock.body_id.stock` (40): keep the values. Add the raw paths `/home/pegi4/Documents/motors3d/research/dr650se/raw/followup-teknik-stockdata/dr650se-2019-pgnum4.html` and `/home/pegi4/Documents/motors3d/research/dr650se/raw/followup-verify-teknik-stockdata-years/`. Add a caveat that the same shop block gives fork travel 240 mm against OEM 260.
4. `brakes.rear.disc_id` (118): set `verified: true`. Change the source to Stopp DBRSDR696 (https://www.s3performance.com.au/disc-rotor-rear-dr650-96-08/DBRSDR696, raw `/home/pegi4/Documents/motors3d/research/dr650se/raw/followup-s3performance-dbrsdr696/page.html`). Also update MODELING-SHEET row "Rear brake disc (550A)": remove "**unverified**" and add PCD 0.142.
5. `brakes.rear.disc_thickness` (4.5, OEM): keep. Do not replace it with the Stopp 4 mm.

New keys (all `aftermarket-spec` unless stated):

6. `suspension.rear.shock.nitrogen_pressure.stock` = 142 psi (Teknik stock block).
7. `suspension.rear.sag.standard` = 85 mm (Teknik stock block; Cogent manual agrees).
8. `suspension.rear.shock.shaft_blank_length` = 230 mm (Teknik OEM-replacement shaft SKU 22-004-38). Note that this is the blank length, not the exposed length.
9. `suspension.rear.shock.upper_eye_id` = 10 mm (YSS; consistent with OEM bolt M10 × 48 in `suspension.rear.shock.mount_bolt`).
10. `suspension.rear.shock.lower_clevis_width` = 30 mm (YSS replacement). Mark it as not OEM-confirmed until the SM p.5-53 exploded view is checked.
11. `brakes.rear.disc_bolt_circle` = 142 mm (Stopp DBRSDR696).
12. `brakes.rear.disc_bolt_hole` = 8 mm (Stopp). Note that the meaning (hole or bolt size) is ambiguous.
13. `wheels.front.spoke_count` = 36 and `wheels.rear.spoke_count` = 36 (Cross-Center 50-0213 / 50-0235).
14. `wheels.front.spoke.size` = 3.6 mm gauge, 18 × 225 outer + 18 × 227 inner; `wheels.front.spoke.nipple` = 7.0 × 20 (Cross-Center 50-0213, OEM ref 55320-31D00).
15. `wheels.rear.spoke.size` = 4.0 mm gauge, 18 × 161 left + 18 × 171 right; `wheels.rear.spoke.nipple` = 7.6 × 20 (Cross-Center 50-0235, OEM ref 65320-32E00).
16. `engine.piston.compression_height` = 28.70 mm (Wössner 8591, aftermarket; "DR 650 SE 1996-2009"). Optionally add `engine.piston.pin_id` = 17 and `engine.piston.pin_length` = 55.5 from Wössner pin WP024-SP, marked as aftermarket.
17. Optional: `fitment_guard.rear_shock.pre_se_eye_to_eye` = 385 mm (DR650 1990-95, SP41-45; Öhlins SU106, Works Performance, Bitubo, YSS TÜV). Record it only to stop wrong-year data being used.

Keep as unknown or estimated: `engine.conrod` centre distance, cylinder tilt angle, exhaust header OD, and stock triple-clamp offset (only `geometry.fork_offset_total.derived` = 69.1 mm).

Optional derived check, my own arithmetic and not from any source: the average rear linkage ratio is 260 / 123 ≈ 2.11 (OEM wheel travel / stock shock travel). It can be used to sanity-check the linkage pivots when placing the shock in the model.
