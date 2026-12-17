# Tomos two-wheeler lineup (Tomos d.o.o., Koper, 1954-2019)

Compiled by the `tomos-lineup` research task on 2026-12-17. Machine-readable twin: [`lineup.json`](lineup.json) (built by `_scripts/build_lineup.py`; this file is rendered from it by `_scripts/render_lineup_md.py`).

**Counts:** 106 lineup entries in 8 families; 453 sourced facts (393 verified in a factory document or the TMS museum book); 39 sources.

Rules followed: public sources only; every value in `lineup.json` carries `src` + `loc` + `quote` + `tag` + `verified`. Downloads are under `research/tomos/raw/` (gitignored) and were read only with `python3 -I` scripts in `_scripts/`. An entry is one model or one tight model group as the factory documents group it (e.g. 'APN 4 K / KS'); market-only renames are separate entries when they have their own documents (US Bullet, Dutch 4L).

## 1. Key sources (what the lineup rests on)

| Short | Source | Why it matters |
|---|---|---|
| TMS | Brovinsky, *Motorcycles from Koper*, Technical Museum of Slovenia 2015 (dLib `URN:NBN:SI:DOC-8N2BUC8S`, PDF + text in `raw/dlib/`) | Museum history plus **Appendix of Tables**: per-model year, bore x stroke, power, gears, ignition, brakes, tyres, weight, dims for every production family 1955-1999 and the racers. Cites factory production data. Backbone of this file. |
| ARH04 / ARH17 | tomos.si 'Arhiv Tomosovih mopedov' (Wayback 2004-06-25) and 'Arhiv vozil' (2017) | The factory's own model archive 1956-1999 (model years, vmax/gears, cc, power, mass). Same list later copied by the Dvotaktol club. |
| KOK:* | Tomos leaflets digitised by Osrednja knjižnica Srečka Vilharja Koper on dLib.si (free access; ~40 items incl. outboards, saws) | Primary factory spec blocks: APN 6 1986 (T-01-038-SL), APN 4 M/MS, 1976 range brochure (CR, power, rpm for APN 4, A3, NT, 15 SL, Sprint, Cross, E90, Tricikel), Colibri (Giugiaro), A3 1984-87 EN/NL/IT, BT 50 1985, BT/ATX 1988, Cross 1973/78, 14 TL 1980, PTT 77. |
| SI-web / NL-web | tomos.si menus and model pages 2003-2018; tomos.nl 2005-2016 (Wayback) | Late range: which names existed when, with factory spec tables (Alpino 45, Hip Hop, Flexer, Racing, Revival TS, Streetmate, E-lite...). |
| Myron | Myron's Mopeds US VIN/model-code table | US model names and years (A3, A3E, A35, A55; Bullet, Targa, Sprint, Arrow, Streetmate...). |
| P66 / P66U | Puch66 club history; Puch66-Utrecht frame/type-approval list | Dutch line (Standaard, Silverstreak, 2L/3L, 4L, Sprint, S1, APN-6 NL) and NL type-approval numbers. |
| slwiki / enwiki / bikez / fan / forum | Wikipedia, bikez.com, tomosmotorji, tomosforum.nl | Secondary; used for gaps only and flagged `verified:false`. |

## 2. Company timeline (sourced)

| Date | Event | Source |
|---|---|---|
| 16/27 Jul 1954 | Tomos founded (Sežana district decision; name TOMOS first in a council decision of 27.7.1954) | slwiki_tomos |
| 1954 | Licence contract with Steyr-Daimler-Puch signed by first director Franc Pečar; contract range: MS 50 moped, RL 125 scooter, 250 SG / SGS motorcycles. Factory moved to Koper (5 Oct 1954, sl.wiki) | TMS ch.1-2; slwiki_tomos |
| 1955 | Production starts in Koper; first vehicle a Puch SG 250; 137 SG 250 + 124 RL 125 + 100 mopeds built | TMS ch.1 |
| 1956 | SV 175 added; 1,721 mopeds, 615 motorcycles, 532 scooters built; Moto Guzzi-licence Herkul tricycle 1956-61 (310 units) | TMS ch.1-2 |
| 1959 | Factory opened by Tito; >17,000 Colibris, first export (1,750 to Sweden); Citroën assembly contract 21 Jul 1959 | slwiki_tomos; TMS ch.2, p.20 |
| 1961 | Colibri T 12 shown at Belgrade fair; 1966: 31,950 T12 = 70.2 % of moped output | TMS p.20-21 |
| 1966 | Tomos Nederland (ex-NV Vedezo, importer since 1960) starts production in Epe | puch66_history; enwiki_tomos |
| 1967 | Supply contract with Anker Laura (NL) -> Tomos Automatic | TMS p.28 |
| 1969 | Own 'new generation' engine in production (Colibri 14V) | TMS p.26 |
| 1970-73 | A3 Automatic documented 1970 (Klement Vuga), Automatic 1 then A3 in 1973 | TMS p.30-31 |
| 1972 | A-OS / A-ON 'cycles with auxiliary motor' -> APN line | TMS p.31-32 |
| 1974 | Tubular 'C' frames on road models; 15 Sprint announced | TMS p.34 |
| 1975-79 | 90 Electronic (announced Zagreb 1975, ended 1979); US distribution from 1975-76 | TMS p.37; myrons_vin |
| 1981 | APN 6, first of the modernised range | enwiki_tomos; slwiki_apn6 |
| 1985-88 | BT 50 (1985), ATX 50 C and CTX 80 (1988) | TMS tables |
| 1989 | Giugiaro-styled Colibri automatic | TMS Table 5; KOK |
| 1998 | Company joins Hidria group; Flexer launched | slwiki_tomos; ARH04 |
| 2005 | EICMA: Street Soul prototype; Post Expo Paris: Hip Hop | tomos_si_home_2006 |
| 2011 | E-lite electric scooter; Nitro/Twister scooter line | tomos_si_home_2011 |
| 2013 | Last year Tomos USA sold mopeds (2014-16 no US importer; 2017-18 return) | myrons_vin |
| 23 Nov 2015 | Sold to MPO Moto d.o.o., Celje | slwiki_tomos |
| 2018 | Last factory web range: Flexer, Standard, Luxe, Sprint Sport, Quadro, Classic, Roadie, Racing TT, Funtastic, Alpino, Hip Hop, Flexer Delivery, E-lite | tomos_si_home_2018 |
| 3 Jan 2019 | Bankruptcy proceedings opened (end of production). Later brand owner (e.g. 'Tomos Worldwide B.V.') NOT verified | slwiki_tomos; enwiki_tomos |

## 3. Model families (research and modelling order)

| # | Family id | Members | Engine | Frame | Why this priority |
|---|---|---|---|---|---|
| 1 | `apn` | 13 | Tomos 'new generation' 49 cc 2T, 38 x 43 mm, fan-cooled, 4-speed foot shift; 1.84-1.85 kW @5000 (APN 4M-6S); late versions CDI + Dell'Orto PHVA 14 | welded steel-sheet (pressed) spine frame of Puch MS 50 lineage; APN 6 new frame; APN 6S improved frame and swing-arm | User's flagship (APN-6). One engine and one frame concept spanning 45 years: A-ON -> APN 4 (H/K/KS/M/MS) -> APN 6 -> 6S -> Alpino -> Alpino 45 / Hip Hop. Best primary data in this pass: factory 1986 APN 6 leaflet and APN 4 M/MS tech table (CR, torque, suspension travel), TMS Table 4, factory archive, parts catalogues APN 4 / 4 H / APN 6 / Alpino + 'Tehnično navodilo Tomos APN 6' on dvotaktol. Tuning culture documented (TMS p.32: young owners 'often re-tuned them in their garages to increase their power'). |
| 2 | `automatic_a3` | 21 | Anker Laura 48 cc (1968-77); then Tomos A3 49 cc 38 x 43 (2 centrifugal clutches, 2-speed automatic), A3E, A35 (Colibri-improved, reed), Colibri ('A5') | Automatic 1: tubular; A3: welded sheet-metal frame incl. tank; Colibri/Targa/Sprint: new tubular / panelled frames | The automatic family sold in YU, NL, IT and the US ('Bullet'/Targa/Sprint), 1968-2006. Many documents (TMS Table 5, factory leaflets 1984-87 EN/NL/IT, A3 parts catalogue + 'Navodilo za popravilo agregata Tomos A3', US VIN tables). Big tuning aftermarket (tomoshop lists A35/A52 65 cc 44 mm and 70 cc 45 mm cylinders). |
| 3 | `colibri_puch` | 12 | Puch MS 50 / VS 50 licence 49 cc 38 x 43, fan-cooled, 2- or 3-speed hand (twist-grip) shift | welded steel-sheet (pressed) frame, 23" wheels (Scooter 12") | Origin of Tomos and the T12 - most popular moped in 1960s Yugoslavia (31,950 built in 1966). Very well documented: TMS Table 2, factory archive, 1959 repair manuals, 1960-65 owner's manuals, Colibri parts catalogues SLO/ENG, special-tool catalogue 1964. |
| 4 | `t14_t15` | 16 | Tomos new-generation 49 cc 38 x 43, 4-5-speed foot, forced (14, 4L) or ram-air (15, Sprint) cooling, 3-6 hp; 90 cc 48 x 48 (E90) | pressed-steel (14V-15 SL) then tubular 'C' frames from 1974 (14 TLC, 15 Sprint, 15 SLC, E90) | The sporty 1970s Tomos (15 SL 85 km/h, 122 hp/l; Sprint with thyristor ignition; 90 Electronic) and the Dutch 4L, the most popular NL Tomos. Same engine core as APN, so most engine geometry is shared with family 1. Docs: TMS Table 3, archive, 14TL/15 SLC/15 Sprint/90 Electronic parts catalogues, 15 SL owner's manual, 1976 range brochure, E90 wiring diagrams. |
| 5 | `bt50_ctx` | 8 | new-generation 49 cc 38 x 43, 5-speed (Cross: competition timing); CTX 80: 80 cc from 90 Electronic | Cross 50 Junior tubular frame (Janez Imperl), developed for AT/ATX/BT; CTX square tube | Enduro DNA that fits the app (big-single enduros already in the garage): CTX 80, ATX 50 C, Cross 50 Junior. Workshop manual 'Navodilo za popravilo Tomos AT 50, BT 50, ATX 50, NTX 50' and 'Navodilo za popravilo Tomos CTX 80', parts catalogues BT 50 N/S, ATX 50c, ATX/NTX 50 UK, CTX 80, Cross 50 Junior; factory leaflets 1973/78/85/88. |
| 6 | `automatic_modern` | 18 | A52 / A55 49 cc 2-speed automatic with oil pump (Colibri/A35 descendants) | tubular 16" (Flexer, Standard, Luxe, Quadro, Classic XL), 12" wide-tyre (Youngst'R, Funtastic, Racing), 16-17" retro (Revival, Streetmate, Sprint) | Final Koper/Epe range, sold to 2018 (NL, SI, US). Factory web pages (2005-2018) with spec tables; parts catalogues for Flexer, Classic XL, Quadro, Racing, Standard 25 XL, Streetmate 45, Youngstr XL, Revival TS 45 on dvotaktol. Lower 'original look' interest, but easy wins. |
| 7 | `puch_licence` | 5 | Puch 250 SG/SGS (248 cc), 175 SV/SVS (172 cc), RL 125 / SR 150 Galeb scooters; Norton 745 cc 4T twin | welded steel-sheet (SG, SV), tubular (Galeb) | Historically important first products (first vehicle 1955 = SG 250) but few documents found so far beyond TMS Table 1 and the archive; Puch's own documentation can fill engine data (licence). |
| 8 | `misc_special` | 13 | various: CVT scooters (TSR 50, Nitro/Twister - bought-in), electric E-lite, MC kids automatics, 125 4T (SE/SM), D-series racers | various | Completeness. Racing D-series (TMS Table 6) is great for 'Tomos history' content and sound (rotary-valve water-cooled 50 at 15,500 rpm). Bought-in scooters and the 125 4T line are low priority for OEM-accurate modelling. |

Per-family research folders (same file set as a big bike) should be `research/tomos/<family-id>/`, e.g. `research/tomos/apn/` with the APN 6 (1986, YU) as the first target variant.

## 4. Lineup by family

Columns: id | model | years | markets | engine (cc, bore x stroke, gears, shift, [designation]) | key factory data (P power kW (KM) or KM @ rpm, CR compression, v top speed km/h, m mass kg, tyres) | confidence | sources (short codes, §1). Full quotes are in `lineup.json`.

### 1. `apn`: APN / A-ON / Alpino - 4-speed foot-shift mopeds (1972-2017)

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `colibri_a_on` | Tomos Colibri A-ON | 1972 | YU | 49 cc 38x43, 4-sp foot | P 1,6 (2,2); v 48 km/h; m 55 kg; tyres 18" x 2.5" | high | ARH04, TMS |
| `apn_4` | Tomos APN 4 | 1973-1981 (variants to c.1984) | YU | 49 cc 38x43, 4-sp foot | P 1.84 kW / 2.5 KM / 5000; CR 6,5 : 1; v 48 km/h; m 55 kg; tyres 18" x 2.5" | high | ARH04, KOK:range_1976, TMS, slwiki |
| `apn_4h` | Tomos APN 4 H ('Hippie') | 1975 (archive also 1973, 1976) | YU | 49 cc 38x43, 4-sp foot | m 62 kg | high | TMS |
| `apn_4k_ks` | Tomos APN 4 K / APN 4 KS | 1977 | YU | 49 cc 38x43, 4-sp foot | P 1,8 (2,5) @ 5000; m ~62 kg | high | ARH04, TMS |
| `apn_4m_ms` | Tomos APN 4 M / APN 4 MS | 1981 | YU | 49 cc 38x43, 4-sp foot | P 1,84 kW pri 5000 min-1; CR 6,5 : 1; v 48 km/h; m 55 (4 M) / 61 (4 MS) kg | high | ARH04, KOK:apn4m_ms, TMS |
| `apn_6` | Tomos APN 6 | 1981-1987 | YU, NL | 49 cc 38x43, 4-sp foot | P 1,85 kW pri 5000 min-1; CR 6,5 : 1; v 48 km/h; m 55 kg; tyres 18" x 2,50" front and rear | high | KOK:apn6_1986, TMS, enwiki, slwiki |
| `apn_6_nl` | Tomos APN-6 (Dutch version) | 1981- | NL | 49 cc 38x43, 4-sp foot |  | medium | P66 |
| `apn_6s` | Tomos APN 6S | 1988-2012 | YU, SI, export | 49 cc 38x43, 4-sp foot | P 1.85 kW / 2.5 KM / 5000; v 49 km/h; m 55 kg | high | ARH04, SI-web2006, TMS, slwiki |
| `apn_6_alpino_1988` | Tomos Alpino (APN 6 Alpino) | 1988 | YU | 49 cc 38x43, 4-sp foot | P 1,8 (2,5) @ 5000; v 48 km/h; m 55 kg; tyres front 2,25" x 17"; rear 2.75" x 17" | high | ARH04, TMS |
| `alpino_45` | Tomos Alpino / Alpino 45 (2000s) | c.2006-2016 (listed on tomos.si 2009-2018) | SI, EU | 49 cc 38x43, 4-sp foot [APN-type 4-speed] | CR 10.0 : 1; v 45 km/h; m 62 kg; tyres 2.5-16'' / 2.75-16''; BxS 38.0 x 43.0 mm | medium | SI-web, SI-web2009, SI-web2016, SI-web2018, bikez |
| `hip_hop` | Tomos Hip Hop (delivery / postal moped) | 2005-2017 | SI, IT, postal fleets | 49 cc 38x43, 4-sp foot | m 80 kg; tyres 80/80-16'' / 90/80-16'' ali 2,75x16''; BxS 38.0 x 43.0 mm | medium | SI-web, SI-web2006, bikez |
| `tricikel_1976` | Tomos Tricikel (cargo tricycle) | 1976 | YU | 49 cc 38x43, 4-sp foot | P 1.8 (2.4) / 5000; CR 8 : 1; v 40 km/h; m 100 kg; tyres front 8" x 3.5"; rear 16" x 2.75" | high | ARH04, KOK:range_1976, TMS |
| `apn_7` | Tomos APN 7 (unverified) *(unverified)* | unknown | ? | 49 cc 38x43, 4-sp foot |  | low | fan |

<details><summary>Notes</summary>

- **Tomos Colibri A-ON**: First 'cycle with auxiliary motor' with the new-generation Tomos engine; created so 50 cc mopeds avoided the 1968 category-A licence. Direct ancestor of the APN range (TMS: 'their eventual successors (the APN range)').
- **Tomos APN 4** (aka APN-4, Colibri APN 4 (parts-catalogue title)): Pedal-start 'cycle with motor'; pressed-steel frame of Puch MS 50 lineage (TMS: 'the last to resemble the Puch MS 50', sl.wiki). Variants listed separately: 4 H, 4 K/KS, 4 M/MS. sl.wiki gives the whole series as 1970-1984; the TMS table gives model years 1973, 1975, (1976), 1981. Tuned 'primorska štirka' folklore (sl.wiki: 75 km/h).
- **Tomos APN 4 H ('Hippie')** (aka APN 4/4H, APN-4 H): Youth-market dress-up of the APN 4: high-rise handlebar, mirrors, seat with backrest, plastic panniers, chromed front mudguard and tank.
- **Tomos APN 4 K / APN 4 KS**: Kick-start versions of the APN 4 (K = monochrome, horn; KS = two-colour, leg shield, footrests, optional panniers).
- **Tomos APN 4 M / APN 4 MS** (aka APN-4MS): Last APN 4 generation (immediate predecessor of the APN 6; TMS: 'Tomos APN 6 is the successor of Tomos APN 4M'). Leaflet tech table is the best primary APN-engine data found so far (CR 6.5:1, torque, suspension travel).
- **Tomos APN 6** (aka APN-6, APN6): FLAGSHIP. First product of the modernised 1980s range (en.wiki). New frame, seat, front mudguard, 4 l tank vs APN 4 M (TMS). 1986 leaflet T-01-038-SL gives the full spec block. Carburettor: Bing 12 on early, Dell'Orto 14-12 on later bikes (sl.wiki, unverified). Compression: factory leaflet 6,5:1 vs sl.wiki 5.5:1 (use the leaflet).
- **Tomos APN-6 (Dutch version)**: Dutch-market APN-6 differs from the Slovenian bike in bottom bracket/pedal crank and tank ('trapas, tank') - puch66. Built/assembled for Tomos Nederland (Epe). Exact differences and type-approval number still to find.
- **Tomos APN 6S** (aka APN-6S, APN 6 S): S version: rear-view mirror, stitched seat, new front forks and rear suspension, improved frame and swing-arm, square headlight (model 1996: 5.8 l tank, 17" wheels 2.25/2.75). Exhibited by Tomos at Post Expo Paris 2005 together with Flexer and Hip Hop.
- **Tomos Alpino (APN 6 Alpino)** (aka APN 6 Alpino, APN 6S Alpino): Differs from APN 6S by new mudguard design, headlight and 4 l tank (TMS). Owner's manual 'Navodilo za uporabo Tomos APN 6S Alpino' on dvotaktol.
- **Tomos Alpino / Alpino 45 (2000s)** (aka Alpino 45, APN 6 Alpino): Late APN-6 derivative sold until the end ('Tomosov najbolj avanturistični model', limited series 2014). 2012 factory page: Dell'Orto PHVA 14, CDI, CR 10.0:1 (geometric? APN 6 leaflet says 6.5:1 - different measuring convention or later head). The 2018 page shows 'available only with an automatic generator' and copies automatic data - do not use the 2018 table.
- **Tomos Hip Hop (delivery / postal moped)** (aka Hip Hop 45, Hip-Hop, A8 Hip Hop PTT): Delivery moped launched at Post Expo Paris, Oct 2005; listed under 'Dostavna vozila'. Engine data identical to Alpino 45 (38x43, CR 10:1, PHVA 14, CDI, 4-speed foot) - APN-type engine in a delivery chassis. Parts catalogue title 'Tomos A8-HIP HOP PTT'.
- **Tomos Tricikel (cargo tricycle)** (aka Tomos Tricycle): THREE-WHEELER (cargo platform 1000x1000 mm, 150 kg load). Same 1.8 kW @5000 rating as APN 4 - APN-type engine. Out of scope for two-wheeler modelling but kept for completeness.
- **Tomos APN 7 (unverified)**: Name appears only on a fan site menu and an sl.wiki reference list. Not in the factory archive or TMS tables. Verify before use.

</details>

### 2. `automatic_a3`: Automatic A3 / A35 / Colibri - 2-speed automatic mopeds (1968-2006)

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `automatic_t_tt` | Tomos Automatic / Automatic T / TT (Anker Laura) | 1968-1970 | YU | 48 cc 40x38, 1-sp automatic (centrifugal) | P 1.8 KM/4500; v 40 km/h; m 43 kg; tyres 23" x 2" & 20" x 2.25"; BxS 40 x 38 mm | high | ARH04, TMS |
| `automatic_n_nt` | Tomos Automatic N / NT | 1971-1977 | YU | 48 cc 40x38, 1-sp automatic (centrifugal) | P 1,3 (1,8) @ 4500; CR 6,7 : 1; v 40 km/h | high | ARH04, KOK:range_1976, TMS |
| `automatic_c` | Tomos Automatic C (Piaggio Ciao) *(rebadge (catalogue only))* | 1970-1971 (catalogue only) | YU (catalogue) | 49 cc, 1-sp automatic |  | medium | TMS |
| `automatic_1` | Tomos Automatic 1 | 1973 | YU | 49 cc 38x43, 1-sp automatic (centrifugal) | P 2 KM/5500; v 42 km/h; m 43 kg | high | ARH04, TMS |
| `automatic_a3` | Tomos Automatic 3 (A3) / A3K | 1973-1978 (A3K kick 1975-1978); A3 engine family to 1991 | YU, NL, IT, US | 49 cc 38x43, 2-sp automatic [A3] | P 1.5 kW / 2 KM / 5500; CR 8,5 : 1; v 45 km/h; m 44 kg; tyres 20" x 2.25" | high | ARH04, KOK:range_1976, Myron, TMS |
| `automatic_a3m_ms_ml` | Tomos Automatic 3M / 3MS / 3ML | A3M 1982; A3MS 1986; A3ML brochures 1984-1987 | YU, export (EN/NL brochures) | 49 cc 38x43, 2-sp automatic [A3] | P 1.5 kW (2 KM)/5500; v 45 km/h | high | ARH04, KOK:a3_1984_87, TMS |
| `automatic_a3s_l_sl` | Tomos Automatic 3S / 3L / 3SL | 1989 | YU, export | 49 cc 38x43, 2-sp automatic [A3] | v 48 km/h; tyres 17" x 2.25" | high | ARH04, TMS |
| `automatic_a3_it` | Tomos Automatic A3 (Italian market: GB, BS, BK, AR, AL, S, N) | 1987 brochures; A35 50 BS/BK/AL later | IT | 49 cc 38x43, 2-sp automatic [A3 / A35] |  | medium | KOK:a3_1984_87 |
| `automatic_a3_nl` | Tomos A3 B / A3 DG 'Disco' (Dutch snorfiets/bromfiets) | 1980s (leaflet undated) | NL | 49 cc 38x43, 2-sp automatic [A3] |  | medium | KOK:a3_nl |
| `s1_nl` | Tomos S1 (Dutch snorbrommer) | late 1970s (short-lived) | NL | 49 cc, 1-sp automatic |  | low | P66 |
| `us_a3_automatic` | Tomos A3 Automatic (US: A3SP / A3GM / A3SL) | 1975-1978 | US | 49 cc 38x43, 2-sp automatic [A3] |  | medium | Myron |
| `us_bullet` | Tomos Bullet / Silver Bullet / Golden Bullet / Bullet TT / Golden Bullet TTLX (US) | 1979-1993 | US | 49 cc 38x43, 2-sp automatic [A3 -> A3E (1989-91) -> A35 (1991-93)] |  | medium | Myron, TMS |
| `colibri_1989` | Tomos Colibri (Giugiaro design, automatic) | 1989-1997 | YU, SI, US (A35 Colibri 1991-95) | 49 cc 38x43, 2-sp automatic [A5 (sl.wiki) / A35 Colibri (US)] | P 1.8 kW (2.4 KM)/5200; v 49 km/h; m 57 kg; tyres 16" x 2.25" | high | ARH04, KOK:colibri_giugiaro, TMS, slwiki |
| `targa` | Tomos Targa / Targa LX | US 1994-2002; YU/SI 1997-1998 (archive) | US, SI, EU | 49 cc 38x43, 2-sp automatic [A35] | P 1,8 (2,4) @ 5200; v 49 km/h; m 51 kg; tyres 16" x 2.25" | high | ARH04, Myron, TMS |
| `sprint_a35` | Tomos Sprint (A35) | US 1993-2006 | US, EU | 49 cc 38x43, 2-sp automatic [A35] | m 51 kg | medium | Myron, TMS |
| `st_lx_a35` | Tomos ST / Tomos LX / LX Limited (A35, US) | 2003-2006 | US | 49 cc 38x43, 2-sp automatic [A35] |  | medium | Myron |
| `tt_classic` | Tomos TT Classic | 1998-1999 | US, YU/SI | 49 cc 38x43, 2-sp automatic [A35] |  | medium | Myron, TMS |
| `classic_1999` | Tomos Classic | 1999 (NL 'classic' page 2005) | SI, NL | 49 cc 38x43, 2-sp automatic [A35] | P 1,8 (2,4) @ 5200; m 51 kg | high | ARH04 |
| `revival_a35` | Tomos Revival (A35) | 2002-2004 | US, SI | 49 cc 38x43, 2-sp automatic [A35] |  | medium | Myron, SI-web2003 |
| `funky_a35` | Tomos Funky (A35, unverified) *(unverified)* | c.1994 | ? | 49 cc 38x43, 2-sp automatic [A35] |  | low | slwiki |
| `tx50_super_tom` | Tomos TX 50 / Super Tom (off-road automatic) | TX50 1997-98; Super Tom 1998-2002 | US, EU | 49 cc 38x43, 2-sp automatic [A35] |  | low | Myron |

<details><summary>Notes</summary>

- **Tomos Automatic / Automatic T / TT (Anker Laura)** (aka Automatic, Tomos Laura, M48 (NL name)): Assembled from imported parts: Anker Laura engine (Dutch), Piraci (IT) frame; 23" and 20" frame sizes. T has front carrier; TT and N also a basket.
- **Tomos Automatic N / NT**: Laura-engined Automatic with Tomos front forks; NT has a 5.4 l tank mounted at the front. The only non-Tomos engine in the 1973 catalogue (TMS).
- **Tomos Automatic C (Piaggio Ciao)**: Piaggio Ciao shown in Tomos 1970-71 catalogues under the name Automatic C; never seen on the local market (TMS).
- **Tomos Automatic 1** (aka A1): Stop-gap: new Tomos (Klement Vuga) engine in single-speed form, in an adapted tubular frame of the older Automatic, while the A3 pressed-steel frame line was tooled up.
- **Tomos Automatic 3 (A3) / A3K** (aka A3, Automatic 3, A3K, A3 Automatic): In-house design by Klement Vuga (documentation 1970). Two centrifugal clutches, two sprocket pairs; 2nd gear engages at 15-25 km/h depending on version. New welded sheet-metal frame incorporating the tank; production line with automatic frame welding 1973. A3 still in the range at the start of the 2000s (TMS). US engine years 1974-1991 (Myron's).
- **Tomos Automatic 3M / 3MS / 3ML** (aka A3M, A3MS, A3ML, Automatic 3 ML): A3M: fixed handlebars, banana saddle with under-seat tool storage; export A3MS: improved forks, direction indicators, speedometer. English/Dutch leaflets 1984-87 for A3 M, A3 MS, A3 ML.
- **Tomos Automatic 3S / 3L / 3SL** (aka A3S, A3L, A3SL): A3S: new front fork and square headlight; A3L = export A3MS without carrier/indicators; A3SL = export A3MS with alloy wheels and panniers. 17" x 2.25" tyres. Basis of 'Standard' (TMS).
- **Tomos Automatic A3 (Italian market: GB, BS, BK, AR, AL, S, N)** (aka Automatico A3, A35 50 BS): Italian-language 1987 leaflets list A3 GB, A3 BS, A3 BK, A3 AR, A3 AL and A3 S / A3 N 'Automatico'. moto.it lists later 'A35 50 BS / BK / AL / BS limited'. Suffix meanings not yet decoded.
- **Tomos A3 B / A3 DG 'Disco' (Dutch snorfiets/bromfiets)** (aka A3 Disco, A3 DG): Dutch leaflet 'Tomos snorfiets A3 DG Disco / A3 B' with 'Rijkskeurnummer' (type approval) field. Snorfiets = 25 km/h class.
- **Tomos S1 (Dutch snorbrommer)**: Small 25 km/h snorbrommer with 12-inch wheels and an engine comparable to the A3; not a success in NL (puch66).
- **Tomos A3 Automatic (US: A3SP / A3GM / A3SL)** (aka A3SP, A3GM, A3SL): First US models; pedal start; 30/25/20 mph state versions (SP/GM/SL). US debut 1975-76.
- **Tomos Bullet / Silver Bullet / Golden Bullet / Bullet TT / Golden Bullet TTLX (US)** (aka Bullet SP/GM/SL, Silver Bullet, Golden Bullet, TT Bullet, TTLX, A3E Bullet, A35 Bullet): US A3-family line. TT Bullet (1986) was the styling basis of the later Targa LX (TMS). A3E 1989-91 incl. kick versions; A35 Bullet 1991-93.
- **Tomos Colibri (Giugiaro design, automatic)** (aka Colibri A5, A35 Colibri, Colibri 1995 (parts catalogue)): Giugiaro-styled successor intended to replace the A3 (became its contemporary). Tubular frame with centrally sprung rear, adjustable seat (45 mm height + fore-aft), folding indicators, under-seat storage, 1 % mix oil. Its engine was carried over to Targa/Sprint/Standard and, modified, to the Flexer (TMS).
- **Tomos Targa / Targa LX** (aka Targa LX, A35 Targa): Modernised A3: alloy wheels and a footrest panel covering the engine; LX/TT Classic add a dummy tank, seat and side covers for a motorcycle look. Renamed Tomos ST / LX in the US from 2003 (Myron's). sl.wiki mentions Funky and Targa versions of the A35 (1994, cat converter).
- **Tomos Sprint (A35)** (aka A35 Sprint, Sprint TT): A35 sport moped; oil-injected Sprint TT 1994-95. Continued with A55 engine from 2007 (see sprint_a55). TMS lists Sprint with Targa (51 kg).
- **Tomos ST / Tomos LX / LX Limited (A35, US)** (aka Tomos ST, Tomos LX, LX Limited): US renaming of Targa (ST) and Targa LX (LX); LX Limited 2005-06. en.wiki: 'Sprint, Targa, Targa LX ... later renamed ST and LX'.
- **Tomos TT Classic**: Targa-based, motorcycle-look version (TMS groups it with Targa LX).
- **Tomos Classic**: Factory archive's last entry (1999). Same rating as Targa LX. Later Classic XL (2011-2016) is a different, A52-era model.
- **Tomos Revival (A35)**: Retro moped; tomos.si 2003 announces a new two-seat version. Continued as Revival TS with A55 (see revival_ts).
- **Tomos Funky (A35, unverified)**: Only sl.wiki: A35 (1994) with catalytic converter, 1.8 kW, 'Funky and Targa versions'. Verify.
- **Tomos TX 50 / Super Tom (off-road automatic)** (aka TX50, Super Tom, TX 50 Super Tom): Small off-road/dirt mopeds on the A35 automatic; sl.wiki refs list 'TX 50 / TX 50 Super Tom'. Years from US parts/magneto listings only.

</details>

### 3. `colibri_puch`: Colibri (Puch MS 50 licence) and Dutch 2L/3L line (1956-1972)

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `colibri_vs50` | Tomos Colibri VS 50 / VS 50 K / VS 50 S (Puch MS 50 / VS 50 licence) | 1956-(1958) | YU | 49 cc 38x43, 2-sp hand (twist grip) | P 2 KM; v 50 km/h; m 43 kg; tyres 23" x 2.25" | high | ARH04, TMS |
| `colibri_01_04` | Tomos Colibri 01 / 02 / 03 / 04 | 1958-1962 | YU, SE (1959 export) | 49 cc 38x43, 2-sp hand | v 50 km/h | high | ARH04, TMS |
| `colibri_11_12` | Tomos Colibri 11 / Colibri 12 | 1958/59-1962 | YU | 49 cc 38x43, 2-sp hand |  | high | TMS |
| `colibri_t11` | Tomos Colibri T 11 | 1963-1965 | YU | 49 cc 38x43, 3-sp hand | v 60 km/h; m 55 kg | high | ARH04, TMS |
| `colibri_t12` | Tomos Colibri T 12 | 1961/62-c.1971 | YU, export | 49 cc 38x43, 3-sp hand (twist grip) | P 2.3 KM (2.5 KM from 1965); v 60 km/h; m 55 kg; tyres 23" x 2.25" | high | ARH04, TMS |
| `colibri_t13` | Tomos Colibri T 13 | 1963-1970 | YU | 49 cc 38x43, 3-sp hand | v 60 km/h | high | ARH04, TMS |
| `colibri_t03` | Tomos Colibri T 03 | 1963-1970 | YU | 49 cc 38x43, 3-sp hand | v 60 km/h | high | ARH04, TMS |
| `colibri_scooter` | Tomos Colibri Scooter | 1960-1961 | YU | 49 cc 38x43, 3-sp hand | P 2.3 KM; m 63 kg; tyres 12" x 3" | high | ARH04, TMS |
| `colibri_mosco` | Tomos Colibri Mosco (unverified) *(unverified)* | 1960-1961 | YU | 49 cc 38x43, 3-sp hand |  | low | slwiki |
| `colibri_a_os` | Tomos Colibri A-OS | 1972 | YU | 49 cc 38x43, 3-sp hand | P 1.8 KM; v 42 km/h | high | ARH04, TMS |
| `nl_standaard_supersport` | Tomos Standaard / Supersport / Tour De Luxe (NL, Vedezo) | 1961-1963 (Supersport facelift 1964) | NL | 49 cc, 2-sp hand (Standaard) / foot (Supersport) |  | medium | P66 |
| `nl_silverstreak_2l_3l` | Tomos Silverstreak / 2L / 3L / 3P / T3P / 2E / 3E / 3L Sport (NL) | 1963-c.1974 | NL | 49 cc, 2/3-sp hand |  | medium | P66, P66U |

<details><summary>Notes</summary>

- **Tomos Colibri VS 50 / VS 50 K / VS 50 S (Puch MS 50 / VS 50 licence)** (aka Puch MS 50, Colibri MS VS 50 (parts-catalogue title)): First Colibri: VS 50 pedals; VS 50 K kick-start; VS 50 S elongated tank, long single seat. TMS holds a 1957 VS 50 K. Price 1957 (Colibri 03) ~10 average monthly wages.
- **Tomos Colibri 01 / 02 / 03 / 04**: Versions by equipment: 02 two-colour; 03 + horn and carrier; 04 two-colour + horn, legshield, carrier (1962: 55 km/h). 1959: >17,000 built, first big export (1,750 to Sweden). sl.wiki: Colibri 03 = licensed Puch VS 50 L.
- **Tomos Colibri 11 / Colibri 12**: Kick-start 2-speed Colibris (11 monochrome, 12 two-colour with legshield and carrier). Colibri 12 1962: 2.3 KM, 60 km/h. TMS exhibit: Colibri 12 ridden by Stane Tavčar 12,000 km through the Middle East and Africa (1961).
- **Tomos Colibri T 11**: 3-speed hand-shift, horizontal 8.5 l tank, banana saddle; 1965 model new tank and seat (as T12 after 1964).
- **Tomos Colibri T 12** (aka T12, Colibri 12 T, Kolibri T-12): ICON of 1960s Yugoslavia: first shown at the Belgrade Engineering Fair 1961; 31,950 built in 1966 = 70.2 % of Tomos moped output. After 1964 new tank, legshield and seat; after 1969 new handlebars (3 versions), forks, suspension, headlight. Price unchanged Feb 1965-1971. Arctic/Greenland trip 1967 (Fornezzi, Pleterski).
- **Tomos Colibri T 13**: Kick-start 3-speed, single height-adjustable seat; after 1969 silencer replaced by exhaust pipe.
- **Tomos Colibri T 03**: Pedal-start 3-speed sister of T 13.
- **Tomos Colibri Scooter**: Full Puch-licence 'moped-scooter' answer to the Zagreb Švrćo 50: open engine, chain drive, 12" x 3" wheels, legshield. Not popular.
- **Tomos Colibri Mosco (unverified)**: Only in sl.wiki list (48 km/h, 63 kg). Not in factory archive or TMS tables.
- **Tomos Colibri A-OS**: 'Cycle with auxiliary motor' (no licence) version with the old Puch-design engine; sister of A-ON. Used to clear unsold Colibri T14 stock (TMS).
- **Tomos Standaard / Supersport / Tour De Luxe (NL, Vedezo)**: First Dutch Tomos models, imported by NV Vedezo (later Tomos Nederland, Epe). Standaard based on Puch VS50L (1958). Supersport: first in NL with standard foot shift; 1964 facelift square tank + foam buddyseat.
- **Tomos Silverstreak / 2L / 3L / 3P / T3P / 2E / 3E / 3L Sport (NL)** (aka Silverstreak, 2L, 3L, 3P, T3P, 03P, 2E, 3E, 3L Sport): Dutch-market Colibri derivatives. Type 03P (NL B 0027, 1960), 2L (NL B 6029, 1966); 3P/T3P names from 1965; 2E/3E and 3L Sport 1968. 2- and 3-speed models dropped c.1973-74 (puch66).

</details>

### 4. `t14_t15`: Colibri 14 / 15 'new generation', Sprint, 90 Electronic, Dutch 4L (1969-1983)

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `colibri_14v` | Tomos Colibri 14V | 1969-1970 | YU | 49 cc 38x43, 4-sp foot | P 2 (2.7); v 65 km/h; m 64 kg; tyres 18" x 2.5" | high | TMS |
| `colibri_14vn_14` | Tomos Colibri 14 VN / Colibri 14 | 1971-1972 | YU | 49 cc 38x43, 4-sp foot | P 2.6 (3.5); 3 (4.2)*; v 68 (72) km/h | high | ARH04, TMS |
| `colibri_14tl` | Tomos Colibri 14 TL (pressed-steel frame) | 1973 | YU | 49 cc 38x43, 4-sp foot | P 3 (4.2) / 6500 kW (KM)/rpm; v 72 km/h; m 61 kg | high | TMS |
| `colibri_14tls` | Tomos Colibri 14 TLS | 1973-1977 | YU | 49 cc 38x43, 5-sp foot | v 72 km/h; m 65 kg | high | ARH04, TMS |
| `tomos_14tlc` | Tomos 14 TLC (tubular frame) | 1974-1976 | YU | 49 cc 38x43, 4-sp foot | v 72 km/h; tyres 16" x 2.75" | high | ARH04, TMS |
| `tomos_14tl_1980` | Tomos 14 TL (1980) / 14 M | 1980-early 1980s | YU | 49 cc 38x43, 4-sp foot | m 62 kg | high | KOK:14tl_1980, TMS |
| `colibri_15_touring_sport` | Tomos Colibri 15 Touring / 15 Sport | 1971 | YU | 49 cc 38x43, 5-sp foot |  | high | ARH04, TMS |
| `colibri_15tl` | Tomos Colibri 15 TL | 1973 | YU | 49 cc 38x43, 5-sp foot | v 78 km/h | high | ARH04, TMS |
| `colibri_15sl` | Tomos Colibri 15 SL | 1973-1977 | YU, export | 49 cc 38x43, 5-sp foot | P 4.4 (6) / 8200 kW (KM)/rpm; CR 11 : 1; v 85 km/h; m 65 kg | high | KOK:range_1976, TMS |
| `colibri_15slh` | Tomos Colibri 15 SLH | 1974 | YU | 49 cc 38x43, 5-sp foot | m 73 kg | high | ARH04, TMS |
| `tomos_15_sprint` | Tomos 15 Sprint ('Sprint Electronic') | 1974/75-1979 | YU, NL, export | 49 cc 38x43, 5-sp foot | P 4.4 (6); CR 11 : 1; v 85 km/h; m 67 kg; tyres 16" x 2.75" | high | KOK:range_1976, TMS |
| `tomos_15slc` | Tomos 15 SLC | 1981-c.1983 | YU, export | 49 cc 38x43, 5-sp foot | P 4.4 (6); v 85 km/h; m 65 kg; tyres 16" x 2.75" | high | TMS, bikez |
| `tomos_ptt_77` | Tomos PTT 77 (postal) | 1977 | YU (PTT) | 49 cc 38x43, 4-sp foot | v 65 km/h; m 75 kg | high | KOK:ptt77_1977, TMS |
| `tomos_90_electronic` | Tomos 90 Electronic (E90) | 1976-1979 (archive to 1980) | YU | 90 cc 48x48, 5-sp foot | P 6.6 (9) / 7500 kW (KM)/rpm; CR 9,5 : 1; v 104 (text) / 100 (table) / 105 (archive) km/h; m 70 kg; tyres 17" x 2.75"; BxS 48 x 48 mm | high | ARH04, KOK:range_1976, TMS |
| `nl_4l` | Tomos 4L / 4TL (NL, Epe) | late 1968-1983 | NL | 49 cc, 4-sp foot |  | medium | P66, P66U, enwiki |
| `st50_nl` | Tomos ST 50 (NL) | 1960s/70s | NL | 49 cc, ?-sp |  | low | P66 |

<details><summary>Notes</summary>

- **Tomos Colibri 14V** (aka T 14V, 14 V): First Tomos in-house engine (dev. from 1966, production 1969): 1-6 hp versions, 3-5 gears, in-house foot gear-change and reverse mechanism (Erik Mihevc). Looks like a T12 (inherited frame, tank, seat, legshield). Stane Tavčar's 14,400 km Sahara trip 1969 (TMS exhibit).
- **Tomos Colibri 14 VN / Colibri 14** (aka 14 VN, 14VN): 14 VN: improved engine (2.6 kW/3.5 KM, 68 km/h; 1972: 3 kW/4.2 KM, 72 km/h). Colibri 14 (1971/72): new fashionable tank, tools under seat.
- **Tomos Colibri 14 TL (pressed-steel frame)**: 'New commercial code' for the 14; welded steel-sheet frame.
- **Tomos Colibri 14 TLS**: Five-speed 14 (compared to Colibri 12/14 it is five-speed).
- **Tomos 14 TLC (tubular frame)** (aka 14TLC, Colibri 14TLC): First road models on the new tubular frame (C = tubular), 16" x 2.75" wheels, front fork and headlight as 15 SL.
- **Tomos 14 TL (1980) / 14 M** (aka 14 M, 14M): 1980 14 TL: tubular frame, new forks and headlight, speedometer on handlebar, 12V/50W magneto (TMS). 1980 brochure in Koper library. '14 M' has its own parts catalogue and shares a technical manual with 15 SLC (dvotaktol); sl.wiki dates 14M to 1980 - relation to 14 TL to be checked.
- **Tomos Colibri 15 Touring / 15 Sport** (aka T 15, Colibri 15): 15 = 14 engine with better performance, 5 speeds, stronger forks/shocks, bigger brakes (Sport 140/125 mm). 15 Sport: 3.9 kW (5.3 KM), 80 km/h.
- **Tomos Colibri 15 TL**: New commercial code (15 TL).
- **Tomos Colibri 15 SL** (aka 15 SL, 15SL): Top 'sport moped' of the 1970s: 4.4 kW (6 KM) @ 8200, 85 km/h - same power as the 147 cc Galeb SR 150 scooter (specific output 122 hp/l, TMS). Pressed-steel Puch-lineage frame. Owner's manual and leaflet on dvotaktol.
- **Tomos Colibri 15 SLH**: 15 SL dressed for youth: semi-rise bars with mirror, plastic panniers, seat with backrest (73 kg).
- **Tomos 15 Sprint ('Sprint Electronic')** (aka 15 Sprint, Sprint Electronic, Sprint (NL 1974-75)): Announced 1974: thyristor ignition, new tubular frame, imported Marzocchi forks, better shocks/brakes, tank, indicators, rev counter; some export versions with front disc. Production of Sprint and 90 Electronic ceased 1979 (TMS). Dutch 'Sprint' 1974-75 with 4L block, ram-air, tubular frame, 16" wheels, Lucia lamps (puch66). Poster 'Tomos Sprint Electronic' on dvotaktol.
- **Tomos 15 SLC** (aka 15SLC): 15 Sprint successor on tubular frame: forks, tank and engine as 15 SL, carburettor above; 12V/50W. Last of the 15 line (bikez lists 1983).
- **Tomos PTT 77 (postal)** (aka PTT '77): 14 TLS customised for the Yugoslav post: Colibri 15 brakes and forks, APN tank (5.5 l), reinforced carrier, panniers; 75 kg.
- **Tomos 90 Electronic (E90)** (aka E90, Electronic 90, Tomos 90): Best-performing in-house production motorcycle; announced Zagreb Fair 1975 (a modular 175 cc twin was in testing). Sprint-like tubular frame, 17" wheels, ignition switch, Sprint brakes. Its engine (reduced) became the CTX 80. Two wiring diagrams on dvotaktol (battery / dry cell).
- **Tomos 4L / 4TL (NL, Epe)** (aka 4L, 4TL): Most popular Dutch Tomos: new frame, reinforced swing-arm, hydraulically damped rear suspension. '4TL' is a logo-induced misnomer (puch66). Type approvals NL B 1133 (1971) and NL B 9102 (1979) for Type 4L. en.wiki: 4L 1969-1980.
- **Tomos ST 50 (NL)**: 50 cc light motorcycle later re-homologated as a moped because it did not sell (puch66). Parts catalogue 'Tomos ST50' on dvotaktol. Family assignment provisional.

</details>

### 5. `bt50_ctx`: BT 50 / AT / ATX / NTX / CTX 80 and Cross 50 - 5-speed sport & enduro (1973-1999)

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `cross_50_junior` | Tomos Cross 50 Junior | 1973 (small series), mass production 1976-1978+ | YU, export | 49 cc 38x43, 5-sp foot | P 5.51 kW / 7.5 KM / 7500; CR 10 : 1; v 80 km/h; m 65 kg; tyres front 19" x 2.5"; rear 18" x 3" | high | KOK:range_1976, TMS |
| `cross_50_senior` | Tomos Cross 50 Senior *(competition)* | 1978 | YU | 49 cc 38x43, 5-sp foot | P 7.8 (10.6) / 9800 kW (KM)/rpm; m 67 kg; tyres front 21" x 2.5"; rear 18" x 3.5" | high | TMS |
| `bt_50` | Tomos BT 50 / BT 50 S / BT 50 N | 1985-c.1991 | YU | 49 cc 38x43, 5-sp foot | P 4 kW/8000; v 80 km/h; m 70 kg; tyres front 2.5 x 17"; rear 2.75 x 17" | high | KOK:bt50_1985, TMS, bikez |
| `at_50` | Tomos AT 50 (NL road version) | 1985- | NL | 49 cc 38x43, 5-sp foot |  | medium | slwiki |
| `atx_50` | Tomos ATX 50 / ATX 50 C / ATX 50 UK | 1988-1989 (1996, 1998); bikez 1998-1999 | YU, UK, EU | 49 cc 38x43, 5-sp foot | P 1.6 kW/5500; v 50 km/h; m 70 (75) kg; tyres front 2.5 x 18"; rear 2.75 x 18" | high | KOK:bt50_atx_1988, TMS |
| `ntx_50` | Tomos NTX 50 (NL / IT / UK enduro) | late 1980s-1990s | NL, IT, UK | 49 cc 38x43, 5-sp foot |  | medium | slwiki |
| `ctx_80` | Tomos CTX 80 | 1988-1993 (TMS); sl.wiki 1988-1998 | YU | 80 cc 46x48, 5-sp foot | P 5.5 kW/6000; v 85 km/h; m 74 kg; tyres front 2.75 x 18"; rear 3 x 18"; BxS 46 x 48 mm | high | TMS, slwiki |
| `ts_50` | Tomos TS 50 (unverified) *(unverified)* | unknown | ? | 49 cc, ?-sp |  | low | enwiki |

<details><summary>Notes</summary>

- **Tomos Cross 50 Junior** (aka Cross 50 Junior, Junior): Motocross bike also equipped for road; designer Janez Imperl; tubular frame later adapted for AT/ATX/BT; one-piece reinforced-polyester tank+seat+rear mudguard. 80 km/h standard sprockets, up to 110 km/h with road sprockets.
- **Tomos Cross 50 Senior**: Competition-only successor of the Junior: 7.8 kW (10.6 KM) @ 9800, 21"/18" wheels.
- **Tomos BT 50 / BT 50 S / BT 50 N** (aka BT50, BT 50S, BT 50 N): First of the new 1980s motorcycles: cast alloy wheels, direction indicators, rev counter, hydraulic front disc 220 mm; BT 50 S has square instrument panel and seat grip. 9.5 l tank. sl.wiki: Yugoslav market only, visually identical to AT 50; in film 'Poletje v školjki' (1985).
- **Tomos AT 50 (NL road version)** (aka AT50, AT 50 NL/UK): Dutch-market road 50 of the BT family (sl.wiki CTX page: first produced 1985). Shares workshop manual 'Navodilo za popravilo Tomos AT 50, BT 50, ATX 50, NTX 50'.
- **Tomos ATX 50 / ATX 50 C / ATX 50 UK** (aka ATX50, ATX 50C, ATX 50 C): Enduro-styled BT 50 derivative in the moped category: spoked 18" wheels, drum brakes, different mudguards/forks/instruments. YU ATX 50 C: 1.6 kW, 50 km/h. Separate UK parts catalogue.
- **Tomos NTX 50 (NL / IT / UK enduro)** (aka NTX50, NTX 50 UK): Export enduro 50 sharing colour scheme with CTX 80; power 1.3-1.09 kW by market (sl.wiki). Separate UK parts catalogue on dvotaktol.
- **Tomos CTX 80** (aka CTX80): Enduro (Paris-Dakar look by Igor Rosa) on Cross 50 lineage frame in square tube; Marzocchi fork and central shock, 220 mm hydraulic disc, 19 l tank. Only Tomos in-house mass-produced >50 cc model besides the 90 Electronic (TMS). Yugoslav market got 80 cc; others 49 cc (ATX/NTX).
- **Tomos TS 50 (unverified)**: Name only in the en.wikipedia product list; no catalogue, archive or dealer evidence found.

</details>

### 6. `automatic_modern`: Late automatic mopeds A52 / A55 (1998-2018)

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `flexer` | Tomos Flexer (25 / 45 / SM / XL / EX / Delivery) | 1998-2018 | SI, NL, EU | 49 cc 38x43, 2-sp automatic [A52 (tomoshop fitment)] | P 0,7 (1) @ 3800; v 25 km/h; m 47 kg | high | ARH04, SI-web, SI-web2018, TMS, bikez |
| `standard` | Tomos Standard / Standard XL (25 / 45) | c.2007-2018 | NL, SI | 49 cc, 2-sp automatic [A52] | m 55 kg; tyres 2.5-16'' / 2.5-16'' | medium | NL-web, SI-web, SI-web2012 |
| `luxe` | Tomos Luxe (25-Luxe, 25-Luxe e-start, Luxe EX) | 2005-2018 | NL, SI | 49 cc, 2-sp automatic [A52] |  | medium | NL-web, SI-web, SI-web2018 |
| `quadro` | Tomos Quadro (e-start / EX, 25 / 45) | c.2003-2018 | NL, SI | 49 cc, 2-sp automatic [A52] |  | medium | NL-web, SI-web2018, bikez |
| `classic_xl` | Tomos Classic XL (25) / Classic (2018) | 2011-2018 | NL, SI, IT | 49 cc, 2-sp automatic [A52] | m 55 kg; tyres 2.5-16'' / 2.5-16'' | medium | NL-web, SI-web, SI-web2012 |
| `pack_r` | Tomos Pack'R (e-start / EX / 45) | c.2006-2010 | NL, SI | 49 cc, 2-sp automatic [A52] |  | medium | NL-web, SI-web2009 |
| `sport_r` | Tomos Sport'R / FunSport'R | c.2007-2012 | NL, SI | 49 cc, 2-sp automatic [A52] |  | medium | NL-web, SI-web, SI-web2012 |
| `youngst_r` | Tomos Youngst'R (25 / 45, Full, Racing, EX) | 2005-c.2013 | NL, SI | 49 cc, 2-sp automatic [A55 (forum) / A35-A52 (dealer fitment)] | m 55 kg; tyres 120/70 x 12 | medium | NL-web, SI-web, bikez, forum |
| `funtastic` | Tomos Funtastic (25 / 45) | c.2006-2018 | NL, SI | 49 cc, 2-sp automatic [A52/A55] | m 65 kg; tyres 120/70-12'' | medium | NL-web, SI-web, SI-web2018 |
| `revival_ts` | Tomos Revival TS (A55) | 2004-2013 | US, SI, NL | 49 cc 38x43, 2-sp automatic [A55] | m 71 kg; tyres 2.5-17'' / 3.25-16'' | medium | Myron, SI-web |
| `streetmate` | Tomos Streetmate / Streetmate R (25 / 45) | 2003-2013 | SI, NL, US | 49 cc 38x43, 2-sp automatic [A55 (US 2005-)] | m 72 kg; tyres 2.75-17'' / 3.25-16'' | medium | Myron, SI-web, SI-web2003 |
| `arrow` | Tomos Arrow / Arrow R | 2005-2008 | US, EU | 49 cc 38x43, 2-sp automatic [A55] |  | medium | Myron |
| `racing` | Tomos Racing / Racing TT (25 / 45) | c.2006-2018 | SI, NL, US (Racing TT 2017-18) | 49 cc 38x43, 2-sp automatic [A55] | m 65 kg; tyres 120/70-12'' | medium | Myron, SI-web, SI-web2009, SI-web2018 |
| `sprint_a55` | Tomos Sprint / Sprint Classic / Sprint Sport (A55) | 2007-2018 | US, SI, EU | 49 cc 38x43, 2-sp automatic [A55] |  | medium | Myron, SI-web2018 |
| `st_lx_a55` | Tomos ST / LX (A55, US) | 2007-2013 | US | 49 cc 38x43, 2-sp automatic [A55] |  | medium | Myron |
| `roadie` | Tomos Roadie | 2017-2018 | SI, EU | 49 cc, 2-sp automatic [A55] |  | medium | SI-web2018, bikez |
| `street_soul` | Tomos Street Soul (prototype) *(prototype)* | 2005 (EICMA) | - | 49 cc, 2-sp automatic |  | medium | SI-web2006 |
| `xl45_taxxity` | Tomos XL45 Classic / Taxxity / Wizard (names to verify) *(unverified)* | unknown (2000s?) | NL? | 49 cc, 2-sp automatic |  | low | enwiki |

<details><summary>Notes</summary>

- **Tomos Flexer (25 / 45 / SM / XL / EX / Delivery)** (aka Flexer 25, Flexer 45, Flexer 25 SM, Flexer XL, Flexer EX, Flexer Delivery): New tubular frame incorporating a 3.4 l tank; 'bicycle with auxiliary motor' category (1998 Road Traffic Safety Act). Long-running volume model: Flexer 25 SM (SI), Flexer XL/EX 25/45 (NL), Flexer Delivery (2018). Exhibited at Post Expo Paris 2005.
- **Tomos Standard / Standard XL (25 / 45)** (aka Standard 25, Standard XL, Standard XL 25, Standard XL 45, Standaard): Dutch-market staple (tomos.nl menus 2007-2016); in SI Standard XL 25 special offer 799 EUR (2012) and Standard 25 (2015-2018). TMS: 'Standard (same as with A3S, 1989)' - name also used earlier for an A3S-based model.
- **Tomos Luxe (25-Luxe, 25-Luxe e-start, Luxe EX)** (aka 25-Luxe, Luxe e-start, Luxe EX 25, Luxe EX): Dutch 'snorfiets' (25 km/h) model; e-start version 2006/07; Luxe EX 25 to 2016 (NL) and 'Luxe' on tomos.si 2018.
- **Tomos Quadro (e-start / EX, 25 / 45)** (aka Quadro 25, Quadro 45, Quadro e-start, Quadro EX): Moped (bikez wrongly calls the 2003 Quadro 50 a scooter). Quadro e-start (NL 2007), Quadro EX 25/45 (2010-2016), 'Quadro' on tomos.si 2018.
- **Tomos Classic XL (25) / Classic (2018)** (aka Classic XL 25, Classic): Retro moped with 2.5-16 wheels, 55 kg, oil pump ('serijsko vgrajena oljna črpalka'). Ridden across Spain (tomos.si 2016 news).
- **Tomos Pack'R (e-start / EX / 45)** (aka Pack'R e-start, Pack'R EX, Pack R 45): Utility moped with large carriers; tomoshop lists A35/A52 parts for Pack'R.
- **Tomos Sport'R / FunSport'R** (aka Sport'R, FunSport'R e-start, Funsport R 25, Fun sport): Sporty 16" moped; FunSport'R 25 (SI 2009-2012): 2.5-16 tyres, 55 kg, 0.8 l oil tank.
- **Tomos Youngst'R (25 / 45, Full, Racing, EX)** (aka Youngster, Youngst'R Full, Youngst'R Racing 45, Youngst'R EX): Wide 12" scooter-tyre moped: 120/70x12, front disc, mono-shock, 2-stage automatic, Euro-2 25/45 km/h; 1,149 EUR (NL 2007). Colours magic silver met./copper met. and black (25: also magic blue met.).
- **Tomos Funtastic (25 / 45)** (aka FunTastic, Funtastic 25): 12" wide-tyre sister of Youngst'R (120/70-12, 65 kg); engine spec shared with Revival TS (forum).
- **Tomos Revival TS (A55)** (aka Revival TS 25, Revival TS 45, Revival): Retro moped (US codes 81/82 2004-11); SI Revival TS 25/45: 2.5-17 front, 3.25-16 rear, 71 kg, oil pump.
- **Tomos Streetmate / Streetmate R (25 / 45)** (aka Streetmate 25, Streetmate 45, Streetmate R): Youth moped with a tank-shaped storage box able to hold a helmet (tomos.si 2003). SI Streetmate 45: 2.75-17 / 3.25-16, 72 kg. US Streetmate 2005-11, R 2008-13.
- **Tomos Arrow / Arrow R** (aka Arrow-R): US A55 models (Arrow 2005-06, Arrow-R 2006-08).
- **Tomos Racing / Racing TT (25 / 45)** (aka Racing 25, Racing 45, Racing TT, Racing TT 25): 12" sport moped (120/70-12, 65 kg, oil pump). Racing TT from 2013 (SI) and US 2017-18 ('Agresiven in dinamičen').
- **Tomos Sprint / Sprint Classic / Sprint Sport (A55)** (aka Sprint, Sprint Classic, Sprint Sport): Continuation of the A35 Sprint with A55 (US 2007-13 and 2017-18; Sprint Classic 2017-18); 'Sprint Sport' on tomos.si 2018. Cyclechaos gives 38.0 x 43.0 mm.
- **Tomos ST / LX (A55, US)**: Targa/Targa LX descendants with A55.
- **Tomos Roadie**: Compact retro design ('Kompakten retro dizajn z občutkom', tomos.si 2018); bikez files it as a 49 cc scooter.
- **Tomos Street Soul (prototype)**: Prototype shown at EICMA Milan, Nov 2005: new twin-tube frame concept ('nov koncept okvirja, dvocevni').
- **Tomos XL45 Classic / Taxxity / Wizard (names to verify)**: Names appear only in the en.wikipedia product list; not in tomos.nl/tomos.si menus captured (2007, 2010, 2013, 2016). Verify.

</details>

### 7. `puch_licence`: Puch licence motorcycles & scooters (1955-1961) + Norton TN 750 (1970)

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `puch_sg_250` | Tomos-Puch 250 SG / SGA / SGS / SGSA | 1955-1961 | YU | 248 cc 45x78, 4-sp foot | P SG/SGA 13.8 KM/5400; SGS/SGSA 16.5 KM/5800; v 105 / 110 km/h; m 139 / 151 kg; tyres 16" x 3.5" | high | DVT, TMS |
| `puch_sv_175` | Tomos-Puch 175 SV / SVS | 1956-c.1960 | YU | 172 cc 42x62, 4-sp foot | P SV 10 KM/5800; SVS 12.3 KM/6200; v 95 / 100 km/h; m 111 kg; tyres 16" x 3.25" | high | TMS |
| `puch_rl_125_galeb` | Tomos-Puch RL 125 Galeb (scooter) | 1955-1957 | YU | 121 cc 52x57, 3-sp hand | P 5.1 KM/5100; v 75 km/h; m 100 kg; tyres 12" x 3.25" | high | TMS |
| `puch_sr_150_galeb` | Tomos-Puch SR / SRA 150 Galeb (scooter) | 1958-1960 (TMS text: 1955-1960) | YU | 147 cc 57x57, 3-sp hand | P 6 KM/5500; v 80 km/h; m 102 kg | high | TMS |
| `norton_tn750_fastback` | Tomos Norton TN 750 Fastback *(rebadge / cooperation)* | 1970 | YU | 745 cc 73x89, 4-sp foot | P 43 kW (58.5 KM) / 6800; v 200 km/h; m 185 kg; tyres front 19" x 3"; rear 19" x 3.5" | high | TMS |

<details><summary>Notes</summary>

- **Tomos-Puch 250 SG / SGA / SGS / SGSA** (aka Puch SG 250, Tomos Puch 250): First vehicle assembled by Tomos (1955: 137 built). A = electric starter. SG 13.8 KM / SGS 16.5 KM; 105/110 km/h; 16" x 3.5"; welded steel-sheet frame.
- **Tomos-Puch 175 SV / SVS** (aka Puch SV 175, Tomos Puch 175): Added 1956 (147 built that year). SV 10 KM / SVS 12.3 KM; 95/100 km/h; 111 kg dry; 16" x 3.25"; 11.5 l tank.
- **Tomos-Puch RL 125 Galeb (scooter)** (aka Puch RL 125, Galeb): Scooter; 124 built in 1955; replaced by SR/SRA 150. 'Galeb' = seagull.
- **Tomos-Puch SR / SRA 150 Galeb (scooter)** (aka Puch SR 150, SRA 150, Galeb 150): Better-performing replacement of RL 125; SRA = electric starter. TMS (p.35) compares it to the 50 cc 15 SL: 'They both deliver 4.4 kW (6hp) of power and offer a maximum speed of 85km/h' (the table gives 80 km/h).
- **Tomos Norton TN 750 Fastback**: Cooperation product (TMS Table 1 'from cooperation'): Norton Commando Fastback sold as Tomos. 43 kW (58.5 KM)/6800, 200 km/h, 185 kg dry.

</details>

### 8. `misc_special`: Scooters, electric, kids off-road, 125 4T, racing and prototypes

| id | Model | Years | Markets | Engine | Key data | Conf. | Sources |
|---|---|---|---|---|---|---|---|
| `tsr_50` | Tomos TSR 50 (scooter) *(cooperation)* | 1997 | SI | 49.4 cc 41x37.4, CVT-sp variator | P 2.5 kW (3.4 KM) / 6800; v 50 km/h; m 78 kg; BxS 41 x 37.4 mm | high | ARH04, TMS |
| `meri_4` | Tomos Meri 4 (scooter, unverified) *(unverified)* | unknown | YU | 49 cc, 4-sp foot |  | low | slwiki |
| `nitro_twister` | Tomos Nitro 50 / 125 and Twister 50 / 125 (scooters) *(bought-in (to verify))* | 2011-2016 | SI, IT | 50 / 125 cc, CVT-sp |  | medium | SI-web2011, SI-web2016 |
| `whizzrd_50` | Tomos Whizzr'd 50 (scooter, unverified) *(unverified)* | 2003 | ? | 49 cc, CVT-sp |  | low | bikez |
| `e_lite` | Tomos E-lite / E-lite 45 (electric scooter) | 2011-2018 | SI, NL | -, 1 (automatic) + reverse-sp | v 25/45 km/h; m 63 kg; tyres 80/100-10 | high | NL-web, SI-web, SI-web2011, SI-web2018 |
| `mc_series` | Tomos MC 36 / MC 50 Junior / MC 50 Senior / MC 50 Senior Pro / MC 80 (kids off-road) | 2003-2010 | SI, NL, US | 36 / 49 / 80 cc 38x43, 2-sp automatic |  | medium | NL-web, SI-web2003, bikez |
| `se_sm_125` | Tomos SE 125 F / SM 125 F / SM 125 Replica Cup (4-stroke) | 2007-2008 | SI, EU | 125 cc, 5-sp foot |  | medium | SI-web2009, bikez |
| `racer_colibri_special_d3_d5` | Tomos Colibri Special / D3 / D5 (works road racers) *(racing)* | 1959-1961 | racing | 49 cc 38.5x43.0, 3-5-sp foot |  | high | TMS |
| `racer_d5s` | Tomos D5 S (production racer) *(racing (production))* | 1962 | racing (sold) | 49 cc 38.0x43.0, 5-sp foot | P 6.2 (8.5) / 12000 kW (HP)/rpm | high | TMS |
| `racer_d6_d7_d9_dm` | Tomos D7 / D9 / D6 / DMS / DM GP (works racers) *(racing)* | 1962-1980 | racing | 49 cc, 6-9-sp foot |  | high | TMS |
| `proto_scooter_1961` | Tomos CVT scooter prototype (50 / 100 cc) *(prototype)* | c.1961 | - | 50 / 100 cc, CVT-sp |  | high | TMS |
| `proto_mobi` | Tomos Mobi 1 / Mobi 2 (prototypes) *(prototype)* | early 1960s; Mobi 2 1965 | - | 49 cc, 1-sp |  | high | TMS |
| `proto_175_twin` | Tomos 175 cc modular twin (T 175 prototype) *(prototype)* | 1975 | - | 175 cc, 5-sp |  | high | TMS |

<details><summary>Notes</summary>

- **Tomos TSR 50 (scooter)**: Listed by TMS under 'from cooperation' - not a Tomos-designed engine. Disc front, 10" x 3.5" wheels, electric + kick start, under-seat storage.
- **Tomos Meri 4 (scooter, unverified)**: sl.wiki only: 49 cc scooter, 4-speed foot shift, 48 km/h, 65 kg, built at Tori. Verify.
- **Tomos Nitro 50 / 125 and Twister 50 / 125 (scooters)** (aka Nitro 50, Nitro 125, Twister 50, Twister 125): Scooter line on tomos.si 2011-2016 menus ('SCOOTER LINIJA'); summer promotion 2011. Manufacturer of the engines/chassis not documented.
- **Tomos Whizzr'd 50 (scooter, unverified)**: bikez only.
- **Tomos E-lite / E-lite 45 (electric scooter)** (aka E-lite 25, E-lite 45, Elite): Electric scooter: 25/45 km/h, reverse gear, electric stand, cruise control (NL); range 60 km (1 battery) / 110 km (2) at 17 km/h avg; 80/100-10 tyres; 63 kg. NL price 3,548 EUR, 3,099 EUR with second 20 Ah pack offer.
- **Tomos MC 36 / MC 50 Junior / MC 50 Senior / MC 50 Senior Pro / MC 80 (kids off-road)** (aka MC36, MC50 Junior, MC50 Senior, MC 50 Senior Pro, MC80): Three versions of a new MC series announced 2003 (tomos.si); MC 50 Junior ages 4-7, Senior/Senior Pro 7-10 (Tomos text via bikez). MC 50 Senior Pro (NL 2007).
- **Tomos SE 125 F / SM 125 F / SM 125 Replica Cup (4-stroke)** (aka Enduro SE 125 F, Supermotard SM 125 F, SM 125 Replica Cup, 125 Replica Cup): Off-road 125 line ('OFF ROAD 125CCM' on tomos.si 2009); Replica Cup tied to the Tomos supermoto cup. Engine maker unknown - check. SM = supermoto, SE = enduro.
- **Tomos Colibri Special / D3 / D5 (works road racers)** (aka Colibri Special, D3, D5): First international winners. D3 (1959, 2 built, 3-speed, ~95 km/h); D5 (1960-61, 4+4 built, 5-speed, 7-8 hp @12000, 120-130 km/h). Dell'Orto 18 mm.
- **Tomos D5 S (production racer)**: Mass-produced racer (100 built) to popularise motor sport: 6.2 kW (8.5 HP) @12000, Dell'Orto 18.
- **Tomos D7 / D9 / D6 / DMS / DM GP (works racers)** (aka D7, D9, D6, DMS, DM GP, GP 78/79): D7 1962 (7-speed, ~140 km/h); D9 1965 (9-speed, fibreglass monocoque, 39 kg); D6 1967-69 (12 built 1st ver.); D6 1971-72; DMS 1976-77 (20 built for sale); DM GP 1977-80 (water-cooled, rotary disc, up to 13.2 kW/18 HP @15500, ~185 km/h; European champion 1982).
- **Tomos CVT scooter prototype (50 / 100 cc)**: Own-design scooter with variable belt transmission, electric starter, metal or plastic legshields; never mass-produced (TMS).
- **Tomos Mobi 1 / Mobi 2 (prototypes)**: Two bicycle-with-auxiliary-motor prototypes; neither produced (TMS).
- **Tomos 175 cc modular twin (T 175 prototype)**: In final testing when the 90 Electronic was announced (Zagreb Fair 1975); sl.wiki cites 'Tomos T 175 prototip'.

</details>

## 5. Engine designations (cheat sheet)

| Designation | What | Used in | Source / confidence |
|---|---|---|---|
| Puch MS 50 / VS 50 licence | 49 cc 38x43, fan-cooled, 2-speed then 3-speed hand (twist-grip) shift | Colibri VS 50 ... T 12, T 13, T 03, Scooter, A-OS, NL 2L/3L | TMS Table 2 - high |
| 'New generation' (14V, 1969) | 49 cc 38x43, 3-6 speed foot shift with Tomos gear-change/reverse mechanism, 1-6 hp, forced or ram-air cooling | 14/15, A-ON, APN 4/6/6S, Alpino, Hip Hop, PTT 77, Tricikel, Cross 50, BT/AT/ATX/NTX, NL 4L | TMS p.25-26 - high |
| 90 cc (E90) | 48x48 enlargement of the new-generation engine; modular 175 cc twin prototype; reduced to 80 cc for CTX 80 | 90 Electronic, CTX 80 | TMS p.37; KOK 1976 - high |
| Anker Laura M48 | 48 cc 40x38, single-speed automatic | Automatic T/TT/N/NT (1968-77), NL M48 | TMS Table 5; KOK 1976 - high |
| A3 | 49 cc 38x43, 2-speed automatic with two centrifugal clutches; CR 8.5:1, 2 KS @5500 (1976) | Automatic 1 (1-speed), A3/K/M/MS/ML/S/L/SL, US A3/Bullet to 1989 | TMS; KOK 1976 - high |
| A3E | A3 update (US 1989-91) | US A3E Bullet / TT / TTLX | Myron - medium |
| Colibri engine ('A5') | improved Automatic engine with reed valve, 1.8 kW (2.4 KM) @5200 | Colibri 1989-97; carried to Targa/Sprint/Standard; modified in Flexer | TMS; KOK Colibri - high (designation 'A5' only sl.wiki - low) |
| A35 | US/EU 1991/92-2006 successor of A3 (Colibri-derived) | A35 Bullet, Colibri (US), Sprint, Targa/LX, ST/LX, TT Classic, Revival, TX50/Super Tom | Myron - medium |
| A52 | late 2-speed automatic sharing parts with A35 | Flexer, Sport'R, Pack'R, Youngst'R, Funtastic, Standard... (dealer fitment) | tomoshop - low/medium |
| A55 | 2004-2018 automatic with oil pump; all US models by 2007 | Arrow, Streetmate, Revival TS, Sprint, ST, LX, Racing TT, Youngst'R (forum) | Myron; forum - medium |

## 6. Conflicts found and how they are recorded

- **APN 6 compression**: factory leaflet 1986 and APN 4 M/MS leaflet both say **6,5 : 1**; sl.wiki says 5.5:1. The 2012 factory page for Alpino 45 / Hip Hop says 10.0 : 1 (later engine or a different measuring convention). All three are kept with their sources.
- **APN 4 MS power** in the factory web archive reads '4,4 (6) @ 8200' - a copy-paste of the 15 SLC line. Dvotaktol and TMS give 1.8 kW (2.5 KM) @5000. The typo is noted in the source record.
- **motorradundreisen.de APN 6** (2-speed, 1975, 17", Sežana) contradicts every factory document; rejected (source kept with 'rejected').
- **APN 6 years**: sl.wiki 1981-1987 (APN 6S 1988-2012); TMS/archive model years 1986, 1989 (6S 1987, 1996); museum Žeravica 1981-1986 (search snippet only). Display: APN 6 1981-1987, APN 6S 1988-2012.
- **CTX 80**: TMS text 1988-1993; sl.wiki 1988-1998; archive model years 1988, 1989, 1996, 1998.
- **90 Electronic top speed**: 104 km/h (TMS text), 100 km/h (TMS table and 1976 brochure), 105 km/h (archive). Years 1976-1979 (TMS text) vs archive list to 1980.
- **Flexer power**: archive '0,7 (1) @ 3800' (kW (KM)) vs TMS table '1 kW (0.7 KM)' - units swapped in one of them; 0.7 kW / 1 KM is self-consistent.
- **Galeb SR 150 years**: TMS table 1958; TMS text 'manufactured between 1955-1960'.
- **Puch 250 SG engine**: TMS prints '45 x 78 (two-stroke, single cylinder)'; Puch's 250 SG is generally known as a split-single - flagged for the Puch documentation pass, not changed.
- **Automatic NT displacement**: 1976 brochure OCR reads '43 ccm' with 40 x 38 mm (= 47.8 cc); archive and TMS say 48 cc. Treated as an OCR error.
- **4L years**: puch66 'eind 1968 tot 1983'; en.wiki 1969-1980.

## 7. Deliberately not in the two-wheeler lineup

- Moto Guzzi-licence **Herkul** delivery tricycle (1956-61, 310 built) - three-wheeler (TMS p.9). The 1976 **Tomos Tricikel** is kept (APN-engined) but flagged.
- Citroën cars (1959-1972, then Cimos), outboard motors (T 3.5 ... T 18), UMO stationary engines, chain saws (Tomos 650 etc.), Husqvarna co-operation, SV 3 ski lift - all in the Koper library dLib set but not two-wheelers.
- Third-party bikes with Tomos engines (e.g. Finnish **Solifer**, TMS p.38; Rog Pony Express used Laura/Puch engines, not Tomos).

## 8. Best documents found for the next (per-family) tasks

All on public pages; Dvotaktol items are on https://www.dvotaktol.com/tomos-katalogi (download area `index.php?option=com_osdownloads`). Not downloaded in this task except where a local path is given.

| Family | Parts catalogues (katalog rezervnih/nadomestnih delov) | Manuals | Leaflets / photos |
|---|---|---|---|
| `apn` | Colibri APN 4; APN-4 / APN-4 H; APN 4; **APN 6**; Alpino; A8-Hip Hop PTT | **Tehnično navodilo Tomos APN 6**; Navodila 14 TLS/TLC/APN 4/APN 4H; Navodilo za uporabo **APN 6S Alpino** | KOK APN 6 1986 (T-01-038-SL), KOK APN 4 M/MS, 1976 range brochure, APN 6 poster (DVT), SI-web Alpino 45/Hip Hop pages |
| `automatic_a3` | Automatic N (Anker Laura); A3; A3M; Colibri 1995; Targa LX; Classic XL | Navodila Automatic N; Anker Laura M48 repair; **Automatic 3 tehnično navodilo**; **Navodilo za popravilo agregata Tomos A3** | KOK A3 1984-87 (EN/NL/IT), A3 Disco NL, Colibri Giugiaro, Automatic 1 leaflet (DVT) |
| `colibri_puch` | Colibri MS VS 50; Colibri SLO; Colibri 03/12/T03/T12 ENG | Priročnik za popravilo Colibri VS 50 (1959); Navodila za popravilo Colibri 01-04, 11-12 (1959); owner's manuals 1960, 1963, 1964, 1965; Colibri tehnično navodilo; special-tool catalogue 1964 | Colibri VS/K/S/MS 50 leaflet; 'Moped Colibri 50 ccm' leaflet; KOK 'Sa Tomosom na Arktik' (T12) |
| `t14_t15` | Colibri 14 VN; 14M; 14TL; Colibri 15; 15 SLC; 15 Sprint; 90 Electronic; ST50 | Navodila Colibri 14 VN; **Tehnično navodilo 14 M, 15 SLC**; Colibri 15; Colibri 15 SL; Sprint owner's manual | KOK 14 TL 1980, KOK PTT 77, 1976 brochure; Colibri 15 SL/Sport/Touring leaflets; E90 poster and wiring diagrams (DVT) |
| `bt50_ctx` | Cross 50 Junior; BT 50 N; BT 50 S; ATX 50c; ATX 50 UK; NTX 50 UK; CTX 80 (DVT, also slwiki ref) | **Navodilo za popravilo Tomos AT 50, BT 50, ATX 50, NTX 50**; BT 50 S tehnično navodilo; **Navodilo za popravilo CTX 80** | KOK Cross 50 1973/1978, KOK BT 50 1985, KOK BT/ATX 1988, BT 50 - ATX 50 poster (DVT) |
| `automatic_modern` | Flexer (25); Quadro; Racing; Standard 25 XL; Streetmate 45; Youngstr XL; Revival TS 45 | Revival owner's manual; Sprint owner's manual | SI-web and NL-web model pages 2005-2018 (`raw/wayback/models/`) |
| `puch_licence` | (none found yet; use Puch factory documents) | - | TMS Table 1; archive photos |
| `misc_special` | - | Nitro 50 owner's manual; Twister owner's manual (DVT) | TMS Table 6 (racers); SI-web E-lite |

## 9. Gaps

- Exact production start/end per model is mostly 'model years shown' (factory archive) - real spans need factory production overviews (TMS cites 'Overview of production 1955-1962 / 1963-69 / 1970-77', not public).
- 1990s-2000s Slovenian domestic range between Colibri (1997) and the 2009 web menu is thin (tomos.si captures before 2009 show news only; 'Katalog dvokoles' PDF link on the 2006 site not yet fetched).
- Dutch range 1975-2005 (Epe production, A3/A35 NL variants, AT 50, NTX 50, S1, Classic, 25-Luxe) - needs Tomos Nederland brochures/RDW type approvals; tomosforum.nl has the Dutch NTX/ATX workshop manual PDF (cited by sl.wiki).
- German market (Mofa/Mokick names) and Italian market suffixes (GB/BS/BK/AR/AL) not decoded.
- Unverified names kept as `status: unverified`: APN 7, Colibri Mosco, Meri 4, Funky, TS 50, XL45 Classic/Taxxity/Wizard, Whizzr'd 50.
- Supplier of the 125 cc 4-stroke SE/SM line and of the Nitro/Twister scooters not documented.
- Post-2019 brand owner and any electric products after 2019 not verified.
- Moped Army wiki (Tomos pages) is behind a Cloudflare browser check - not used (no captcha solving).

## 10. Paid / library-only items (not bought)

| Item | Where | Price |
|---|---|---|
| J. P. Grom, *Tomos: skozi zgodovino z 204 km/h* (2013; 576 pp, >500 photos; racing history) | Slovenian bookshops / COBISS libraries | not found |
| Glavić & Vidmar, *Tomos (1954-2019): naši mopedi* (cited by sl.wiki; title/authors unconfirmed by search) | bookshops / libraries | not found |
| Vlasta Beltram, *Moped, ki te ne pusti na cedilu* (2012) | libraries | not found |
| *20 let Tomosa* (Tomos, 1974) - TMS source for development history | Dvotaktol has a scan listed ('20 let Tomosa ... 1974') | free (club site) |

## 11. Files written by this task

- `research/tomos/LINEUP.md` (this file), `research/tomos/lineup.json`
- `research/tomos/_scripts/build_lineup.py`, `render_lineup_md.py`, `html2text.py`, `dlib_results.py`, `dlib_item_summary.py`
- `research/tomos/raw/` (gitignored): `wayback/` (tomos.si 2003-2018, tomos.nl 2004-2016, archive pages, `models/` 2012-2018 model pages), `dlib/` (Brovinsky 2015 PDF + text, 1976 range brochure PDF, `items/` OCR text of 51 Koper-library Tomos items, search result pages)
