# Husqvarna Vitpilen 401 (Gen 1 2018-2023, Gen 2 2024+): sources

**Scope:** the Husqvarna Vitpilen 401 street single. There are two generations:

- **Gen 1** (MY2018-2023) uses the 373 cc KTM 390 Duke LC4c engine (89 × 60 mm, primary 30:80), a trellis frame, spoked 17" wheels and a header → cat → under-engine premuffler → short right-side silencer.
- **Gen 2** (MY2024+) uses the new 399 cc engine (89 × 64 mm, primary 33:86), cast wheels and a one-piece under-engine silencer that exits on the right.

The Svartpilen 401 sibling is covered only where it differs. Both are built by Bajaj (Chakan, India) for Pierer/KTM.

All downloads are in `raw/` (gitignored). They were read only as data, with `python3 -I` scripts kept in `_scripts/`. Nothing was logged into, bought or captcha-solved.

The **verified** rule in the JSON files is that the same value is printed in at least two independent OEM documents. Two owner's-manual editions from different years count as two documents, as do the web spec table and RDW.

## A. Documents found

### OEM owner's manuals (official, free; Husqvarna "user manuals" JSON API)
Listing API: `https://www.husqvarna-motorcycles.com/en-si/service/user-manuals/_jcr_content/root/responsivegrid_1_col/bikemanuals.manuals.json?modelName=Vitpilen%20401%20<year>`. PDFs are at `https://azwecdnepstoragewebsiteuploads.azureedge.net/<file>.pdf`.

| id | file | edition | pages |
|---|---|---|---|
| OM18 | `18_3402206_en_OM` | 2018 Vitpilen 401 EU | 252 |
| OM19 | `19_3402278_en_OM` | 2019 | 256 |
| OM20 | `20_3402397_en_OM` | 2020 | 273 |
| OM21 | `21_3402476_en_OM` | 2021 | 273 |
| OM22 | `22_3402597_en_OM` | 2022 | 140 |
| OM23 | `23_3402689_en_OM` | 2023 EU/GB/JP/ASEAN | 140 |
| OM24 | `24_3402764_en_OM` | 2024 EU (Gen 2) | 149 |
| OM24US | `24_3402765_en_OM` | 2024 US | 153 |
| OM25 | `25_3402857_en_OM` | 2025 | 150 |
| BA26 | `26_3402936_en_BA` | 2026 (new BA layout) | 161 |
| OMS18 | `18_3402208_en_OM` | Svartpilen 401 2018 (sibling) | 261 |
| OMS24 | `24_3402768_en_OM` | Svartpilen 401 2024 (sibling) | 151 |

- Text layers are in `text/<file>.txt`. The technical-data chapters are cut out with page tags into `text/om-techdata/` (`_scripts/om_techdata.py`).
- Page references are PDF page numbers. The printed page number is the PDF page minus 2.
- An unofficial watermarked copy of the 2018 US OM, from a dealer site, is in `raw/om/om2018-us-3402207en.pdf`. It was used only to cross-check the EU fork-spring typo.

### OEM parts catalogue (dealer fiche reproductions, c8software partFinder)
| id | URL | role |
|---|---|---|
| C8-WCM-2018-VIT | https://westcoastmotorcycles.com.au/partFinder/fiche/husqvarna/2018/vitpilen-401-eu | primary BOM, MY2018-19 (44 assemblies, 900 rows) |
| C8-HV-2018-VIT | https://c8software.com.au/bikeshop/huntervalley/partFinder/fiche/husqvarna/2018/vitpilen-401-eu | independent second site for MY2018 |
| C8-WCM-2020-VIT | …/2020/vitpilen-401-eu | primary BOM, MY2020-23 |
| C8-WCM-2023-VIT | …/2023/vitpilen-401-eu | cross-check |
| C8-WCM-2024-VIT | …/2024/vitpilen-401-eu | primary BOM, Gen 2 |
| C8-HV-2025-VIT | Hunter Valley …/2025/vitpilen-401-eu | cross-check; this dealer hides non-stocked rows (378 of ~866 rows shown) |
| C8-WCM-2018-SVA / C8-WCM-2024-SVA | …/2018 and 2024/svartpilen-401-eu | sibling differences |

The diagrams are copied to `fiche/<ficheCode>_<slug>_MY<year>.png` (129 files). The parsers are `_scripts/parse_c8.py` → `parts/` → `_scripts/build_parts.py` → `parts.json`.

### OEM brochure, web and type approval
| id | what | where |
|---|---|---|
| MF24 | "Vitpilen and Svartpilen range 2024: Media information" (EICMA folder, 11 pp) | https://husqvarna-motorcycles.com/language-masters/en/bikefolders/2024-eicma/Husqvarna-Vitpilen-Svartpilen-Folder.pdf (`raw/brochure/`) |
| WEB21 / WEB23 / WEB25 | official model pages with spec tables | husqvarna-motorcycles.com …/vitpilen-401-2021 / -2023 / -2025.html (`raw/hqv-web/`) |
| NEWS20 | "MY20 Vitpilen and Svartpilen range available" (silver and bronze accents, bolt-on subframe) | `raw/hqv-web/news-2020-available.html` |
| NEWS-AKRA | "Customise Vitpilen and Svartpilen models with the Akrapovič Slip-on line" | `raw/hqv-web/news-akrapovic-silencers.html` |
| PRESS | official side, perspective and detail product images (918×629) per model year | `raw/press/`, copied to `references/` |
| RDW | Dutch vehicle register open data: datasets `m9d7-ebf2` (vehicles) and `8ys7-d773` (power, noise) | `raw/rdw/` (429 Pilen records; 238 power/noise records) |

### Secondary data
- **Dyno charts.**
  - Gen 1: Motorcyclist, "2018 Husqvarna Vitpilen 401 Dyno" (https://www.motorcyclistonline.com/2018-husqvarna-vitpilen-401-dyno-run/).
  - Gen 2: Cycle World, "How Much Power Does the 2024 Husqvarna Vitpilen 401 Make?" (https://www.cycleworld.com/bikes/husqvarna-vitpilen-401-dyno-test-2024/).
  - Both are digitised by `_scripts/dyno_digitize.py` into `text/dyno-digitised.json`.
- **1000ps model pages** (trail 95 mm, 45 hp @ 8500, 39 Nm @ 7000 for Gen 2). These are secondary and unverified.
- **Commons images.**
  - `File:Husqvarna_Vitpilen_401.jpg`: KTM AG image donation, VRTS-confirmed, CC BY-SA 4.0.
  - `File:Husqvarna_Vitpilen_401_in_Brisbane.jpg`: CC BY-SA 4.0. The author is named on the Commons page.
  - `File:Svartpilen_401_-_San_Francisco,_CA.jpg`: CC0.

### Aftermarket (exhaust specs)
- **LeoVince** product pages (saved in `raw/exhaust-pages/lv-*`).
  - GP One 1811-4086 / 15126, LV-10 1811-4087 / 15242, LV-10 Titanium 1811-4089, LV-10 Carbon 1811-4135 and header 1812-0531 give weight, the weight difference vs OEM, dB(A) at 4,500 rpm and price.
  - The 2018-19 pages (1811-3575, 1811-3584) return a "not found" body.
- **Arrow 72631*, GPR, Mivv, Competition Werkes, Akrapovič** (OEM accessory 28105999000): dealer listings and search results only. URLs are in `sound-exhaust.json`.

## B. Derived outputs
| file | built by | content |
|---|---|---|
| `service-data.json` | `_scripts/build_service_data.py` | 511 rows: OM tech data for all 10 Vitpilen editions grouped by value (conflicts kept); RDW per type approval; web spec tables; media-folder claims; engine and chassis tightening torques (Gen 1 OM18 vs OM23, Gen 2 OM24 vs OM25) |
| `parts.json` | `_scripts/build_parts.py` | 3 BOMs (MY2018, MY2020, MY2024), 129 assemblies, 2,681 rows; colour suffix split; alternative groups; year and sibling differences; cross-checks |
| `dimensions.json` | `_scripts/build_dimensions.py` | 1,102 entries: OM, RDW and web values, catalogue sizes (967), derived values (tyre diameters, rake, trail) and photo estimates (`photo.*`) |
| `colours.json` | `_scripts/build_colours.py` (+ `colour_sample.py`) | 4 factory schemes, 24 suffix codes, 87 colour-coded parts, decals, photo hex estimates, Svartpilen differences |
| `sound-exhaust.json` | `_scripts/build_sound.py` | engine per generation (ratios, firing frequencies, digitised dyno curves), stock exhaust layout and geometry per generation, 18 aftermarket entries, 27 links-only recordings |
| `text/verify-report.json` | `_scripts/verify_update.py` | independent re-check (see VERIFICATION.md) |

## C. Page images (`pages/`)
- `om18-techdata-p221/222/228/230/231.png`: Gen 1 engine, gearbox, chassis, fork and shock tables (printed pages 219-229).
- `om24-techdata-p128/132.png` and `om25-techdata-p133.png`: Gen 2 engine, chassis and suspension tables.
- `mf24-p5/p6/p8/p9/p10.png`: media folder pages (pdf page numbers): p5 suspension, p6 brakes and wheels, p8 technology features, p9 engine/airbox/throttle body, p10 gearbox/ride-by-wire/exhaust.
- `ba26-techdata-p134.png`: BA26 chassis table with "Final drive 14:43" (added by the verification pass).
- `dyno-gen1-2018-motorcyclist.jpg` and `dyno-gen2-2024-cycleworld.jpg`: these are third-party charts, kept for internal reference only.

## D. Key facts and conflicts noticed
- **Gen 1 vs Gen 2 engine.**
  - Stroke 60 → 64 mm; primary 30:80 → 33:86.
  - Same gearbox teeth (12:32, 14:26, 19:27, 21:24, 23:22, 25:21), confirmed by both OMs and MF24 pdf p.10.
  - Idle 1,680 → 1,600 ± 50 rpm.
  - Compression 12.6 → 12.59:1. OM21 prints 12.4:1 and OM23 prints 12.54:1.
- **Gen 2 final drive (corrected by the verification pass).** OM24, OM24US, OM25 and the Svartpilen OMS24 print 15:45, but the 2026 manual BA26 prints "Final drive 14:43" (pdf p.134), matching both MY2024 dealer fiches (14T drive sprocket, 43T rear sprocket, "14Z/43Z" kit). 14:43 is now the Gen 2 value; the 15:45 in the earlier Gen 2 manuals looks like a Gen 1 carry-over.
- **Redline and limiter: no OEM figure.**
  - The shift light can be set up to 10,000 rpm.
  - Rated rpm is 9,000 (Gen 1) and 8,500 (Gen 2), derived from the RDW stationary-noise test speed (4,500 / 4,250 rpm = 50 % of rated).
  - The dyno pulls end at about 10,160 rpm (Gen 1) and 10,400 rpm (Gen 2).
- **Valve timing:** not published anywhere public.
- **Rear brake (Gen 2).** The OMs still say "single-pot". MF24 and WEB25 say twin-piston. MF24 is newer marketing text, so the conflict is unresolved.
- **Front disc side.** Gen 1 has it on the LEFT (MY21 left press photo; MF24 says Gen 2 "has been moved to the right hand side"). Gen 2 has it on the RIGHT.
- **Exhaust.**
  - Gen 1 MY2018-19: separate cat 93605008000 between the header and the premuffler, and a brushed silencer 28505083000.
  - Gen 1 MY2020-23: PIPE ASSEMBLY A 94305007031 (cat in pipe), premuffler 28105050044, black silencer 28605083033.
  - Gen 2: PIPE ASSEMBLY A 96305107000 with two O2 sensors, a one-piece under-engine premuffler assembly 96305050000 and a right outlet.
  - RDW stationary noise: Gen 1 85 dB(A) (*00) or 82 dB(A) (*01-*03) @ 4,500 rpm; Gen 2 93 dB(A) @ 4,250 rpm.
- **Fork spring rate.** OM18 EU prints 0.6 N/mm (a decimal slip). OM19 and the US OM print 6 N/mm.
- **Wheelbase.** OM gives Gen 1 1,357 ± 15.5 mm. The WEB23 table prints 1,368 for MY2023, which looks like a copy of the Gen 2 value. RDW gives 136 cm.
- **Gen 1 weight and clearance.** Weight without fuel is 148 kg (2018-19) and 151 kg (2020+). Ground clearance is 170 mm (2018-19) and 145 mm (2020+, matching the extended subframe era).
- **Gen 2 weight.** The OM prints 159.37 kg without fuel; WEB25 says 154.5 kg.
- **Supersessions between the two dealer sites (MY2018).** 10 of 858 rows differ: rear sprocket 95810051045 vs 90510051045, swingarm 90504030044 vs 28104030044BA, battery and others.

## E. Searched for but not found, or paid
| item | status |
|---|---|
| Repair / workshop manual 2018 Vitpilen 401 (347 pp, Scribd copy) | needs a Scribd login or subscription; the price is not shown without logging in; not used |
| Engine spare-parts manual 2020 (081285T, Scribd) | same |
| KTM print portal (print.ktm.com) | connection refused |
| Official spare-parts finder (dealerhub web component) | JS application; not used (the dealer fiches cover the same data) |
| Husqvarna press portal (press.husqvarna-motorcycles.com) | registration required |
| Official technical-accessories catalogue (part numbers, prices) | JS-only page; only the Akrapovič slip-on 28105999000 (+ bracket) was found, via the official news page and dealer listings |
| ktmpartspro, genuine-parts-catalogue | Cloudflare 403 / 404 |
| Valve timing, cam lift, con-rod length, airbox volume, header OD/length | not public |
| Freely licensed sound recording of the 373/399 cc engine | none on Freesound or Wikimedia Commons (Commons search partly rate-limited) |
| SC-Project / Remus products for the Vitpilen 401 | none found |
| MY2019, MY2021, MY2022 catalogues | not fetched (2019 = 2018 and 2021 = 2020 per OM and photos; 2022 ≈ 2023) |

## F. Verification method
- Values are parsed by script and kept per document, with page tags.
- Agreement across editions decides the `verified` flag.
- Then an independent pass (`_scripts/verify_update.py`, written separately from the build parsers) re-reads:
  - key numbers from the raw OM text with fresh regexes;
  - every parts row from the HTML `data-part` attribute;
  - RDW figures from the raw JSON;
  - the dyno P/T consistency;
  - LeoVince and brochure quotes.
- Results are in VERIFICATION.md.
