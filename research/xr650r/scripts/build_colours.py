import json
R="/home/pegi4/Documents/motors3d/research/xr650r"
SC="https://shop.suncitymotorcycles.com.au/partFinder/fiche/honda-motorcycles/{y}/xr650r/{a}"
USA="https://partscatalog.eu/en/honda/oem/motorcycle-parts/xr650r-2004-4-usa"
CT="fiche/xr650r-2004-usa/COLOR{n}_color-table-xr650r-{yy}.gif"
ED07="https://www.cmsnl.com/x_model20207/partslist/"
HN06="https://hondanews.com/en-US/releases/release-e7a5bf17005e902bb7dcd3004c34c203-2006-honda-xr650r-features-benefits"
HN04="https://hondanews.com/en-US/powersports/releases/release-a7ce51a7682d3f2ab47fbb004c34c554-2004-honda-xr650r-specifications"
def fiche(a,y=2004,note=""): return {"type":"oem-manual","url":SC.format(y=y,a=a),"note":"Honda parts catalogue (Australia) - colour code printed in part name"+(f"; {note}" if note else "")}
def usct(y,note=""):
    n={2000:1,2001:2,2002:3,2003:4,2004:5,2005:6,2006:7}[y]
    return {"type":"oem-manual","url":USA,"note":f"Honda USA parts catalogue COLOR TABLE XR650R '{str(y)[2:]} (image {CT.format(n=n,yy=str(y)[2:])})"+(f"; {note}" if note else "")}
colours=[
 dict(code="R134",name="Fighting Red",role="model colour (only colour offered every year 2000-2007, all markets); plastics: front fender, rear fender, knuckle guards, headlight case (ED/U/DK)",
      approxHex="#C8102E",approxHexSource={"type":"estimated","note":"no official RGB published; visual approximation of Honda HRC red - verify against photo/paint chip"},
      source=usct(2004,"BASE COLOR: Fighting red R134")),
 dict(code="NH146M",name="Accurate Silver Metallic",role="aluminium frame body finish, skid plate, handlebar, right step bracket",
      approxHex="#B5B8BB",approxHexSource={"type":"estimated","note":"visual approximation"},source=fiche("frame-body")),
 dict(code="NH196",name="Ross White",role="right side cover, air-cleaner cover (= left side cover), front number plate/visor (ED/U)",
      approxHex="#F2F2EE",approxHexSource={"type":"estimated","note":"visual approximation"},source=fiche("seat-r-side-cover")),
 dict(code="NH1",name="Black",role="front hub cover",approxHex="#111111",approxHexSource={"type":"estimated"},source=fiche("front-wheel")),
 dict(code="TNATURAL",name="Natural (uncoloured plastic)",role="rear brake caliper guard",approxHex=None,source=fiche("rear-brake-caliper")),
 dict(code="TYPE1",name="Type 1 colour/graphic set",role="decals, colour label, fuel tank set (WL = with label), radiator shroud sets (WL); TYPE1 identifies the R134 graphic set of the model year, not a paint colour",approxHex=None,source=fiche("stripe-xr650r4")),
 dict(code="TYPE3",name="Type 3 graphic set (2000-2001 Australian front number plate & visor mark)",role="61140-KCY-A10ZB front number plate set, 61141-KCY-A10ZA visor HONDA mark",approxHex=None,source=fiche("stripe-xr650ry",2000)),
]
# Coloured parts on 2004 (AU main BOM) + US equivalent
parts=[
 dict(part="frame body",partNo_AU="50100-MBN-650ZA",partNo_US="50100-MBN-670ZA",colour="NH146M Accurate Silver Metallic",source=fiche("frame-body"),sourceUS=usct(2004)),
 dict(part="skid plate (plastic, one-piece)",partNo_AU="50351-MBN-670ZC",partNo_US="50351-MBN-670ZC",colour="NH146M Accurate Silver Metallic",source=fiche("frame-body"),sourceUS=usct(2004)),
 dict(part="handlebar (steering handle pipe)",partNo_AU="53100-MBN-651ZA",partNo_US="53100-MBN-670ZB (2000-04), 53100-MBN-671ZB (2005-06)",colour="NH146M Accurate Silver Metallic",source=fiche("handle-pipe-top-bridge"),sourceUS=usct(2005)),
 dict(part="right step (footpeg) bracket",partNo_AU="50615-MBN-670ZA",partNo_US="50615-MBN-670ZA",colour="NH146M Accurate Silver Metallic",source=fiche("step")),
 dict(part="front fender",partNo_AU="61100-MBN-670ZB",partNo_US="61100-MBN-670ZB",colour="R134 Fighting Red",source=fiche("front-fender")),
 dict(part="rear fender set (WL)",partNo_AU="80120-MBN-840ZA",partNo_US="80120-MBN-830ZA (2002-06); 80120-MBN-700ZA (2001); 80200-MBN-670ZA fender assy (2000)",colour="R134 Fighting Red",source=fiche("rear-fender-dk-ed-u"),sourceUS=usct(2004)),
 dict(part="left knuckle (hand) guard",partNo_AU="53185-MBN-670ZB",partNo_US="53185-MBN-670ZB",colour="R134 Fighting Red",source=fiche("handle-lever-switch-cable-dk-ed-u")),
 dict(part="right knuckle (hand) guard",partNo_AU="53180-KCZ-000ZB",partNo_US="53180-KCZ-000ZB",colour="R134 Fighting Red",source=fiche("fr-brake-master-cylinder-dk-ed-u")),
 dict(part="headlight case (ED/U/DK)",partNo_AU="61301-KCY-650ZD",partNo_US=None,colour="R134 Fighting Red",source=fiche("headlight-dk-ed-u")),
 dict(part="front number plate set (WL) (ED/U)",partNo_AU="61140-MBN-840ZA (2002-06); 61140-MBN-760ZA *TYPE3* (2001); 61140-KCY-A10ZB *TYPE3* (2000)",partNo_US="61140-MBN-670ZA 'VISOR SET, FR. (WL)' (all years)",colour="NH196 Ross White (AU 2002-06); US visor colour not printed - assumed white like AU (estimated)",source=fiche("headlight-dk-ed-u"),sourceUS=usct(2004)),
 dict(part="right side cover",partNo_AU="83510-MBN-670ZA",partNo_US="83510-MBN-670ZA",colour="NH196 Ross White",source=fiche("seat-r-side-cover")),
 dict(part="air cleaner cover (left side panel)",partNo_AU="17207-MBN-670ZA",partNo_US="17207-MBN-670ZA",colour="NH196 Ross White",source=fiche("air-cleaner")),
 dict(part="front hub cover",partNo_AU="44610-KW3-010ZB",partNo_US="44610-KW3-010ZB",colour="NH1 Black",source=fiche("front-wheel")),
 dict(part="rear caliper guard",partNo_AU="43340-KZ3-B00ZA",partNo_US="43340-KZ3-B00ZA",colour="TNATURAL (natural plastic)",source=fiche("rear-brake-caliper")),
 dict(part="fuel tank set (WL)",partNo_AU="17520-MBN-A00ZA (2004)",partNo_US="17520-MBN-A00ZA (2004)",colour="TYPE1 (tank supplied with graphics); base plastic colour NOT stated in catalogue - estimated white/natural translucent",source=fiche("fuel-tank"),colourConfidence="estimated for base colour"),
 dict(part="radiator shroud set R/L (WL)",partNo_AU="19071-/19072-MBN-A00ZA (2004)",partNo_US="same",colour="TYPE1 (shroud supplied with graphics); base plastic colour NOT stated - estimated R134 Fighting Red",source=fiche("fuel-tank"),colourConfidence="estimated for base colour"),
 dict(part="seat cover (leather comp., no letters printed)",partNo_AU="77201-MBN-830 (2002-06); -700 (2001); -670 (2000)",partNo_US="77201-MBN-830",colour="not printed (no colour suffix) - estimated black",source=fiche("seat-r-side-cover"),colourConfidence="estimated"),
 dict(part="rims (front 44701-MN1-671, rear 42701-MN1-682 AU / -681 US)",colour="no colour suffix: unpainted aluminium (estimated natural/silver anodised)",source=fiche("front-wheel"),colourConfidence="estimated"),
 dict(part="swingarm 52200-MBN-650 (AU)/-670 (US)",colour="no colour suffix: natural aluminium (estimated)",source=fiche("swingarm"),colourConfidence="estimated"),
 dict(part="radiator grilles, muffler, exhaust pipes",colour="no colour suffix; headpipes stainless steel per Honda",source={"type":"oem-brochure","url":HN06,"note":"two-into-one stainless steel headpipes"}),
]
years={}
def tank(y,sfx): return f"17520-MBN-{sfx}ZA"
sets={2000:"670",2001:"700",2002:"830",2003:"900",2004:"A00",2005:"A10",2006:"A20",2007:"A30"}
stripes_us={
 2000:["87122 STRIPE, R. FUEL TANK","87123 STRIPE, L. FUEL TANK","87126 STRIPE, R. RADIATOR SHROUD","87127 STRIPE, L. RADIATOR SHROUD"],
 2001:["87122 STRIPE, R. FUEL TANK","87123 STRIPE, L. FUEL TANK","87126 STRIPE, R. RADIATOR SHROUD","87127 STRIPE, L. RADIATOR SHROUD","87130-GCF-A20ZA MARK, RR. FENDER"],
 2002:["87122 STRIPE, R. FUEL TANK","87123 STRIPE, L. FUEL TANK","87128 STRIPE B, R. FUEL TANK","87129 STRIPE B, L. FUEL TANK","87126 STRIPE, R. RADIATOR SHROUD","87127 STRIPE, L. RADIATOR SHROUD","87130-MBN-830ZA MARK, HONDA"],
 2003:["87122 STRIPE A, R. FUEL TANK","87123 STRIPE A, L. FUEL TANK","87128 STRIPE B, R. FUEL TANK","87129 STRIPE B, L. FUEL TANK","87126 STRIPE, R. RADIATOR SHROUD","87127 STRIPE, L. RADIATOR SHROUD","87130-MBN-830ZA MARK, HONDA"],
 2004:["87122 STRIPE A, R. FUEL TANK","87123 STRIPE A, L. FUEL TANK","87128 STRIPE B, R. FUEL TANK","87129 STRIPE B, L. FUEL TANK","87126 STRIPE, R. RADIATOR SHROUD","87127 STRIPE, L. RADIATOR SHROUD","87130-MBN-830ZA MARK, HONDA","87124-MBN-670 STRIPE, FR. VISOR (US only, no colour suffix)"],
 2005:["87122 STRIPE, R. FUEL TANK","87123 STRIPE, L. FUEL TANK","87126 STRIPE, R. RADIATOR SHROUD","87127 STRIPE, L. RADIATOR SHROUD","87130-MBN-830ZA MARK, HONDA"],
 2006:["87122 STRIPE, R. FUEL TANK","87123 STRIPE, L. FUEL TANK","87126 STRIPE, R. RADIATOR SHROUD","87127 STRIPE, L. RADIATOR SHROUD","87130-MBN-830ZA MARK, HONDA"],
}
slug={2000:"stripe-xr650ry",2001:"stripe-xr650r1",2002:"stripe-xr650r2",2003:"stripe-xr650r3",2004:"stripe-xr650r4",2005:"stripe-xr650r5",2006:"stripe-xr650r6"}
for y,s in sets.items():
    e=dict(year=y,modelCode=("XR650RY" if y==2000 else f"XR650R{y%10}"),colourCode="R134",colourName="Fighting Red",
           graphicsSuffix=f"MBN-{s}",fuelTankSet=f"17520-MBN-{s}ZA",shroudSets=f"19071-/19072-MBN-{s}ZA",
           colourLabel=(f"87565-MBN-{s}ZA" if y!=2007 else "not listed in 2007 ED catalogue"),
           driveLabel="87560-GAN-850ZA *TYPE1*")
    if y<=2006:
        e["decals"]=[(d if '-' in d.split()[0] else d.split()[0]+f"-MBN-{s}ZA "+" ".join(d.split()[1:])) for d in stripes_us[y]]
        e["stripeDiagramAU"]=f"fiche/{y}_{slug[y]}.png"
        e["source"]=[usct(y), fiche(slug[y],y)]
    else:
        e["decals"]=["87122-MBN-A30ZA STRIPE, R. FUEL TANK","87123-MBN-A30ZA STRIPE, L. FUEL TANK","87126-MBN-A30ZA STRIPE, R. RADIATOR SHROUD","87127-MBN-A30ZA STRIPE, L. RADIATOR SHROUD","87130-MBN-830ZA MARK, HONDA x2"]
        e["source"]=[{"type":"oem-manual","url":ED07,"note":"Honda parts catalogue XR650R 2007 European Direct Sales (cmsnl), F-30-7 STRIPE (XR650R7); parsed in fiche/xr650r-2007-ed/parts.json"}]
        e["note"]="2007 USA colour table not available (cumulative US book covers '00-'06); 2007 graphics from ED catalogue"
    years[str(y)]=e
years["2000"]["auExtra"]="AU/ED 2000-2001 also: 61141-KCY-A10ZA MARK, FR. VISOR *TYPE3* (HONDA); 2001 AU: 61310-KRH-D00ZA MARK HONDA TYPE1"
years["2004"]["layoutFromDiagram"]="F-30-4 diagram (fiche/bph2004_F__3004_STRIPE-XR650R4.png): stripe A (ref 1/2) upper rear of tank side; large 'XR 650R' graphic on radiator shroud (ref 3/4); small stripe B (ref 5/6) at lower front of tank; 'HONDA' mark (ref 7) on each side of rear fender."
out=dict(bike="Honda XR650R",
 summary="Every XR650R (2000-2007, all markets) was offered in a single scheme: R134 Fighting Red plastics with white (NH196 Ross White) side panels/number plate, NH146M Accurate Silver Metallic aluminium frame/handlebar/skid plate, and a yearly TYPE1 graphic set (part-number middle block MBN-670 (2000), -700 (2001), -830 (2002), -900 (2003), -A00 (2004), -A10 (2005), -A20 (2006), -A30 (2007)). Press releases list colour simply as 'Red'.",
 colourCodes=colours, colouredParts=parts, byYear=years,
 pressColour={"value":"Red","source":{"type":"oem-brochure","url":HN04}},
 colourTables={str(y):CT.format(n=n,yy=str(y)[2:]) for y,n in {2000:1,2001:2,2002:3,2003:4,2004:5,2005:6,2006:7}.items()},
 gaps=["official RGB/Lab values for R134/NH146M/NH196 not found - approxHex are estimates",
       "base moulding colour of fuel tank and radiator shrouds not printed in catalogue (TYPE1 sets)",
       "seat cover colour, rim finish and decal artwork colours not stated in any accessible document; check period photos/brochures",
       "2007 US-market colour table not available"])
json.dump(out,open(f"{R}/colours.json","w"),indent=1,ensure_ascii=False)
print("ok")
