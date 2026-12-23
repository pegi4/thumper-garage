// Slovenian UI text, keyed by the English text in the code. Keys that start with # are counted nouns with the
// four Slovenian forms (1 del, 2 dela, 3 deli, 5 delov). tools/i18n-test.mjs lists anything that is missing.
export default {
  '#part': ['del', 'dela', 'deli', 'delov'], 'Sound output': 'Izhod zvoka', 'Headphones / speakers': 'Slušalke / zvočniki', 'Phone speaker': 'Zvočnik telefona',
  '#cylinder': ['valj', 'valja', 'valji', 'valjev'], '#disc': ['disk', 'diska', 'diski', 'diskov'],

  // shell
  Garage: 'Garaža', 'Take apart': 'Razstavi', Configure: 'Predelaj', Ride: 'Vožnja', Mode: 'Način', Colour: 'Barva', Volume: 'Glasnost',
  Mute: 'Utišaj', Unmute: 'Vklopi zvok', Share: 'Deli', 'Share this bike': 'Deli ta motor', More: 'Več', Turntable: 'Vrtljiva miza',
  Picture: 'Slika', Cool: 'Hladno', Balanced: 'Uravnoteženo', 'Best looking': 'Najlepše',
  'Heats least. Motion is less smooth.': 'Najmanj segreva. Gibanje je manj gladko.', 'Smooth and sharp without much heat.': 'Gladko in ostro, brez večjega segrevanja.', 'Full resolution and every effect. Heats more.': 'Polna ločljivost in vsi učinki. Bolj segreva.',
  'Keyboard shortcuts': 'Bližnjice na tipkovnici', Close: 'Zapri', Filter: 'Filter', Link: 'Povezava', Space: 'Preslednica',
  'Engine and sound': 'Motor in zvok', Engine: 'Motor', Sound: 'Zvok', Part: 'Del', Parts: 'Deli', Specs: 'Podatki',
  View: 'Pogled', Camera: 'Kamera', 'X-ray': 'Rentgen', Fit: 'Celota', 'Fit to screen': 'Prilagodi zaslonu',
  Right: 'Desno', Left: 'Levo', Front: 'Spredaj', Rear: 'Zadaj', Top: 'Zgoraj', Classic: 'Klasično', Cockpit: 'Kokpit',
  'Opening the garage…': 'Odpiram garažo …', 'Building the {bike}…': 'Sestavljam {bike} …', 'Changing the paint…': 'Menjam barvo …',
  'Building the trail…': 'Pripravljam progo …', 'Terrain, trees and light': 'Teren, drevesa in svetloba', 'Back to the garage': 'Nazaj v garažo',
  'Look at this {bike}. You can start it and take it apart.': 'Poglej, {bike}. Lahko ga zaženeš in razstaviš.',
  'Link copied. It opens this bike, colour, exhaust and view.': 'Povezava je kopirana. Odpre ta motor, barvo, izpuh in pogled.',
  'Copy this link': 'Kopiraj povezavo',
  'Forest road': 'Gozdna cesta', 'This bike has no cockpit for the forest road yet': 'Ta motor še nima kokpita za gozdno cesto', 'Ride the {bike}': 'Pelji {bike}', 'Opening the forest road…': 'Odpiram gozdno cesto …', 'Through a wet wood, seen from the helmet': 'Skozi moker gozd, pogled iz čelade',

  // engine dial
  present: 'danes', Start: 'Zaženi', 'Kick start': 'Brcni', 'Start the engine': 'Zaženi motor', 'Kick-start the engine': 'Zaženi motor z nogo',
  'Stop the engine': 'Ugasni motor', 'Start or stop the engine': 'Zaženi ali ugasni motor', Stop: 'Ugasni', 'Kicking…': 'Brcam …', 'Starting…': 'Zaganjam …',
  Rev: 'Plin', Hold: 'Drži', 'Hold to rev': 'Drži za plin', 'Sound on, then start it': 'Vklopi zvok in ga zaženi', 'Press and hold to rev': 'Pritisni in drži za plin',

  // picker
  'Choose a bike': 'Izberi motor', 'or press {keys}': 'ali pritisni {keys}', All: 'Vsi', Mopeds: 'Mopedi', Enduro: 'Enduro', Supermoto: 'Supermoto', Road: 'Cestni',
  hp: 'KM', '2-stroke': '2-taktni', '4-stroke': '4-taktni', 'Kick starter': 'Nožni zagon', 'Electric start': 'Električni zagon',

  // take apart
  'Whole bike': 'Vse', Bodywork: 'Plastika', Chassis: 'Podvozje', Inside: 'Notranjost',
  'Every part on the bike. Tap one to see what it does.': 'Vsi deli motorja. Dotakni se dela in izveš, čemu služi.',
  'Seat, panels and mudguards come off first.': 'Najprej gredo dol sedež, pokrovi in blatniki.',
  'Frame, suspension, wheels, brakes and controls.': 'Okvir, vzmetenje, kolesa, zavore in krmilo.',
  'Engine, gearbox, carburettor or injection, and exhaust.': 'Motor, menjalnik, uplinjač ali vbrizg in izpuh.',
  'Start the engine and watch the crank and piston move.': 'Zaženi motor in glej, kako se gibljeta gred in bat.',
  'How far to take it apart': 'Kako globoko razstaviš', 'How far the parts move': 'Kako daleč se deli razmaknejo', Spread: 'Razmik',
  Labels: 'Napisi', 'Hide others': 'Skrij druge', 'Slow motion': 'Počasi', 'Find a part': 'Poišči del',

  // parts and part card
  'Tap a part': 'Dotakni se dela', 'Every bolt and gear on the bike can be picked. Tap one to see what it is and what it does.': 'Izbereš lahko vsak vijak in zobnik. Dotakni se ga in izveš, kaj je in čemu služi.',
  rpm: 'vrt/min', 'Part number': 'Številka dela', 'Catalogue page': 'Stran v katalogu', 'Catalogue name': 'Ime v katalogu', 'Catalogue note': 'Opomba v katalogu', Includes: 'Vsebuje', 'Part of': 'Del sklopa', Cycle: 'Delovanje', Material: 'Material', Mass: 'Masa', Spec: 'Mera', 'Mounted on': 'Pritrjen na', 'Zoom in': 'Približaj', 'Only this part': 'Samo ta del', 'All {parts} here': 'Cela skupina ({parts})',
  Only: 'Samo', 'Show all': 'Pokaži vse', '{n} of {total} parts': '{n} od {total} delov', 'No part matches. Try another word.': 'Tega dela ne najdem. Poskusi z drugo besedo.',
  'Keep this group in place': 'Pusti to skupino na mestu', 'Spread this group': 'Razmakni to skupino', 'Show only this group (Shift adds)': 'Pokaži samo to skupino (Shift doda)',
  'Frame & chassis': 'Okvir', 'Engine (top end & bottom end)': 'Motor', 'Clutch, gearbox & final drive': 'Sklopka, menjalnik in pogon', 'Fuel, intake & carburation': 'Gorivo in sesanje',
  'Cooling & lubrication': 'Hlajenje in mazanje', 'Electrical & lighting': 'Elektrika in luči', 'Front suspension & steering': 'Vilice in krmiljenje', 'Rear suspension': 'Zadnje vzmetenje',
  'Wheels & tyres': 'Kolesa in gume', Brakes: 'Zavore', 'Controls & cockpit': 'Krmilo in ročice', 'Bodywork & seat': 'Plastika in sedež', 'Fasteners & hardware': 'Vijaki in drobni deli',
  Frame: 'Okvir', Drivetrain: 'Pogon', 'Fuel & intake': 'Gorivo', Exhaust: 'Izpuh', 'Cooling & oil': 'Hlajenje', Electrical: 'Elektrika', 'Front susp.': 'Vilice', 'Rear susp.': 'Amortizer', Wheels: 'Kolesa', Controls: 'Krmilo', Hardware: 'Vijaki',

  // engine and sound panel
  Off: 'Ugasnjen', Demo: 'Demo', Stalled: 'Crknil', 'Rev limiter': 'Omejevalnik vrtljajev', 'Over-revving': 'Previsoki vrtljaji', Revving: 'Na plinu', Running: 'Teče', Idling: 'Prosti tek',
  Throttle: 'Plin', Kick: 'Brcni', Blip: 'Dodaj plin', 'Blip the throttle': 'Na kratko dodaj plin', Gearbox: 'Menjalnik', Gear: 'Prestava', 'Gear {n}': '{n}. prestava', Neutral: 'Prosti tek', Drive: 'Pogon',
  neutral: 'prosti tek', 'clutch in': 'sklopka stisnjena', coasting: 'se kotali', 'auto clutch released': 'sklopka popuščena', 'stalled in gear': 'crknil v prestavi', driving: 'vleče', 'engine braking': 'zavira z motorjem',
  'shifting…': 'prestavljam …', 'clutch pulled in': 'sklopka stisnjena', 'clutch out': 'sklopka spuščena',
  Clutch: 'Sklopka', Pull: 'Stisni', 'Hold to pull the clutch': 'Drži za stisk sklopke', 'Clutch lever. It bites around the middle.': 'Ročica sklopke. Prime nekje na sredini.',
  Rollers: 'Valji', Solo: 'Prazen', Rider: 'Voznik', '2-up': 'V dvoje', 'Bike only (wet weight), no rider — light inertia, low drag': 'Samo motor, brez voznika', 'Bike + 80 kg rider in gear (default)': 'Motor in voznik (80 kg)', 'Bike + rider + passenger (160 kg)': 'Motor, voznik in sopotnik (160 kg)',
  Brake: 'Zavora', 'Hold to stop the rollers': 'Drži, da ustaviš valje', 'Watch it slowly': 'Poglej počasi', Speed: 'Hitrost', Stroke: 'Takt', Crank: 'Gred', 'Turn the crank by hand (engine off)': 'Zavrti gred ročno (motor ugasnjen)',
  Intake: 'Sesanje', Squeeze: 'Stiskanje', Power: 'Delo', Transfer: 'Prepih',
  'Kick start only, like the real one.': 'Samo nožni zagon, kot pri pravem.', 'Electric start with a kick starter as backup.': 'Električni zagon, za rezervo tudi nožni.',
  'Points ignition, so nothing stops it over-revving. Shift by about {rpm} rpm.': 'Vžig s platinami, zato ga pred previsokimi vrtljaji nič ne varuje. Prestavi pri približno {rpm} vrt/min.',
  'The clutch is in. Give it some throttle and let the clutch out slowly with the slider, or tap Z.': 'Sklopka je stisnjena. Dodaj malo plina in jo počasi spusti z drsnikom ali pritisni Z.',
  'Stalled: the clutch came out too fast. Pull it, give some throttle, then let it out slowly.': 'Crknil je, ker si sklopko spustil prehitro. Stisni jo, dodaj malo plina in jo spusti počasi.',
  'Stalled: gear {n} is too tall for this speed. Pull the clutch, go down to first and pull away again.': 'Crknil je, ker je {n}. prestava za to hitrost previsoka. Stisni sklopko, daj v prvo in spelji znova.',
  'Stalled in gear {n}. Pull the clutch or select neutral, then start again.': 'Crknil je v {n}. prestavi. Stisni sklopko ali daj v prosti tek in ga zaženi znova.',
  'It is in gear. Pull the clutch or select neutral to start.': 'V prestavi je. Za zagon stisni sklopko ali daj v prosti tek.', 'The engine stalled. Press Start again.': 'Motor je crknil. Zaženi ga znova.',
  'Exhaust and sound': 'Izpuh in zvok', Stock: 'Serijski', Aftermarket: 'Dodatni', 'Sound experiments, not real parts': 'Zvočni poskusi, ne pravi deli', virtual: 'poskus', Experiment: 'Poskus',
  Compare: 'Primerjaj', 'Listen to A': 'Poslušaj A', 'Listen to B': 'Poslušaj B', 'Swap A and B': 'Zamenjaj A in B', 'Listen from': 'Poslušaj', 'Sound engine': 'Zvočni model', 'Physical model': 'Fizikalni model', 'Classic synth': 'Klasični sintetizator', 'Classic synth (fallback)': 'Klasični sintetizator (rezerva)', 'The classic synth ignores exhaust and intake.': 'Klasični sintetizator ne upošteva izpuha in sesanja.',
  'Behind (3 m)': 'Zadaj (3 m)', 'Side (3.5 m)': 'S strani (3,5 m)', 'Rider (helmet)': 'Voznik (v čeladi)', 'Front (4 m)': 'Spredaj (4 m)', 'Onboard cam': 'Kamera na motorju', 'At the outlet (0.5 m)': 'Ob izpuhu (0,5 m)',
  'PV loop': 'Tlak in prostornina', 'p(θ)': 'Tlak po kotu gredi', 'Exhaust pipe': 'Tlak v izpuhu', 'Tap for the next graph': 'Dotakni se za naslednji graf', 'The graph needs the physical model': 'Graf potrebuje fizikalni model', 'Start the engine to see it breathe': 'Zaženi motor in glej, kako diha',
  'Open the Engine Lab': 'Odpri motorni laboratorij', 'Scope, spectrum and pipe waves for this bike': 'Osciloskop, spekter in valovi v izpuhu za ta motor',

  // clip recorder
  'Engine sound clip': 'Posnetek zvoka motorja', 'Clip duration': 'Dolžina posnetka', 'Start recording': 'Posnemi', 'Stop recording': 'Ustavi snemanje', '{n}s max': 'največ {n} s', '{n}s': '{n} s', 'Wait…': 'Počakaj …', Play: 'Predvajaj', 'Save WAV': 'Shrani WAV',
  'Recording needs a browser with AudioWorklet on HTTPS or localhost.': 'Za snemanje potrebuješ brskalnik s podporo za AudioWorklet in povezavo HTTPS ali localhost.', 'Preview unavailable. Save the WAV to listen.': 'Predvajanje tu ne dela. Shrani WAV in ga poslušaj.',
  'Clip too short. Record for at least 0.1 s.': 'Posnetek je prekratek. Snemaj vsaj 0,1 s.', 'No sound captured. Start the engine and try again.': 'Na posnetku ni zvoka. Zaženi motor in poskusi znova.', 'Audio did not start. Try again.': 'Zvok se ni zagnal. Poskusi znova.', 'Turn up the sound before recording.': 'Pred snemanjem vklopi zvok in povečaj glasnost.',
  'Audio interrupted. Try again.': 'Zvok se je prekinil. Poskusi znova.', 'Recording interrupted. Try again.': 'Snemanje se je prekinilo. Poskusi znova.', 'Could not start recording. Try again.': 'Snemanje se ni začelo. Poskusi znova.', 'Leaving garage': 'Odhajaš iz garaže',

  // drawing sheet; 'word|source' is where a figure comes from, 'in|…' is the inch
  'Thumper Garage  /  Technical drawing': 'Thumper Garage  /  Tehnična risba', 'THUMPER GARAGE    /    TECHNICAL DRAWING': 'THUMPER GARAGE    /    TEHNIČNA RISBA', 'right elevation': 'pogled z desne', 'left elevation': 'pogled z leve', Elevation: 'Stran pogleda',
  '{name} {view} in millimetres': '{name}, {view}, mere v milimetrih', '{name} {view} in inches': '{name}, {view}, mere v palcih', 'in|unit': 'palci', 'in|unit in': 'palcih', 'in|amount': 'palca', 'Close drawing': 'Zapri risbo', 'Download SVG': 'Prenesi SVG',
  Dimensions: 'Mere', Dimension: 'Mera', Model: 'Model', Reference: 'Referenca', Difference: 'Razlika', 'Reference source': 'Vir reference', 'Reference notes': 'Opombe k referencam', 'Model minus reference': 'Model minus referenca', 'Δ = model minus reference.': 'Δ = model minus referenca.', 'Model and reference dimensions in {unit}': 'Mere modela in referenčne mere v {unit}', 'Seat point': 'Točka sedenja',
  'Dimensions include the fitted equipment.': 'Mere vključujejo vso nameščeno opremo.', 'Model height without mirrors is {height} {unit}. The overall height includes mirrors. Reference conventions vary.': 'Model je brez ogledal visok {height} {unit}. Skupna višina je z ogledali. Viri višine ne merijo vsi enako.',
  'Seat point uses the rider marker above ground, which can differ from saddle height.': 'Točka sedenja je višina oznake voznika nad tlemi in se lahko razlikuje od višine sedeža.', 'Illustrative model · Do not scale for fabrication': 'Informativni model · Mer za izdelavo delov ne jemlji z risbe', 'Could not render this elevation. Try the other side or reopen the sheet.': 'Tega pogleda ni bilo mogoče narisati. Poskusi z drugo stranjo ali risbo odpri znova.',
  'Manual|source': 'Priročnik', 'Manufacturer|source': 'Proizvajalec', 'Parts catalogue|source': 'Katalog delov', 'Secondary source|source': 'Posredni vir', 'Calculated|source': 'Izračunano', 'Estimate|source': 'Ocena', 'Reference|source': 'Referenca', 'Garage data|source': 'Podatek garaže', 'No reference|source': 'Brez reference',
  'No value listed for this model.': 'Za ta model ni navedene vrednosti.', 'Marked as estimated in the garage specifications.': 'V podatkih garaže je označeno kot ocena.', 'The garage specifications provide this value without a field-level source.': 'Vrednost je iz podatkov garaže, brez navedenega vira.',

  // the classic synth takes over, and other faults
  'Using the classic engine sound: {reason}.': 'Vklopil se je klasični zvok motorja. Razlog: {reason}.', 'Physical sound unavailable': 'Fizikalni zvok ni na voljo', 'Physical model unavailable: {reason}': 'Fizikalni model ni na voljo: {reason}', 'status: {status}': 'stanje: {status}', 'Bike animation error': 'Napaka pri gibanju motorja',
  'physical engine module not available': 'fizikalni model se ni naložil', 'no AudioWorklet in this browser': 'ta brskalnik ne podpira tehnologije AudioWorklet', 'AudioWorklet needs https or localhost': 'AudioWorklet potrebuje https ali localhost', 'low-end CPU ({n} cores)': 'prešibak procesor (število jeder: {n})', 'physical engine failed to start': 'fizikalni model se ni zagnal',
  'physical engine stopped responding': 'fizikalni model se je nehal odzivati', 'audio CPU too high ({n} % of the block budget)': 'zvok preveč obremenjuje procesor ({n} % razpoložljivega časa)',

  // rolling road
  'clutch {n}%': 'sklopka {n} %', 'slip {n} rpm': 'zdrs {n} vrt/min', 'clutch slipping {n} rpm': 'sklopka drsi {n} vrt/min', 'Rolling road: {front}/{rear} sprockets, primary {primary}, rear tyre {dia} mm rolling Ø': 'Valji: verižnika {front}/{rear}, primarno razmerje {primary}, kotalni premer zadnje gume {dia} mm',

  // key names in the shortcut list
  Drag: 'Vleci', 'Right-drag / Shift-drag': 'Vleci z desno tipko / Shift + vleci', Wheel: 'Kolesce', Click: 'Klik', 'Double-click': 'Dvojni klik', 'Space (hold)': 'Preslednica (drži)', 'Z (hold)': 'Z (drži)', 'C · B (hold)': 'C · B (drži)', 'R (hold: restart)': 'R (drži: od začetka)',
  'Start|key': 'Start', 'Left stick': 'Leva palica', 'D-pad ↑': 'Smerna tipka ↑', 'D-pad ↓ (hold)': 'Smerna tipka ↓ (drži)', 'G (in ride)': 'G (med vožnjo)', 'Esc (in ride)': 'Esc (med vožnjo)',

  // short values on the spec sheet; longer descriptions stay as the makers print them
  liquid: 'tekočinsko', air: 'zračno', 'air-oil': 'zračno-oljno', 'Fuel injection': 'Vbrizg goriva', kick: 'nožni', electric: 'električni', 'dry-sump': 'suhi karter', 'wet-sump': 'mokri karter', 'Premix fuel and oil': 'Mešanica bencina in olja', 'Premix, 1 part oil to 25 parts petrol': 'Mešanica, 1 del olja na 25 delov bencina',
  'none|spec': 'brez', 'None|spec': 'Brez', 'single|spec': 'enojni', 'dual|spec': 'dvojni', 'left|spec': 'levo', 'right|spec': 'desno', Halogen: 'Halogenski', 'All LED': 'V celoti LED', 'Telescopic fork': 'Teleskopske vilice', 'Upside-down fork': 'Obrnjene teleskopske vilice', 'Swingarm with twin oil dampers': 'Nihajka z dvema oljnima amortizerjema',
  'Fan-cooled two-stroke single': 'Dvotaktni enovaljnik, hlajen z ventilatorjem', 'Mechanical drum': 'Mehanski boben', 'Hydraulic disc with floating caliper': 'Hidravlični kolut s plavajočo čeljustjo', 'Pressed steel backbone': 'Hrbtenični okvir iz prešane pločevine', 'Steel double-cradle frame, gloss black': 'Jeklen okvir z dvojno zanko, sijajno črn', 'Steel trellis frame, powder-coated': 'Jeklen palični okvir, prašno lakiran',
  'Wet multi-plate, cable operated': 'Večlamelna v oljni kopeli, na pletenico', 'Wet multi-plate in oil bath, cable operated': 'Večlamelna v oljni kopeli, na pletenico', 'Wet multi-plate slipper clutch, cable operated': 'Večlamelna v oljni kopeli, proti blokiranju kolesa, na pletenico', 'Automatic two-speed centrifugal clutches': 'Samodejni centrifugalni sklopki za dve prestavi',
  'Left-side chain drive': 'Veriga na levi strani', '1-N-2-3-4-5, left foot': '1-N-2-3-4-5, leva noga', '1-N-2-3-4-5-6, left foot': '1-N-2-3-4-5-6, leva noga', '1-N-2-3-4, foot shift': '1-N-2-3-4, nožno prestavljanje', 'spring preload': 'prednapetje vzmeti',
  'Piston-controlled ports': 'Kanale odpira bat', 'ECU-controlled electronic ignition': 'Elektronski vžig, krmili ga ECU', 'CD with electronic advance': 'CDI z elektronskim predvžigom', 'CDI (flywheel magneto)': 'CDI (magnetni vžigalnik)',

  // spec sheet
  Yes: 'Da', No: 'Ne', 'No specs yet': 'Podatkov še ni', 'There is no data for this bike yet.': 'Za ta motor še ni podatkov.', Sources: 'Viri', 'Try again': 'Poskusi znova', 'Drawing sheet': 'Tehnična risba',
  'Estimated shift guide': 'Ocenjena meja za prestavljanje', 'Inline four': 'Vrstni štirivaljnik', 'Parallel twin': 'Vrstni dvovaljnik', Single: 'Enovaljnik', 'at {rpm} rpm': 'pri {rpm} vrt/min', power: 'moč', torque: 'navor', 'ready to ride': 'za vožnjo', dry: 'suha',
  'Port control': 'Krmiljenje kanalov', 'Estimated value': 'Ocenjena vrednost', 'marks an estimated value.': 'označuje oceno.', Colours: 'Barve', 'How to recognise it': 'Kako ga prepoznaš', 'Full throttle': 'Poln plin',
  Transmission: 'Prenos', 'Chassis & dimensions': 'Podvozje in mere', Suspension: 'Vzmetenje', 'Sound character': 'Značaj zvoka',
  Displacement: 'Prostornina', Bore: 'Premer valja', 'Piston stroke': 'Hod bata', 'Compression ratio': 'Kompresijsko razmerje', Valves: 'Ventili', Valvetrain: 'Krmiljenje ventilov', Cooling: 'Hlajenje', 'Fuel system': 'Napajanje', Carburettor: 'Uplinjač', Ignition: 'Vžig', Starter: 'Zagon', 'Max power': 'Največja moč', '  @': '  @', 'Max torque': 'Največji navor',
  Idle: 'Prosti tek', Redline: 'Rdeče polje', 'Con-rod (c-c)': 'Dolžina ojnice', 'Cylinder tilt': 'Nagib valja', 'Balancer shaft': 'Uravnotežna gred', 'Valve lift — intake': 'Dvig sesalnega ventila', 'Valve lift — exhaust': 'Dvig izpušnega ventila', Lubrication: 'Mazanje', Gears: 'Prestave', 'Primary ratio': 'Primarno razmerje', 'Gear ratios': 'Prestavna razmerja', 'Final drive': 'Končni prenos', Chain: 'Veriga',
  Rake: 'Kot vilic', Trail: 'Predtek', Wheelbase: 'Medosna razdalja', 'Seat height': 'Višina sedeža', 'Ground clearance': 'Oddaljenost od tal', 'Dry weight': 'Suha masa', 'Wet weight': 'Masa s tekočinami', 'Fuel capacity': 'Rezervoar', Length: 'Dolžina', Width: 'Širina', Height: 'Višina', 'Top speed': 'Končna hitrost',
  'Front tyre': 'Sprednja guma', 'Rear tyre': 'Zadnja guma', 'Front rim': 'Sprednje platišče', 'Rear rim': 'Zadnje platišče', 'Spokes (front)': 'Napere spredaj', 'Spokes (rear)': 'Napere zadaj', Headlight: 'Žaromet', Battery: 'Akumulator', Generator: 'Generator', Type: 'Tip', Diameter: 'Premer', Travel: 'Hod', Adjustment: 'Nastavitve', Linkage: 'Vzvodje', Disc: 'Kolut', Drum: 'Boben', Pistons: 'Bati',
  Cylinders: 'Valji', 'Firing order': 'Vrstni red vžiga', 'Pipe pairing': 'Združevanje cevi', 'Starter motor': 'Moč zaganjalnika', 'Intake valve head': 'Krožnik sesalnega ventila', 'Exhaust valve head': 'Krožnik izpušnega ventila', 'Fork oil level': 'Nivo olja v vilicah',
  'Gear teeth': 'Zobje prestav', 'Shift pattern': 'Razpored prestav', Side: 'Stran', 'Tyre radius': 'Polmer gume', ABS: 'ABS', Variant: 'Različica', Discs: 'Koluti', 'Turning radius': 'Polmer obračanja', 'Swingarm length': 'Dolžina nihajke', 'Fork leg spacing': 'Razmik krakov vilic',
  'Spring free length': 'Prosta dolžina vzmeti', 'Spring installed length': 'Vgrajena dolžina vzmeti', 'Spring with spacer': 'Vzmet z distančnikom', 'Preload steps': 'Stopnje prednapetja', 'Standard preload': 'Osnovno prednapetje', 'Static sag': 'Poves brez voznika', 'Riding sag': 'Poves z voznikom', 'Shock stroke': 'Hod amortizerja', Outlets: 'Izpušne odprtine', 'Outlet positions': 'Položaji izpuhov',
  Character: 'Značaj', Muffler: 'Glušnik', 'Crank centre': 'Središče gredi', 'Crank inertia': 'Vztrajnost gredi', 'Primary gears': 'Primarni zobniki', 'Firing angles': 'Koti vžiga', 'Firing intervals': 'Razmiki vžigov', 'Final drive ratio': 'Končno razmerje', 'Kerb weight': 'Masa za vožnjo', 'Spring rate': 'Trdota vzmeti', 'Disc thickness': 'Debelina koluta', 'Eye to eye': 'Dolžina med očesi', 'Front load': 'Obremenitev spredaj', 'Front radius': 'Polmer spredaj', 'Rear radius': 'Polmer zadaj', 'Rolling radius': 'Kotalni polmer', 'Footpeg height': 'Višina stopalk', 'Oil volume': 'Količina olja', 'Outlet position': 'Položaj izpuha', 'Second outlet': 'Drugi izpuh', 'Exhaust weight': 'Masa izpuha',

  // messages
  'The drawing could not be opened. Your bike is still in the garage.': 'Risbe ni bilo mogoče odpreti. Motor je še v garaži.', 'Drawing unavailable': 'Risba ni na voljo', '{bike} could not be built. Showing a stand-in.': '{bike} se ni sestavil. Kažem nadomestek.', 'Something broke': 'Nekaj se je pokvarilo',
  'The build in this link is not valid. Showing the stock bike.': 'Predelava v tej povezavi ni veljavna. Kažem serijski motor.', 'No bike called "{id}". Showing the {bike}.': 'Motorja »{id}« ni. Kažem {bike}.', 'This bike has no part "{id}".': 'Ta motor nima dela »{id}«.', 'The garage did not open': 'Garaža se ni odprla', 'Configurator unavailable': 'Predelava ni na voljo',

  // shortcuts
  'Keyboard and mouse': 'Tipkovnica in miška', 'Bikes & modes': 'Motorji in načini', 'switch bike': 'zamenjaj motor', 'bike picker': 'izbira motorja', 'garage mode': 'garaža', 'take apart': 'razstavi', 'ride mode': 'vožnja', 'configurator (paint, wheels, exhaust…)': 'predelave (barva, kolesa, izpuh …)', 'spec sheet': 'podatki',
  orbit: 'zavrti', pan: 'premakni', zoom: 'približaj', 'next / prev view': 'naslednji / prejšnji pogled', turntable: 'vrtljiva miza', 'frame selected part / bike': 'pokaži izbrani del / motor', select: 'izberi', 'fly to part': 'poleti k delu', 'isolate selection': 'samo izbrani del', 'isolate its group': 'samo njegova skupina', 'x-ray': 'rentgen', 'ghost / hide others': 'skrij druge', 'clear selection & isolation': 'počisti izbor', 'search parts': 'poišči del', 'callout labels': 'napisi',
  'start / stop': 'zaženi / ugasni', rev: 'plin', blip: 'na kratko dodaj plin', 'exhaust A ⇄ B': 'izpuh A ⇄ B', 'slow motion −/+': 'počasneje / hitreje', 'spread −/+': 'razmik −/+', 'gear up / down · neutral': 'prestava gor / dol · prosti tek', clutch: 'sklopka', mute: 'utišaj',
  'throttle / brake (hold S stopped: back up)': 'plin / zavora (stoje drži S: vzvratno)', 'steer (tap = correct, hold = turn)': 'krmili (tapni = popravi, drži = zavij)', 'rear brake · pivot turn': 'zadnja zavora · obrat na mestu', 'gear up / down': 'prestava gor / dol', 'body back / forward': 'telo nazaj / naprej', 'camera · look back': 'kamera · pogled nazaj', 'rolling respawn': 'postavi nazaj na progo', 'HUD game → minimal → off': 'prikaz: igra → malo → nič', 'pause · modes · bike · settings': 'premor · načini · motor · nastavitve', 'ride controls': 'tipke za vožnjo',
  'Gamepad (ride)': 'Igralni plošček (vožnja)', 'throttle / brake': 'plin / zavora', steer: 'krmili', 'rear brake · clutch': 'zadnja zavora · sklopka', camera: 'kamera', respawn: 'nazaj na progo', 'pause (menus: D-pad + A / B)': 'premor (meni: D-pad + A / B)',
  Interface: 'Vmesnik', 'toggle side panels': 'odpri ali zapri stranska okna', 'this help': 'ta pomoč', 'back to the garage': 'nazaj v garažo', 'pause · modes · settings': 'premor · načini · nastavitve',

  // messages while riding: timer, checkpoint label, goals, tricks, notes
  'GO!': 'GREMO!', 'WRONG WAY': 'NAPAČNA SMER', 'BACK TO TRAIL': 'NAZAJ NA PROGO', SUMMIT: 'VRH', FINISH: 'CILJ', 'CHECKPOINT {n}/{total}': 'TOČKA {n}/{total}',
  'FREE RIDE': 'PROSTA VOŽNJA', 'TIME TRIAL': 'VOŽNJA NA ČAS', MOTOCROSS: 'MOTOKROS', STUNTS: 'TRIKI', 'HILL CLIMB': 'VZPON', 'Free Ride': 'Prosta vožnja', 'Time Trial': 'Vožnja na čas', Motocross: 'Motokros', 'Stunt Challenge': 'Triki', 'Hill Climb': 'Vzpon',
  LAP: 'KROG', BEST: 'REKORD', LAST: 'ZADNJI', TIME: 'ČAS', '{n} m climb': '{n} m vzpona', 'NEW BEST LAP': 'NAJBOLJŠI KROG DOSLEJ',
  'GOAL {n}/{total}': 'IZZIV {n}/{total}', RESPAWN: 'NAZAJ NA PROGO', 'BACK ON TRACK': 'SPET NA PROGI', RESCUED: 'REŠEN', 'RETURN TO THE TRAIL': 'VRNI SE NA PROGO',
  'WHEELIE {n} m': 'PO ZADNJEM {n} m', 'STOPPIE {n} m': 'PO PREDNJEM {n} m', 'POWERSLIDE {n} s': 'DRSENJE {n} s', AIR: 'SKOK', 'BIG AIR': 'VELIK SKOK', 'NOSE HIGH': 'NOS VISOKO', 'NOSE LOW': 'NOS NIZKO', WHIP: 'WHIP', 'CLEAN LANDING': 'ČIST PRISTANEK',
  'COMBO LOST': 'NIZ IZGUBLJEN', 'COMBO x{n} BANKED': 'NIZ x{n} SHRANJEN', 'x{n} COMBO': 'NIZ x{n}',
  'Round the valley': 'Krog po dolini', 'Gate drop': 'Štartna rampa', 'Rubber side down': 'Vedno na kolesih', Momentum: 'Zalet', 'Chin on the tank': 'Brada na rezervoarju', 'It does climb': 'Pa gre v hrib', 'Flat out': 'Na polno', 'Three figures': 'Čez sto', Sideways: 'Počez',
  'One wheel': 'Na enem kolesu', 'Nose stand': 'Stoja na nosu', Airborne: 'V zraku', 'Whip it': 'Vrzi ga počez', 'Show rider': 'Artist', 'All-rounder': 'Vsestranski voznik', Golden: 'Zlat',
  CRASHED: 'PADEC', 'gas to go again': 'dodaj plin za nadaljevanje', 'Hit an obstacle': 'Zadel si oviro', 'Lost the front — lowside': 'Spodneslo je sprednje kolo', Lowsided: 'Spodneslo te je', 'Spun out': 'Zavrtelo te je', 'Looped out': 'Prevrnil si se nazaj', 'Looped out on landing': 'Ob pristanku si se prevrnil nazaj',
  'Looped the wheelie': 'Prevrnil si se nazaj', 'Over the bars': 'Čez krmilo', 'Nose-dived the landing': 'Pristal si na nosu', 'Landed leaned over': 'Pristal si nagnjen', 'Cased it — hard landing': 'Prekratek skok, trd pristanek',
  'Hold Gas to launch on GO': 'Drži plin in spelji ob GREMO', 'Hold W to rev · the bike launches in 1st on GO': 'Drži W za plin · ob GREMO spelje v prvi', 'Stalled!': 'Crknil je!', 'Engine off': 'Motor je ugasnjen', 'Tap Start': 'Pritisni Zaženi',
  'Hold A to kick-start': 'Drži A in ga brcni', 'Hold A to start': 'Drži A za zagon', 'Press Enter to kick-start': 'Pritisni Enter in ga brcni', 'Press Enter to start': 'Pritisni Enter za zagon', 'auto-clutch on': 'samodejna sklopka', 'pull the clutch (X)': 'stisni sklopko (X)', 'pull the clutch (X) or select N': 'stisni sklopko (X) ali daj v prosti tek (N)',
  'Hold Gas to ride': 'Drži plin in pelji', 'Pull RT to ride · automatic · Start for modes': 'RT za plin · avtomatik · Start za načine', 'Hold W to ride · automatic · Esc for modes': 'Drži W za plin · avtomatik · Esc za načine', 'Pull RT to ride · RB / LB shift up / down · Start for modes': 'RT za plin · RB / LB prestavi gor / dol · Start za načine', 'Hold W to ride · E / Q shift up / down · Esc for modes': 'Drži W za plin · E / Q prestavi gor / dol · Esc za načine',
  '1st gear': 'Prva prestava', '1st gear · N for neutral': 'Prva prestava · N za prosti tek', 'Neutral · throttle or E to engage': 'Prosti tek · plin ali E za prestavo', 'Hold R to respawn': 'Drži R za vrnitev na progo', 'Shift up with +': 'Prestavi gor s +', 'Shift up: E': 'Prestavi gor: E',
  'Chase cam': 'Kamera za motorjem', 'Helmet cam': 'Kamera v čeladi', 'Cinematic cam': 'Filmska kamera', 'Free orbit': 'Prosta kamera', 'Auto-clutch ON': 'Samodejna sklopka vklopljena', 'Auto-clutch OFF': 'Samodejna sklopka izklopljena', 'No headlight fitted': 'Ta motor nima žarometa', 'Headlight on': 'Luč prižgana', 'Headlight off': 'Luč ugasnjena',
  'Autopilot ON': 'Avtopilot vklopljen', 'Autopilot OFF': 'Avtopilot izklopljen', 'Listen: {where}': 'Poslušaš: {where}', 'behind the bike': 'za motorjem', 'rider (helmet)': 'voznik (v čeladi)', trackside: 'ob progi', 'follow camera': 'kot kamera',
  'Hold Enter to switch the engine off': 'Drži Enter, da ugasneš motor', 'Select neutral (N) or pull the clutch (X) to start': 'Za zagon daj v prosti tek (N) ali stisni sklopko (X)', 'Exhaust A/B: set up two exhausts in the garage engine panel': 'Izpuh A/B: v garaži pri motorju izberi dva izpuha', 'classic sound ignores it': 'klasični zvok ga ne upošteva',
  'HUD: game': 'Prikaz: igra', 'HUD: minimal': 'Prikaz: najmanj', 'HUD: off (H)': 'Prikaz: izklopljen (H)', 'HUD: dashboard': 'Prikaz: armatura', 'Riding on Easy · Esc → Settings to change': 'Voziš na lahki stopnji · spremeniš jo z Esc v nastavitvah',

  // key hints and touch controls while riding
  'hold to open the throttle': 'drži za plin', Respawn: 'Nazaj na progo', 'back on the trail, rolling': 'na progi, že v gibanju', 'Shift up': 'Prestavi gor', 'every gear is yours: 1 → 2 → 3': 'prestavljaš sam: 1 → 2 → 3', Steer: 'Krmili', 'tap to correct, hold to turn': 'tapni za popravek, drži za zavoj',
  'Slide the rear': 'Zadek počez', 'rear brake and steer, gas to drive out of it': 'zadnja zavora in krmilo, s plinom ven iz zavoja', 'Lean back in the air': 'V zraku se nagni nazaj', 'hold to lift the front for the landing': 'drži, da pred pristankom dvigneš prednje kolo', 'steer in the air, let go before you land': 'v zraku zavij, pred pristankom spusti', 'Jump higher': 'Skoči višje', 'crouch forward on the face, pull back at the lip': 'na odskočišču se skloni naprej, na robu potegni nazaj',
  Pause: 'Premor', 'Change camera': 'Zamenjaj kamero', Reset: 'Na progo', 'Respawn on trail': 'Nazaj na progo', 'Start engine': 'Zaženi motor', 'Pull clutch': 'Stisni sklopko', 'Steer left': 'Zavij levo', 'Steer right': 'Zavij desno', 'Shift down': 'Prestavi dol', Gas: 'Plin',
  'Brake. Pull down for the rear brake only: steer and the back comes round.': 'Zavora. Potegni dol samo za zadnjo zavoro: zavij in zadek gre naokrog.', 'Throttle. Slide up to lean forward or down to lean back.': 'Plin. Potegni gor za nagib naprej ali dol za nagib nazaj.',

  // ride menu: modes, settings, goals, results. 'word|context' is the same English word with another meaning (tc in i18n.js)
  '#pt': ['točka', 'točki', 'točke', 'točk'],
  Paused: 'Premor', 'ride now': 'spelji', 'Ride|hint': 'Pelji', 'The ride stopped': 'Vožnja se je ustavila', 'pick a mode': 'izberi način', 'Hold Gas and slide ↑ forward or ↓ back · Shift with − and +': 'Drži Plin: palec ↑ naprej, ↓ nazaj · Prestavljaš z − in +',
  '{mode} · the world is paused, the engine idles': '{mode} · vse stoji, motor teče v prostem teku', Resume: 'Nadaljuj', 'Restart {mode}': 'Od začetka: {mode}', 'Back to the start line': 'Nazaj na štart', 'The whole valley, no clock': 'Vsa dolina, brez štoparice',
  Settings: 'Nastavitve', 'Goals {n}/{total}': 'Izzivi {n}/{total}', 'Goals · {n} of {total}': 'Izzivi · {n} od {total}', Goals: 'Izzivi', Bike: 'Motor', 'Exhaust A ⇄ B': 'Izpuh A ⇄ B', 'set A/B in the garage': 'izbereš v garaži', classic: 'klasični zvok',
  choose: 'izbiraj', 'select|menu': 'potrdi', resume: 'nadaljuj', bike: 'motor', change: 'spremeni', back: 'nazaj', retry: 'še enkrat', modes: 'načini', 'pause any time': 'premor', controls: 'tipke',
  'Ride settings': 'Vožnja', 'Tap an option to save it': 'Tapni, kar želiš. Shrani se samo.', '← → to change · saved for next time': '← → spremeni · shrani se za naslednjič', Back: 'Nazaj',
  'Riding assists': 'Pomoč pri vožnji', Easy: 'Lahko', Normal: 'Normalno', Sim: 'Simulacija', Automatic: 'Avtomatik', Assisted: 'Ročni s pomočjo', Manual: 'Ročni', 'Auto-clutch': 'Samodejna sklopka', On: 'Da', 'Off|setting': 'Ne', 'Off|none': 'Brez',
  Chase: 'Za motorjem', Helmet: 'Čelada', Cinematic: 'Filmska', 'Free orbit|setting': 'Prosta', HUD: 'Prikaz', Game: 'Igra', Dashboard: 'Armatura', Minimal: 'Najmanj', Units: 'Enote', 'Sound volume': 'Glasnost', Headphones: 'Slušalke',
  'Laps (trial, motocross)': 'Krogi (na čas, motokros)', 'Ghost of best lap': 'Duh najboljšega kroga', 'Control hints': 'Namigi za tipke',
  '{mode} · finished': '{mode} · konec', 'NO MEDAL': 'BREZ MEDALJE', 'NEW HIGH SCORE': 'NOV REKORD', 'NEW RECORD': 'NOV REKORD', 'Lap {n}': '{n}. krog', 'High score': 'Rekord', Best: 'Rekord', 'Gold|medal': 'Zlato', 'Silver|medal': 'Srebro', 'Bronze|medal': 'Bron', 'Crashes · respawns': 'Padci · vrnitve na progo', Tricks: 'Triki', Retry: 'Še enkrat', Modes: 'Načini',
  'Finish a lap in Time Trial': 'Odpelji cel krog v vožnji na čas', 'Finish a lap in Motocross': 'Odpelji cel krog motokrosa', 'A lap of the valley without a crash or a respawn': 'Krog po dolini brez padca in brez vrnitve na progo', 'A motocross lap without touching the brakes': 'Krog motokrosa, ne da bi se dotaknil zavor',
  'Reach 52 km/h: lie down (K, or gas thumb forward) and use the hills': 'Doseži 52 km/h: ulezi se (K ali palec na plinu naprej) in izkoristi spuste', 'Reach the summit in Hill Climb': 'V vzponu pripelji do vrha', 'Reach {n} km/h': 'Doseži {n} km/h',
  'Hold a slide for {n} s (rear brake and steer, or gas out of the corner)': 'Pelji {n} s počez (zadnja zavora in krmilo ali plin iz zavoja)', 'Hold a slide for {n} s (gas out of the corner)': 'Pelji {n} s počez (s plinom iz zavoja)',
  'Wheelie for {n} m': 'Pelji {n} m po zadnjem kolesu', 'Stoppie for 4 m': 'Pelji 4 m po sprednjem kolesu', 'Jump {n} m and ride away': 'Skoči {n} m daleč in odpelji naprej', 'Throw the bike 25° sideways in the air and land it straight': 'V skoku vrzi motor 25° počez in pristani naravnost',
  'Three different tricks in one combo': 'Trije različni triki v enem nizu', 'A medal in all four events': 'Medalja v vseh štirih načinih', 'A gold medal in Time Trial or Motocross': 'Zlata medalja v vožnji na čas ali v motokrosu',

  // controls card (F1), footer and key caps in the ride
  'F1 / ? controls · Esc menu · R respawn': 'F1 / ? tipke · Esc meni · R na progo', 'Start menu · hold D-pad ↓ respawn · hold View restart': 'Start meni · drži D-pad ↓ nazaj na progo · drži View od začetka',
  'Brake (hold when stopped: back up)': 'Zavora (stoje drži: vzvratno)', 'Rear brake (while steering: slide)': 'Zadnja zavora (v zavoju počez)', 'Steer (in the air: whip)': 'Krmili (v skoku: vrzi ga počez)', 'Gear up / down (Shift = up)': 'Prestava gor / dol (Shift = gor)', 'Clutch lever': 'Sklopka',
  'Body back / forward (K, then I at the lip: jump higher)': 'Telo nazaj / naprej (K, nato I: višji skok)', 'Start engine · stop (hold on the move)': 'Zaženi / ugasni (med vožnjo drži)', 'Exhaust A / B': 'Izpuh A / B', 'Exhaust A / B (set in the garage)': 'Izpuh A / B (izbereš v garaži)',
  'Camera: chase · helmet · trackside · orbit': 'Kamera (štirje pogledi)', 'Look back': 'Pogled nazaj', 'Respawn (at speed: hold · long hold: restart)': 'Nazaj na progo (drži · dolgo: od začetka)', 'Auto-clutch on/off': 'Samodejna sklopka da / ne',
  'HUD on/off': 'Prikaz da / ne', 'Rider on/off': 'Voznik da / ne', 'Show / hide controls': 'Pokaži / skrij tipke', 'Pause · modes · settings': 'Premor · načini · nastavitve', 'B (hold)': 'B (drži)', 'L-stick': 'leva palica', 'R-stick ↓': 'desna palica ↓', 'R-stick ↑': 'desna palica ↑',

  // dashboard and the small words on the gauge
  Surface: 'Podlaga', Trip: 'Pot', 'Last jump': 'Zadnji skok', THR: 'PLIN', 'F.BRK': 'ZAV. SPR.', 'R.BRK': 'ZAV. ZAD.', CLUTCH: 'SKLOPKA', 'AUTO CLUTCH': 'SAMOD. SKLOPKA', LIMITER: 'OMEJEVALNIK', HEADLIGHT: 'LUČ', ENGINE: 'MOTOR', 'ENGINE OFF': 'MOTOR UGASNJEN', 'STARTING…': 'ZAGANJAM …', AUTOPILOT: 'AVTOPILOT',
  GEAR: 'PRESTAVA', 'GEAR|short': 'PREST.', 'GEAR · AUTO': 'AVTOMATIK', AUTO: 'AVTOMATIK', 'SHIFT +': 'GOR +', 'SHIFT ▲ RB': 'GOR ▲ RB', 'SHIFT ▲ E': 'GOR ▲ E', SPEED: 'HITROST', TRIP: 'POT', 'ENDURO COMPUTER': 'ENDURO RAČUNALNIK', '×1000 r/min': '×1000 vrt/min', '{speed} · gear {gear} · {rpm} rpm': '{speed} · prestava {gear} · {rpm} vrt/min',
  'Dirt|ground': 'Zemlja', 'Grass|ground': 'Trava', 'Gravel|ground': 'Makadam', 'Rock|ground': 'Skala', 'Mud|ground': 'Blato', 'Mud / water|ground': 'Blato / voda', 'Water|ground': 'Voda', 'Sand|ground': 'Pesek', 'Asphalt|ground': 'Asfalt', REAR: 'ZADNJA', FWD: 'NAPREJ', BACK: 'NAZAJ',

  // banners on the trail
  'START · FINISH': 'ŠTART · CILJ', 'CHECKPOINT {n}': 'TOČKA {n}', 'LAP TIME': 'ČAS KROGA', 'Start / Finish': 'Štart / cilj', 'Flow Berms': 'Tekoči zavoji', 'Tabletop Straight': 'Ravnina z mizo', 'Hairpin Berm': 'Lasnica z nasipom', Whoops: 'Grbine', 'Fire Road': 'Gozdna cesta', 'Creek Crossing': 'Prehod čez potok', 'The Doubles': 'Dvojni skoki',
  'Forest Single-Track': 'Gozdna steza', 'Rocky Climb': 'Skalnat vzpon', 'Ridge Descent': 'Spust z grebena', 'Mud Bog': 'Blatna kotanja', 'Step-Up & Big Table': 'Stopnica in velika miza', 'Last Berm': 'Zadnji nasip',

  // ride did not start
  'Ride mode is not in this build': 'V tej različici ni vožnje', 'The rest of the garage works.': 'Ostalo v garaži dela.', 'The ride did not start': 'Vožnja se ni zagnala', 'You can keep using the garage.': 'Garaža še vedno dela.',
};
