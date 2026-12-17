import json
R='/home/pegi4/Documents/motors3d/research/xr650l/'
CM06='https://www.cmsnl.com/honda-xr650l-2006-6-usa_model35344/partslist/'
CM98='https://www.cmsnl.com/honda-xr650l-1998-w-usa_model7794/partslist/'
PZ='https://web.archive.org/web/2023/https://www.partzilla.com/catalog/honda/motorcycle/'
HN='https://hondanews.com/en-US/powersports/releases/'
src=lambda t,u,n: {'type':t,'url':u,'note':n}
codes=[
 {'code':'NH138','name':'Shasta White','source':src('oem-manual',CM98+'COLOR1.html','Honda colour table XR650L 93-99 (fiche/cms98_COLOR1..7)'),'hexApprox':None},
 {'code':'R134','name':'Fighting Red','source':src('oem-manual',CM06+'COLOR6.html','Honda colour table XR650L 00-06 (fiche/cms98_COLOR8, COLOR1..6)'),'hexApprox':None},
 {'code':'NH196','name':'Ross White','source':src('oem-manual',PZ+'2021/xr650l-a-xr650l/side-cover','partzilla description "COVER SET, R. SIDE *NH196* (WOL)(ROSS WHITE)"'),'hexApprox':None},
 {'code':'NH146M','name':'Accurate Silver Metallic','source':src('oem-manual',PZ+'2009/xr650l-a-xr650l/rear-fender','partzilla description "PIPE, RR. FENDER *NH146M* (ACCURATE SILVER METALLIC)"'),'hexApprox':None},
 {'code':'NH1','name':'Black','source':src('oem-manual',PZ+'2009/xr650l-a-xr650l/fuel-tank','partzilla description "PANEL, R. SHROUD (INNER) *NH1* (BLACK)"'),'hexApprox':None},
 {'code':'NH333','name':None,'note':'frame colour 1993-1999 (FRAME BODY*NH333*); colour name not given in any source obtained','source':src('oem-manual',CM98+'F%20%2029.html','1998 listing')},
 {'code':'NH157R','name':None,'note':'inner shroud panels 1993-1999; name not given','source':src('oem-manual',CM98+'F%20%2014.html','1998 listing')},
 {'code':'NH106','name':None,'note':'exhaust pipe protector (heat shield) all years 1993-2006; name not given (probably black)','source':src('oem-manual',CM06+'F%20%2018.html','PROTECTOR,*NH106*')},
 {'code':'Atomic red','name':'Atomic Red','note':'stripe colour on 1998 fuel-tank (shroud) mark, position B','source':src('oem-manual',CM98+'F%203305.html','fiche/cms98_F3305_mark-98-chart.gif')},
]
years=[
 {'years':'1993-1999','modelCodes':'XR650LP(93) R S T V W X(99)','baseColour':'NH138 Shasta White','source':src('oem-manual',CM98,'colour tables COLOR1-7 of Honda catalogue 6771: base colour NH138 Shasta White every year 93-99')},
 {'years':'2000-2006','modelCodes':'XR650LY(00), 1,2,3,4,5,6','baseColour':'R134 Fighting Red','source':src('oem-manual',CM06,"colour tables: cms98 COLOR8 ('00) and 2006 catalogue COLOR1-6 ('01-'06) all R134 Fighting Red")},
 {'years':'2007','baseColour':None,'note':'no source obtained for 2007'},
 {'years':'2008-2021','baseColour':'Red (press); R134 Fighting Red shrouds confirmed 2009 (partzilla), bike-parts-honda.ca lists 2020 XR650LL colour R134','source':src('oem-brochure',HN,'Honda press spec sheets 2008/2012/2017/2020/2021: "Color: Red" (text/hondanews-*.txt); 2009 partzilla fuel-tank page')},
 {'years':'2022-2023','baseColour':None,'note':'model code XR650L2 from 2022 (partzilla archive URLs xr650l2-a); colour not captured'},
 {'years':'2024','baseColour':'White (press sheet); Honda colour code not obtained','source':src('oem-brochure',HN,'2024 Honda XR650L specifications: "Color: White" (text/hondanews-2024-honda-xr650l-specifications.txt)')},
]
# per-part colour assignments
def P(part,partNo,colour,yrs,s,notes=None): return {'part':part,'partNo':partNo,'colour':colour,'years':yrs,'source':s,'notes':notes}
s98=lambda a: src('oem-manual',CM98+a,'1998 (W) listing, Honda catalogue 1993-2000')
s06=lambda a: src('oem-manual',CM06+a,'2006 (6) listing, Honda catalogue 2001-2006')
parts=[
 P('Shroud R/L (tank side panels)','19030/19040-MY6-700-ZA','NH138 Shasta White','1998',s98('F%20%2014.html')),
 P('Shroud R/L','19030/19040-MY6-700-ZB','R134 Fighting Red','2001-2006, 2009',s06('F%20%2014.html'),'2009 confirmed on partzilla archive'),
 P('Inner shroud panel R/L','19050/19060/19065-MY6-xxx-ZA','NH157R (name n/a)','1998',s98('F%20%2014.html')),
 P('Inner shroud panel R/L','19050/19060-MY6-700-ZB, 19065-MY6-690-ZB','NH1 Black','2006, 2009',s06('F%20%2014.html')),
 P('Front fender','61105-MY6-770-ZA','NH138 Shasta White','1998',s98('F%20%2007.html')),
 P('Front fender','61105-MY6-770-ZB','R134 Fighting Red','2006',s06('F%20%2007.html')),
 P('Rear fender','80100-KV6-000-ZA','NH138 Shasta White','1998',s98('F%20%2024.html')),
 P('Rear fender','80100-KV6-000-ZD','colour not named in 2006 listing (suffix ZD)','2006',s06('F%20%2024.html')),
 P('Rear fender','80100-KV6-000-ZE','NH196 Ross White','2009',src('oem-manual',PZ+'2009/xr650l-a-xr650l/rear-fender','partzilla archive')),
 P('Rear fender pipe (sub-frame loop)','80110-MY6-670-ZA','NH138 Shasta White','1998',s98('F%20%2024.html')),
 P('Rear fender pipe','80110-MY6-670-ZB','NH146M Accurate Silver Metallic','2006, 2009',s06('F%20%2024.html')),
 P('Side cover R/L (with graphics, "SET ILLUST")','83520/83620-MY6-920-ZA','NH138 Shasta White','1998',s98('F%20%2016.html')),
 P('Side cover R/L','83520/83620-MY6-920-ZB','NH196 Ross White','2006, 2009, 2015, 2021',s06('F%20%2016.html'),'partzilla 2009/2015/2021 confirm; R cover listed (WOL) without label, L cover (WL) with label'),
 P('Knuckle (hand) guards','53185-MK5-000 / 53180-KF0-770 ZA/ZB','NH138 Shasta White','1998',src('oem-manual',CM98+'F%20%2003.html','L guard in F03, R guard in F04 (1998 listing)')),
 P('Knuckle (hand) guards','53185-MK5-000-ZB / 53180-KF0-770-ZD','R134 Fighting Red','2006',src('oem-manual',CM06+'F%20%2003.html','L guard F03 *R-134*, R guard F04 *R-134* (2006 listing)')),
 P('Front visor / headlight number plate (SET ILLUST)','87125-MY6-880-ZA','NH138 Shasta White','1998',s98('F%20%2001.html')),
 P('Front visor (SET ILLUST)','87125-MY6-A20-ZA','R134 Fighting Red','2006',s06('F%20%2001.html')),
 P('Frame body','50100-MY6-690/700-ZA','NH333 (name n/a)','1998',s98('F%20%2029.html')),
 P('Frame body (49-state)','50100-MY6-A00-ZA','NH146M Accurate Silver Metallic','2006',s06('F%20%2029.html'),'California frame 50100-MY6-L00-ZA same suffix'),
 P('Skid pipe (frame under-loop)','50360-MY6-670-ZA','NH138 Shasta White','1998',s98('F%20%2029.html')),
 P('Skid pipe','50360-MY6-670-ZB','NH146M Accurate Silver Metallic','2006',s06('F%20%2029.html')),
 P('Handlebar','53100-MY6-A40-ZA','NH146M Accurate Silver Metallic','2006',s06('F%20%2005.html')),
 P('Rear turn signal stays R/L','33605/33606-MY6-670-ZA','NH138 Shasta White','1998',s98('F%20%2025.html')),
 P('Rear turn signal stays R/L','33605/33606-MY6-670-ZB','NH146M Accurate Silver Metallic','2006',s06('F%20%2025.html')),
 P('Front fork boots','51611-MN1-671-ZD','NH1 Black','1998-2006',s06('F%20%2008.html'),'superseded by 51611-MN1-672-ZD'),
 P('Exhaust pipe protector (heat shield)','18325-MY6-670-ZA','NH106 (name n/a)','1993-2006',s06('F%20%2018.html')),
 P('Seat','77200-MY6-A20-ZA','*TYPE1* (black cover - colour not named in source)','2006',s06('F%20%2015.html')),
 P('Fuel tank (natural plastic with marks, "TANK SET (WL)")','17520-MY6-A60-ZA (2006), 17520-MY6-A90-ZB (2009 TYPE1)','not stated','2006/2009',s06('F%20%2014.html')),
]
decals=[
 {'name':'MARK, R. FUEL TANK','partNo':{'1993':'87123-MY6-670-ZA','1998':'87123-MY6-920-ZA (TYPE1)','2006':'87123-MY6-A60-ZA'},'location':'right shroud ("XR 650L" logo graphic; MARKS diagram refs 5-14 show the year variants)','colours':{'1998':'on Shasta White: position A Black, position B Atomic Red'},'diagram':'fiche/F_33_MARKS.gif','source':src('oem-manual',CM06+'F%20%2033.html','MARKS F33; colour chart fiche/cms98_F3305_mark-98-chart.gif')},
 {'name':'MARK, L. FUEL TANK','partNo':{'1993':'87124-MY6-670-ZA','1998':'87124-MY6-920-ZA (TYPE1)','2006':'87124-MY6-A60-ZA'},'location':'left shroud','colours':{'1998':'Black / Atomic Red on white'},'diagram':'fiche/F_33_MARKS.gif','source':src('oem-manual',CM06+'F%20%2033.html','')},
 {'name':'SHEET, FR. VISOR','partNo':{'2006':'87122-MY6-A20'},'location':'front number plate/visor, "HONDA" lettering (MARKS ref 1)','colours':None,'source':src('oem-manual',CM06+'F%20%2033.html','')},
 {'name':'MARKS ref 2/3 "HONDA 650L" shroud graphic (early style)','partNo':None,'location':'shrouds; early years per diagram','source':src('oem-manual',CM06+'F%20%2033.html','refs not listed for 2006')},
 {'name':'LABEL, AIR/C CASE','partNo':{'2006':'87507-MY6-670'},'location':'air-cleaner case/side (MARKS ref 4)','source':src('oem-manual',CM06+'F%20%2033.html','')},
 {'name':'MARK, WING (Honda wing emblem)','partNo':{'2006':'87122-KW3-770'},'location':'handlebar/top-bridge area (assembly F05)','source':src('oem-manual',CM06+'F%20%2005.html','')},
 {'name':'SET ILLUST side covers (side panel graphics included)','partNo':{'1998':'83520/83620-MY6-920-ZA','2006-2021':'83520/83620-MY6-920-ZB'},'location':'side covers under seat','source':src('oem-manual',CM06+'F%20%2016.html','')},
 {'name':'LABEL, COLOR','partNo':{'1993':'87565-MY6-670-ZA','2006':'87565-MY6-A60-ZA'},'location':'colour label (frame)','source':src('oem-manual',CM06+'F%20%2032.html','')},
 {'name':'Caution/info labels','partNo':{'2006':'38215-MY6-671 fuse, 87505-MY6-A40 tire, 87507-MY6-A40 drive chain, 87508-KCN-300 chain adj, 87512-MCR-A20 loading, 87515-MY6-770-ZA engine oil caution, 87560-MZ0-670 drive, 87579-MY6-670 brake cap'},'source':src('oem-manual',CM06+'F%20%2032.html','LABELS F32')},
]
unknown=[
 'Rim colour: not given in parts book (RIM,FRONT 44701-MY6-671 / RIM,REAR 42701-MY6-671 have no colour code) - commonly natural/silver aluminium, unverified',
 'Hub, engine cases, cylinder fin colours: not colour-coded in parts book',
 '2007 and 2022-2023 colours; 2024 white colour code (NH-xxx) not obtained',
 'Exact names for NH333, NH157R, NH106',
 'Tank (shroud) mark artwork/colours for years other than 1998; 2006+ stripe colours',
]
out={'bike':'Honda XR650L','colourCodes':codes,'byYear':years,'partColours':parts,'decalsAndEmblems':decals,
 'colourTables':{'1993':'parts.json assembly COLOR1-1993 (fiche/cms98_COLOR1_color-table-xr650l-93.gif)','1994-2000':'fiche/cms98_COLOR2..8_*.gif','2001-2006':'fiche/COLOR1..6_COLOR-TABLE-XR650L-0x.gif; 2006 transcribed in parts.json assembly COLOR6'},
 'gaps':unknown}
json.dump(out,open(R+'colours.json','w'),indent=1,ensure_ascii=False)
print('ok',len(parts),len(decals))
