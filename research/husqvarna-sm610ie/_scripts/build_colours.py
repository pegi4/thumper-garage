# Build colours.json for the Husqvarna SM 610 i.e. (MY2007-2009). Run: python3 -I _scripts/build_colours.py <bike-dir>
import json, os, sys
BIKE = sys.argv[1]
TODAY = '2026-12-17'
PC07 = "https://www.huntervalleymotorsports.com.au/c8/husqvarna/2007/te-e-dual-purpose-sm-s-ie-610/"
PC09 = "https://www.huntervalleymotorsports.com.au/c8/husqvarna/2009/te-sm-ie-610/"
WEB = "https://web.archive.org/web/20080327164345/http://www.husqvarna-motorcycles.com/ver/_vti_g5_41.html"
WEBIT = "https://web.archive.org/web/20080327221304/http://www.husqvarna-motorcycles.com/ver/_vti_g3_41.html"
PROMO = "https://web.archive.org/web/20090522102932/http://www.husqvarna-motorcycles.com/_vti_g3_SM610IE.html"
PROMOB = "https://web.archive.org/web/20100115040218/http://www.husqvarna-motorcycles.com/_vti_g3_SM610IEb.html"

def part(pn, name, colour, ref, asm, yr):
    return {"partNo": pn, "oemName": name, "catalogueColour": colour, "ref": ref, "assembly": asm, "catalogue": yr}

out = {
 "bike": "Husqvarna SM 610 i.e. MY2007-2009",
 "colourCodeSystem": ("No paint codes are published for this Cagiva/MV-era Husqvarna. Colour is encoded in the plastic part number: the same base number "
                      "carries a colour prefix (e.g. cowling A4716: 80A0 = BLACK, 80B0 = BLUE; front fender A4711: 8000 = YELLOW, 80C0 = WHITE; radiator "
                      "cover 096816: 80B0 = BLUE, 80D0 = RED). The prefix letter is per base part, not a global colour code. The dark-grey scheme uses separate "
                      "base numbers (8000A61xx 'SM GREY'). Graphics are sold as decal kits per scheme (fiche assemblies 'GRAPHIC ...')."),
 "sources": [
  {"id": "PC", "title": "c8 dealer fiche 2007 / 2008 / 2009 (catalogue colour notes in row text)", "url": PC09, "also": PC07},
  {"id": "WEB08", "title": "official model page EN/IT (archived 2008-03-27)", "url": WEB, "also": WEBIT},
  {"id": "PROMO", "title": "official 2009-2010 promo price pages 'SM 610IE 2008 ROSSO/BIANCO' and 'SM 610IE 2008 NERO'", "url": PROMO, "also": PROMOB},
  {"id": "BR08", "title": "2008 SM brochure photos (references/brochure2008-sm-en/img-005 red/white left side, img-011 dark grey front 3/4 right side, img-014 grey left rear)", "url": "https://web.archive.org/web/2008/http://www.husqvarna-motorcycles.com/cataloghi/22_29_3.pdf"},
  {"id": "WM-A15", "title": "workshop manual A.15 photo of 2007 SM 610 (red/black/white)", "url": "https://www.manualslib.mx/manual/246578/Husqvarna-Sm-610.html?page=25"}],
 "colourCharts": [],
 "modelYearColours": [
  {"year": 2007, "schemes": [
     {"name": "black-white-red (red shrouds, black side panels and cowling, white fenders)", "graphicKit": "GRAPHIC SM610S BLACK-WHITE-RED", "evidence": "PC 2007 assembly 'graphic-sm610s-black-white-red'; WM A.15 photo"},
     {"name": "gray", "graphicKit": "GRAPHIC SM610S GRAY", "evidence": "PC 2007 'graphic-sm610s-gray'; parts noted SM GREY"},
     {"name": "yellow-blue (Husqvarna classic)", "graphicKit": "GRAPHIC SM610S YELLOW-BLUE", "evidence": "PC 2007 'graphic-sm610s-yellow-blue'; parts noted YELLOW / BLUE"}],
   "verified": True, "verification": f"three SM graphic kits listed in 2007 fiche index [{TODAY}]",
   "note": "official 2007 colour names not found (2007 factory pages not archived); names here are the fiche kit names"},
  {"year": "2008-2009", "schemes": [
     {"name": "red/white ('rosso/bianco', replica of the 2007 Supermoto world-championship team bike)", "graphicKit": "GRAPHIC SM610 BLACK/WHITE/RED",
      "evidence": "WEB08 EN 'the classic red/white'; IT 'la classica bianca/rossa'; PROMO 'SM 610IE 2008 ROSSO/BIANCO' list price EUR 7,920"},
     {"name": "dark grey (EN 'dark grey', IT 'grigio scura'; IT price list calls it 'NERO')", "graphicKit": "GRAPHIC SM610 BLACK",
      "evidence": "WEB08 EN 'A dark grey colour scheme will also be available'; PROMO 'SM 610IE 2008 NERO' EUR 8,019; BR08 img-011"}],
   "verified": True, "verification": f"factory page EN + IT and price list agree on two schemes; fiche lists two SM graphic kits [{TODAY}]"}],
 "perPartAllocation": {
  "basis": "fiche colour notes (2009 = 2008) matched to brochure photos; allocation of each part to a scheme is inferred from the photos (verified flag per row)",
  "MY2008_09_red_white": [
     dict(part("80C0A4711", "FRONT FENDER", "SM WHITE", "11", "body", "2009"), verified=True, verification="white front fender in BR08 img-005"),
     dict(part("80D096816", "COVER RADIATOR RIGHT", "RED", "3", "fuel-tank", "2009"), verified=True, verification="red shrouds in BR08 img-005"),
     dict(part("80D096815", "COVER RADIATOR LEFT", "RED", "33", "fuel-tank", "2009"), verified=True, verification="red shrouds in BR08 img-005"),
     dict(part("80A0A4716", "COWLING ASSY (headlamp mask)", "SM BLACK", "4", "body", "2009"), verified=True, verification="black mask in BR08 img-005"),
     dict(part("80A0A4738", "COVER, FRAME RH (side panel)", "BLACK", "16", "body", "2009"), verified=False, verification="left panel black in img-005; RH assumed same"),
     dict(part("80A0A4739", "COVER, FRAME LH (side panel)", "BLACK", "23", "body", "2009"), verified=True, verification="black LH side panel in img-005"),
     dict(part("80C0A8483", "FENDER, REAR (tail section)", "WHITE", "40", "body", "2009"), verified=True, verification="white tail in img-005"),
     dict(part("80A0A4815", "FENDER, REAR (inner mudguard under seat)", "BLACK", "26", "body", "2009"), verified=False, verification="inner part, not visible in photos"),
     dict(part("800095696", "GUARD FORK TUBE, LH", "SM BLACK", "30", "front-fork", "2009"), verified=True, verification="black guards in img-005/img-011")],
  "MY2008_09_dark_grey": [
     dict(part("8000A6154", "FRONT FENDER", "SM GREY", "11", "body", "2009"), verified=True, verification="grey fender in BR08 img-011"),
     dict(part("8000A6162", "COVER RADIATOR RIGHT", "SM GREY", "3", "fuel-tank", "2009"), verified=True, verification="img-011 (right side)"),
     dict(part("8000A6161", "COVER RADIATOR LEFT", "SM GREY", "33", "fuel-tank", "2009"), verified=False, verification="by symmetry"),
     dict(part("8000A6156", "COWLING ASSY", "SM GREY", "4", "body", "2009"), verified=True, verification="img-011"),
     dict(part("8000A6168", "COVER FRAME RH", "SM GREY", "16", "body", "2009"), verified=False, verification="fiche note"),
     dict(part("8000A6167", "COVER FRAME LH", "SM GREY", "23", "body", "2009"), verified=True, verification="grey panel in img-014"),
     dict(part("8000A8484", "FENDER, REAR (tail)", "SM GREY", "40", "body", "2009"), verified=True, verification="img-014"),
     dict(part("8000A6187", "FENDER, REAR (inner)", "SM GREY", "26", "body", "2009"), verified=False, verification="fiche note")],
  "MY2007_extra_colour_parts": [
     part("8000A4711", "FRONT FENDER", "SM YELLOW", "11", "body", "2007"), part("80B0A4716", "COWLING ASSY", "SM BLUE", "6", "body", "2007"),
     part("8000A4738", "COVER FRAME RH", "YELLOW", "14", "body", "2007"), part("8000A4739", "COVER FRAME LH", "YELLOW", "22", "body", "2007"),
     part("80C0A4738", "COVER FRAME RH", "WHITE", "14", "body", "2007"), part("80C0A4739", "COVER FRAME LH", "WHITE", "22", "body", "2007"),
     part("8000A4815", "FENDER, REAR", "YELLOW", "25", "body", "2007"), part("80C0A4815", "FENDER, REAR", "WHITE", "25", "body", "2007"),
     part("8000A8483", "FENDER, REAR", "YELLOW", "35", "body", "2007"), part("80B096816", "COVER RADIATOR RIGHT", "BLUE", "3", "fuel-tank", "2007"),
     part("80B096815", "COVER RADIATOR LEFT", "BLUE", "33", "fuel-tank", "2007"), part("8000A7928", "SEAT ASSY", "BLUE", "18", "body", "2007"),
     part("8000A8412", "SEAT ASSY", "GREY", "18", "body", "2007"), part("8A00A7928", "SEAT ASSY", "BLACK", "18", "body", "2007"),
     part("80G069338", "GUARD FORK TUBE, RH", "BLUE", "7", "front-fork", "2007"), part("80A095696", "GUARD FORK TUBE, LH", "BLUE", "10", "front-fork", "2007"),
     part("8000A0633", "PLATE", "BLUE", "16", "front-fork", "2007"), part("80A0A0633", "PLATE", "BLACK", "16", "front-fork", "2007")],
  "MY2007_note": "2007 shares SM GREY / RED / BLACK parts with 2008-09 (8000A6154/56/61/62/67/68/87, 8000A8484, 80D09681x, 80A0A4716). Seat in 2007 came in BLUE/GREY/BLACK; 2008-09 single seat 8000B0899 (black in photos)."},
 "approxColours_estimated": [
   {"what": "red shroud (red/white 2008)", "hex": "#cf2b2b", "src": "BR08 img-005 median of red pixels"},
   {"what": "white plastics", "hex": "#f2f0ed", "src": "BR08 img-005 front fender"},
   {"what": "black side panel / mask", "hex": "#080c0f", "src": "BR08 img-005"},
   {"what": "dark grey plastics (dark grey scheme)", "hex": "#696b6f", "src": "BR08 img-011 shroud (lit side); shaded parts #434c51"},
   {"what": "frame (grey-silver paint)", "hex": "#7b8084", "src": "BR08 img-005 frame tube"},
   {"what": "swing arm (natural aluminium)", "hex": "#8c9296", "src": "BR08 img-005"},
   {"what": "silencer sleeve (satin aluminium)", "hex": "#727679", "src": "BR08 img-005"}],
 "approxColours_note": "estimated from studio JPEGs (lighting dependent) - tag estimated, verified false",
 "nonBodyFinishes": [
   {"part": "frame", "finish": "grey/silver painted steel", "evidence": "BR08 img-005/011, WM A.15", "verified": False},
   {"part": "rear subframe", "finish": "light alloy, natural/grey", "evidence": "WM A.9", "verified": False},
   {"part": "swing arm", "finish": "light alloy, natural (brushed)", "evidence": "BR08 img-005", "verified": False},
   {"part": "fork", "finish": "Marzocchi USD, black outer tubes, black guards; top clamp natural aluminium", "evidence": "BR08 img-011", "verified": False},
   {"part": "front disc carrier / caliper", "finish": "gold-anodised floating disc carrier, gold/bronze caliper mounted behind the fork leg, visible in the left-side view img-011 (side medium confidence)", "evidence": "BR08 img-011", "verified": False},
   {"part": "rims", "finish": "Sanremo alloy rims, natural/silver with spokes; black anodised hubs not confirmed", "evidence": "BR08 img-005/011", "verified": False},
   {"part": "engine", "finish": "dark grey/black crankcase covers, silver cylinder/head", "evidence": "BR08 img-011, WM A.15", "verified": False},
   {"part": "exhaust headers", "finish": "polished stainless twin headers, satin aluminium silencer sleeve, heat guard", "evidence": "BR08 img-011/014", "verified": False},
   {"part": "seat", "finish": "black cover (2008-09)", "evidence": "BR08 img-005", "verified": True}],
 "decals": {
   "MY2008_09_SM610_BLACK_WHITE_RED": [{"ref": r, "partNo": p, "name": n} for r, p, n in [
     ("1", "8000B0898", "EMBLEM, FRAME COVER RH"), ("2", "8000H0092", "EMBLEM RADIATOR COVER RH"), ("3", "8000B0896", "EMBLEM RADIATOR COVER RH"),
     ("4", "8000B0912", "EMBLEM COWLING"), ("5", "8000A6202", "EMBLEM COWLING RH"), ("6", "8000A3577", "STICKERS FOR FRONT FENDER"),
     ("7", "8000B0872", "EMBLEM REAR FENDER"), ("8", "8000A6203", "EMBLEM COWLING LH"), ("9", "8000B0895", "EMBLEM RADIATOR COVER LH"),
     ("10", "8000H0091", "EMBLEM RADIATOR COVER LH"), ("11", "8000B0897", "EMBLEM, FRAME COVER LH")]],
   "MY2008_09_SM610_BLACK": [{"ref": r, "partNo": p, "name": n} for r, p, n in [
     ("1", "80A0B0872", "EMBLEM, REAR FENDER"), ("2", "8000B0936", "EMBLEM, FRAME COVER RH"), ("3", "8000B0935", "EMBLEM, FRAME COVER LH"),
     ("4", "8000H0092", "EMBLEM RADIATOR COVER RH"), ("5", "8000H0091", "EMBLEM RADIATOR COVER LH"), ("6", "80A0B0896", "EMBLEM RADIATOR COVER RH"),
     ("7", "80A0B0895", "EMBLEM RADIATOR COVER LH"), ("8", "80A0B0912", "EMBLEM COWLING"), ("9", "8000A4713", "EMBLEM, FRONT FENDER")]],
   "MY2007_SM610S_BLACK_WHITE_RED": ["8000A8391", "80A0A9090", "80A0A9089", "80A0A4728", "80A0A4729", "8000A8624", "8000A6203", "8000A6202", "8000A4915"],
   "MY2007_SM610S_GRAY": ["8000A8391", "8000A9092", "8000A9091", "8000A6164", "8000A6163", "80A0A8624", "8000A4713"],
   "MY2007_SM610S_YELLOW_BLUE": ["8000A8391", "8000A9090", "8000A4728", "8000A4729", "80A0A6203", "80A0A6202", "8000A3195"],
   "diagrams": "fiche/*graphic*_MY2008-09.jpg and *_MY2007.jpg"},
 "notes": ["The official 2008 page names the red/white scheme after a named 2007 world-championship rider's bike; the name is omitted here.",
           "2009 sold as 'SM 610IE 2008' in the IT price list; no new 2009 colours found.",
           "No factory colour codes or paint names (RAL/manufacturer) are public; hex values are photo estimates only."]}
cnt = len(out['perPartAllocation']['MY2008_09_red_white']) + len(out['perPartAllocation']['MY2008_09_dark_grey']) + len(out['perPartAllocation']['MY2007_extra_colour_parts'])
out['totals'] = {"schemes": 5, "schemesByYear": {"2007": 3, "2008-2009": 2}, "colourAllocatedParts": cnt,
                 "decalPartNumbers": sum(len(v) for k, v in out['decals'].items() if k != 'diagrams'), "approxHex": len(out['approxColours_estimated'])}
json.dump(out, open(os.path.join(BIKE, 'colours.json'), 'w'), indent=1, ensure_ascii=False)
print(out['totals'])
