import json, collections, sys
src = sys.argv[1]; out = sys.argv[2]
sources = [
 {"id":"SM88","title":"Honda Service Manual NX650 '88-'89 (US market, English)","edition":"Honda Motor Co. Service Publications Office, first issue ~Sept 1988 (covers 1988 J and 1989 K, US/California)","url":"https://en.enduro.team/images/8/81/Honda_NX650_1988-1989_Service_Manual.pdf","file":"raw/enduro-team-sm-1988/Honda_NX650_1988-1989_Service_Manual.pdf","pages":234,"nature":"oem-manual (scan hosted on enduro.team wiki)","notes":"Section 11 (Transmission), section 18 (Electric starter) and pages 17-5..17-7 are missing from this scan. PDF page = manual page mapping: 1-n = pdf n+2; 2-n = pdf n+21; 3-n = pdf n+35; 4-n = pdf n+51; 5-n = pdf n+72; 6-n = pdf n+78; 7-n = pdf n+99; 8-n = pdf n+106; 9-n = pdf n+117; 10-n = pdf n+127; 12-n = pdf n+140; 13-n = pdf n+162; 14-n = pdf n+185; 15-n = pdf n+196; 16-n = pdf n+204; 17-n = pdf n+212; 19-n = pdf n+216; 20-1/20-2 = pdf 226/227"},
 {"id":"SM91","title":"Honda Service Manual NX650 (same Honda shop manual, per-section PDFs, labelled '1991' by uploader)","edition":"identical layout to SM88; section 11 Transmission used here","url":"https://web.archive.org/web/2004/http://www.eikholt.net/hpalt/download/ (original host eikholt.net/hpalt/dommi/manual.htm, offline)","file":"raw/wayback-eikholt-sm-1991/","pages":"per section","nature":"oem-manual (fan-site upload preserved on archive.org Wayback Machine)"},
 {"id":"OM","title":"Honda NX500/NX650 Owner's Manual (English; Europe/Australia/Brazil codes IG, IIG, E, F, BR, SW, AR, ND, SP, U, ED)","edition":"approx. early 1990s (includes NX500 'AR' and Brazil); 46 PDF pages of 2-page spreads, manual pages 1-85","url":"https://en.enduro.team/images/9/9f/Honda_NX500-650_Owners_Manual.pdf","file":"raw/enduro-team-owners-manual/Honda_NX500-650_Owners_Manual.pdf","pages":46,"nature":"oem-manual (owner's manual scan on enduro.team)"},
 {"id":"PC88E","title":"Honda parts catalogue NX650 Dominator 1988 (J) England/MKH (via CMSNL fiche)","edition":"1988 J, catalogue figures MN93-xxxx","url":"https://www.cmsnl.com/honda-nx650-dominator-1988-j-england-mkh_model3867/partslist/","file":"parts-catalogue_1988J_england.json / .md, fiche/nx650-1988-j-england/","pages":"50 assemblies","nature":"dealer fiche site reproducing OEM parts catalogue"},
 {"id":"PC89US","title":"Honda parts catalogue NX650 1989 (K) USA (via CMSNL fiche)","edition":"1989 K USA incl. colour tables 88/89","url":"https://www.cmsnl.com/honda-nx650-dominator-1989-k-usa_model7485/partslist/","file":"parts-catalogue_1989K_usa.json / .md, fiche/nx650-1989-k-usa/","pages":"49 assemblies + front matter","nature":"dealer fiche site reproducing OEM parts catalogue"},
 {"id":"HDE","title":"Honda Deutschland 'Unterschiedliche Motorleistungen' power-version sheets NX650 RD02 '88/'89, '90, '91, '92/'93, '94 and RD08","edition":"Honda Deutschland GmbH / TUeH, 2 pages each","url":"https://www.honda.de/content/dam/local/germany/motorcycles/pdf/service/leistungsumruestung/NX650_RD02_88_89.pdf (and _90, _91, _92_93, _94, NX650_RD08.pdf)","file":"raw/honda-de-leistungsumruestung/","pages":12,"nature":"oem official (Honda Germany)"}
]
sec = collections.OrderedDict()
for line in open(src, encoding='utf-8'):
    line=line.rstrip('\n')
    if not line or line.startswith('#'): continue
    f = line.split('|')
    while len(f) < 9: f.append('')
    s,item,val,unit,std,lim,doc,page,note = f[:9]
    kind = {"SM88":"oem-manual","SM91":"oem-manual","OM":"oem-manual","PC88E":"oem-parts-catalogue (via fiche site)","PC89US":"oem-parts-catalogue (via fiche site)","HDE":"oem-official"}.get(doc,"oem-manual")
    e = {"item":item,"value":val or None,"unit":unit or None,"standard":std or None,"service_limit":lim or None,"source":{"doc":doc,"page":page,"kind":kind}}
    if note: e["note"]=note
    sec.setdefault(s,[]).append(e)
# Honda DE power-version data
hde = [
 ("NX650 RD02 '88/'89 version A 33 kW (VIN RD02-5000001-) intake joint / main jet","16211-MN9-000 (no marking) / 99101-393-1550 (#155)","HDE","NX650_RD02_88_89.pdf p1"),
 ("NX650 RD02 '88/'89 version B 20 kW (VIN RD02-6000001-) intake joint / main jet","16211-MN9-910 (marked HM20KW) / 99101-393-1620 (#162)","HDE","NX650_RD02_88_89.pdf p1"),
 ("NX650 RD02 '88/'89 33 kW: Vmax / power","160 km/h / 33 kW at 6000 rpm","HDE","NX650_RD02_88_89.pdf p2"),
 ("NX650 RD02 '88/'89 20 kW: Vmax / power","135 km/h / 20 kW at 5500 rpm","HDE","NX650_RD02_88_89.pdf p2"),
 ("NX650 RD02 '90 33 kW (RD02-5200001-) / 20 kW (RD02-6200001-)","intake 16211-MN9-000 vs 16211-MN9-910; main jet #155 (99101-393-1550) vs #162 (99101-MN9-1620)","HDE","NX650_RD02_90.pdf p1"),
 ("NX650 RD02 '91 32 kW (RD02-5300001-/5400001-) / 20 kW (RD02-6400001-)","intake 16211-MN9-000 vs 16211-MW2-941 (HM20KW); main jet #148 (99101-393-1480) vs #150 (99101-393-1500)","HDE","NX650_RD02_91.pdf p1"),
 ("NX650 RD02 '92/'93 32 kW (RD02-5500001-) / 20 kW (RD02-3500001-) / 25 kW","main jet #148/#150/#150; intake 16211-MN9-000 / -MW2-941 / -MY2-961; rear sprocket 41200-MY2-700 47T (32/20 kW) or 41200-MY2-960 50T (25 kW); chain 110 / 112 links","HDE","NX650_RD02_92_93.pdf p1"),
 ("NX650 RD02 '94 32 kW (RD02-5700001-) / 20 kW (RD02-3600001-) / 25 kW (RD02-7000001-)","as '92/'93","HDE","NX650_RD02_94.pdf p1"),
 ("NX650 RD08 32 kW (ZDCRD0870SF000001-) / 25 kW (ZDCRD0871SF000001-)","intake 16211-MAN-620 vs 16211-MAN-770; rear sprocket 41200-MAN-620 46T vs 41200-MAN-770 48T (Italian-built RD08)","HDE","NX650_RD08.pdf p1"),
]
sec["power_versions_germany"] = [{"item":i,"value":v,"unit":None,"standard":None,"service_limit":None,"source":{"doc":d,"page":p,"kind":"oem-official"}} for i,v,d,p in hde]
data = {"bike":"Honda NX650 Dominator (RD02, 1988-; primary reference 1988-89 'J/K')","generated":"2026-12-16","notes":["Primary numeric source is the US-market 1988-89 Honda service manual (SM88). US model has a rear DRUM brake (130 mm); European models (incl. early white/blue) have a 220 mm rear DISC with single-piston caliper - see parts catalogue PC88E F__1200/F__1300.","European gearing differs: 5th 0.800 and final 3.133 (47/15) per OM; US 5th 0.840, final 3.000 (45/15).","Where SM pages disagree (e.g. head bolt 30 vs 36 N.m, disc bolt 15 vs 38 N.m, handlebar holder 24 vs 26 N.m) both are recorded with notes.","No OCR text layer exists in the scanned PDFs; all values were transcribed visually from page images and should be spot-checked against pages/."],"sources":sources,"sections":sec}
json.dump(data, open(out,'w'), indent=1, ensure_ascii=False)
print(sum(len(v) for v in sec.values()), 'entries in', len(sec), 'sections')
