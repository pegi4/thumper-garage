# Build research/dr650se/colours.json
import json, re
B='/home/pegi4/Documents/motors3d/research/dr650se/'
P=json.load(open(B+'parts.json'))
CAT='https://archive.org/details/suzuki-dr-650-s-se-all-manuals'
SCO='https://www.suzukicycles.org/DR-series/DR650.shtml'
BRO25='https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2025/dualsport/2025dualsportdr650sosr30.pdf'
BRO26='https://suzukicycles.com/-/media/project/cycles/files/product-brochures/2026/dualsport/2026dualsportdr650spbr20.pdf'
BRO14='https://archive.org/details/suzuki-dr650se-motorcycle-brochure-2013'
K6='http://mxrob.com/DR650Parts_05-09.pdf'; L0='https://www.moto4.ru/downloads/Suzuki-DR650SE-parts-catalog.pdf'
chartM1={'019':'SLD.BLACK (Solid Black)','13L':'MET.BRIGHT SILVER','1ZY':'MET.URBAN LIGHT GRAY','20F':'CDY.PRESIDENT MAROON (Candy President Maroon)','291':'SLD.BLACK 50% GLOSS (semi-gloss black)','30H':'SLD.SPECIAL WHITE NO.2','3WX':'BLACK','T5N':'LTHR.NOBLE GRAY (seat leather-grain vinyl)','T5P':'LTHR.BLACK (seat leather-grain vinyl)','YBA':'PRL.SUZUKI DEEP BLUE NO.2 (Pearl Suzuki Deep Blue No.2)','YD8':'MET.SONIC SILVER','YKY':'PRL.VIGOR BLUE (Pearl Vigor Blue)','YLF':'MET.THUNDER GRAY','YPT':'MET.THUNDER GRAY NO.2 (printed "GLAY")','YYG':'CDY.DARING RED (Candy Daring Red)'}
combosM1={'8YM':['30H','019'],'B7R':['1ZY','YYG','YLF','20F','019'],'B7S':['1ZY','YYG','YLF','019'],'B7T':['019','YKY','1ZY','YBA','30H'],'B7U':['019','YKY','1ZY','30H'],'BYD':['T5N','T5P','13L'],'CT5':['YD8','019'],'J7A':['1ZY','019']}
chartK6={'BDL':'P21,T3K,064','CEP':'T7G,T2E,YKU','CET':'019,YCF,YBD,YBB,YU1','CFL':'YBB,YU1','CLK':'019,YBD,1ZZ,YCF,YC2','CLM':'YBB,30H','HU8':'30H,YJ4','8YM':'30H,019',
 '1ZZ':'URBAN MIDIAM GRAY METALLIC','20H':'WARM SILVER METALLIC','28W':'SPECIAL WHITE','291':'BLACK (SEMI-GLOSS)','30H':'SPECIAL WHITE','P21':'BLACK (LEATHER)','T2E':'CHAMPION YELLOW NO.2','T3K':'NEO BLUE (LEATHER)','T7G':'ULTRA MARINE BLUE NO.3','YBB':'MEDIUM BLUE NO.2 (PEARL)','YBD':'SPLASH WHITE','YCF':'LUMINOUS ORANGE NO.3','YC2':'CANDY GRAND BLUE','YJ4':'GRAND BLUE','YKS':'FIERY RED','YKU':'BLUE','YU1':'CHAMPION YELLOW NO.2','YU8':'FLINT GRAY METALLIC','019':'BLACK','064':'PURE WHITE'}
# per-part allocation 2021 M1 from parts.json
alloc=[]
for a in P['assemblies']:
    for r in a['parts']:
        if r['colour']:
            bc=re.search(r'body colour (\w{3})',r['notes'] or '')
            alloc.append(dict(assembly=a['code']+' '+a['name'],ref=r['ref'],partNo=r['partNo'],name=r['name'],colourCode=r['colour']['code'],colourName=r['colour']['name'],
                composition=r['colour'].get('composition'),fittedToBodyColour=(bc.group(1) if bc else 'all'),diagram=a['diagram']))
out=dict(bike='Suzuki DR650SE / DR650S',
 colourCodeSystem='Suzuki 3-character colour code appended to part numbers (e.g. 49100-32E60-019). Single-colour codes are paints/finishes; multi-colour codes (e.g. B7R, 8YM, BYD) are decal/emblem/seat "colour sets" listing the component colours.',
 sources=[{'url':CAT,'nature':'archive.org upload containing official SUZUKI PARTS CATALOGUE DR650SEM1 E24 2020-5 1st ed. incl. COLOR CHART (PDF p.383)','type':'oem-manual'},
          {'url':K6,'nature':'mirror of official Suzuki parts catalogue DR650SEK6 2005-9 (colour chart PDF p.8)','type':'oem-manual'},
          {'url':L0,'nature':'mirror of official Suzuki parts catalogue DR650 K7-L0 2010-4 5th ed. (colour-suffixed parts)','type':'oem-manual'},
          {'url':BRO25,'nature':'official Suzuki Motor USA 2025 DR650S brochure','type':'oem-brochure'},
          {'url':BRO26,'nature':'official Suzuki Motor USA 2026 DR650S brochure','type':'oem-brochure'},
          {'url':BRO14,'nature':'archive.org copy of Suzuki global leaflet DR650SE L4 (99999-A1104-141, Jul 2013)','type':'oem-brochure'},
          {'url':SCO,'nature':'enthusiast model-history site (suzukicycles.org) - year/colour list; not official','type':'secondary'}],
 colourCharts=dict(
   M1_2021_E24=dict(source=CAT+' (PDF p.383 COLOR CHART)',codes=chartM1,combinations={k:[{'code':c,'name':chartM1.get(c)} for c in v] for k,v in combosM1.items()}),
   K6_2006=dict(source=K6+' (PDF p.8 COLOR CHART)',codes={k:v for k,v in chartK6.items()})),
 modelYearColours=[
  {'year':1996,'code':'T','bodyColours':[{'name':'Special White No.2','code':'30H'},{'name':'Black','code':'019'}],'source':SCO},
  {'year':'1997-2003','code':'V,W,X,Y,K1,K2,K3','bodyColours':[],'note':'not listed on source; photos show white (1999), blue/silver (2000-01), yellow/blue (2002-03)','source':SCO},
  {'year':'2004-2006','code':'K4-K6','bodyColours':[{'name':'Champion Yellow No.2','code':'YU1'},{'name':'Blue (Grand Blue / Candy Grand Blue tank) with white','code':'YJ4 / YC2 (catalogue "FOR N9J" colour scheme)'}],'note':'K6 catalogue: fuel tank 44100-32EK0-YU1 (yellow) / -YC2 (blue); front fender -YU1 / -YJ4; frame covers 30H white; frame YU8 Flint Gray Metallic; handlebar 291 semi-gloss black; rear shock spring colour code YKS Fiery Red (yellow bike) or 28W Special White (blue bike)','source':K6+' ; '+SCO},
  {'year':'2007-2008','code':'K7,K8','bodyColours':[{'name':'Blue (Pearl Vigor Blue YKY / YLW-YLM blue plastics)','code':'YKY'},{'name':'Black','code':'019'}],'note':'K7-L0 catalogue: tank 44100-32EM0-019 / -32EP0-YKY; front fender 53111-13E00-YLM (blue) / -019; frame 41100-32E30-YU8','source':L0+' ; '+SCO},
  {'year':2009,'code':'K9','bodyColours':[{'name':'Black','code':'019'},{'name':'Solid Special White No.2','code':'30H'}],'note':'tank 44100-32ER0-019 / -30H; frame YU8','source':L0},
  {'year':2010,'code':'L0','bodyColours':[{'name':'Black','code':'019 (tank 3WX)'},{'name':'Solid Special White No.2','code':'30H (tank 5UX)'}],'note':'frame changes to 41100-32E20-YPT (Met. Thunder Gray No.2); tank flash red->blue per suzukicycles.org','source':L0+' ; '+SCO},
  {'year':2011,'code':'L1','bodyColours':[{'name':'White','code':'30H'}],'source':SCO},
  {'year':2012,'code':'L2','bodyColours':[{'name':'Blue'},{'name':'Black','code':'019'}],'source':SCO},
  {'year':2013,'code':'L3','bodyColours':[{'name':'Solid Iron Gray','code':'YUD'},{'name':'Solid Special White No.2','code':'30H'}],'source':SCO},
  {'year':2014,'code':'L4','bodyColours':[{'name':'Solid Iron Gray','code':'YUD'},{'name':'Solid Special White No.2','code':'30H'}],'note':'global leaflet shows both colours','source':BRO14},
  {'year':2015,'code':'L5','bodyColours':[{'name':'Solid Iron Gray','code':'YUD'}],'source':SCO},
  {'year':2016,'code':'L6','bodyColours':[{'name':'Solid Black / Solid Iron Gray','code':'A8W'}],'source':SCO},
  {'year':2017,'code':'L7','bodyColours':[{'name':'Black'}],'source':SCO},
  {'year':2018,'code':'L8','bodyColours':[{'name':'Solid Special White No.2','code':'30H'}],'source':SCO},
  {'year':2019,'code':'L9','bodyColours':[{'name':'Solid Black','code':'019'}],'source':SCO},
  {'year':2020,'code':'M0','bodyColours':[{'name':'Solid Iron Gray','code':'YUD'}],'note':'bike-parts-suz M0 E01 fiche shows black frame covers 47111-32E10-019 and tape set 68110-32EF1-B0E','source':SCO},
  {'year':2021,'code':'M1','bodyColours':[{'name':'Solid Special White No.2','code':'30H'},{'name':'Solid Black','code':'019'}],'note':'MAIN CONFIGURATOR BASELINE - full per-part allocation in perPartAllocation_M1_2021','source':CAT+' ; '+SCO},
  {'year':2022,'code':'M2','bodyColours':[{'name':'Solid Black','code':'019'},{'name':'Solid Special White No.2','code':'30H'}],'source':SCO},
  {'year':'2023-2026','code':'M3-M6','bodyColours':[{'name':'Solid Black & Iron Gray (US name) / Solid Black-Iron Gray','code':'A8W'},{'name':'Solid Special White No.2','code':'30H'}],'note':'2025/2026 US brochures: white bike with blue and black graphics; black bike with "black and orange" graphics, grey front fender & headlamp cowl (photo)','source':BRO25+' ; '+BRO26+' ; '+SCO},
  {'year':2027,'code':'M7','bodyColours':[{'name':'Champion Yellow No.2 / Solid Black','code':'GY8'},{'name':'Solid Black','code':'019'}],'source':SCO+' (unverified future-year listing)'}],
 perPartAllocation_M1_2021=alloc,
 nonBodyFinishes=[
  {'part':'frame','finish':'MET.THUNDER GRAY NO.2 (YPT) paint','partNo':'41100-32E50-YPT','source':CAT+' FIG.401A'},
  {'part':'rear grips (grab handles)','finish':'YPT Met. Thunder Gray No.2','partNo':'43970/43980-32E10-YPT','source':CAT+' FIG.416A'},
  {'part':'handlebar, handlebar holders','finish':'291 SLD.BLACK 50% GLOSS','partNo':'56110-32E00-291, 56211-29320-291, 56221-14330-291','source':CAT+' FIG.462A/524A'},
  {'part':'front footrests, pillion footrest brackets, rear RH engine mounting plate','finish':'019 SLD.BLACK','partNo':'43550/43560-03B00-019, 43650/43750-32E00-019, 41930-32E00-019','source':CAT+' FIG.415A/401A'},
  {'part':'rear shock absorber assy','finish':'019 (black) code on assy','partNo':'62100-32E21-019','source':CAT+' FIG.543A'},
  {'part':'seat','finish':'BYD = T5N leather noble gray + T5P leather black + 13L met. bright silver (logo)','partNo':'45100-32E40-BYD','source':CAT+' FIG.505A'},
  {'part':'cylinder / piston / crank bearing','finish':'suffix 0F0/0C0 are size grades, not colours; cylinder is SCEM-plated aluminium','partNo':'11211-32E10-0F0','source':CAT+' FIG.107A; brochure'},
  {'part':'muffler body','finish':'stainless steel (brochure: "stainless-steel exhaust system"); 2006-2010 body had -H01 finish suffix','partNo':'14310-32E21','source':BRO25},
  {'part':'rims','finish':'aluminium, natural/silver (no colour code in any catalogue; brochure photos show silver rims, stainless spokes, black hubs)','partNo':'55311-44B00 (21x1.85), 65311-32E01 (17xMT2.50)','source':BRO25+' (photo observation) ; catalogues','type':'oem-brochure (photo observation) - estimated'},
  {'part':'swingarm','finish':'aluminium, natural/silver ("aluminum, beam-style swingarm")','partNo':'61000-32E30','source':BRO25+' text + photo','type':'oem-brochure'},
  {'part':'engine cases / covers','finish':'silver painted aluminium; cylinder & head fins silver (photo observation, 2025/2026 brochures)','source':BRO26,'type':'estimated from photo'},
  {'part':'front fork outer tubes (lowers)','finish':'appear gold/bronze anodised in 2026 brochure photo (black bike); no catalogue colour code','source':BRO26,'type':'estimated from photo'},
  {'part':'exhaust header pipe','finish':'stainless with heat-tint (gold/bronze) in photos','partNo':'14150-32E20','source':BRO26,'type':'estimated from photo'}],
 decalsAndEmblems_M1_2021=[x for x in alloc if any(k in x['name'] for k in ('TAPE','EMBLEM','LABEL','SEAT'))],
 notes=['YUD (Solid Iron Gray) and A8W (Solid Black/Iron Gray) codes come from suzukicycles.org, not from an official catalogue in hand',
        'decal artwork itself (shapes/fonts) must be taken from brochure photos; catalogues give only part numbers and component colours']
)
json.dump(out,open(B+'colours.json','w'),indent=1,ensure_ascii=False)
print(len(alloc),'allocations;',len(out['decalsAndEmblems_M1_2021']),'decal/emblem rows')
