# Tomos APN 6: measured and factory values for the model (research only, 2026-12-23)

No code changed. Web pages were treated as untrusted data. tomos-riders.com and tapatalk.com refused automated fetches and mopedist.si needs a login, so anything from them is a search-engine snippet and marked "snippet".

Evidence labels: **FACTORY** (Tomos catalogue/manual), **DRAWING** (my pixel measurement on a factory drawing), **STOCK-CLAIM** (a non-factory source says it is stock), **TUNED**, **HEARSAY**, **DERIVED** (my calculation).

Sources used in the table:

- [PC6] Tomos APN 6 parts catalogue: https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6.pdf (local `research/tomos/apn/raw/obnovi/APN6.pdf`, scan; pages = PDF pages)
- [PC6S] APN 6 S / Alpino catalogue 1998: https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6S%20Alpino.pdf
- [A6G] A6G Alpino catalogue 2010: https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Alpino.pdf
- [TN] APN 6 technical instructions: https://dvotaktol.com/images/katalogi/tehnicno_navodilo_tomos_apn_6/tehnicno_navodilo_tomos_apn_6.html (local `raw/dvotaktol/apn6_tn/`)
- [GUIDE] M. Mrkšić, "Priručnik za friziranje Tomosovih dvotaktnih motora", 1991, amateur tuning guide: https://kupdf.net/download/prirucnik-za-friziranje-tomos-dvotaktnih-motora_5b8bc9cee2b6f5ae385c39e4_pdf (also quoted at https://motosvet.com/forum/topic/43283-predelava-tomos-apn-6-1986/page/3/)

**Independent check of the silencer.** The coordinator measured the same factory drawing again, using the 1,180 mm wheelbase as the scale (2.126 mm per pixel): cylinder 304 mm long, about 74 mm across, end cap about 40 mm. The drawn tyres come out 3.6 % larger than 570 mm, so allow at least that much error. The 1986 leaflet photo shows a tapered shell of roughly the same diameter and about half a metre long.

## Table

| Quantity | Our value and where | Found value | Source and quote | Kind | Recommendation |
|---|---|---|---|---|---|
| Transfer duration | 94°, `bikes.js` tomos_apn6 `ports.tr.dur` (estimate) | **105°** | [GUIDE]: "PRELIVNI: 105 stepeni (fabrička mera)", printed for "APN ili ATX" | STOCK-CLAIM, medium-low | Try 105° (height ≈ 6.8 mm at rod 90, was 5.45 for 94°; the code has `height: 7`) |
| Transfer duration, other engine | same | 99° (exhaust 139°) | https://forum.tomosforum.nl/viewtopic.php?t=8075 (snippet): measured original A5 cylinder, "Spoelpoorten 99 graden en uitlaat 139 graden" | STOCK-CLAIM for A5, **not APN**, low | Lower cross-check |
| Exhaust duration | 135°, `ports.ex.dur` | No stock APN figure found. Blowdown "standard Tomos cylinder" 14.5° | https://forum.tomosforum.nl/viewtopic.php?t=8075&start=20: "Standaard tomos cilinder heeft een blowdown van 14,5" (model not named) | HEARSAY | Keep 135°. With tr 105° the blowdown is 15°, consistent with that post |
| Tuned exhaust/intake (do **not** use as stock) | n/a | ex 176-180°, intake 148-150° | [GUIDE]: "USISNI: 148 stepeni ... PRELIVNI: 105 stepeni (fabrička mera) - IZDUVNI: 176 stepeni" | TUNED | Only for a tuned variant |
| Port heights from deck | ex height 10.0, tr 7, `ports` | Exhaust 28-44 mm from top, 22 wide; intake 50.5-67 mm, 27 wide | https://tomos-riders.com/savjeti-rijeseni-problemi-'uradi-sam'-i-ostalo/sema-kanala-za-apn-tuning (snippet): "USIS: GRK: 50.5mm DRK: 67.0mm Sirina: 27.0mm ... IZDUV: GRK: 28mm" | TUNED ("APN cilindar tuning"), low | Do not use. A 16 mm exhaust port gives ≈164° |
| Exhaust port width | 21 mm, `ports.ex.width` | 22 mm (same tuned sketch) | as above | TUNED | Keep 21 |
| Piston length, long side | not modelled | Stock ≈ **51 mm** (47 after removing 4) | [GUIDE]: "moramo klipu skratiti suknjice za 4mm. Ovako obrađen klip mora imati meru: - od ivice čela pa do kraja duže strane 47mm." and "KLIP motora APN je duži za 4mm od motora T-14." | STOCK-CLAIM, medium | Use 51 mm for the 3D piston |
| Intake duration | 130°, `ports.in.dur` | ≈127° implied | DERIVED from [GUIDE]: 148° with the 47 mm piston, plus 4 mm skirt, rod 90 gives ≈127°. Assumes the guide's port lower edge is otherwise unchanged | DERIVED, low-medium | Keep 130°; it is corroborated |
| Exhaust total length, port to end cap | header 0.70 + can 0.22 + tail 0.04 = 0.96 m, `networks-2t.js` APN6_STOCK | **≈1.0 m** | DRAWING: [TN] Sl. 2 (p006.jpg), scaled by 1180 mm wheelbase: pipe ≈470, cone ≈190, cylinder ≈305, end cap ≈40. Side view, bend estimated, ±60 mm. [GUIDE] tuning advice: "skratiti izduvnu cev motora APN tako da joj kraj bude 1020mm u loncu" (ambiguous: a target length) | DRAWING, medium | Total is good |
| Silencer body length and diameter | can Ø55 × 220 mm, `APN6_STOCK.can/canL` | Cylinder **≈305 mm, Ø≈70 mm**, preceded by a cone **≈190 mm** from Ø≈70 to the pipe | same DRAWING | DRAWING, medium (±10 %) | Change: the outer shell is much larger and longer than modelled. How the inside is partitioned is still unknown |
| Header outer diameter | `header: 24` (bore) | Neck/pipe OD ≈ 26 mm | same DRAWING | DRAWING, low (line width ±3 mm) | Keep 24 bore |
| Header bore | 24 mm | 19 mm at flange (one owner), 23.5, 24-25 | https://motosvet.com/forum/topic/43283-predelava-tomos-apn-6-1986/ (snippet: original "samo 19mm" vs replica 22); https://www.tomos-riders.com/tehnicka-pitanja-prijedlozi-diskusije-savjeti/prerada-apn-auspuha/30/ (snippet): "promer izduvne cevi kod apn auspuha je 23.5mm" | HEARSAY, conflicting | Consider a 19 mm flange step before the 24 mm pipe |
| Silencer construction | pipe, can, perforated baffle, tail | Header 217.749 is a U-bend plus a long tube that runs inside the shell; baffle disc 213280 (three holes and a stub tube); end cap 211697 with two outlet holes; sealing cords; rod holding the cap | [PC6S] PDF p.26-27, parts list "2 217749 IZPUSNA CEV", "5 213280 ZASLONKA", "7 211697 KONCNIK" ([PC6] p.22 lists the same numbers) | FACTORY (drawing has no dimensions) | Model: tube ends inside the can, one 3-hole disc near the end, two small outlets. Not "perforated baffle tube" |
| Baffle holes / internals | tube 16, open 0.2, orifice 12, tail 13 | Not found for stock. Claims: "6 rupica Fi5"; "6x6mm"; "three baffles" | https://www.tapatalk.com/groups/tomosfr/friziranje-auspuha-na-apenu-t19097.html and related (snippets) | HEARSAY, conflicting | Keep estimates |
| Effect of removing baffles | `nobaffle` option in `exhausts.js` | Guide: little speed effect; removing the first fixed one shifts the pipe tuning and loses revs | [GUIDE]: "vađenjem prvog prigušivača koji je fiksiran za lonac dolazi do pomeranja polurezonancije i gubljenja podpritiska auspuha pa samim tim i pada obrtaja" | HEARSAY | The `nobaffle` sound should be louder, not faster |
| Gearbox teeth | ratios 17.647/9.176/6.529/5.047; 3D pairs 15/51, 26/46, 31/39, 36/35 (`PROCEDURAL-MODEL.md`) | Countershaft **10, 15, 22, 25**; output **38, 34, 35, 31** (1st-4th) | [A6G] p.9: "PREDLEŽNA GRED Z10 IN Z15", "Z22", "Z25", "GNANI ZOBNIK 1.PRESTAVE Z38 ... Z34 ... Z35 ... Z31". Same numbers in [PC6S] | FACTORY for APN 6 S / A6G; high | Use these counts in 3D. **Caveat below** for 1981-86 |
| Primary drive | `primaryTeeth: [20, 60]`, `primaryRatio: 1`; 3D uses 5.19 | Driven **61**; driver **15** (inferred) | [A6G] p.9: "PREDLEŽNI ZOBNIK Z61". Driver 221972 count is not printed. DERIVED: 61/15 × 22→35 and 25→31 × 34/12 give 18.33 and 14.29 against APN 4 overall 18.5 and 14.3 | 61 FACTORY; 15 DERIVED, medium | `primaryTeeth: [15, 61]` (check how `primaryRatio` uses it; gear-mesh pitch changes) |
| Sprockets | 12/34, `specs.finalDrive` (from APN 4) | **13/32** (late 17 in. APN 6); **13/34** claimed for "original APN 6" | [PC6] p.12: "Verižno kolo Z = 13" (207.130), p.38 Z32; [GUIDE]: "Original APN 6 prenos fabrički je; natrag Z34, napred Z13" | 13 FACTORY; 34 STOCK-CLAIM, medium | Use 13/34 for the 1981-86 18 in. bike, after checking speed: at 48 km/h, 1.79 m roll-out, 15/61 primary, 4th = 13.19 gives ≈5900 rpm (12/34: ≈6400) |
| Carburettor | 12 mm, no jets | Bing: main **60**, needle jet **2.17 (A)**. Dell'Orto SHA 14-12P: main 49 or 51. PHVA 14: main 52, idle 25, choke 40 | [PC6] p.20: "Šoba za iglo 2,17 A", "Glavna šoba št. 60"; [PC6S] p.23: "MAIN JET 49 / 5.1"; [A6G] p.17 "GLAVNA ŠOBA 52 ... PROSTEGA TEKA 25" | FACTORY, high | Use if jets ever drive the carb model |
| Carburettor bore / slide | 12 mm | 12 mm; slide Ø14.5 | [GUIDE]: "Bing 12 je prečnika 14,5mm"; "Usisni kanal treba proširiti na Ø14,2mm za APN cilindar" | STOCK-CLAIM | Keep |
| Intake tract length, airbox volume | manifold Ø18×60 mm, airbox 1.5 L, inlet Ø16×100 (`exhausts.js` INTAKES) | **Not found** | n/a | n/a | Keep estimates |
| Crankcase volume | `crankcase.ccr: 1.45` | **147.4 cm³** | [GUIDE]: "Zapremina kartera za APN, BT, ATX, T-14, T-15... iznosi Vkk=147,4cm³. Pa je Vk=Vkk+Vc=147,4+49=196,4" | HEARSAY-to-STOCK-CLAIM, low: TDC/BDC not defined | If it is the volume at BDC (the formula Vkk+49 suggests so) CCR = 196.4/147.4 = **1.33**; if at TDC, 1.50. Test 1.33 |
| Compression ratio | 6.5 | 6.5:1 | [TN] p.2: "Kompresijsko razmerje 6,5 : 1" | FACTORY | Keep |
| Squish, chamber volume | not modelled / from CR | Stock head has "no squish band" (some have a little); head gaskets 0.6 and 1 mm | [GUIDE]: "Poznajem dve vrste fabričke proizvodnje od 0,6 i od 1mm"; forum snippet "glava od APN-a u stvari nema squish band" | HEARSAY | No squish term |
| Ignition | 1.5 mm BTDC | 1.5 mm (≈19.4° at rod 90) | [TN] p.2: "Predvžig: 1,5 mm pred GMT" | FACTORY | Keep |
| Connecting rod | 90 mm | **Not found** for APN | n/a (small-end bush 10×14×13 in [PC6] p.8) | n/a | Keep, still community |
| Flywheel / crank inertia | `J: 0.0028` | **No mass or diameter found**. One post: magnet circumference ≈360 mm (Ø≈115) | motosvet page 3 above: "obseg magneta je cca 360mm" | HEARSAY | Keep. Weigh a flywheel (229484 / 272.A62) if one is at hand |
| Rear axle to rear end | model total 1,767 (53 short of 1,820) | **≈330 mm** to mudflap tip on the drawing; **355 mm** if the front end is the tyre at 285 and total is 1,820 | DRAWING [TN] Sl. 2: flap 330, lamp 277, front tyre 298, front mudguard tip 145; sum 1,808 (-0.7 %). DERIVED: 1820-1180-285 = 355 | DRAWING, medium | Extend the rear mudguard/flap to 330-355 mm behind the axle. Do not move the axles |
| Front axle to front end | same | **285-298 mm**: the front tyre is the foremost point | same drawing; [TN] p.2 "Celotna dolžina vozila: 1820 mm", "Medosna razdalja 1180 mm" | DRAWING | No front change if the model tyre is Ø570 |

## Caveats

1. **Older gearbox may differ in 1st (and 2nd).** [PC6] p.12 has countershaft 205.638 and 1st output gear 205.654, while the later boxes use 209992 (Z10/Z15) and 209994 (Z38). 3rd, 4th and 2nd output gear numbers match (205.639, 206.118, 205.655, 205.656, 206.120). The APN 4 overall 1st of 50 needs ≈4.34 in the box (for example 39/9), not 38/10 = 3.8 (overall 43.8). Keep the model's 1st ratio for 1981-86; use 10/38 only for APN 6 S.
2. Which variant [PC6] covers: `service-data.json` describes it as the late 12 V, 17 in. APN 6. Its sprockets may not apply to the 18 in. bike.
3. Drawing measurements assume the factory line art is to scale. It agrees with the published length within 1 %, but it is not a dimensioned drawing.

## Not found

Stock APN 6 port map measured with a degree wheel; port widths; silencer internal lengths and hole sizes; rod length; flywheel mass; intake length and airbox volume. The fastest way to close these is measuring one stock cylinder, silencer and flywheel.
