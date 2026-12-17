import json, re, collections
R="/home/pegi4/Documents/motors3d/research/xr650r"
MAIN=2004
YEARS=list(range(2000,2007))
CODES={ # sun city slug -> (Honda fiche code, Honda name, bike-parts-honda diagram)
"tappet-cover":("E-1","TAPPET COVER","E__0100_TAPPET-COVER"),
"cylinder-head":("E-2","CYLINDER HEAD","E__0200_CYLINDER-HEAD"),
"camshaft-valve":("E-3","CAMSHAFT/VALVE","E__0300_CAMSHAFT"),
"cam-chain-tensioner":("E-4","CAM CHAIN/TENSIONER","E__0400_CAM-CHAIN--TENSIONER"),
"cylinder":("E-5","CYLINDER","E__0500_CYLINDER"),
"right-crankcase-cover":("E-6","RIGHT CRANKCASE COVER","E__0600_RIGHT-CRANKCASE-COVER"),
"clutch":("E-7","CLUTCH","E__0700_CLUTCH"),
"oil-pump":("E-8","OIL PUMP","E__0800_OIL-PUMP"),
"water-pump":("E-9","WATER PUMP","E__0900_WATER-PUMP"),
"left-crankcase-cover":("E-10","LEFT CRANKCASE COVER","E__1000_LEFT-CRANKCASE-COVER"),
"generator":("E-11","GENERATOR (ALTERNATOR)","E__1100_ALTERNATOR"),
"crankcase":("E-12","CRANKCASE","E__1200_CRANKCASE"),
"crankshaft-piston":("E-13","CRANKSHAFT/PISTON","E__1300_CRANKSHAFT"),
"transmission":("E-14","TRANSMISSION","E__1400_GEARBOX"),
"gear-shift-drum-gear-shift-fork":("E-15","GEARSHIFT DRUM/GEARSHIFT FORK","E__1500_GEAR-SHIFT-DRUM--GEAR-SHIFT-FORK"),
"kick-starter-spindle":("E-16","KICK STARTER SPINDLE","E__1600_KICKSTARTER-AXLE"),
"carburetor":("E-17","CARBURETOR (KEIHIN PE78C/PE78D)","E__1700_CARBURETOR"),
"gasket-kit-a":("EOP-1","GASKET KIT A (top end)","EOP0100_GASKET-KIT"),
"gasket-kit-b":("EOP-2","GASKET KIT B (bottom end)","EOP0200_GASKET-KIT"),
"headlight-dk-ed-u":("F-1-1","HEADLIGHT (DK/ED/U)","F__0101_HEADLIGHT-DK-ED-U"),
"meter-dk-ed-u":("F-2-1","METER (DK/ED/U)","F__0201_METER-DK-ED-U"),
"handle-lever-switch-cable-dk-ed-u":("F-3-1","HANDLE LEVER/SWITCH/CABLE (DK/ED/U)","F__0301_LEVER--SWITCH--CABLE-DK-ED-U"),
"fr-brake-master-cylinder-dk-ed-u":("F-4-1","FR. BRAKE MASTER CYLINDER (DK/ED/U)","F__0401_FRONT-BRAKE-MASTER-CYLINDER-DK-ED-U"),
"handle-pipe-top-bridge":("F-5","HANDLE PIPE/TOP BRIDGE","F__0500_HANDLEBAR"),
"steering-stem":("F-6","STEERING STEM","F__0600_STEERING-DAMPER"),
"front-fender":("F-7","FRONT FENDER","F__0700_FRONT-FENDER"),
"front-fork":("F-8","FRONT FORK","F__0800_FRONT-FORK"),
"front-brake-caliper-u":("F-9-1","FRONT BRAKE CALIPER (U)","F__0901_FRONT-BRAKE-CALIPER-U"),
"front-wheel":("F-10","FRONT WHEEL","F__1000_FRONT-WHEEL"),
"rear-brake-master-cylinder":("F-11","REAR BRAKE MASTER CYLINDER","F__1100_REAR-BRAKE-MASTER-CYLINDER"),
"rear-brake-caliper":("F-12","REAR BRAKE CALIPER","F__1200_REAR-BRAKE-CALIPER"),
"rear-wheel":("F-13","REAR WHEEL","F__1300_REAR-WHEEL"),
"fuel-tank":("F-14","FUEL TANK (incl. radiator shrouds)","F__1400_FUEL-TANK"),
"seat-r-side-cover":("F-15","SEAT/R. SIDE COVER","F__1500_SEAT--RIGHT-SIDE-COVER"),
"air-cleaner":("F-16","AIR CLEANER","F__1600_AIR-CLEANER"),
"exhaust-muffler":("F-17","EXHAUST MUFFLER","F__1700_EXHAUST-MUFFLER"),
"pedal-stand":("F-18","PEDAL/STAND","F__1800_PEDAL--STAND"),
"step":("F-19","STEP","F__1900_FOOTREST"),
"swingarm":("F-20","SWINGARM","F__2000_SWINGARM"),
"rear-cushion":("F-21","REAR CUSHION","F__2100_REAR-SHOCK-ABSORBER"),
"rear-fender-dk-ed-u":("F-22-1","REAR FENDER (DK/ED/U)","F__2201_REAR-FENDER-DK-ED-U"),
"taillight-dk-ed-u":("F-23-1","TAILLIGHT (DK/ED/U)","F__2301_TAILLIGHT-DK-ED-U"),
"winker-u":("F-24-1","WINKER (U)","F__2401_INDICATOR-U"),
"wire-harness-dk-ed-u":("F-25-1","WIRE HARNESS (DK/ED/U)","F__2501_WIRE-HARNESS-DK-ED-U"),
"frame-body":("F-26","FRAME BODY (incl. oil tank/down-tube oil lines)","F__2600_FRAME"),
"radiator-thermostat":("F-27","RADIATOR/THERMOSTAT","F__2700_RADIATOR--THERMOSTAT"),
"tools":("F-28","TOOLS","F__2800_TOOL"),
"caution-label":("F-29","CAUTION LABEL","F__2900_CAUTION-LABEL"),
"stripe":("F-30-4","STRIPE (XR650R4)","F__3004_STRIPE-XR650R4"),
}
COLOURS={"R134":"Fighting Red","NH196":"Ross White","NH146M":"Accurate Silver Metallic","NH1":"Black","TNATURAL":"Natural (unpainted)","TYPE1":"Type 1 (colour/graphics set for the model year)","R104":"Extreme Red"}
def norm(slug): return "stripe" if slug.startswith("stripe-") else slug
def colour_of(name):
    m=re.search(r'\*([A-Z0-9]+)\*',name) or re.search(r'\b(R134|NH196|NH146M|NH1)\b',name)
    if not m: return None
    c=m.group(1); return f"{c} {COLOURS.get(c,'')}".strip()
data={y:{norm(a['slug']):a for a in json.load(open(f"{R}/scripts/suncity_{y}.json"))} for y in YEARS}
# index part numbers per year per assembly
pn_years=collections.defaultdict(set); ref_by_year=collections.defaultdict(dict)
for y in YEARS:
    for sl,a in data[y].items():
        for p in a['parts']:
            pn_years[(sl,p['partNo'])].add(y)
            ref_by_year[(sl,p['ref'],y)].setdefault(p['partNo'],p)
def yrs(s):
    s=sorted(s)
    if not s: return ""
    # compress
    out=[];st=s[0];pr=s[0]
    for v in s[1:]+[None]:
        if v is not None and v==pr+1: pr=v; continue
        out.append(f"{st}" if st==pr else f"{st}-{pr}")
        if v is not None: st=pr=v
    return ",".join(out)
assemblies=[]; rows=0; uniq=set()
order=list(CODES.keys())
for sl in order:
    a=data[MAIN].get(sl)
    code,hname,bph=CODES[sl]
    if a is None: continue
    parts=[]
    seen=set()
    for p in a['parts']:
        y=pn_years[(sl,p['partNo'])]
        notes=[]
        if p.get('notes'): notes.append(p['notes'])
        alts=[]
        for oy in YEARS:
            for opn,op in ref_by_year.get((sl,p['ref'],oy),{}).items():
                if opn!=p['partNo'] and (sl,p['partNo']) and oy not in y:
                    alts.append((oy,opn,op['name']))
        if alts and sl!="stripe":
            g=collections.defaultdict(list)
            for oy,opn,on in alts: g[(opn,on)].append(oy)
            notes.append("other years at this ref: "+"; ".join(f"{yrs(v)}: {k[0]} {k[1]}" for k,v in g.items()))
        parts.append(dict(ref=p['ref'],partNo=p['partNo'],name=p['name'],qty=(int(p['qty']) if p['qty'].isdigit() else None),
                          colour=colour_of(p['name']),years=yrs(y),notes="; ".join(notes) or None))
        seen.add(p['partNo']); rows+=1; uniq.add(p['partNo'])
    # rows in other years not present in MAIN
    extra=collections.defaultdict(lambda: [None,set()])
    for oy in YEARS:
        if oy==MAIN or sl not in data[oy]: continue
        for p in data[oy][sl]['parts']:
            if p['partNo'] not in seen and not ref_by_year.get((sl,p['ref'],MAIN)):
                k=(p['ref'],p['partNo']); extra[k][0]=p; extra[k][1].add(oy)
    for (ref,pn),(p,ys) in sorted(extra.items(), key=lambda kv:(int(re.sub(r'\D','',kv[0][0]) or 0))):
        parts.append(dict(ref=ref,partNo=pn,name=p['name'],qty=(int(p['qty']) if p['qty'].isdigit() else None),colour=colour_of(p['name']),years=yrs(ys),notes="not in 2004 catalogue; ref no. from that year's diagram"))
        rows+=1; uniq.add(pn)
    diagrams={"suncity_png":a['diagram'],"bikepartshonda_png":f"fiche/bph2004_{bph}.png"}
    other={str(y):data[y][sl]['diagram'] for y in YEARS if y!=MAIN and sl in data[y]}
    assemblies.append(dict(code=code,name=hname,diagram=f"fiche/bph2004_{bph}.png",diagramAlt=a['diagram'],diagramsOtherYears=other,
                           sourceUrl=a['url'],parts=parts))
# stripes for all years in separate block
stripes={}
for y in YEARS:
    a=data[y]['stripe']
    stripes[str(y)]=dict(assembly=a['slug'].upper(),diagram=a['diagram'],url=a['url'],parts=[dict(ref=p['ref'],partNo=p['partNo'],name=p['name'],qty=p['qty']) for p in a['parts']])
out=dict(bike="Honda XR650R",modelYear=MAIN,
 modelYearNote="Main year 2004 = XR650R4 (Honda frame/engine code prefix MBN; VIN frame JH2RE01.. (US) / frame RE01E-.. Australia; engine RE01E). Catalogue used is the Honda Australia microfiche (served by Sun City Motorcycles' Honda part finder) which lists the DK/ED/U (export/Europe/Australia road-registrable) variants of lighting, meter, controls, front master cylinder, front caliper(U), rear fender, taillight, winker(U) and wire harness. US/Canada 49-state & California XR650R (no lighting, off-road only) parts lists were not accessible (partzilla/ronayers/babbitts return HTTP 403 to automated requests) - see gaps.",
 catalogueSources=[
  "https://shop.suncitymotorcycles.com.au/partFinder/fiche/honda-motorcycles/2004/xr650r/frame-body (dealer fiche site, Honda Australia catalogue; 2000-2006 all scraped: .../{year}/xr650r/{assembly})",
  "https://www.bike-parts-honda.com/honda-motorcycle/650-MOTO/XR/2004/XR650R4/13137 (dealer fiche site, Honda catalogue 13MBNY41, diagrams 930px; Honda fiche codes E-1..F-30-4)",
  "https://www.cyclechaos.com/images/3/30/Honda_XR650R_service_manual.pdf (manual archive: Honda XR650R Shop Manual, ED/U/DK types, Feb 2000, 325 pp)"],
 colourLegend=COLOURS,
 assemblies=assemblies,
 stripesByYear=stripes)
# ---- USA 2004 catalogue (scraped by the parallel docs agent from partscatalog.eu / cmsnl images) ----
import os
usa_path=f"{R}/fiche/xr650r-2004-usa/parts.json"
mainpn=set(p['partNo'].replace('-','').upper() for a in assemblies for p in a['parts'])
usa=[]; urows=0
if os.path.exists(usa_path):
    u=json.load(open(usa_path))
    for b in u['blocks']:
        if not b['parts']: 
            if b['code'].startswith(('COLOR','SERIAL','VIN')):
                usa.append(dict(code=b['code'],name=b['title'],diagram=b.get('image_file','').replace('fiche/','fiche/',1),sourceUrl=b['url'],parts=[]))
            continue
        ps=[]
        for p in b['parts']:
            pn=p['part_number']
            ps.append(dict(ref=p['ref'],partNo=pn,name=p['name'],qty=p.get('qty'),colour=colour_of(p['name']),area=p.get('area'),
                           alsoInMain=(pn.replace('-','').upper() in mainpn)))
            urows+=1
        usa.append(dict(code=b['code'],name=b['title'],diagram=b.get('image_file'),sourceUrl=b['url'],parts=ps))
out['usaCatalogue2004']=dict(note="USA (49-state 'A' and California 'AC' areas) Honda parts catalogue, XR650R 2004 page; book is cumulative ('00-'06 colour tables). Rows transcribed by the parallel documentation agent (fiche/xr650r-2004-usa/parts.json); alsoInMain=false marks US-specific part numbers (not in the 2004 Australian main BOM). Part numbers are shown without dashes as in that source.",
  source=u.get('source') if os.path.exists(usa_path) else None, assemblies=usa, partRows=urows)
out['otherVariantCatalogues']=[
 dict(variant="2004 ED (European direct sales, road-legal)",path="fiche/xr650r-2004-ed/parts.json",url="https://www.cmsnl.com/honda-xr650r-2004-4-european-direct-sales_model6946/partslist/",note="includes frame-serial ranges per row"),
 dict(variant="2007 ED",path="fiche/xr650r-2007-ed/parts.json",url="https://www.cmsnl.com/x_model20207/partslist/"),
 dict(variant="2006 Australia (U)",path="fiche/xr650r-2006-aus/parts.json",url="https://www.cmsnl.com/honda-xr650r-2006-6-australia_model8196/partslist/"),
 dict(variant="2000 ED / 2000 AUS / 2000 & 2003 Canada / 2004 General Export KPH",path="fiche/xr650r-*/parts.json"),
 dict(variant="cross-variant part-number differences",path="fiche/VARIANTS.md")]
out['totals']=dict(assemblies=len(assemblies),partRows=rows,uniqueParts=len(uniq),usaAssemblies=len([a for a in usa if a['parts']]),usaPartRows=urows)
json.dump(out,open(f"{R}/parts.json","w"),indent=1,ensure_ascii=False)
print(out['totals'])
