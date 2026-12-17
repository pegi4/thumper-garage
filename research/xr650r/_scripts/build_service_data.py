import json
SM = "SM-2000-ED"
def P(mp):  # manual page -> pdf page using section-1 offset table
    return mp
rows = {}
def add(section, item, value=None, unit="mm", standard=None, service_limit=None, page=None, pdf=None, doc=SM, note=None, applies=None, nature="oem-manual"):
    e = {"item": item, "value": value, "unit": unit, "standard": standard, "service_limit": service_limit,
         "source": {"doc": doc, "page": page, "pdf_page": pdf}, "nature": nature}
    if note: e["note"] = note
    if applies: e["applies_to"] = applies
    rows.setdefault(section, []).append(e)

# ---------------- GENERAL (SM 1-4 / pdf 8) ----------------
g = "general_dimensions"
add(g, "Overall length", 2255, applies="ED/DK/U (SM 2000 edition)", page="1-4", pdf=8)
add(g, "Overall width", 825, page="1-4", pdf=8)
add(g, "Overall height", 1245, page="1-4", pdf=8)
add(g, "Wheelbase", 1485, applies="ED, DK types", page="1-4", pdf=8)
add(g, "Wheelbase", 1490, applies="U type (Australia)", page="1-4", pdf=8)
add(g, "Seat height", 939, page="1-4", pdf=8)
add(g, "Footpeg height", 411, page="1-4", pdf=8)
add(g, "Ground clearance", 305, page="1-4", pdf=8)
add(g, "Dry weight", 131, "kg", applies="ED, DK", page="1-4", pdf=8)
add(g, "Dry weight", 133, "kg", applies="U", page="1-4", pdf=8)
add(g, "Curb weight", 142, "kg", applies="ED, DK", page="1-4", pdf=8)
add(g, "Curb weight", 144, "kg", applies="U", page="1-4", pdf=8)
add(g, "Engine dry weight", 40.9, "kg", page="1-4", pdf=8)
# US owner's manual / press
for y, pg in (("OM-2005", "160"), ("OM-2006", "160"), ("OM-2007", "158")):
    add(g, "Overall length", 2195, applies="USA/Canada " + y[-4:], doc=y, page=pg)
    add(g, "Overall width", 825, applies="USA/Canada " + y[-4:], doc=y, page=pg)
    add(g, "Overall height", 1240, applies="USA/Canada " + y[-4:], doc=y, page=pg)
    add(g, "Wheelbase", 1475, applies="USA/Canada " + y[-4:], doc=y, page=pg)
add(g, "Dry weight", 125.5, "kg", applies="USA 2005-2006 (49-state); 127 kg California", doc="OM-2005", page="160")
add(g, "Wheelbase", 58.3, "in", applies="USA 2004/2005 press spec (=1481 mm derived)", doc="HN-2005-SPEC", page="web", nature="oem-brochure")
add(g, "Seat height", 36.8, "in", applies="USA 2004/2005 press spec (=935 mm derived)", doc="HN-2005-SPEC", page="web", nature="oem-brochure")
add(g, "Ground clearance", 12.0, "in", applies="USA 2004/2005 press spec (=305 mm)", doc="HN-2005-SPEC", page="web", nature="oem-brochure")
add(g, "Dry weight", 277, "lb", applies="USA 2004/2005 press spec (=125.6 kg)", doc="HN-2005-SPEC", page="web", nature="oem-brochure")

f = "frame_chassis"
add(f, "Frame type", "Semi-double cradle", None, page="1-4", pdf=8, note="frame material not stated in SM; bolt-on sub-frame (sec 2-5); frame down tube is the engine-oil reservoir (oil strainer M27 + drain bolt M8 in down tube, torque table 1-14). See fiche F-25/F__2600 FRAME BODY drawing.")
add(f, "Front suspension", "Telescopic fork (46 mm leading-axle Kayaba cartridge fork per US press release)", None, page="1-4", pdf=8)
add(f, "Front cushion stroke", 285, page="1-4", pdf=8)
add(f, "Rear suspension", "Swingarm (Pro-Link)", None, page="1-4", pdf=8)
add(f, "Rear wheel travel", 307, page="1-4", pdf=8)
add(f, "Rear wheel travel", 308, applies="USA OM", doc="OM-2007", page="161")
add(f, "Rear damper", "Nitrogen gas filled damper with reserve tank", None, page="1-4", pdf=8)
add(f, "Front tire size", "3.00-21 51P", None, applies="ED/DK/U", page="1-4", pdf=8)
add(f, "Rear tire size", "4.50-18 70P", None, applies="ED/DK/U", page="1-4", pdf=8)
add(f, "Tire brand (F/R)", "IRC TR8 / TR8", None, applies="ED/DK/U", page="1-4", pdf=8)
add(f, "Front tire size", "80/100-21M/C 51M", None, applies="USA 2005-2007", doc="OM-2007", page="161")
add(f, "Rear tire size", "110/100-18M/C 64M", None, applies="USA 2005-2007", doc="OM-2007", page="161")
add(f, "Tire type", "bias-ply, tube type", None, doc="OM-2005", page="163")
add(f, "Front brake", "Hydraulic single disc (240 mm disc, twin-piston caliper per US press)", None, page="1-4", pdf=8)
add(f, "Rear brake", "Hydraulic single disc (240 mm disc, single-piston caliper per US press)", None, page="1-4", pdf=8)
add(f, "Brake disc diameter front", 240, doc="HN-2005-SPEC", page="web", nature="oem-brochure")
add(f, "Brake disc diameter rear", 240, doc="HN-2005-SPEC", page="web", nature="oem-brochure")
add(f, "Fork tube (stanchion) diameter", 46, doc="HN-2005-SPEC", page="web", nature="oem-brochure")
add(f, "Caster angle", "27°32'", "deg", applies="ED/DK/U", page="1-4", pdf=8)
add(f, "Trail length", 108, applies="ED/DK/U", page="1-4", pdf=8)
add(f, "Caster angle", "27°47'", "deg", applies="USA 2005-2007", doc="OM-2007", page="161")
add(f, "Trail length", 111, applies="USA 2005-2007", doc="OM-2007", page="161")
add(f, "Fuel tank capacity", 10.0, "L", page="1-4", pdf=8)
add(f, "Fuel tank reserve capacity", 4.5, "L", applies="ED/DK/U SM (as printed; US OM gives 2.0 L)", page="1-4", pdf=8)
add(f, "Fuel tank reserve capacity", 2.0, "L", applies="USA 2005-2007", doc="OM-2007", page="158")
add(f, "Passenger capacity", "operator only", None, doc="OM-2007", page="159")
add(f, "Maximum weight capacity", 100, "kg", doc="OM-2007", page="159")

e = "engine_general"
add(e, "Type", "Gasoline, liquid cooled 4-stroke SOHC (RFVC radial 4-valve)", None, page="1-4", pdf=8)
add(e, "Cylinder arrangement", "Single cylinder inclined 13° (from vertical)", None, page="1-4", pdf=8)
add(e, "Bore x stroke", "100.0 x 82.6", page="1-4", pdf=8)
add(e, "Displacement", 649, "cm3", page="1-4", pdf=8)
add(e, "Compression ratio", "10.0:1", None, page="1-4", pdf=8)
add(e, "Valve train", "4-valve, single chain driven SOHC", None, page="1-4", pdf=8)
add(e, "Intake valve opens", "15° BTDC", None, page="1-4", pdf=8, note="valve timing at 1 mm lift")
add(e, "Intake valve closes", "45° ABDC", None, page="1-4", pdf=8)
add(e, "Exhaust valve opens", "45° BBDC", None, page="1-4", pdf=8)
add(e, "Exhaust valve closes", "15° ATDC", None, page="1-4", pdf=8)
add(e, "Lubrication system", "Forced pressure and dry sump (oil tank in frame down tube)", None, page="1-4", pdf=8)
add(e, "Oil pump type", "Trochoid / double rotor", None, page="1-4", pdf=8)
add(e, "Cooling", "Liquid cooled", None, page="1-4", pdf=8)
add(e, "Air filtration", "Oiled polyurethane foam", None, page="1-4", pdf=8)
add(e, "Carburetor type", "Piston valve type (Keihin, 40 mm per US press release)", None, page="1-5", pdf=9)
add(e, "Throttle bore", 42, applies="SM ED/DK/U as printed", page="1-5", pdf=9, note="US press release says 'Keihin 40mm piston-valve'")
add(e, "Carburetor bore", 40, applies="USA press", doc="HN-2005-SPEC", page="web", nature="oem-brochure")

d = "drive_train"
add(d, "Clutch system", "Multi-plate, wet", None, page="1-5", pdf=9)
add(d, "Clutch operation", "Cable operated", None, page="1-5", pdf=9)
add(d, "Transmission", "Constant mesh, 5-speed", None, page="1-5", pdf=9)
add(d, "Primary reduction", "1.651 (71/43)", None, page="1-5", pdf=9, note="primary drive gear 43T, driven (clutch outer) 71T")
for gear, val in (("1st", "3.083 (37/12)"), ("2nd", "2.125 (34/16)"), ("3rd", "1.666 (30/18)"), ("4th", "1.333 (28/21)"), ("5th", "1.115 (29/26)")):
    add(d, f"Gear ratio {gear}", val, None, page="1-5", pdf=9, note="tooth counts countershaft/mainshaft in parentheses")
add(d, "Final reduction", "3.429 (48/14)", None, applies="ED, DK and USA", page="1-5", pdf=9)
add(d, "Final reduction", "2.733 (41/15)", None, applies="U type (Australia)", page="1-5", pdf=9)
add(d, "Gearshift pattern", "Left foot return, 1-N-2-3-4-5", None, page="1-5", pdf=9)
add(d, "Drive chain size/links", "DID520VM or RK520KZO, 110 links", None, applies="ED, DK", page="1-10", pdf=14)
add(d, "Drive chain size/links", "DID520VM or RK520KZO, 108 links", None, applies="U", page="1-10", pdf=14)
add(d, "Drive chain slack", "20-30", page="1-10", pdf=14)
add(d, "Drive chain length at 41 pins/40 links", None, standard=None, service_limit=638, page="1-10", pdf=14)
add(d, "New drive chain length 41 pins", 635, doc="OM-2007", page="161")
add(d, "Master link pin projection", "1.2-1.4", page="3-17", pdf=57)
add(d, "Master link staked diameter", "5.50-5.80", page="3-18", pdf=58)
add(d, "Chain slipper groove depth limit", None, service_limit=8, doc="OM-2007", page="125")
add(d, "Chain roller min diameter", None, service_limit=25, doc="OM-2007", page="125")
add(d, "Drive sprocket", "14T", None, applies="USA", doc="OM-2007", page="160")
add(d, "Driven sprocket", "48T", None, applies="USA", doc="OM-2007", page="160")

el = "electrical"
add(el, "Ignition system", "CDI (capacitive discharge)", None, page="1-5", pdf=9)
add(el, "Spark plug standard", "NGK BKR7E-11 / DENSO K22PR-U11", None, page="1-11", pdf=15)
add(el, "Spark plug optional", "NGK BKR8E-11 / DENSO K24PR-U11", None, page="1-11", pdf=15)
add(el, "Spark plug gap", "1.00-1.10", page="1-11", pdf=15)
add(el, "Ignition coil primary peak voltage", "100 V minimum", None, page="1-11", pdf=15)
add(el, "Ignition pulse generator peak voltage", "0.7 V minimum", None, page="1-11", pdf=15)
add(el, "Exciter coil peak voltage", "100 V minimum", None, page="1-11", pdf=15)
add(el, "Ignition timing initial", "6° BTDC at 1,300 rpm", None, page="1-11", pdf=15)
add(el, "Ignition timing full advance", "31° BTDC at 3,500 rpm", None, page="1-11", pdf=15)
add(el, "AC regulator regulated voltage", "13.5-14.5 V / 4,500 rpm", None, page="1-11", pdf=15)
add(el, "Lighting coil resistance (20°C)", "0.1-1.0", "ohm", page="1-11", pdf=15)
add(el, "Regulator/rectifier regulated voltage", "13.7-15.3 V / 4,500 rpm", None, page="1-11", pdf=15)
add(el, "DC coil resistance (20°C)", "0.2-1.2", "ohm", page="1-11", pdf=15)
add(el, "Headlight bulb", "12V 35/35W", None, applies="ED/DK/U", page="1-11", pdf=15)
add(el, "Position light", "12V 5W", None, applies="ED", page="1-11", pdf=15)
add(el, "Tail/brake light", "12V 21/5W", None, applies="ED/DK/U", page="1-11", pdf=15)
add(el, "Turn signal light", "12V 21W x 4", None, applies="DK/U (turn signals)", page="1-11", pdf=15)
add(el, "Meter light", "12V 3.4W", None, page="1-11", pdf=15)
add(el, "Turn signal indicator (U type)", "12V 3.4W", None, page="18-5", pdf=317)
add(el, "High beam indicator (U type)", "12V 1.7W", None, page="18-5", pdf=317)
add(el, "Wiring diagram part number (U type)", "0030Z-MBN-6500", None, page="18-5", pdf=317)
add(el, "Electrical components on U-type wiring diagram", "AC regulator, condenser, regulator/rectifier, alternator (lighting + DC coils), ignition pulse generator, ignition coil, ICM, front/rear brake light switches, engine stop switch, lighting/dimmer/horn/turn-signal switch, horn, turn signal relay, speedometer (meter light, turn & high-beam indicators), headlight 12V35/35W, brake/taillight 12V5/21W, 4 turn signals 12V21W. No battery.", None, page="18-5", pdf=317)
add(el, "Alternator output", "0.074 kW / 5,000 rpm", None, applies="USA", doc="OM-2007", page="162")
add(el, "Headlight", "12V-35W", None, applies="USA", doc="OM-2007", page="162")
add(el, "Taillight", "12V-3.4W", None, applies="USA", doc="OM-2007", page="162")
add(el, "Battery", "none (no battery; AC lighting + DC circuit via regulator/rectifier and condenser on ED/DK/U per wiring diagram)", None, page="18 (wiring)", pdf=313, note="derived from wiring diagram: no battery shown; condenser fitted")

lub = "lubrication"
add(lub, "Engine oil capacity at draining", 1.56, "L", page="1-6", pdf=10)
add(lub, "Engine oil capacity at oil filter change", 1.6, "L", page="1-6", pdf=10)
add(lub, "Engine oil capacity at disassembly", 2.0, "L", page="1-6", pdf=10)
add(lub, "Recommended oil", "Honda 4-stroke, API SE/SF/SG (SM); SAE 10W-30 JASO MA (US OM 2007)", None, page="1-6", pdf=10)
add(lub, "Oil pump rotor A,B body clearance", None, standard="0.15-0.22", service_limit=0.35, page="1-6", pdf=10)
add(lub, "Oil pump rotor tip clearance", None, standard="0.15", service_limit=0.20, page="1-6", pdf=10)
add(lub, "Oil pump rotor side clearance", None, standard="0.03-0.08", service_limit=0.10, page="1-6", pdf=10)

fu = "fuel_system"
add(fu, "Carburetor identification number", "PE78C", None, applies="ED, DK", page="1-6", pdf=10)
add(fu, "Carburetor identification number", "PE78D", None, applies="U (Australia)", page="1-6", pdf=10)
add(fu, "Main jet", "#175", None, applies="ED, DK", page="1-6", pdf=10)
add(fu, "Main jet", "#112", None, applies="U (Australia, restricted)", page="1-6", pdf=10)
add(fu, "Slow jet", "#65", None, page="1-6", pdf=10)
add(fu, "Jet needle clip position", "3rd groove from top", None, page="1-6", pdf=10)
add(fu, "Pilot screw initial opening", "1 3/4 turns out", None, page="5-15", pdf=91)
add(fu, "Pilot screw final opening (after idle-drop)", "3/4 turns out", None, page="5-15", pdf=91)
add(fu, "Float level", 16.0, page="1-6", pdf=10)
add(fu, "Idle speed", "1,400 ± 100", "rpm", page="1-6", pdf=10)
add(fu, "Throttle grip free play", "2.0-6.0", page="1-6", pdf=10)
add(fu, "Carburetor insulator clamp gap", "12 ± 1", page="1-13", pdf=17)

co = "cooling"
add(co, "Coolant capacity radiator and engine", 1.52, "L", page="1-6", pdf=10)
add(co, "Coolant capacity reserve tank", 0.20, "L", page="1-6", pdf=10)
add(co, "Cooling system capacity (US OM)", 1.72, "L", doc="OM-2007", page="158")
add(co, "Radiator cap relief pressure", "108-137", "kPa", page="1-6", pdf=10)
add(co, "Thermostat begin to open", "80-84", "°C", page="1-6", pdf=10)
add(co, "Thermostat fully open", 95, "°C", page="1-6", pdf=10)
add(co, "Thermostat valve lift", "8 minimum", page="1-6", pdf=10)
add(co, "Standard coolant concentration", "50% with soft water", None, page="1-6", pdf=10)

ch = "cylinder_head_valves"
add(ch, "Decompressor lever free play", "5.0-8.0", page="1-7", pdf=11)
add(ch, "Compression (decompressor applied)", "600 kPa at 400 rpm", None, page="1-7", pdf=11)
add(ch, "Compression (decompressor not applied, valve clearance at 1 mm)", "1,100 kPa at 400 rpm", None, page="1-7", pdf=11)
add(ch, "Cylinder head warpage", None, service_limit=0.10, page="1-7", pdf=11)
add(ch, "Valve clearance IN", "0.15 ± 0.02", page="1-7", pdf=11)
add(ch, "Valve clearance EX", "0.20 ± 0.02", page="1-7", pdf=11)
add(ch, "Valve stem O.D. IN", None, standard="6.575-6.590", service_limit=6.56, page="1-7", pdf=11)
add(ch, "Valve stem O.D. EX", None, standard="6.555-6.570", service_limit=6.55, page="1-7", pdf=11)
add(ch, "Valve guide I.D. IN/EX", None, standard="6.600-6.615", service_limit=6.655, page="1-7", pdf=11)
add(ch, "Stem-to-guide clearance IN", None, standard="0.010-0.040", service_limit=0.12, page="1-7", pdf=11)
add(ch, "Stem-to-guide clearance EX", None, standard="0.030-0.060", service_limit=0.14, page="1-7", pdf=11)
add(ch, "Valve guide projection above cylinder head IN/EX", "16.3-16.5", page="1-7", pdf=11)
add(ch, "Valve seat width IN", None, standard="1.1-1.3", service_limit=2.0, page="1-7", pdf=11)
add(ch, "Valve seat width EX", None, standard="1.3-1.5", service_limit=2.0, page="1-7", pdf=11)
add(ch, "Valve spring free length inner IN/EX", None, standard=44.0, service_limit=43.0, page="1-7", pdf=11)
add(ch, "Valve spring free length outer IN/EX", None, standard=45.2, service_limit=44.2, page="1-7", pdf=11)
add(ch, "Rocker arm I.D. IN/EX", None, standard="14.000-14.018", service_limit=14.05, page="1-7", pdf=11)
add(ch, "Rocker arm shaft O.D. IN/EX", None, standard="13.966-13.984", service_limit=13.91, page="1-7", pdf=11)
add(ch, "Rocker arm-to-shaft clearance", None, standard="0.016-0.052", service_limit=0.14, page="1-7", pdf=11)
add(ch, "Cam lobe height IN", None, standard="41.158-41.398", service_limit=41.00, page="1-7", pdf=11)
add(ch, "Cam lobe height EX", None, standard="41.196-41.436", service_limit=41.05, page="1-7", pdf=11)
add(ch, "Camshaft runout", None, service_limit=0.03, page="1-7", pdf=11)
add(ch, "Valve seat cutter sizes (implies seat OD)", "IN seat 35 mm 45°, flat 35 mm 32°; EX seat 40 mm 45°, flat 42 mm 32°; interior 37.5 mm 60°", None, page="1-16", pdf=20, nature="derived", note="cutter diameters from Tools list; approximate seat/valve-head size")
add(ch, "Valve head diameter IN / EX", "37 / 32", note="LOW CONFIDENCE: only from a web-search snippet of the 2000 US launch article on off-road.com (page itself behind bot paywall, not read). Consistent with seat-cutter sizes 35/40 mm in Tools list? EX cutter 40 > 32 so treat as unverified.", doc="WEB-OFFROAD-2000", page="web", nature="estimated")
add(ch, "Cylinder stud bolt projection", "167 ± 1", page="1-13", pdf=17)

cy = "cylinder_piston"
add(cy, "Cylinder I.D.", None, standard="100.000-100.015", service_limit=100.05, page="1-8", pdf=12)
add(cy, "Cylinder taper", None, service_limit=0.05, page="1-8", pdf=12)
add(cy, "Cylinder out of round", None, service_limit=0.05, page="1-8", pdf=12)
add(cy, "Cylinder warpage", None, service_limit=0.05, page="1-8", pdf=12)
add(cy, "Piston mark direction", "'IN' mark toward intake side", None, page="1-8", pdf=12)
add(cy, "Piston O.D.", None, standard="99.96-99.99", service_limit=99.86, page="1-8", pdf=12)
add(cy, "Piston O.D. measurement point", "20 mm from bottom of skirt", None, page="1-8", pdf=12)
add(cy, "Piston pin bore I.D.", None, standard="23.002-23.008", service_limit=23.03, page="1-8", pdf=12)
add(cy, "Piston pin O.D.", None, standard="22.994-23.000", service_limit=22.98, page="1-8", pdf=12)
add(cy, "Piston-to-pin clearance", None, standard="0.002-0.014", service_limit=0.04, page="1-8", pdf=12)
add(cy, "Ring-to-groove clearance top", None, standard="0.045-0.080", service_limit=0.095, page="1-8", pdf=12)
add(cy, "Ring-to-groove clearance second", None, standard="0.025-0.060", service_limit=0.075, page="1-8", pdf=12)
add(cy, "Ring end gap top", None, standard="0.25-0.40", service_limit=0.55, page="1-8", pdf=12)
add(cy, "Ring end gap second", None, standard="0.40-0.55", service_limit=0.70, page="1-8", pdf=12)
add(cy, "Ring end gap oil side rail", None, standard="0.20-0.70", service_limit=0.90, page="1-8", pdf=12)
add(cy, "Piston ring marks", "Top 'R', Second 'RN'", None, page="1-8", pdf=12)
add(cy, "Cylinder-to-piston clearance", None, standard="0.010-0.055", service_limit=0.19, page="1-8", pdf=12)
add(cy, "Connecting rod small end I.D.", None, standard="23.020-23.041", service_limit=23.05, page="1-8", pdf=12)
add(cy, "Conrod-to-piston pin clearance", None, standard="0.020-0.047", service_limit=0.067, page="1-8", pdf=12)
add(cy, "Ring gap measuring depth in bore", "~43 mm (1.7 in) from bottom", None, page="9-6", pdf=147)
add(cy, "Oil ring side rail gap stagger", "40 mm or more apart", None, page="9-8", pdf=149)

cl = "clutch_kickstarter_gearshift"
add(cl, "Clutch lever free play", "10-20", page="1-8", pdf=12)
add(cl, "Clutch spring free length", None, standard=49.0, service_limit=46.0, page="1-8", pdf=12, note="4 springs (4 clutch spring bolts)")
add(cl, "Clutch disc A thickness (6 discs)", None, standard="3.22-3.38", service_limit=3.00, page="1-8", pdf=12)
add(cl, "Clutch disc B thickness (1 disc)", None, standard="2.92-3.08", service_limit=2.69, page="1-8", pdf=12)
add(cl, "Clutch plate warpage", None, service_limit=0.30, page="1-8", pdf=12)
add(cl, "Clutch outer I.D.", None, standard="29.000-29.021", service_limit=29.05, page="1-8", pdf=12)
add(cl, "Clutch outer guide I.D.", None, standard="21.990-22.035", service_limit=22.05, page="1-8", pdf=12)
add(cl, "Clutch outer guide O.D.", None, standard="28.959-28.980", service_limit=28.91, page="1-8", pdf=12)
add(cl, "Mainshaft O.D. at clutch outer guide", None, standard="21.967-21.980", service_limit=21.94, page="1-8", pdf=12)
add(cl, "Starter idle gear I.D.", None, standard="23.000-23.021", service_limit=23.11, page="1-8", pdf=12)
add(cl, "Starter idle gear bushing I.D.", None, standard="20.013-20.031", service_limit=20.05, page="1-8", pdf=12)
add(cl, "Starter idle gear bushing O.D.", None, standard="22.959-22.980", service_limit=22.90, page="1-8", pdf=12)
add(cl, "Kickstarter pinion gear I.D.", None, standard="22.020-22.041", service_limit=22.09, page="1-8", pdf=12)
add(cl, "Kickstarter spindle O.D.", None, standard="21.959-21.980", service_limit=21.91, page="1-8", pdf=12)
add(cl, "Countershaft O.D. at starter idle gear", None, standard="19.980-19.993", service_limit=19.94, page="1-8", pdf=12)
add(cl, "Gearshift cam bolt locking agent band", "6.5 ± 1.0 from tip", None, page="10-20", pdf=172)

cr = "crankcase_crankshaft_balancer"
add(cr, "Conrod big end side clearance", None, standard="0.05-0.65", service_limit=0.80, page="1-9", pdf=13)
add(cr, "Crankshaft runout", None, service_limit=0.05, page="1-9", pdf=13)
add(cr, "Conrod big end radial clearance", None, service_limit=0.05, page="1-9", pdf=13)

tr = "transmission"
T = [("Gear I.D. M4, M5, C2", "28.000-28.021", 28.04), ("Gear I.D. C1", "23.000-23.021", 23.04), ("Gear I.D. C3", "31.000-31.025", 31.05),
     ("Bushing O.D. M4, M5", "27.959-27.980", 27.93), ("Bushing O.D. C1", "22.959-22.979", 22.93), ("Bushing O.D. C2", "27.959-27.980", 27.93), ("Bushing O.D. C3", "30.950-30.975", 30.92),
     ("Bushing I.D. M4", "24.985-25.006", 25.02), ("Bushing I.D. C1", "20.000-20.021", 20.04), ("Bushing I.D. C2", "25.000-25.021", 25.04), ("Bushing I.D. C3", "27.995-28.016", 28.04),
     ("Gear-to-bushing clearance M4, M5, C2", "0.020-0.062", 0.10), ("Gear-to-bushing clearance C1", "0.021-0.062", 0.10), ("Gear-to-bushing clearance C3", "0.025-0.075", 0.13),
     ("Mainshaft O.D. at M4", "24.967-24.980", 24.94), ("Mainshaft O.D. at clutch outer guide", "21.967-21.980", 21.94),
     ("Countershaft O.D. at C1", "19.980-19.993", 19.94), ("Countershaft O.D. at C2", "24.972-24.993", 24.95), ("Countershaft O.D. at C3", "27.959-27.980", 27.93), ("Countershaft O.D. at starter idle gear", "19.980-19.993", 19.94),
     ("Bushing-to-shaft clearance M4", "0.005-0.039", 0.06), ("Bushing-to-shaft clearance C1", "0.007-0.041", 0.06), ("Bushing-to-shaft clearance C2", "0.007-0.049", 0.06), ("Bushing-to-shaft clearance C3", "0.015-0.057", 0.06),
     ("Shift fork I.D.", "14.000-14.021", 14.03), ("Shift fork claw (operation area) thickness", "5.93-6.00", 5.9), ("Shift fork shaft O.D.", "13.957-13.968", 13.95),
     ("Shift drum O.D. at right crankcase bearing side", "19.959-19.980", 19.93), ("Shift drum O.D. at left journal side", "11.966-11.984", 11.95)]
for it, s, l in T:
    add(tr, it, None, standard=s, service_limit=l, page="1-9", pdf=13)
add(tr, "Gear tooth counts (from ratios)", "Primary 43/71; 1st 12/37; 2nd 16/34; 3rd 18/30; 4th 21/28; 5th 26/29 (M/C)", None, page="1-5", pdf=9, nature="derived")

fw = "front_wheel_suspension_steering"
add(fw, "Cold tire pressure front", 175, "kPa", applies="ED/DK/U", page="1-10", pdf=14)
add(fw, "Cold tire pressure front", 100, "kPa", applies="USA", doc="OM-2007", page="161")
add(fw, "Axle runout", None, service_limit=0.2, page="1-10", pdf=14)
add(fw, "Wheel rim runout radial", None, service_limit=2.0, page="1-10", pdf=14)
add(fw, "Wheel rim runout axial", None, service_limit=2.0, page="1-10", pdf=14)
add(fw, "Wheel hub-to-rim distance (offset)", 20.3, page="1-10", pdf=14)
add(fw, "Fork spring free length", None, standard=506, service_limit=496, page="1-10", pdf=14)
add(fw, "Fork tube runout", None, service_limit=0.2, page="1-10", pdf=14)
add(fw, "Recommended fork oil", "Fork fluid", None, page="1-10", pdf=14)
add(fw, "Fork fluid level", 120, page="1-10", pdf=14)
add(fw, "Fork fluid level adjustable range", "90-155", doc="OM-2007", page="~100")
add(fw, "Fork fluid capacity (each leg)", 637, "cm3", page="1-10", pdf=14)
add(fw, "Fork compression damping standard", "11 clicks out from full in", None, page="1-10", pdf=14)
add(fw, "Fork rebound damping standard", "9 clicks out from full in", None, page="1-10", pdf=14)
add(fw, "Spokes", "68 total, nipple thread BC3.5 (torque table)", None, page="1-14", pdf=18)
add(fw, "Front spokes", 36, "pcs", doc="FICHE-CMSNL-2004-ED", page="F__1000 ref 1 (06440-KCY-670 SPOKE SET,FR x36)", nature="oem-manual")
add("rear_wheel_suspension", "Rear spokes", "32 (16 x spoke set A 06420-MBN-670 + 16 x spoke set B 06421-MBN-670)", "pcs", doc="FICHE-CMSNL-2004-ED", page="F__1300 refs 1-2", nature="oem-manual")

rw = "rear_wheel_suspension"
add(rw, "Cold tire pressure rear", 125, "kPa", applies="ED/DK/U", page="1-10", pdf=14)
add(rw, "Cold tire pressure rear", 100, "kPa", applies="USA", doc="OM-2007", page="161")
add(rw, "Axle runout", None, service_limit=0.2, page="1-10", pdf=14)
add(rw, "Wheel rim runout radial/axial", None, service_limit=2.0, page="1-10", pdf=14)
add(rw, "Wheel hub-to-rim distance (offset)", 19.0, page="1-10", pdf=14)
add(rw, "Shock damper gas pressure", 981, "kPa", page="1-10", pdf=14)
add(rw, "Shock damper gas", "Nitrogen", None, page="1-10", pdf=14)
add(rw, "Shock oil", "Fork fluid", None, page="1-10", pdf=14)
add(rw, "Shock spring direction", "Narrow wound coil facing down", None, page="1-10", pdf=14)
add(rw, "Shock spring installed length (standard)", 236.5, page="1-10", pdf=14)
add(rw, "Shock spring installed length range", "230.5-244", doc="OM-2007", page="~103")
add(rw, "Shock spring free length", None, service_limit=240, page="15-10", pdf=248)
add(rw, "Preload change per adjuster turn", "1.5 mm / 14.3 kg (=> spring rate ~9.5 kgf/mm, ~93 N/mm derived)", None, doc="OM-2007", page="103")
add(rw, "Shock compression damping standard", "6-10 clicks out from full in", None, page="1-10", pdf=14)
add(rw, "Shock rebound damping standard", "11-15 clicks out from full in", None, page="1-10", pdf=14)
add(rw, "Shock reservoir chamber cap depth below stop ring groove", "1-2", page="15-12", pdf=250)
add(rw, "Shock lower needle bearing depth below pivot surface", 3.5, page="15-23", pdf=261)
add(rw, "Shock arm needle bearings (shock-link side pivot) depth below arm end", "6.0-6.2", page="15-27", pdf=265, note="2 bearings; driver pilot 20 mm (=> pivot bolt/collar ~20 mm OD, derived)")
add(rw, "Shock arm needle bearing (swingarm side pivot) depth below arm end", "5.4-5.6", page="15-27", pdf=265, note="pilot 20 mm")
add(rw, "Shock arm needle bearing (shock absorber side) depth below arm end", "1.9-2.1", page="15-27", pdf=265, note="pilot 17 mm")
add(rw, "Shock link needle bearings depth below link end", "6.0-6.3", page="15-28", pdf=266, note="pilot 20 mm")
add(rw, "Linkage bearing attachment size", "24 x 26 mm attachment (=> needle bearing OD ~24-26 mm, derived)", None, page="15-27", pdf=265, nature="derived")
add(rw, "Swingarm pivot needle bearing press depth", 4.0, page="15-32", pdf=270)

br = "hydraulic_brakes"
add(br, "Brake fluid", "DOT 4", None, page="1-11", pdf=15)
add(br, "Front disc thickness", None, standard="2.8-3.2", service_limit=2.5, applies="ED, DK", page="1-11", pdf=15)
add(br, "Front disc thickness", None, standard="3.3-3.7", service_limit=3.0, applies="U", page="1-11", pdf=15)
add(br, "Front disc runout", None, service_limit=0.20, page="1-11", pdf=15)
add(br, "Front master cylinder I.D.", None, standard="12.700-12.743", service_limit=12.76, page="1-11", pdf=15)
add(br, "Front master piston O.D.", None, standard="12.657-12.684", service_limit=12.64, page="1-11", pdf=15)
add(br, "Front caliper cylinder I.D. (x2 pistons)", None, standard="27.000-27.050", service_limit=27.06, page="1-11", pdf=15)
add(br, "Front caliper piston O.D.", None, standard="26.900-26.950", service_limit=26.89, applies="ED, DK", page="1-11", pdf=15)
add(br, "Front caliper piston O.D.", None, standard="26.935-26.968", service_limit=26.91, applies="U", page="1-11", pdf=15)
add(br, "Rear disc thickness", None, standard="3.8-4.2", service_limit=3.5, applies="ED, DK", page="1-11", pdf=15)
add(br, "Rear disc thickness", None, standard="4.3-4.7", service_limit=4.0, applies="U", page="1-11", pdf=15)
add(br, "Rear disc runout", None, service_limit=0.30, page="1-11", pdf=15)
add(br, "Rear master cylinder I.D.", None, standard="12.700-12.743", service_limit=12.76, page="1-11", pdf=15)
add(br, "Rear master piston O.D.", None, standard="12.657-12.684", service_limit=12.64, page="1-11", pdf=15)
add(br, "Rear caliper cylinder I.D.", None, standard="27.000-27.050", service_limit=27.06, page="1-11", pdf=15)
add(br, "Rear caliper piston O.D.", None, standard="26.935-26.968", service_limit=26.89, page="1-11", pdf=15)
add(br, "Brake disc warpage (runout) limit in procedure", None, service_limit=0.15, page="16-7", pdf=281, note="OCR value on disc page; table says 0.20 front/0.30 rear")
add(br, "Brake pedal height", 68, page="3-2", pdf=42)
add(br, "Brake pad wear", "to the indicator", None, page="16-1", pdf=275)

mt = "maintenance_misc"
add(mt, "Minimum tire tread depth", None, service_limit=3, page="3-2", pdf=42)
add(mt, "Throttle grip free play", "2.0-6.0", page="3-2", pdf=42)

# ---------------- TORQUES ----------------
tq = "torque_values"
std = [("5 mm hex bolt and nut", 5, 5), ("6 mm hex bolt and nut", 6, 10), ("8 mm hex bolt and nut", 8, 22), ("10 mm hex bolt and nut", 10, 34), ("12 mm hex bolt and nut", 12, 54),
       ("5 mm screw", 5, 4), ("6 mm screw", 6, 9), ("6 mm flange bolt (8 mm head)", 6, 9), ("6 mm flange bolt (10 mm head) and nut", 6, 12), ("8 mm flange bolt and nut", 8, 26), ("10 mm flange bolt and nut", 10, 39)]
for n, dia, t in std:
    e2 = {"item": "STANDARD: " + n, "qty": None, "thread_dia_mm": dia, "value": t, "unit": "N·m", "standard": None, "service_limit": None, "source": {"doc": SM, "page": "1-12", "pdf_page": 16}, "nature": "oem-manual"}
    rows.setdefault(tq, []).append(e2)
TQ = [
 # group, item, qty, dia, Nm, remark, page, pdf
 ("ENGINE/MAINTENANCE", "Valve adjust hole cover bolt", 4, 6, 12, "", "1-12", 16),
 ("ENGINE/MAINTENANCE", "Crankcase oil drain bolt", 1, 12, 25, "", "1-12", 16),
 ("ENGINE/MAINTENANCE", "Valve adjust screw lock nut", 4, 8, 25, "", "1-12", 16),
 ("ENGINE/MAINTENANCE", "Spark plug", 1, 14, 18, "", "1-12", 16),
 ("ENGINE/MAINTENANCE", "Oil filter cover bolt", None, None, 12, "", "3-2", 42),
 ("ENGINE/LUBRICATION", "Oil pump plate bolt", 2, 6, 12, "", "1-12", 16),
 ("ENGINE/LUBRICATION", "Outer rotor set plate screw", 1, 4, 2, "", "1-12", 16),
 ("ENGINE/FUEL", "Throttle cable guide screw", 1, 5, 4, "", "1-12", 16),
 ("ENGINE/FUEL", "Link arm screw", 2, 3, 1, "", "1-12", 16),
 ("ENGINE/FUEL", "Link arm set screw", 1, 4, 2, "", "1-12", 16),
 ("ENGINE/FUEL", "Baffle plate screw", 1, 3, 1, "", "1-12", 16),
 ("ENGINE/FUEL", "Air cut-off valve cover screw", 2, 4, 2, "", "1-12", 16),
 ("ENGINE/FUEL", "Float chamber screw", 4, 4, 2, "", "1-12", 16),
 ("ENGINE/FUEL", "Carburetor top cover screw", 2, 4, 2, "", "1-12", 16),
 ("ENGINE/FUEL", "Choke lever set screw", 1, 5, 4, "", "1-12", 16),
 ("ENGINE/COOLING", "Water pump assembly bolt", 2, 6, 13, "CT bolt", "1-12", 16),
 ("ENGINE/COOLING", "Thermostat housing cover bolt", 2, 6, 12, "", "1-12", 16),
 ("ENGINE/REMOVAL", "Drive sprocket bolt", 2, 6, 12, "", "1-12", 16),
 ("ENGINE/CYL HEAD", "Cylinder head 10 mm nut", 4, 10, 67, "oil threads & seat", "1-13", 17),
 ("ENGINE/CYL HEAD", "Cylinder head 5 mm socket bolt", 1, 5, 3, "", "1-13", 17),
 ("ENGINE/CYL HEAD", "Valve lifter (decompressor) lever stopper bolt", 1, 6, 12, "locking agent", "1-13", 17),
 ("ENGINE/CYL HEAD", "Cylinder head cover 8 mm bolt", 2, 8, 23, "", "1-13", 17),
 ("ENGINE/CYL HEAD", "Cylinder head cover 6 mm bolt", 8, 6, 12, "", "1-13", 17),
 ("ENGINE/CYL HEAD", "Cam sprocket bolt", 2, 7, 20, "locking agent", "1-13", 17),
 ("ENGINE/CYL HEAD", "Cam chain tensioner bolt", 2, 6, 12, "locking agent", "1-13", 17),
 ("ENGINE/CYLINDER", "Cylinder bolt", 2, 6, 12, "", "1-13", 17),
 ("ENGINE/CLUTCH", "Clutch spring bolt", 4, 6, 12, "", "1-13", 17),
 ("ENGINE/CLUTCH", "Clutch center lock nut", 1, 18, 118, "stake; oil threads & seat", "1-13", 17),
 ("ENGINE/CLUTCH", "Primary drive gear nut", 1, 18, 118, "oil threads & seat", "1-13", 17),
 ("ENGINE/CLUTCH", "Right crankcase cover bolt", 11, 6, 12, "", "1-13", 17),
 ("ENGINE/GEARSHIFT", "Gearshift cam stopper arm pivot bolt", 1, 6, 12, "", "1-13", 17),
 ("ENGINE/GEARSHIFT", "Gearshift cam bolt", 1, 6, 12, "", "1-13", 17),
 ("ENGINE/KICK", "Kickstarter pedal bolt", 1, 8, 37, "", "1-13", 17),
 ("ENGINE/ALTERNATOR", "Flywheel bolt", 1, 12, 123, "oil threads & seat", "1-13", 17),
 ("ENGINE/ALTERNATOR", "Stator mounting bolt", 3, 6, 12, "", "1-13", 17),
 ("ENGINE/ALTERNATOR", "Ignition pulse generator bolt", 2, 6, 12, "", "1-13", 17),
 ("ENGINE/ALTERNATOR", "Left crankcase cover bolt", 4, 6, 12, "", "1-13", 17),
 ("ENGINE/CRANKCASE", "Crankcase bolt", 13, 6, 12, "", "1-13", 17),
 ("ENGINE/CRANKCASE", "Mainshaft bearing set plate bolt", 1, 6, 12, "locking agent", "1-13", 17),
 ("ENGINE/CRANKCASE", "Cam chain tensioner (lower) bolt", 1, 6, 12, "", "1-13", 17),
 ("ENGINE/ELECTRICAL", "Timing hole cap", 1, 14, 10, "grease threads", "1-13", 17),
 ("FRAME/BODY", "Exhaust pipe joint nut", 4, 8, 18, "", "1-14", 18),
 ("FRAME/BODY", "Exhaust pipe clamp bolt", 1, 8, 20, "", "1-14", 18),
 ("FRAME/BODY", "Muffler clamp bolt", 1, 8, 20, "", "1-14", 18),
 ("FRAME/BODY", "Muffler mounting bolt", 2, 8, 32, "", "1-14", 18),
 ("FRAME/BODY", "Exhaust pipe protector bolt", 2, 6, 12, "", "1-14", 18),
 ("FRAME/MAINTENANCE", "Fuel valve mounting bolt", 2, 6, 9, "", "1-14", 18),
 ("FRAME/MAINTENANCE", "Down tube (frame oil tank) drain bolt", 1, 8, 39, "US OM 2007 gives 26 N·m (19 lbf·ft) frame drain bolt", "1-14", 18),
 ("FRAME/MAINTENANCE", "Rear brake pedal adjuster lock nut", 1, 8, 18, "", "1-14", 18),
 ("FRAME/MAINTENANCE", "Side stand pivot bolt", 1, 10, None, "see page 3-22", "1-14", 18),
 ("FRAME/MAINTENANCE", "Side stand pivot nut", 1, 10, 39, "", "1-14", 18),
 ("FRAME/MAINTENANCE", "Spark arrester bolt", 3, 6, 12, "", "1-14", 18),
 ("FRAME/MAINTENANCE", "Spoke (nipple)", 68, "BC3.5", 4, "68 spokes total", "1-14", 18),
 ("FRAME/MAINTENANCE", "Rim lock", 2, 8, 13, "", "1-14", 18),
 ("FRAME/LUBRICATION", "Down tube oil strainer", 1, 27, 54, "", "1-14", 18),
 ("FRAME/LUBRICATION", "Oil inlet pipe bolt", 1, 12, 37, "", "1-14", 18),
 ("FRAME/ENGINE MOUNT", "Engine hanger plate nut (8 mm)", 8, 8, 26, "", "1-14", 18),
 ("FRAME/ENGINE MOUNT", "Engine hanger plate nut (10 mm)", 4, 10, 54, "", "1-14", 18),
 ("FRAME/ENGINE MOUNT", "Right footpeg mounting bolt", 2, 10, 54, "", "1-14", 18),
 ("FRAME/FRONT", "Front brake disc bolt", 4, 6, 20, "locking agent", "1-14", 18),
 ("FRAME/FRONT", "Front axle", 1, 16, 88, "", "1-14", 18),
 ("FRAME/FRONT", "Axle holder nut", 4, 6, 12, "U-nut", "1-14", 18),
 ("FRAME/FRONT", "Fork center bolt", 2, 27, 54, "locking agent", "1-14", 18),
 ("FRAME/FRONT", "Fork cap (to damper rod)", 2, 12, 15, "", "1-14", 18),
 ("FRAME/FRONT", "Fork cap bolt", 2, 43, 30, "", "1-14", 18),
 ("FRAME/FRONT", "Top bridge pinch bolt", 4, 8, 27, "", "1-14", 18),
 ("FRAME/FRONT", "Bottom bridge pinch bolt", 4, 8, 32, "", "1-14", 18),
 ("FRAME/FRONT", "Master cylinder holder bolt", 2, 6, 10, "", "1-14", 18),
 ("FRAME/FRONT", "Clutch lever bracket holder bolt", 2, 6, 10, "", "1-14", 18),
 ("FRAME/FRONT", "Steering head adjusting nut", 1, 24, None, "see page 14-28", "1-14", 18),
 ("FRAME/FRONT", "Steering stem nut", 1, 24, 98, "", "1-14", 18),
 ("FRAME/REAR", "Rear brake disc bolt", 4, 6, 20, "locking agent", "1-14", 18),
 ("FRAME/REAR", "Driven sprocket nut", 6, 8, 42, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Drive chain slider screw", 3, 5, 4, "locking agent", "1-14", 18),
 ("FRAME/REAR", "Rear axle nut", 1, 16, 93, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Swingarm pivot nut", 1, 18, 108, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Shock absorber mounting nut (upper)", 1, 10, 44, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Shock absorber mounting nut (lower)", 1, 10, 44, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Shock arm nut (swingarm side)", 1, 12, 78, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Shock arm nut (shock link side)", 1, 12, 69, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Shock link nut", 1, 12, 69, "U-nut", "1-14", 18),
 ("FRAME/REAR", "Shock absorber spring lock nut", 1, 56, 29, "", "1-14", 18),
 ("FRAME/REAR", "Damper rod end nut", 1, 12, 26, "stake", "1-14", 18),
 ("FRAME/REAR", "Damping adjuster", 1, 24, 20, "stake", "1-14", 18),
 ("FRAME/REAR", "Swingarm pivot adjusting bolt", 1, 28, None, "see page 15-33", "1-14", 18),
 ("FRAME/REAR", "Swingarm pivot lock nut", 1, 28, 64, "", "1-14", 18),
 ("FRAME/REAR", "Side stand mounting bolt (8 mm socket bolt)", 1, 8, 26, "", "1-14", 18),
 ("FRAME/REAR", "Side stand mounting bolt (10 mm socket bolt)", 2, 10, 39, "", "1-14", 18),
 ("FRAME/BRAKE", "Brake hose oil bolt", 4, 10, 34, "", "1-15", 19),
 ("FRAME/BRAKE", "Brake lever pivot bolt/nut", "1/1", 6, 6, "", "1-15", 19),
 ("FRAME/BRAKE", "Brake lever adjuster lock nut", 1, 5, 6, "", "1-15", 19),
 ("FRAME/BRAKE", "Front master cylinder reservoir cover screw", 2, 4, 2, "", "1-15", 19),
 ("FRAME/BRAKE", "Front master cylinder holder bolt", 2, 6, 10, "", "1-15", 19),
 ("FRAME/BRAKE", "Front caliper mounting bolt", 2, 8, 29, "locking agent", "1-15", 19),
 ("FRAME/BRAKE", "Caliper bleed valve", 2, 8, 6, "", "1-15", 19),
 ("FRAME/BRAKE", "Rear brake disc cover screw", 2, 6, 7, "locking agent", "1-15", 19),
 ("FRAME/BRAKE", "Rear master cylinder mounting bolt", 2, 6, 12, "", "1-15", 19),
 ("FRAME/BRAKE", "Brake pad pin", 2, 10, 18, "", "1-15", 19),
 ("FRAME/BRAKE", "Brake pad pin plug", 2, 10, 3, "", "1-15", 19),
 ("FRAME/BRAKE", "Front caliper pin bolt A", 1, 8, 23, "locking agent", "1-15", 19),
 ("FRAME/BRAKE", "Front caliper bracket pin bolt", 1, 8, 23, "locking agent", "1-15", 19),
 ("FRAME/BRAKE", "Rear caliper pin bolt", 1, 12, 27, "", "1-15", 19),
 ("FRAME/BRAKE", "Rear caliper bracket pin bolt", 1, 8, 13, "locking agent", "1-15", 19),
 ("FRAME/BRAKE", "Brake pedal pivot bolt", 1, 8, 25, "1-15 scan reads 25/26 (2.6 kgf·m, 19 lbf·ft); section 7-1 prints 25", "1-15", 19),
 ("FRAME/BRAKE", "Rear master cylinder push rod lock nut", 1, 8, 18, "", "1-15", 19),
]
for grp, it, q, dia, nm, rem, pg, pdf in TQ:
    rows.setdefault(tq, []).append({"group": grp, "item": it, "qty": q, "thread_dia_mm": dia, "value": nm, "unit": "N·m", "remarks": rem or None,
                                    "standard": None, "service_limit": None, "source": {"doc": SM, "page": pg, "pdf_page": pdf}, "nature": "oem-manual"})
# US OM torque differences
for it, nm, doc, pg in (("Crankcase drain bolt (US OM)", 25, "OM-2005", "164"), ("Crankcase drain bolt (US OM)", 24, "OM-2007", "162"), ("Frame drain bolt (US OM)", 26, "OM-2007", "162"), ("Front wheel axle (US OM)", 88, "OM-2007", "162"), ("Rear wheel axle (US OM)", 93, "OM-2007", "162"), ("Fork caps (US OM)", 30, "OM-2007", "162")):
    rows.setdefault(tq, []).append({"group": "US OM", "item": it, "qty": None, "thread_dia_mm": None, "value": nm, "unit": "N·m", "standard": None, "service_limit": None, "source": {"doc": doc, "page": pg}, "nature": "oem-manual"})

sources = [
 {"id": SM, "title": "Honda XR650R Service Manual (European/Australian/General-export edition; type codes ED, U, D(DK))", "edition": "Date of issue February 2000, Honda Motor Co. Service Publication Office (scan by 'batboy' 2002, OCR 2019). Not the US 61MBN00 edition but same content structure; US-type differences noted where known.",
  "url": "https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf", "file": "raw/cyclechaos-sm/Honda_XR650R_service_manual.pdf", "pages": 325,
  "page_note": "pdf_page = manual page + 4 in section 1 (1-1 = pdf 5); see text/sm2000-pagemap.tsv for all sections"},
 {"id": "OM-2005", "title": "2005 Honda XR650R Owner's Manual (31MBN650)", "edition": "USA/Canada, 2004 print", "url": "https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2005/2005_XR650R.pdf", "file": "raw/honda-owners-om-2005/2005_XR650R.pdf", "pages": 205},
 {"id": "OM-2006", "title": "2006 Honda XR650R Owner's Manual (31MBN660)", "edition": "USA/Canada", "url": "https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2006/2006_XR650R.pdf", "file": "raw/honda-owners-om-2006/2006_XR650R.pdf", "pages": 205},
 {"id": "OM-2007", "title": "2007 Honda XR650R Owner's Manual (31MBN670)", "edition": "USA/Canada, 2006 print", "url": "https://owners.honda.com/assets/OWNERLINK/model/own_man/powersports/2007/2007_XR650R.pdf", "file": "raw/honda-owners-om-2007/2007_XR650R.pdf", "pages": 205, "page_note": "page = printed page number in manual"},
 {"id": "HN-2005-SPEC", "title": "2005 Honda XR650R Specifications (American Honda press release)", "url": "https://hondanews.com/en-US/releases/release-830e7f8b6c3ae5cc542e50004c34c3f1-2005-honda-xr650r-specifications", "file": "raw/hondanews-press/2005-specs.html"},
 {"id": "HN-2004-SPEC", "title": "2004 Honda XR650R Specifications (American Honda press release)", "url": "https://hondanews.com/en-US/powersports/releases/release-a7ce51a7682d3f2ab47fbb004c34c554-2004-honda-xr650r-specifications", "file": "raw/hondanews-press/2004-specs.html", "note": "identical values to 2005"},
 {"id": "FICHE-CMSNL-2004-ED", "title": "Honda parts catalogue XR650R 2004 (4) European Direct Sales, as mirrored by CMSNL dealer fiche", "url": "https://www.cmsnl.com/honda-xr650r-2004-4-european-direct-sales_model6946/partslist/", "file": "fiche/xr650r-2004-ed/parts.json (+ .gif diagrams)"},
 {"id": "WEB-OFFROAD-2000", "title": "Off-Road.com '2000 Honda off-road motorcycles' launch article (quotes Honda press kit)", "url": "https://off-road.com/dirtbike/2000-honda-offroad-motorcycles-22438.html", "file": None, "note": "page behind bot paywall (tollbit); value taken from search snippet only — low confidence"},
]
out = {"bike": "Honda XR650R (RE01) 2000-2007", "units_default": "mm", "notes": [
  "Primary source is the 2000 Honda service manual for ED (European direct sales), U (Australia) and DK/D (general export) types. US-type (no lights in early years? see OM) values from official Honda USA owner's manuals 2005-2007 and American Honda press releases.",
  "'standard' = standard/new value, 'service_limit' = wear limit; 'value' used where only one spec is given.",
  "OCR of the scan was checked against page images for sections 1-4..1-15 (pages/sm2000_p008..p019_specs-*.png)."],
  "sources": sources, "sections": rows}
json.dump(out, open('/home/pegi4/Documents/motors3d/research/xr650r/service-data.json', 'w'), indent=1, ensure_ascii=False)
print(sum(len(v) for v in rows.values()), "entries")
