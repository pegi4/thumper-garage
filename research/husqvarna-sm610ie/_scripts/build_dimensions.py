# Build dimensions.json for the Husqvarna SM 610 i.e. from OEM manual values, catalogue descriptions
# and photo estimates. Run: python3 -I _scripts/build_dimensions.py <bike-dir>
import json, os, re, sys

BIKE = sys.argv[1]
TODAY = '2026-12-17'
WM_URL = "https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html"
OM_URL = "https://www.manualslib.com/manual/1072625/Husqvarna-Dual-Purpose-Te-610-I-E.html"
BR_URL = "https://web.archive.org/web/2008/http://www.husqvarna-motorcycles.com/cataloghi/22_29_3.pdf"
WM_NOTE = "Husqvarna Workshop Manual SM 610 / TE 610 I.E., Part No. 8000 A7918 (02-2007); local text text/wm2007-8000A7918.paged.txt; "
E = []

def add(key, comp, value, unit, stype, url, note, verified, verification, **kw):
    e = {"key": key, "component": comp, "value": value, "unit": unit,
         "source": {"type": stype, "url": url, "note": note}, "verified": verified, "verification": verification}
    e.update(kw)
    E.append(e)

def wm(key, comp, value, unit, page, ver=None, **kw):
    add(key, comp, value, unit, "oem-manual", WM_URL, WM_NOTE + "page " + page, True,
        ver or f"read in IT + EN columns of WM page {page} [{TODAY}]", **kw)

# ---- vehicle ----
OMV = f"WM A.15 photo dimensions agree with OM spec table (IT p.8-9, DE p.190-191) [{TODAY}]"
for k, c, sm, te in [("wheelbase", "wheelbase", 1485, 1505), ("overall_length", "overall length", 2080, 2200),
                     ("overall_width", "overall width (handlebar)", 820, 820), ("overall_height", "overall height (mirror/handlebar)", 1190, 1240),
                     ("seat_height", "seat height", 910, 940), ("ground_clearance", "min. ground clearance", 245, 295)]:
    wm(f"vehicle.{k}.sm", c + " SM 610", sm, "mm", "A.15 (pdf 25)", ver=OMV)
    wm(f"vehicle.{k}.te", c + " TE 610 (comparison)", te, "mm", "A.15 (pdf 25)", ver=OMV)
wm("vehicle.mass_kerb_nofuel.sm", "kerb weight without fuel SM 610 (OM: 'dry weight')", 142.5, "kg", "A.15 (pdf 25)", ver=OMV)
wm("vehicle.fuel_tank", "fuel tank capacity incl. reserve", 12.5, "l", "A.16 (pdf 26)", ver=OMV)
wm("chassis.rake.sm", "steering axis angle SM (running geometry)", 27, "deg", "A.9 (pdf 19)", ver=OMV)
wm("chassis.trail.sm", "trail SM", 70, "mm", "A.9 (pdf 19)", ver=OMV)
wm("chassis.rake.frame", "steering axis angle, bare frame (frame-check drawing)", 29, "deg", "Y.4-Y.5 (pdf 477-478)")
wm("chassis.steering_lock", "steering lock each side", 39, "deg", "A.9 (pdf 19)", ver=OMV)
wm("fork.tube_od", "fork stanchion diameter (Marzocchi USD)", 45, "mm", "A.9 (pdf 19)", ver=OMV)
wm("fork.travel.sm", "fork travel SM", 250, "mm", "A.9 (pdf 19)")
wm("rear.wheel_travel.sm", "rear wheel travel SM", 290, "mm", "A.9 (pdf 19)")
wm("rear.shock_spring_length", "shock spring installed length L", [234.5, 237.5], "mm", "D.33 (pdf 93)")
wm("brake.front_disc.sm", "front disc diameter SM (floating, drilled)", 320, "mm", "A.9 (pdf 19)", ver=OMV)
wm("brake.rear_disc", "rear disc diameter (floating)", 220, "mm", "A.9 (pdf 19)", ver=OMV,
   conflict="BR08 2008 brochure text: 240 mm")
wm("brake.front_pad_area.sm", "front pad area SM", 39.6, "cm2", "A.9 (pdf 19)")
wm("brake.rear_pad_area", "rear pad area", 29.5, "cm2", "A.9 (pdf 19)")
wm("wheel.front_rim.sm", "front rim SM (Sanremo alloy)", "3.50 x 17", "in", "A.9 (pdf 19)", ver=OMV)
wm("wheel.rear_rim.sm", "rear rim SM (Sanremo alloy)", "4.25 x 17", "in", "A.9 (pdf 19)", ver=OMV)
wm("tyre.front.sm", "front tyre SM", "120/70-17", None, "A.9 (pdf 19)", ver=OMV)
wm("tyre.rear.sm", "rear tyre SM", "150/60-17", None, "A.9 (pdf 19)", ver=OMV)
for k, c, d in [("tyre.front.sm.od", "front tyre nominal outer diameter (120/70-17: 431.8 + 2x84)", 599.8),
                ("tyre.rear.sm.od", "rear tyre nominal outer diameter (150/60-17: 431.8 + 2x90)", 611.8)]:
    add(k, c, d, "mm", "derived", WM_URL, "computed from tyre size designation in WM A.9", True, f"arithmetic from ETRTO size [{TODAY}]")

# ---- engine ----
wm("engine.bore", "bore", 98, "mm", "A.4 (pdf 14)", ver=f"WM IT+EN; OM p.8 agrees; BR08 prints 97 (error) [{TODAY}]")
wm("engine.stroke", "stroke", 76.4, "mm", "A.4 (pdf 14)")
wm("engine.displacement", "displacement", 576.28, "cm3", "A.4 (pdf 14)")
wm("engine.valve_angle.in", "intake valve angle to cylinder axis", 20, "deg", "A.4 (pdf 14)")
wm("engine.valve_angle.ex", "exhaust valve angle to cylinder axis", 20, "deg", "A.4 (pdf 14)")
wm("engine.valve_guide_od", "valve guide outer diameter", 12, "mm", "G.15 (pdf 166)")
wm("engine.valve_guide_height", "valve guide installed height C", 47, "mm", "G.15 (pdf 166)")
wm("engine.valve_stem_protrusion.in", "valve stem protrusion Y intake", [38.85, 38.87], "mm", "G.11 (pdf 162)")
wm("engine.valve_stem_protrusion.ex", "valve stem protrusion Y exhaust", [38.84, 38.86], "mm", "G.11 (pdf 162)")
wm("engine.valve_spring_free.inner", "valve spring free length inner", 36.5, "mm", "G.18 (pdf 169)")
wm("engine.valve_spring_free.outer", "valve spring free length outer", 43.1, "mm", "G.18 (pdf 169)")
wm("engine.cam_lobe_height.in", "cam lobe height intake (new)", 33.410, "mm", "G.26 (pdf 177)")
wm("engine.cam_lobe_height.ex", "cam lobe height exhaust (new)", 33.198, "mm", "G.26 (pdf 177)")
wm("engine.piston_pin_bore", "con-rod small-end bush reamed ID (24 mm pin)", [24.000, 24.021], "mm", "G.40 (pdf 191)")
wm("engine.ring_thickness.top", "top ring thickness", [0.97, 0.99], "mm", "G.35 (pdf 186)")
wm("engine.ring_thickness.second", "2nd ring thickness", [1.47, 1.49], "mm", "G.35 (pdf 186)")
wm("engine.ring_thickness.oil", "oil ring thickness", [1.85, 2.00], "mm", "G.35 (pdf 186)")
wm("engine.balancer_journals", "balancer shaft journal wear limits A/B/C/D", [16.945, 19.965, 19.965, 19.960], "mm", "G.38 (pdf 189)")
add("engine.throttle_body_bore", "throttle body bore", 42, "mm", "oem-brochure", BR_URL,
    "2008 SM brochure (EN) and 2008 enduro brochure (DE, TE 610 i.e.) both print 42 mm", True, f"two OEM brochures agree [{TODAY}]")
wm("drive.primary", "primary gear teeth 32/75 (ratio 2.343)", "32/75", None, "A.7 (pdf 17)")
wm("drive.final", "final drive sprockets 15/45", "15/45", None, "A.7 (pdf 17)",
   conflict="PC 2008-09 SM sprockets 43T / 44T (8A00A4859 / 8B00A4859); 45T listed as STD 8G0096837")
wm("drive.chain", "chain 5/8 x 1/4 in (520), SM 112 links", "520 x 112", None, "A.7 (pdf 17)")
add("drive.chain_length", "chain length 112 links x 15.875 mm pitch", 1778, "mm", "derived", WM_URL, "derived from WM A.7 chain spec", True, f"arithmetic [{TODAY}]")

# ---- frame check points (WM Y.4-Y.5) ----
FP = {"A": (-136, -85), "B": (-373.6, 25), "C": (-320.2, 396.9), "D": (-354.6, 407.4), "E": (-319.6, 453.7), "F": (-488, 556.9),
      "G": (-633, 398.3), "H": (-18.7, 352.1), "I": (95, 349.5), "L": (8, 81), "M": (-403.3, 522.2), "N": (479.7, 545.9)}
for k, (x, y) in FP.items():
    note = ("frame alignment check point " + k + "; axes as printed on Y.4: origin '0' on the swing-arm pivot axis, X positive rearward "
            "(towards the rear subframe), Y positive up; X,Y in mm. Point identities from drawing only (labels: F head-tube lower area with 29° "
            "angle, G/N/M head-tube/top-tube area, C/D engine mounts under top tube, H/I rear-subframe upper mounts, L shock/pivot area, A/B lower cradle).")
    if k == "N":
        note += " N printed '+479,7': sign suspicious (drawing places N at the head tube, which would need a negative X) - verify on paper copy."
    wm(f"frame.check.{k}", f"frame check point {k} (X, Y)", [x, y], "mm", "Y.4-Y.5 (pdf 477-478)", ver=f"text layer of Y.5 table + drawing on Y.4 (pages/wm2007-p477.jpg) [{TODAY}]", detail=note)

# ---- parts-catalogue printed dimensions ----
parts = json.load(open(os.path.join(BIKE, 'parts.json')))
nc = 0
for a in parts['assemblies']:
    for it in a['items']:
        if not it.get('appliesToSM610'):
            continue
        nm = it['oemName']
        m = re.search(r'(\d+(?:[.,]\d+)?)\s*X\s*(\d+(?:[.,]\d+)?)(?:\s*X\s*(\d+(?:[.,]\d+)?))?(?:\s*X\s*(\d+(?:[.,]\d+)?))?', nm.upper())
        k2 = re.search(r'K\s*=\s*([\d.,]+)\s*N/MM', nm.upper())
        t = re.search(r'(\d+)T\b', nm.upper()) if 'SPROCKET' in nm.upper() else None
        if not (m or k2 or t):
            continue
        val = [float(g.replace(',', '.')) for g in m.groups() if g] if m else None
        if k2:
            val, unit = float(k2.group(1).replace(',', '.')), "N/mm"
        elif t and not m:
            val, unit = int(t.group(1)), "teeth"
        else:
            unit = "mm (as printed)"
        add(f"cat.{a['ficheCode']}.{it['ref']}.{it['partNo']}", f"{a['slug']} ref {it['ref']}: {nm}", val, unit, "oem-manual",
            it['src']['url'], "dimension printed in the parts-catalogue description (c8 dealer fiche, MY2009 = MY2008); order as printed (bearings ID x OD x W, washers ID/OD x T, screws M d x pitch x L)",
            True, f"parsed from catalogue text [{TODAY}]", partNo=it['partNo'], itemId=it['id'])
        nc += 1

# ---- photo estimates from WM A.15 dimensioned SM photo (pages/wm2007-A15-p025_dimensions.jpg) ----
# Zoom crop (300,250)-(830,560) x3; ground at zoom y 895, rear axle zoom x 345, front axle zoom x 1355 => 1.470 mm / zoom px.
S = 1.470
def P(zx, zy):
    return [round((zx - 345) * S / 1000, 3), round((895 - zy) * S / 1000, 3)]
PHOTO = "estimated from WM A.15 left-side studio photo of the 2007 SM 610 i.e. (bike faces right, viewer sees LEFT side); scale from 1485 mm wheelbase, ground line; coordinates [x forward from rear axle, y up from ground] in m; error ~±0.02-0.03 m (photo perspective, ~3% scale spread between dimension lines)"
for k, c, v in [("photo.rear_axle", "rear axle centre", P(345, 690)), ("photo.front_axle", "front axle centre", P(1355, 690)),
                ("photo.rear_tyre_top", "rear tyre top", P(345, 488)), ("photo.front_tyre_top", "front tyre top", P(1355, 490)),
                ("photo.top_clamp", "top triple clamp / steering head top (approx.)", P(1060, 160)),
                ("photo.handlebar_grip", "left handlebar grip end (approx.)", P(1010, 85)),
                ("photo.seat_rear_top", "seat top, rear part", P(470, 250)), ("photo.seat_front_tank", "seat front at tank junction", P(890, 240)),
                ("photo.tank_shroud_front", "radiator shroud front edge (red)", P(1140, 300)),
                ("photo.tail_light", "tail light / rear fender tip", P(190, 232)),
                ("photo.plate_holder_bottom", "number-plate holder lower edge", P(100, 385)),
                ("photo.silencer_rear", "silencer rear end (outlet), centre", P(265, 300)),
                ("photo.silencer_front", "silencer front (inlet) end, centre", P(600, 470)),
                ("photo.headlamp_mask_centre", "headlamp mask centre", P(1185, 190)),
                ("photo.front_fender_tip", "front fender front tip", P(1460, 330)),
                ("photo.engine_case_bottom", "crankcase / skid lowest point", P(900, 711)),
                ("photo.footpeg", "left footpeg (approx.)", P(740, 650)),
                ("photo.swingarm_pivot", "swing-arm pivot (derived: frame point F placed at photo steering head)", P(728, 539))]:
    add(k, c, v, "m", "estimated", WM_URL, PHOTO + "; page A.15 (pdf 25)", False, None, basis="E-photo")
add("photo.silencer_length", "silencer length (inlet to outlet), photo", 0.515, "m", "estimated", WM_URL, PHOTO, False, None, basis="E-photo")
add("photo.silencer_diameter", "silencer body height in photo (oval/round)", 0.12, "m", "estimated", WM_URL, PHOTO, False, None, basis="E-photo")
add("photo.swingarm_length", "swing-arm length pivot-axle (photo + frame table)", 0.605, "m", "estimated", WM_URL,
    PHOTO + "; pivot location from frame-table point F (-488, +556.9) aligned with top clamp in photo - weak", False, None, basis="E-photo")
add("photo.fork_angle_check", "fork angle measured on photo", 29, "deg", "estimated", WM_URL, PHOTO + "; agrees within 2 deg with WM 27 deg rake", False, None, basis="E-photo")

src_types = {}
for e in E:
    src_types[e['source']['type']] = src_types.get(e['source']['type'], 0) + 1
out = {"bike": "Husqvarna SM 610 i.e. MY2007-2009",
       "notes": ["value may be a number, [min,max] range or [x,y] pair; strings for size designations",
                 "keys cat.<ficheCode>.<ref>.<partNo> are dimensions printed in parts-catalogue descriptions (MY2009 fiche, identical to MY2008)",
                 "photo.* entries are estimates from the WM A.15 dimensioned photo (2007 SM), coordinate system: metres, x forward from rear axle, y up from ground; the 3D convention (+Z right) applies in MODELING-SHEET.md",
                 "frame.check.* are the factory frame-alignment coordinates (origin swing-arm pivot, X rearward, Y up)",
                 "verified = two languages of the same OEM page and/or a second OEM document agree"],
       "entries": E,
       "totals": {"entries": len(E), "bySourceType": src_types, "catalogueDimensionEntries": nc,
                  "verifiedTrue": sum(1 for e in E if e['verified']), "verifiedFalse": sum(1 for e in E if not e['verified'])}}
json.dump(out, open(os.path.join(BIKE, 'dimensions.json'), 'w'), indent=1, ensure_ascii=False)
print(out['totals'])
