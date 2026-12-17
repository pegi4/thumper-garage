# Husqvarna SM 610 i.e. (MY2007-2009): sources

**Generation covered.** This is the Italian (Cagiva / MV Agusta Motor S.p.A.) Husqvarna SM 610 i.e.: a 576 cc single with Mikuni electronic fuel injection, Euro 3, sold for model years 2007, 2008 and 2009.
- **MY2007** fiche set 047 is "TE-E Dual Purpose - SM-S IE 610".
- **MY2008-09** fiche set 051 is "TE-SM IE 610". The 2008 and 2009 catalogues are identical part for part.
- **Predecessor (not this bike):** the carburettor SM 610 S (Keihin FCR-MX 41, CDI ignition, 2005-06 fiche "TE-E Dual Purpose - SM-S 610").
- **Successor (not this bike):** the SMS/TE 630 (2010 fiche).
- **No 2010 SM 610 i.e.** appears in OEM material. Some secondary spec sites list a 2010 SM 610 i.e.; that is unconfirmed.
- **TE 610 i.e.** shares the manual, engine and frame. Its values are kept only for comparison.

All downloads live in `raw/` (gitignored). They are untrusted data: they were never executed and were read only with `python3 -I` scripts in `_scripts/`.

## A. Documents found

### OEM manuals
| Id | Document | Where | Local |
|---|---|---|---|
| WM | **Workshop manual SM 610 / TE 610 I.E.**, Part No. 8000 A7918, 1st ed. 02-2007, 503 pp, IT/EN/FR/DE/ES, MV Agusta Motor S.p.A. Validity: SM 610/2007 39 kW (VIN ZCGA1AFEKP7V400000-) and 22 kW (ZCGA101AB7006000-), plus the TE 610 E equivalents | ManualsLib mirror https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html (page text layer + page background images) | `raw/manualslib-mx-wm2007/pages/p004-p503.json`, text `text/wm2007-8000A7918.paged.txt` |
| OM | **Owner's manual TE 610 i.e. / SM 610 i.e.**, 306 pp, five languages, print stamp 26-09-2007 (MY2008 issue). The fiche lists owner's manuals 8000A7920 (2007) and 8000B0836 (2008-09, NLA) | https://www.manualslib.com/manual/1072625/Husqvarna-Dual-Purpose-Te-610-I-E.html, read online: pages 8, 9, 10 (IT spec), 64, 68 (EN), 190, 191 (DE spec) | none (download needs a captcha) |
| OM06 | Owner's manual SM 610 S / TE 610 (2006 carburettor model) | factory site via Wayback, `cataloghi/15_15_3.pdf` | `raw/wayback-husqvarna-motorcycles-com/cataloghi/15_15_3.pdf` |

### OEM parts catalogue (microfiche)
| Id | Document | Where | Local |
|---|---|---|---|
| PC | c8software dealer fiche (reproduces the Husqvarna catalogue with diagrams, refs, part numbers, quantities and colour notes): **2007** TE-E Dual Purpose / SM-S IE 610 (36 assemblies, 1114 rows), **2008** TE-SM IE 610 (35 / 1129), **2009** TE-SM IE 610 (35 / 1129). The 2005 and 2006 carburettor index pages were saved for comparison | https://www.huntervalleymotorsports.com.au/c8/husqvarna/2009/te-sm-ie-610/ (and the /2008/, /2007/te-e-dual-purpose-sm-s-ie-610/ pages; images from c8software.com.au) | `raw/c8-huntervalley/<year>_<model>/*.html + img/`; parsed `parts/c8-2007/2008/2009.json`; diagrams `fiche/` (71 jpg) |

The official parts catalogue 8000B0835 (2008) is paid (see section E).

### OEM brochures and factory web pages (Wayback)
| Id | Document | Local |
|---|---|---|
| BR08 | 2008 Supermotard brochure EN ("Folder SM ING", Nov 2007). Contains a spec table, a studio left/right side view and close-ups | `raw/wayback-husqvarna-motorcycles-com/cataloghi/22_29_3.pdf`; images `references/brochure2008-sm-en/img-000..014.jpg`; pages `pages/brochure2008-sm-en-*.png` |
| BR08de | 2008 enduro/dual-purpose brochure DE (TE 610 i.e. data, throttle body 42 mm) | `.../cataloghi/20_25_3.pdf` |
| - | 2008 range poster | `.../cataloghi/21_27_3.pdf` |
| - | 2005-06 image brochures (carburettor generation) | `.../cataloghi/9_8_3.pdf, 11_11_3.pdf, 12_12_3.pdf, 13_13_3.pdf`, `i_/z_*.jpg` |
| - | 2006 brochure (image-only) and 2001 SM 610 S spec sheet (predecessor) | `raw/wayback-husqvarna-it/8_7_3.pdf`, `sm610s.pdf` |
| WEB08 | Official SM 610 i.e. model page EN + IT. Archived 2008-03-27 and 2009-01-17. Covers the 2008 changes, colours, Mikuni EFI, closed-loop lambda and Euro 3 catalyst | `raw/wayback-husqvarna-motorcycles-com/ver__vti_g5_41_*.html`, `ver__vti_g3_41_*.html` |
| PROMO | Factory promo price pages: "SM 610IE 2008 ROSSO/BIANCO" list price EUR 7,920; "SM 610IE 2008 NERO" EUR 8,019; TE 610 2009 EUR 7,482 | `raw/wayback-husqvarna-motorcycles-com/_vti_g3_SM610IE*.html`, `_vti_g3_TE610*.html` |

### Aftermarket and shops (exhaust specs, paid-document prices)
- GPR product pages (sixty61.com, gprexhaustsdirect.com) and m4tuning (Virex); URLs are in `sound-exhaust.json`.
- emanuals.com product pages, saved as `raw/shops/p1-p4.html`, used for prices.

## B. Derived outputs
| File | Content |
|---|---|
| `parts.json` | MY2009 (= MY2008) BOM: 35 assemblies, 1129 rows (1023 apply to SM 610), 1191 SM pieces, 990 unique part numbers. Year flags compare by part number within the assembly (2007 refs were renumbered). `yearDifferences` lists 17 assemblies that differ 2007 → 2008. Built by `_scripts/build_parts.py` from `parts/c8-*.json` (`_scripts/parse_c8.py`) |
| `service-data.json` | 302 rows (296 verified), with WM page + pdf page, OM / brochure / fiche cross-references. Torque tables parsed by `_scripts/parse_torques.py` → `text/wm2007-torques.json`. Built by `_scripts/build_service_data.py` |
| `dimensions.json` | 359 entries: 64 OEM manual/brochure figures (incl. the 12-point factory frame-check table), 270 catalogue-printed dimensions (`cat.*`), 3 derived, 22 photo estimates (verified false). Built by `_scripts/build_dimensions.py` |
| `colours.json` | 5 schemes (2007: 3, 2008-09: 2), 35 colour-allocated part numbers, 43 decal part numbers, 7 photo-estimated hex values. Built by `_scripts/build_colours.py` |
| `sound-exhaust.json` | Engine inputs for the sound simulator (SYNTH-DESIGN §11), stock exhaust layout, 11 aftermarket options (EXHAUSTS schema), 29 link-only recordings. Built by `_scripts/build_sound.py`. The `research/sounds/` files were not edited |
| `MODELING-SHEET.md` | Coordinates, sides/layout, frame-check table, assembly-diagram index |

## C. Page images (`pages/`)
| File | What |
|---|---|
| `wm2007-A15-p025_dimensions.jpg` | WM A.15: dimensioned side photos SM 610 + TE 610 (wheelbase, length, height, seat, ground clearance) |
| `wm2007-p103.jpg` | WM E.8: exhaust removal photos (front pipes, central pipe, silencer screws, O2 sensor) |
| `wm2007-p226.jpg` | WM H.27: camshaft timing (marks, no degrees) |
| `wm2007-p232.jpg` | WM H.33: balancer shaft timing |
| `wm2007-p373.jpg`, `p377`, `p378`, `p389`, `p390` | WM section M wiring diagrams |
| `wm2007-p477.jpg`, `wm2007-p478.png` | WM Y.4/Y.5: frame-check drawing (the table values are in the text layer only) |
| `brochure2008-sm-en-p10-10.png`, `-12.png`, `-13.png`, `-spec-15.png` | 2008 brochure SM 610 i.e. pages and spec table |

## D. Key facts and conflicts noticed
1. **Rear sprocket.** WM A.7 gives 15/45 = 3.000. The 2008-09 fiche lists SM rear sprockets 43T and 44T, plus 45T as "STD".
2. **Rear disc.** WM and OM give Ø220. The BR08 text gives 240.
3. **Bore.** The BR08 spec table prints 97x76.4; WM and OM give 98 (576.28 cm³ requires 98).
4. **Weight.** WM calls 142.5 kg "kerb weight, without fuel", OM calls it "dry weight", BR08 says "kerb weight".
5. **Rear tyre.** WM: Pirelli MTR 22 Diablo; OM (2008 issue): MTR 01 Diablo.
6. **Rear subframe.** WM: light alloy. OM IT: square-section light-alloy tubes. WM Y.3 calls the main frame "single-beam with double cradle closed, steel tubes".
7. **Silencer side: LEFT (resolved in the verify pass, see `VERIFICATION.md`).**
   - Un-mirrored evidence: the WM E.8 workshop photo (pdf 103), BR08 img-014 (chain, sprocket, side stand and silencer on the near side; lettering reads correctly), the WM D.15 photo captioned "Remove the R.H. side panel" (pdf 75: right side, no silencer), and the fiche exhaust diagram.
   - The right-facing studio photos (WM A.15, BR08 img-005) show the silencer *and* the chain on the near side, so they are mirrored left-side photos. Do not take side information from them.
   - The front disc and caliper are also on the LEFT (WM Y.12 text and photo, BR08 img-011).
8. **Intake union in 2007.** The 2007 fiche lists "CARBURETOR UNION TC610 KEIHIN" 8000A9603 at the cylinder-head intake ref; 2008-09 lists "MANIFOLD, INTAKE" 8000A6762. A throttle body is listed in 2007 too, so the 2007 text is probably a carry-over.
9. **Layshaft nuts.** The WM X.2 torque rows for the layshaft nuts print 70 Nm next to 0.72 Kgm / 5.2 ft-lb, an internal inconsistency.
10. **Frame-check point N** is printed +479.7. The drawing suggests a negative X.
11. **Redline.** No rev-limit value is published. The tachometer full scale / MAX ENGINE r.p.m. warning is "approx. 8250" (WM M.34). Idle is 1600 rpm (WM D.8).
12. **Power.** Only the homologation classes are documented: 39 kW, and 22 kW via an ECU variant. No OEM power or torque curve was found. The BR08 spec table has no power row.

## E. Searched for but not found, or paid
**Not found (public):**
- Valve timing degrees, valve head diameters, con-rod length, cylinder inclination, header and silencer dimensions, official power/torque curve.
- Official paint codes.
- Calibrated orthographic drawings (only the WM A.15 dimensioned photo exists).
- The 2007 factory model page (not archived).
- Homologation (COC/EG type approval) data sheet.

**Freely licensed recordings:** Freesound and Wikimedia Commons were searched; there are none for the SM/TE 610 (i.e. or carburettor). The YouTube links are listed in `sound-exhaust.json`, links only.

**Aftermarket exhaust geometry:** no maker publishes dimensions. GPR, Virex, LeoVince, Akrapovič, Arrow and Quat-D options are listed with status and URLs.

**cafehusky.com:** the exhaust dB comparison thread covers the TE 510 only.

**Paid, not bought:**
| Item | Seller | Price (listing, 2026-12) |
|---|---|---|
| 2007 SM-TE 610 i.e. workshop repair manual (PDF) | emanuals.com `2007-husqvarna-sm-te-610ie-workshop-repair-manual.html` | subscription: USD 33/month or USD 197/year (no per-document price; corrected in verify pass) |
| 2008 SM 610 / TE 610 i.e. workshop service manual (PDF, 503 pp; same content as WM) | emanuals.com `2008-husqvarna-sm-610-te-610ie-workshop-service-manual.html` | subscription: USD 33/month or USD 197/year |
| **Parts catalogue 8000B0835 SM/TE 610 2008** (PDF) | emanuals.com `8000b0835-sm-te-610-2008-husqvarna-husky-parts-catalogue.html` | subscription: USD 33/month or USD 197/year |
| SM/TE 610 i.e. 2008 service repair manual (PDF) | emanuals.com `husqvarna-sm-te-610ie-2008-service-repair-manual.html` | subscription: USD 33/month or USD 197/year |
| 2006 TE610/SM610 owner's manual (PDF) | emanuals.com `2006-husqvarna-te610-sm610-owners-manual.html` | price not captured |
| Printed reprint of the 2007 workshop manual | eBay listing https://www.ebay.co.uk/itm/145705205877 | price not captured (page blocked) |
| ManualsLib PDF download of WM/OM | manualslib.com | free but needs a captcha (not done) |

## F. Verification method

**An adversarial verification pass was run on 2026-12-17.** The results and corrections are in `VERIFICATION.md`; the script is `_scripts/verify_update.py`. In short:
- the silencer side and front-caliper side are resolved as LEFT;
- the parts `qty` field is the diagram count ("# On Img"), not a per-vehicle quantity;
- 41 rows carry KTM-era supersession numbers;
- the emanuals prices are subscriptions, not per-document prices;
- the Virex listing is a dead link;
- the OM has no rake, trail or steering-lock rows.

- **Workshop manual values.** Each was read in at least two languages on the same page (IT + EN columns), and cross-checked against the OM spec table where the OM has the value. Those rows are marked `verified: true`.
- **Part numbers.** These are parsed from saved dealer HTML. MY2008 vs MY2009 was compared row by row (identical). MY2007 was compared by part number per assembly, because refs were renumbered.
- **Estimates.** Photo estimates and unresolved items are marked `verified: false`.
