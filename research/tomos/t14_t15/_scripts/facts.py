# Sourced facts for the t14_t15 family. Each F(...) = one value read by this task in the cited document (page image or OCR text).
DOCS = {
 'TMS': dict(type='secondary', title='Brovinsky, Motorcycles from Koper (TMS 2015), Appendix Table 3 "Tomos mopeds and light motorcycles of the so-called new generation"', url='https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S', file='../raw/dlib/brovinsky-2015-motorcycles-from-koper.pdf', note='museum book, cites factory brochures; PDF pp.72-73 read as page images'),
 'OM14VN': dict(type='oem-manual', title='Navodila za uporabo in vzdrževanje motornega kolesa Colibri 14 VN (covers 14 VN, Colibri A-ON, Colibri 15 Touring)', url='https://dvotaktol.com/navodila-za-uporabo-in-vzdrzevanje-tomos-colibri-14-vn', file='raw/dvotaktol/navodila-za-uporabo-in-vzdrzevanje-tomos-colibri-14-vn/NNN.jpg'),
 'OM14TLS': dict(type='oem-manual', title='Navodila za uporabo in vzdrževanje motornega kolesa Tomos 14 TLS, 14 TLC, APN 4, APN 4 H', url='https://dvotaktol.com/navodila-za-uporabo-in-vzdrzevanje-14tls-14tlc-apn4-apn4H', file='raw/dvotaktol/navodila-za-uporabo-in-vzdrzevanje-14tls-14tlc-apn4-apn4H/NNN.jpg'),
 'OMC15': dict(type='oem-manual', title='Navodila za uporabo in vzdrževanje motornega kolesa Colibri 15', url='https://dvotaktol.com/navodila-za-uporabo-in-vzdrzevanje-motornega-kolesa-Colibri-15', file='raw/dvotaktol/navodila-za-uporabo-in-vzdrzevanje-motornega-kolesa-Colibri-15/NNN.jpg'),
 'OM15SL': dict(type='oem-manual', title='Navodila za uporabo in vzdrževanje motornega kolesa Colibri 15 SL (same Colibri 15 text + "Dodatek: Motorno kolo TOMOS 15 SLC" supplement)', url='https://dvotaktol.com/navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-colibri-15-sl', file='raw/dvotaktol/navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-colibri-15-sl/NNN.jpg'),
 'OMSPRINT': dict(type='oem-manual', title='Navodilo za uporabo in vzdrževanje motornega kolesa Tomos Sprint (typewritten)', url='https://dvotaktol.com/navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-sprint', file='raw/dvotaktol/navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-sprint/NNN.jpg'),
 'TN14M': dict(type='oem-manual', title='Tomos 14 M / 15 SLC tehnično navodilo (owner/technical manual, sl/sr/en/de)', url='https://dvotaktol.com/tehnicno-navodilo-tomos-14-m-15-slc', file='raw/dvotaktol/tehnicno-navodilo-tomos-14-m-15-slc/NNN.jpg'),
 'BR1976': dict(type='oem-brochure', title='Tomos range brochure, POT 5/1976 (sr-hr)', url='https://www.dlib.si/details/URN:NBN:SI:IMG-0MZHJFCF', file='../raw/dlib/items/IMG-0MZHJFCF.txt + raw/dvotaktol/brosura-tomos-1976/'),
 'LF14TL80': dict(type='oem-brochure', title='Tomos 14 TL leaflet, Pot 8/1980 (sl/sr-hr)', url='https://www.dlib.si/details/URN:NBN:SI:IMG-VCL7IJQH', file='../raw/dlib/items/IMG-VCL7IJQH.txt (OCR)'),
 'LFPTT77': dict(type='oem-brochure', title='Motorno kolo Tomos PTT \'77 leaflet (sl/sr-hr)', url='https://www.dlib.si/details/URN:NBN:SI:IMG-X3F9TXED', file='../_hub/raw/dlib_txt/IMG-X3F9TXED.txt (OCR)'),
 'LF15SL73': dict(type='oem-brochure', title='Colibri 15 SL leaflet, POT 3/73', url='https://dvotaktol.com/letak-colibri-15-sl', file='raw/dvotaktol/letak-colibri-15-sl/'),
 'LFC15T': dict(type='oem-brochure', title='Colibri 15 / Colibri 14 Touring leaflet (sl + sr-hr, c.1971-72)', url='https://dvotaktol.com/letak-colibri-15-14-touring', file='references/leaflet_c15_14touring_00N.jpg (= raw/dvotaktol/letak-colibri-15-14-touring/)'),
 'LFC15S': dict(type='oem-brochure', title='Colibri 15 Sport leaflet (sl + sr-hr, 1971)', url='https://dvotaktol.com/colibri-15-sport', file='references/leaflet_c15sport_00N.jpg (= raw/dvotaktol/colibri-15-sport/)'),
 'LFMET73': dict(type='oem-brochure', title='Metalia Commerce / Tomos 1973 range leaflet', url='https://dvotaktol.com/letak-metalia-commerce-tomos-1973', file='raw/dvotaktol/letak-metalia-commerce-tomos-1973/'),
 'WIKI4L': dict(type='community', title='tomosforum wiki "4L Exploded View en technische gegevens" (typed from factory/importer documents)', url='https://wiki.tomosforum.nl/index.php?title=4L_Exploded_View_en_technische_gegevens', file='raw/tomosforum/4L_exploded_technische_gegevens.wikitext'),
 'PC14TL80': dict(type='oem-manual', title='Tomos 14 TL parts catalogue 1980 (obnovi.si)', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%2014TL%20.pdf', file='raw/obnovi/tomos_14TL.pdf'),
 'PC15SLC80': dict(type='oem-manual', title='Tomos 15 SLC parts catalogue 1980', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%2015%20SLC.pdf', file='raw/obnovi/tomos_15_SLC.pdf'),
 'PCE90': dict(type='oem-manual', title='Tomos 90 electronic parts catalogue, 1st ed.', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%2090%20Electronic.pdf', file='raw/obnovi/tomos_90_Electronic.pdf'),
 'PCC15': dict(type='oem-manual', title='Moped Colibri 15 parts catalogue, 6th ed. 1970', url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Colibri%2015.pdf', file='raw/obnovi/tomos_Colibri_15.pdf'),
 'DERIVED': dict(type='derived', title='calculated by this task (formula in note)'),
 'EST': dict(type='estimated', title='read off a factory line drawing with a pixel grid (raw/render/g_*.jpg); tol given'),
}
FACTS = []
def F(key, models, value, unit, doc, loc, quote, verified=True, conf='high', note=None, kind=None, tol=None, variant=None):
    FACTS.append(dict(key=key, models=models if isinstance(models, list) else [models], value=value, unit=unit,
                      source=dict(doc=doc, type=DOCS[doc]['type'], loc=loc, quote=quote), verified=verified, confidence=conf,
                      note=note, tol=tol, kind=kind, variant=variant))
ALL15 = ['colibri_15_touring_sport', 'colibri_15tl', 'colibri_15sl', 'colibri_15slh']
# ---------------- engine core (shared) ----------------
for m in ['colibri_14v','colibri_14vn_14','colibri_14tl','colibri_14tls','tomos_14tlc','tomos_14tl_1980','colibri_15_touring_sport','colibri_15tl','colibri_15sl','colibri_15slh','tomos_15_sprint','tomos_15slc','tomos_ptt_77']:
    pass
F('engine.bore', ['colibri_14v','colibri_14vn_14','colibri_14tl','colibri_14tls','tomos_14tlc','tomos_14tl_1980']+ALL15+['tomos_15_sprint','tomos_15slc','tomos_ptt_77'], 38, 'mm', 'TMS', 'Table 3 (PDF p.72-73)', 'Bore and stroke (mm) 38 x 43')
F('engine.stroke', ['colibri_14v','colibri_14vn_14','colibri_14tl','colibri_14tls','tomos_14tlc','tomos_14tl_1980']+ALL15+['tomos_15_sprint','tomos_15slc','tomos_ptt_77'], 43, 'mm', 'TMS', 'Table 3', 'Bore and stroke (mm) 38 x 43')
F('engine.bore', 'colibri_14vn_14', 38, 'mm', 'OM14VN', 'p.4 (file 004)', 'Premer valja 38 mm')
F('engine.stroke', 'colibri_14vn_14', 43, 'mm', 'OM14VN', 'p.4', 'Hod bata 43 mm')
F('engine.bore', 'nl_4l', 38, 'mm', 'WIKI4L', 'Technische gegevens', 'Boring: 38 mm', verified=False, conf='medium')
F('engine.stroke', 'nl_4l', 43, 'mm', 'WIKI4L', 'Technische gegevens', 'Slag: 43 mm', verified=False, conf='medium')
F('engine.bore', 'tomos_90_electronic', 48, 'mm', 'BR1976', 'p.4 90 Electronic', 'Prečnik cilindra 48 mm, hod klipa 48 mm, radna zapremina 90 ccm')
F('engine.stroke', 'tomos_90_electronic', 48, 'mm', 'BR1976', 'p.4', 'hod klipa 48 mm')
F('engine.displacement', 'tomos_90_electronic', 90, 'cm3', 'BR1976', 'p.4', 'radna zapremina 90 ccm', note='48x48 geometric = 86.9 cm3; factory rounds to 90')
F('engine.displacement', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport','tomos_15_sprint','tomos_15slc','tomos_14tl_1980'], 49, 'cm3', 'OM14TLS', 'p.8', 'Delovna prostornina 49 cm3')
# compression
F('engine.compression_ratio', 'colibri_14vn_14', '9:1', None, 'OM14VN', 'p.4', 'Kompresijsko razmerje 9 : 1')
F('engine.compression_ratio', 'colibri_14tls', '9:1', None, 'OM14TLS', 'p.8', 'Kompresijsko razmerje 9 : 1 (14 TLS)')
F('engine.compression_ratio', 'tomos_14tlc', '10:1', None, 'BR1976', 'p.3 14 TLC', 'stepen kompresiiije 10 : 1')
F('engine.compression_ratio', 'tomos_14tl_1980', '9:1', None, 'LF14TL80', 'text', 'Kompresijsko razmerje 9:1')
F('engine.compression_ratio', ['colibri_15_touring_sport'], '11:1', None, 'OMC15', 'p.4', 'Kompresijsko razmerje 11 : 1', note='section titled "Motorno kolo COLIBRI 15" (5.3 KM = 15 Sport rating)')
F('engine.compression_ratio', 'colibri_15sl', '11:1', None, 'LF15SL73', 'p.4', 'stepen kompresije 11 : 1')
F('engine.compression_ratio', 'tomos_15_sprint', '11:1', None, 'OMSPRINT', 'p.3', 'kompresijsko razmerje 11 : 1')
F('engine.compression_ratio', 'tomos_15slc', '11:1', None, 'TN14M', 'p.4', 'Kompresijsko razmerje 11 : 1 (15 SLC)')
F('engine.compression_ratio', 'tomos_ptt_77', '9:1', None, 'LFPTT77', 'Tehnični podatki', 'Kompresijsko razmerje 9:1')
F('engine.compression_ratio', 'tomos_90_electronic', '9.5:1', None, 'BR1976', 'p.4', 'stepen kompresije 9,5 : 1')
F('engine.compression_ratio', 'nl_4l', '7.0:1', None, 'WIKI4L', 'Technische gegevens', 'Compressieverhouding: 7,0 : 1', verified=False, conf='medium')
# power / torque
F('engine.power', 'colibri_14v', '2 (2.7)', 'kW (KM)', 'TMS', 'Table 3', 'Colibri 14V ... 2 (2.7)')
F('engine.power', 'colibri_14vn_14', 3.5, 'KM @ 6500 rpm', 'OM14VN', 'p.4', 'Ne = 3,5 KM pri 6500 vrt/min')
F('engine.torque', 'colibri_14vn_14', 41, 'kpcm @ 6000 rpm', 'OM14VN', 'p.4', 'Mt = 41 kpcm pri 6000 vrt/min')
F('engine.power', 'colibri_14tls', 4.2, 'KM @ 6500 rpm', 'OM14TLS', 'p.8', '4,2 KM pri 6500 vrt/min')
F('engine.torque', 'colibri_14tls', 50, 'kpcm @ 6000 rpm', 'OM14TLS', 'p.8', '50 kpcm pri 6000 vrt/min')
F('engine.power', 'tomos_14tl_1980', 3.1, 'kW @ 6500 rpm', 'LF14TL80', 'text', 'moč motorja pa 3,1 kW pri 6500 min-1')
F('engine.power', 'tomos_14tl_1980', 3.1, 'kW @ 6500 rpm', 'TN14M', 'p.4', '3,1 KW pri 6500 min-1 (14 M)', note='14 M column; 14 M and 1980 14 TL share the tech manual')
F('engine.torque', 'tomos_14tl_1980', 4.9, 'J(Nm) @ 6000 rpm', 'TN14M', 'p.4', 'Navor 4,9 J pri 6000 min-1 (14 M)')
F('engine.power', 'colibri_15_touring_sport', 5.3, 'KM @ 7300 rpm', 'OMC15', 'p.4', 'Ne = 5,3 KM 7300 vrt/min')
F('engine.torque', 'colibri_15_touring_sport', 53, 'kpcm @ 7000 rpm', 'OMC15', 'p.4', 'Mt = 53 kpcm 7000 vrt/min')
F('engine.power', 'colibri_15sl', 6, 'KM @ 8200 rpm', 'LF15SL73', 'p.4', 'največja moč 6 KM pri 8200 vrt./min')
F('engine.power', 'tomos_15_sprint', 6, 'KM @ 8200 rpm', 'OMSPRINT', 'p.4', 'Max. moč motorja 6 KM pri 8200 vrt./min.')
F('engine.power', 'tomos_15slc', 4.4, 'kW @ 8200 rpm', 'TN14M', 'p.4', '4,4 KW pri 8200 min-1')
F('engine.torque', 'tomos_15slc', 5.3, 'J(Nm) @ 8000 rpm', 'TN14M', 'p.4', '5,3 J pri 8000 min-1')
F('engine.power', 'tomos_ptt_77', 4.2, 'KM @ 6500 rpm', 'LFPTT77', 'text', 'največja moč motorja 4,2 KM pri 6500 vrt./min')
F('engine.power', 'tomos_90_electronic', 9, 'KS @ 7500 rpm', 'BR1976', 'p.4', 'maksimalna snaga motora 9 KS kot 7500 obrt./min')
F('engine.torque', 'nl_4l', 29.3, 'kgcm @ 3500 rpm', 'WIKI4L', 'Technische gegevens', 'Max. koppel: 29,3 kgcm bij 3500 omw./min.', verified=False, conf='medium')
F('engine.max_rpm', 'nl_4l', 6500, 'rpm', 'WIKI4L', 'Technische gegevens', 'Max. toerental: 6500 omw./min.', verified=False, conf='medium')
# cooling / materials
F('engine.cooling', ['colibri_14vn_14','colibri_14tls'], 'forced air (fan "puhalo" on flywheel)', None, 'OM14TLS', 'p.8', 'opremljen s puhalom za hlajenje')
F('engine.cooling', ['colibri_15_touring_sport','colibri_15sl','tomos_15_sprint','tomos_90_electronic'], 'ram air (direct airflow)', None, 'OMSPRINT', 'p.3', 'hlajen v neposrednem zračnem toku')
F('engine.cylinder_material', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport'], 'SL alloy (grey cast iron "SL zlitina")', None, 'OM14TLS', 'p.8', 'Valj ... SL zlitina; Glava motorja ... AL zlitina', note='SL = sivi lit (grey cast iron)')
F('engine.cylinder_material', 'nl_4l', 'cast iron, aluminium head', None, 'WIKI4L', 'Technische gegevens', 'Cylinder: gietijzer / Cylinderkop: aluminium', verified=False, conf='medium')
F('engine.scavenging', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport'], 'loop (reverse) scavenged piston-port 2-stroke', None, 'OM14TLS', 'p.8', 'Motor enovaljni, dvotaktni z vzratnim tokom izplakovanja')
F('engine.crank_bearings', 'nl_4l', 'Steyr / NSK / SKF type L17', None, 'WIKI4L', 'Technische gegevens', 'Krukaslagers: Steyer / NSK / SKF type L17', verified=False, conf='medium')
# carburettor
F('carb.model', ['colibri_14vn_14','colibri_14tls','tomos_ptt_77'], 'Bing 1/13/11', None, 'OM14TLS', 'p.9', 'Znamke Bing 1/13/11')
F('carb.venturi', ['colibri_14vn_14','colibri_14tls','tomos_ptt_77'], 13, 'mm', 'OM14TLS', 'p.9', 'Premer sesalnega grla Ø 13 mm')
F('carb.main_jet', ['colibri_14vn_14','colibri_14tls'], 70, None, 'OM14TLS', 'p.9', 'Glavna šoba 70')
F('carb.main_jet', 'tomos_ptt_77', 70, None, 'LFPTT77', 'text', 'tip 1/13/11, premer difuzorja 13 mm, glavna šoba 70')
F('carb.main_jet', 'tomos_14tl_1980', 70, None, 'PC14TL80', 'p.24 group 7 ref 24 (208.077)', 'Glavna šoba št. 70 / Main jet No 70', verified=True, conf='high', note='verify-t14_t15: page image read; ref was given as 15 (shifted by the old parser)')
F('carb.needle_jet', 'tomos_14tl_1980', '2.17', None, 'PC14TL80', 'p.24 group 7 ref 21 (208.076)', 'Šoba za iglo 2,17 / Needle jet', verified=True, conf='high', note='verify-t14_t15: page image read; ref was given as 12')
F('carb.needle_clip', ['colibri_14vn_14','colibri_14tls'], '2nd groove from top', None, 'OM14TLS', 'p.9', 'Iglo šobe vodi vzmetna podloška v drugem žlebu od zgoraj')
F('carb.model', ['colibri_15_touring_sport','colibri_15sl','tomos_15_sprint'], 'Bing 1/18/23', None, 'OMC15', 'p.4', 'Znamke BING 1/18/23')
F('carb.venturi', ['colibri_15_touring_sport','colibri_15sl','tomos_15_sprint'], 18, 'mm', 'OMC15', 'p.4', 'Premer sesalnega grla (difuzorja) 18 mm')
F('carb.main_jet', 'colibri_15_touring_sport', 85, None, 'OMC15', 'p.4', 'Velikost glavne šobe 85 mm [sic]. Šoba za prosti tek 40 mm')
F('carb.idle_jet', 'colibri_15_touring_sport', 40, None, 'OMC15', 'p.4', 'Šoba za prosti tek 40')
F('carb.needle_clip', 'colibri_15_touring_sport', '3rd groove from top', None, 'OMC15', 'p.4', 'Iglo šobe vodi vzmetna podložka v 3. žlebu od zgoraj')
F('carb.float_mass', 'colibri_15_touring_sport', 6.2, 'g', 'OMC15', 'p.4', 'Teža plavača 6,2 g')
F('carb.main_jet', 'tomos_15_sprint', 75, None, 'OMSPRINT', 'p.3', 'Glavna šoba 75; Šoba prostega teka 40')
F('carb.idle_jet', 'tomos_15_sprint', 40, None, 'OMSPRINT', 'p.3', 'Šoba prostega teka 40')
F('carb.model', 'colibri_14vn_14', 'Bing 1/13/11, venturi 13 mm, main jet 70, needle clip 2nd groove', None, 'OM14VN', 'p.5 (file 005)', 'Znamke Bing 1/13/11 ... Premer sesalnega grla (difuzor) 13 mm ... v drugem žlebu od zgoraj. Velikost glavne šobe 70 mm', note='verify-t14_t15: replaces a row that gave 14 VN the Bing 1/12/226 / main jet 54 carburettor: on OM14VN p.4 that line belongs to the Colibri A-ON paragraph (APN family, 52 kg, 46 km/h), not to the 14 VN')
F('drive.sprocket.front.teeth', 'colibri_15_touring_sport', 14, None, 'OM14VN', 'p.6 (file 006)', 'Verižno kolo pri 14 VN in 15 Touring na zadnjem kolesu ima 32, na motorju pa 14 zob', note='verify-t14_t15: added; Colibri 15 Touring variant only (the Sport/OMC15 has 13/32)')
F('electrical.headlamp_dia', 'colibri_15_touring_sport', 105, 'mm', 'OM14VN', 'p.4 (file 004)', 'Motorno kolo COLIBRI 15 Touring; sedež za dve osebi, rezervoar 11 l, cevno krmilo, žaromet Ø 105 mm, štiri prestave', note='verify-t14_t15: added; Colibri 15 Touring variant only (Sport: Ø 130)')
F('ignition.spark_plug', 'colibri_15_touring_sport', 'Bosch 225 T-1 / Bosna F 75', None, 'OM14VN', 'p.6 (file 006)', 'Svečica BOSCH 225 T-1, BOSNA F 75 ... za 14 VN in 15 Touring', note='verify-t14_t15: added; Colibri 15 Touring variant only (Sport: Bosch W 260 T1)')
F('suspension.front.oil', 'colibri_15_touring_sport', '80 cm3 SAE 30 per leg', None, 'OM14VN', 'p.7 (file 007)', 'Prednje vilice polniti z motornim oljem SAE 30, in sicer vsak krak z 80 cm3 pri 14 VN in Touring', note='verify-t14_t15: added; Colibri 15 Touring variant only (Sport: 110 cm3 SAE 20)')
F('electrical.generator', 'tomos_15slc', 'Bosch flywheel generator 6 V 19 W / 5 W', None, 'OM15SL', 'file 003 "Dodatek: Motorno kolo TOMOS 15 SLC"', 'dinamo BOSCH 6V 19/5W; žaromet Ø 130 mm; prednje kolo 2,5" x 17"; zadnje kolo 2,75" x 17"; cevni okvir', note='verify-t14_t15: added; TN14M p.4 gives "magnetni vžigalnik 6 V 17 W/5 W" for 15 SLC and TMS 12V/50W - three different figures')
F('engine.compression_ratio', 'colibri_15_touring_sport', '10:1', None, 'LFC15T', 'leaflet_c15_14touring_004.jpg', 'KOMPRESIJSKO RAZMERJE 10 : 1', variant='Colibri 15 Touring', note='verify-t14_t15: added (Sport: 11:1)')
F('engine.power', 'colibri_15_touring_sport', 4.2, 'KM @ 6500 rpm', 'LFC15T', 'leaflet_c15_14touring_004.jpg', 'NAJVEČJA MOČ 4,2 KM PRI 6500 VRT/MIN', variant='Colibri 15 Touring', note='verify-t14_t15: added; TMS 3 kW (4.2 KM)')
F('vehicle.vmax', 'colibri_15_touring_sport', 76, 'km/h', 'LFC15T', 'leaflet_c15_14touring_004.jpg', 'NAJVEČJA HITROST 76 KM/H', variant='Colibri 15 Touring', note='verify-t14_t15: added; TMS 76')
F('fuel.consumption', 'colibri_15_touring_sport', 2.5, 'l/100 km', 'LFC15T', 'leaflet_c15_14touring_004.jpg', 'NORMALNA PORABA GORIVA 2,5 L NA 100 KM', variant='Colibri 15 Touring', note='verify-t14_t15: added')
F('ignition.spark_plug', 'colibri_15_touring_sport', 'Bosna F 80', None, 'LFC15T', 'leaflet_c15_14touring_004.jpg', 'DINAMO Z MAGNETNIM VZTRAJNIKOM 6 V, 17 W, ŽAROMET Ø 105 MM ... SVEČKA BOSNA F 80', variant='Colibri 15 Touring', note='verify-t14_t15: added; OM14VN p.6 gives Bosch 225 T-1 / Bosna F 75 for 14 VN and 15 Touring')
F('suspension.front.travel', 'colibri_15_touring_sport', 65, 'mm', 'LFC15T', 'leaflet_c15_14touring_005.jpg', 'NAPRED 65 MM, POZADI 60 MM', variant='Colibri 15 Touring', note='verify-t14_t15: added (Sport: 90 mm)')
F('brake.front.drum_dia', 'colibri_15_touring_sport', 105, 'mm', 'LFC15T', 'leaflet_c15_14touring_005.jpg', 'KOČNICE: Ø 105 MM NAPRED', variant='Colibri 15 Touring', note='verify-t14_t15: added; TMS 105 (Sport 140/125)')
F('wheel.tyre', 'colibri_15_touring_sport', '2.50-18 (front and rear)', None, 'LFC15T', 'leaflet_c15_14touring_005.jpg', 'PROFILIRANE GUME, 2,5" x 18"', variant='Colibri 15 Touring', note='verify-t14_t15: added')
F('vehicle.dims_lwh', 'colibri_15_touring_sport', '1850 x 650 x 1020', 'mm', 'LFC15T', 'leaflet_c15_14touring_005.jpg', 'DUŽINA 1850 MM, VISINA 1020 MM, ŠIRINA 650 MM', variant='Colibri 15 Touring', note='verify-t14_t15: added; TMS prints 1850 x 610 x 960 for 15 Touring (= Sport figures)')
F('vehicle.mass', 'colibri_14vn_14', 60, 'kg', 'LFC15T', 'leaflet_c15_14touring_005.jpg, "Colibri-14 Touring"', 'COLIBRI-14 TOURING MOTOR: ČETIRI BRZINE, MAKSIMALNA BRZINA 72 KM/H, NORMALNA POTROŠNJA GORIVA 2,4 L NA 100 KM. TEŽINA BEZ GORIVA 60 KG. SVI OSTALI TEHNIČKI PODACI SU JEDNAKI KAO KOD COLIBRI-15 TOURING', variant='Colibri 14 (Touring) - TMS "Colibri 14" row', note='verify-t14_t15: added; matches TMS Colibri 14 (60 dry, 4-speed, 68 (72) km/h)')
F('vehicle.vmax', 'colibri_14vn_14', 72, 'km/h', 'LFC15T', 'leaflet_c15_14touring_005.jpg, "Colibri-14 Touring"', 'MAKSIMALNA BRZINA 72 KM/H', variant='Colibri 14 (Touring)', note='verify-t14_t15: added; TMS Colibri 14: 68 (72)')
F('carb.main_jet', 'tomos_90_electronic', 90, None, 'PCE90', 'p.26 group 6 ref 19 (213.548)', 'Glavna šoba 90 / Glavni sisak 90', verified=True, conf='high', note='verify-t14_t15: page image read; the part number is 213.548 (OCR gave 213.118)')
F('carb.main_jet', 'nl_4l', 66, None, 'WIKI4L', 'Technische gegevens', 'Sproeiermaat: 66', verified=False, conf='medium')
F('carb.intake_silencer', ['colibri_15_touring_sport','tomos_15_sprint'], 'intake noise silencer with air filter (dušilec sesalnih šumov)', None, 'OMSPRINT', 'p.3', 'ima prigrajen dušilec sesalnih šumov s čistilcem zraka')
# ignition
F('ignition.type', ['colibri_14vn_14','colibri_14tls'], 'Iskra flywheel magneto, contact breaker, 6 V 17 W', None, 'OM14TLS', 'p.10', 'Dinama ISKRA, izmenični tok, magnetni vztrajnik ... 17 W ... 6 V')
F('ignition.type', 'colibri_15_touring_sport', 'Bosch flywheel magneto, contact breaker, 6 V 17 W', None, 'OMC15', 'p.6 (OM15SL file 007)', 'Dinamo BOSCH, izmenični tok, magnetni vztrajnik ... 17 W, 6 V')
F('ignition.type', 'tomos_15_sprint', 'Ducati breakerless high-voltage capacitor (CDI/thyristor) magneto', None, 'OMSPRINT', 'p.3', 'Magnetna visokonapetostna kondenzatorska naprava "DUCATI" brez prekinjevalca')
F('ignition.type', 'tomos_90_electronic', 'Ducati breakerless electronic ignition 6 V 25 W; battery 6 V 4.5 Ah', None, 'BR1976', 'p.4', 'elektronsko paljenje pomoću magnetske visokonaponske kondenzatorske sprave Ducati bez prekidača ... akumulator 6 V/4,5 Ah')
F('ignition.type', ['tomos_14tl_1980','tomos_15slc'], 'flywheel magneto with contact breaker 6 V 17 W/5 W', None, 'TN14M', 'p.4', 'Vžig - magnetni vžigalnik 6 V 17 W/5 W; Razdalja med kontaktoma prekinjevalnika 0,35-0,45 mm', note='TMS Table 3 says 12V/50W for 14 TL 1980 and 15 SLC 1981; PC14TL80 lists ISKRA-BOSCH 6 V 20 W/15 W - conflict')
F('ignition.timing_btdc', ['colibri_14vn_14','colibri_14tls','tomos_14tl_1980'], 1.5, 'mm', 'OM14TLS', 'p.8', 'Predvžig 1,5 mm pred GMT')
F('ignition.timing_btdc', ['colibri_15_touring_sport','tomos_15_sprint','tomos_15slc'], 1.3, 'mm', 'OMSPRINT', 'p.3', 'Predvžig 1,3 mm pred Z.M.T.')
F('ignition.timing_btdc', 'nl_4l', '1.8-2.0', 'mm', 'WIKI4L', 'Technische gegevens', 'Voorontsteking: 1,8: 2,0 mm voor B.D.P.', verified=False, conf='medium')
F('ignition.points_gap', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport','tomos_14tl_1980','tomos_15slc'], '0.35-0.45', 'mm', 'OM14TLS', 'p.10', 'Razdalja med platinskima kontaktoma prekinjevalnika 0,35 do 0,45 mm')
F('ignition.spark_plug', ['colibri_14vn_14','colibri_14tls'], 'Bosch 225 T-1 / Bosna F 75', None, 'OM14TLS', 'p.10', 'Svečica BOSCH 225 T-1, BOSNA F-75 ... za 14 TLS')
F('ignition.spark_plug', ['colibri_15_touring_sport','tomos_15_sprint','colibri_15sl'], 'Bosch W 260 T1', None, 'OMSPRINT', 'p.3', 'Svečica BOSCH W 260 Tl.')
F('ignition.spark_plug', 'tomos_14tl_1980', 'Bosna F 80', None, 'TN14M', 'p.4', 'Svečka BOSNA F80 (14 M)')
F('ignition.spark_plug', 'tomos_15slc', 'Bosna F 100', None, 'TN14M', 'p.4', 'BOSNA F100 (15 SLC)')
F('ignition.spark_plug_gap', ['colibri_14tls','tomos_15_sprint','tomos_14tl_1980','tomos_15slc'], 0.5, 'mm', 'TN14M', 'p.4', 'Razdalja med elektrodama svečke 0,5 mm')
F('ignition.spark_plug_gap', 'colibri_15_touring_sport', 0.6, 'mm', 'OMC15', 'p.6', 'Razdalja med elektrodama 0,6 mm', note='figure in same manual shows 0,5 mm')
# transmission
F('gearbox.speeds', ['colibri_14v','colibri_14vn_14','colibri_14tl','tomos_14tlc','tomos_14tl_1980','tomos_ptt_77'], 4, None, 'TMS', 'Table 3', '4-speed, foot-operated')
F('gearbox.speeds', 'nl_4l', 4, None, 'WIKI4L', 'Technische gegevens', 'Aantal versnellingen: 4', verified=False, conf='medium', note='verify-t14_t15: 4L is not in TMS Table 3; moved to its own community-sourced row')
F('gearbox.speeds', 'colibri_14tls', 4, None, 'OM14TLS', 'p.7-9', 'štiri prestave ... Štiri prestave', note='TMS Table 3 says 5-speed for 14 TLS; factory manual, 1973 Metalia leaflet ("Četiri nožna stepena prenosa") and 1976 brochure all say 4 - use 4')
F('gearbox.speeds', ['colibri_15_touring_sport','colibri_15tl','colibri_15sl','colibri_15slh','tomos_15_sprint','tomos_15slc','tomos_90_electronic'], 5, None, 'TMS', 'Table 3', '5-speed, foot-operated')
F('gearbox.speeds', 'colibri_15_touring_sport', 5, None, 'LFC15T', 'leaflet_c15_14touring_004.jpg, "Tehnični podatki Colibri-15 Touring"', 'KOMPRESIJSKO RAZMERJE 10 : 1, NAJVEČJA MOČ 4,2 KM PRI 6500 VRT/MIN, PET PRESTAV, NAJVEČJA HITROST 76 KM/H', variant='Colibri 15 Touring', note='verify-t14_t15: conflict resolved - factory Touring leaflet and TMS both give 5 speeds for 15 Touring (OMC15 "Pet brzin" for the Colibri 15/Sport). OM14VN p.4 "Colibri 15 Touring ... štiri prestave, 60 kg" matches the leaflet\'s Colibri-14 Touring (4 speeds, 60 kg) - probably that model or an early spec; kept below as OM14VN row')
F('gearbox.speeds', 'colibri_15_touring_sport', 4, None, 'OM14VN', 'p.4 (file 004)', 'Motorno kolo COLIBRI 15 Touring; ... štiri prestave', variant='Colibri 15 Touring (as printed in OM14VN; contradicted by LFC15T)', verified=True, conf='low', note='verify-t14_t15: split from the old combined row; kept as printed, see the LFC15T row')
F('gearbox.overall_ratios', 'colibri_14tls', [40, 21, 14.8, 11.5], ':1', 'OM14TLS', 'p.9', 'I i = 1:40 v=2,70; II 1:21 v=5,10; III 1:14,80 v=7,75; IV 1:11,50 v=9,35 km/h per 1000 rpm')
F('gearbox.speed_per_1000rpm', 'colibri_14tls', [2.70, 5.10, 7.75, 9.35], 'km/h', 'OM14TLS', 'p.9', 'v = 2,70 / 5,10 / 7,75 / 9,35 km/h')
F('gearbox.overall_ratios', 'colibri_14vn_14', [40, 21, None, 11.6], ':1', 'OM14VN', 'p.6 (file 006)', 'I. prestava i = 40 v = 2,70; II. i = 21 v = 5,10; III. i = 24,8 v = 2,75; IV. i = 11,6 v = 9,25 km/h', note='verify-t14_t15: 14 VN is NOT identical to 14 TLS: IV = 11,6 (14 TLS 11,50). III printed 24,8 / 2,75 km/h is a misprint (not monotonic); left null - 14 TLS value 14,80 is the likely intent but is not printed for 14 VN. Manual example: 6000 rpm x 9,25 = 55,5 km/h confirms IV.')
F('gearbox.speed_per_1000rpm', 'colibri_14vn_14', [2.70, 5.10, None, 9.25], 'km/h', 'OM14VN', 'p.6 (file 006)', 'v = 2,70 / 5,10 / 2,75 [sic] / 9,25 km/h; Primer: 6 x 9,25 = 55,5 km/h', note='verify-t14_t15: III misprinted, left null')
F('gearbox.overall_ratios', ['colibri_15_touring_sport','colibri_15sl'], [43.30, 22.65, 15.90, 12.40, 10.75], ':1', 'OMC15', 'p.5', 'I 1:43,30 v=2,45; II 1:22,65 4,68; III 1:15,90 6,67; IV 1:12,40 8,55; V 1:10,75 9,85 km/h')
F('gearbox.speed_per_1000rpm', ['colibri_15_touring_sport','colibri_15sl'], [2.45, 4.68, 6.67, 8.55, 9.85], 'km/h', 'OMC15', 'p.5', 'Hitrost motornega kolesa pri 1000 vrt/min')
F('gearbox.overall_ratios', 'nl_4l', [59.91, 31.34, 21.99, 17.14], ':1', 'WIKI4L', 'Technische gegevens', '1e 59,91 : 1 ... 4e 17,14 : 1', verified=False, conf='medium')
F('drive.sprocket.front.teeth', ['colibri_14vn_14','colibri_14tls'], 14, None, 'OM14TLS', 'p.10', 'Verižno kolo pri 14 TLS na zadnjem kolesu ima 32, na motorju pa 14 zob')
F('drive.sprocket.rear.teeth', ['colibri_14vn_14','colibri_14tls'], 32, None, 'OM14TLS', 'p.10', 'na zadnjem kolesu ima 32')
F('drive.sprocket.front.teeth', ['colibri_15_touring_sport','tomos_15slc'], 13, None, 'OMC15', 'p.5', 'na zadnjem kolesu ima 32, na motorju pa 13 zob; 15 SLC: motor ima verižnik s 13 zobmi', note='verify-t14_t15: 15 SLC: OM15SL file 003 "Dodatek" lists "motor ima verižnik s 13 zobmi" among parts CHANGED vs Colibri 15 / 15 SL, which suggests the 15 SL (not covered here) did not use 13T; colibri_15_touring_sport value applies to the Colibri 15 (Sport) of OMC15 only - OM14VN p.6 gives 14/32 for the 15 Touring')
F('drive.sprocket.rear.teeth', 'colibri_15_touring_sport', 32, None, 'OMC15', 'p.5', 'Verižno kolo na zadnjem kolesu ima 32')
F('drive.sprocket.rear.teeth', 'nl_4l', '34 / 32 / 30 (options)', None, 'WIKI4L', 'achterwiel ref 15', '205.759 Tandwiel 34 tands; 207.797 32 tands; 207.777 30 tands', verified=False, conf='medium')
F('drive.chain.pitch', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport','tomos_15_sprint'], '1/2" x 3/16" (12.7 x 4.76 mm)', None, 'OMSPRINT', 'p.4', 'z verigo 1/2" x 3/16"', note='verify-t14_t15: also printed in OM14VN p.6, OM14TLS p.10, OMC15 p.5')
F('drive.chain.pitch', 'nl_4l', '1/2" x 3/16" (12.7 x 4.76 mm)', None, 'WIKI4L', 'Technische gegevens', 'Ketting: 1/2 x 3/16 (inch)', verified=False, conf='medium')
F('drive.chain.links', ['tomos_14tl_1980'], 92, 'links', 'PC14TL80', 'p.48 group 16 ref 36 (201.832)', 'Veriga - 92 valjčkov / Chain (92 links)', verified=False, conf='high', note='verify-t14_t15: loc was "ref 14" (wrong); 201.832 "92 links" is also in PC15SLC80 p.48 ref 36 (page image read) and PCC15 p.68')
F('drive.chain.links', ['tomos_15slc'], 92, 'links', 'PC15SLC80', 'p.48 group 16 ref 36 (201.832)', 'Veriga - 92 valjčkov / Chain (92 links)', verified=True, conf='high', note='verify-t14_t15: page image read')
F('drive.chain.links', ['colibri_15_touring_sport'], 92, 'links', 'PCC15', 'group 18 ref 34', 'Veriga 92 valjčkov', verified=False, conf='medium')
F('drive.chain.links', ['tomos_90_electronic'], 89, 'links', 'PCE90', 'p.56 group 14 ref 34 (213.551)', 'Veriga 89 valjčkov / Lanac 89 valjčića', verified=True, conf='high', note='verify-t14_t15: page image read')
F('clutch.plates', ['colibri_14tls'], '3 outer + 5 inner', None, 'OM14TLS', 'p.10', 'tri zunanje in pet notranjih lamel')
F('clutch.plates', ['colibri_14vn_14','colibri_15_touring_sport'], '3 outer + 4 inner', None, 'OM14VN', 'p.6', 'tri zunanje in štiri notranje lamele')
F('gearbox.oil', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport','tomos_14tl_1980','tomos_ptt_77'], '400 cm3 SAE 30', None, 'OMC15', 'p.5', 'Količina olja v menjalniku — 400 cm3 (SAE — 30)', note='verify-t14_t15: 400 cm3 also in OM14VN p.5, OM14TLS p.9, LF14TL80, LFPTT77 ("400 ccm olja SAE 30"); SAE grade printed only in OMC15 and LFPTT77')
F('gearbox.oil', 'nl_4l', '400 cm3 SAE 30', None, 'WIKI4L', 'Technische gegevens', 'Inhoud versnellingsbak: 400 cc motorolie SAE 30', verified=False, conf='medium')
F('fuel.mix', ['colibri_14tls','tomos_15_sprint'], '1:25 (4 %) two-stroke oil (Dvotaktol) + 86 oct (14) / 98 oct (15, Sprint)', None, 'OMSPRINT', 'p.4', 'mešanica olja ... in 98 oktanskega bencina v razmerju 1 : 25 (4 %)')
F('fuel.consumption', 'colibri_14tls', 2.2, 'l/100 km', 'OM14TLS', 'p.8', 'Poraba goriva 2,2 l na 100/km')
F('fuel.consumption', 'tomos_14tlc', 2.4, 'l/100 km', 'BR1976', 'p.3 14 TLC (dLib OCR)', 'Normalna potrošnja goriva 2,4 l na 100 km', note='verify-t14_t15: added; TMS Table 3 also 2.4')
F('fuel.consumption', ['colibri_15_touring_sport','tomos_15_sprint','tomos_15slc'], 2.8, 'l/100 km', 'OMSPRINT', 'p.4', 'Poraba goriva 2,8 l/100 km')
F('fuel.consumption', 'tomos_90_electronic', 3.7, 'l/100 km', 'BR1976', 'p.4', 'Normalna potrošnja goriva 3,7 l/100 km')
# tank
F('fuel.tank', 'colibri_14v', 13, 'l', 'TMS', 'Table 3', 'fuel tank 13 l')
F('fuel.tank', 'colibri_14vn_14', 10, 'l', 'OM14VN', 'p.7', 'Vsebina 10 l z rezervo pri 14 VN', note='TMS says 13 l')
F('fuel.tank', ['colibri_14tls','tomos_14tlc','tomos_14tl_1980','colibri_15_touring_sport','colibri_15sl','tomos_15_sprint','tomos_15slc'], 11, 'l', 'OM14TLS', 'p.11', '11 l z rezervo pri 14 TLS')
F('fuel.tank', 'tomos_ptt_77', 5.5, 'l', 'LFPTT77', 'text', 'REZERVOAR IN GORIVO: prostornina 5,5 l')
F('fuel.tank', 'tomos_90_electronic', 11.6, 'l (reserve 2.2 l)', 'BR1976', 'p.4', 'zapremina rezervoarja je 11,6 l, rezerva 2,2 l')
F('fuel.tank', 'nl_4l', 5.5, 'l (reserve 0.5 l)', 'WIKI4L', 'Technische gegevens', 'Tankinhoud: 5,5 liter (waarvan 0,5 liter reserve)', verified=False, conf='medium')
# electrics
F('electrical.headlamp_dia', ['colibri_14vn_14','colibri_14tls','tomos_14tl_1980'], 105, 'mm', 'OM14TLS', 'p.10', 'Premer žarometa Ø 105 mm')
F('electrical.headlamp_dia', ['colibri_15_touring_sport','colibri_15sl','tomos_15slc'], 130, 'mm', 'OMC15', 'p.4', 'žaromet Ø 130 mm', note='OM15SL p.6 electrical section still says Ø 105 (copied text)')
F('electrical.bulbs', 'tomos_15_sprint', 'head bilux 6V 15/15 W; tail 6V 4 W; stop 6V 5 W; indicators 6V 10 W', None, 'OMSPRINT', 'p.3', 'Zadnja luč 6 V/4 W, stop 6 V/5 W; Žaromet bilux 6V 15/15W; Smerokazalci 6 V/10 W')
F('electrical.bulbs', 'tomos_90_electronic', 'head 6V 25/25 W; tail 6V 3 W; stop 6V 15 W; indicators 6V 10 W', None, 'BR1976', 'p.4', 'sijalica 6V 25/25 W, zadnje svetlo 6V/3W, stop 6 V/15 W, smerokaza 6 V/10 W')
F('electrical.instruments', 'tomos_90_electronic', 'VDO speedometer 0-120 km/h + VDO electronic rev counter 0-12000 rpm', None, 'BR1976', 'p.4', 'merač brzine VDO sa obimom merenja do 120 km/h i elektronski merač obrtaja VDO — obim do 12000 obrt./min')
# chassis
F('chassis.frame', ['colibri_14v','colibri_14vn_14','colibri_14tl','colibri_14tls']+ALL15+['tomos_ptt_77'], 'pressed steel sheet, welded closed-profile spine with reinforcements (Puch MS 50 lineage)', None, 'OM14TLS', 'p.10', 'Izdelan iz jeklene pločevine — varjena konstrukcija zaprtega profila z ojačanji')
F('chassis.frame', ['tomos_14tlc','tomos_14tl_1980','tomos_15_sprint','tomos_15slc','tomos_90_electronic'], 'welded steel tube', None, 'OMSPRINT', 'p.3', 'z okvirjem iz zvarjenega sklopa cevi, na katerega je viseče pritrjen motor')
F('chassis.head_angle', 'colibri_14vn_14', 65, 'deg (from horizontal)', 'OM14VN', 'p.7', 'Vpadni kot krmila 65°', note='rake = 25 deg')
F('chassis.head_angle', 'colibri_15_touring_sport', 63, 'deg (from horizontal)', 'OMC15', 'p.7 (OM15SL file 008)', 'Vpadni kot krmila 63°', note='rake = 27 deg')
F('chassis.trail', ['colibri_14vn_14','colibri_15_touring_sport'], 85, 'mm', 'OM14VN', 'p.7', 'Zaostajanje prednjega kolesa 85 mm')
F('suspension.front.travel', ['colibri_14vn_14','colibri_14tls','tomos_14tl_1980','tomos_ptt_77'], 65, 'mm', 'OM14TLS', 'p.11', 'Hod teleskopskih blažilcev: Spredaj 65 mm, Zadaj 60 mm')
F('suspension.front.travel', ['colibri_15_touring_sport','colibri_15sl','tomos_15_sprint','tomos_15slc'], 90, 'mm', 'OMSPRINT', 'p.4', 'Hod sprednjih vilic 90 mm')
F('suspension.front.travel', 'tomos_90_electronic', 105, 'mm', 'BR1976', 'p.4', 'Hod prednje viljuške 105 mm')
F('suspension.rear.travel', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport','tomos_15_sprint','tomos_15slc','tomos_14tl_1980','tomos_90_electronic','tomos_ptt_77'], 60, 'mm', 'OMSPRINT', 'p.4', 'Hod vzmetnih blažilcev 60 mm')
F('suspension.front.oil', ['colibri_14vn_14'], '80 cm3 SAE 30 per leg', None, 'OM14VN', 'p.7', 'vsak krak z 80 cm3 pri 14 VN in Touring')
F('suspension.front.oil', ['colibri_15_touring_sport'], '110 cm3 SAE 20 per leg', None, 'OMC15', 'p.7', 'Vsak krak prednjih vilic polniti s 110 cm3 motornega olja SAE 20')
F('suspension.rear.oil', ['colibri_14vn_14','colibri_15_touring_sport'], '48 ± 1 cm3 per shock (Amortizol UK-2/3)', None, 'OMC15', 'p.7', 'polniti z 48 ± 1 cm3 olja za hidravlične amortizerje Amortizel, UK — 2 ali 3')
F('suspension.front.oil', 'nl_4l', '60 cm3 SAE 40 per leg', None, 'WIKI4L', 'Technische gegevens', 'Inh. voorvorkpoot: 60 cc schokbrekerolie SAE 40', verified=False, conf='medium')
# brakes / wheels
F('brake.front.drum_dia', ['colibri_14v','colibri_14vn_14','colibri_14tl','colibri_14tls','tomos_14tl_1980'], 105, 'mm', 'OM14TLS', 'p.11', 'Premer bobna zavor 105 mm; Širina zavornih čeljusti 25 mm')
F('brake.front.drum_dia', ['colibri_15_touring_sport','colibri_15sl','tomos_15_sprint','tomos_ptt_77','tomos_90_electronic','tomos_15slc'], 140, 'mm', 'OMSPRINT', 'p.4', 'Premer zavornih bobnov Ø 140 spredaj, Ø 125 zadaj')
F('brake.rear.drum_dia', ['colibri_15_touring_sport','colibri_15sl','tomos_15_sprint','tomos_ptt_77','tomos_90_electronic','tomos_15slc'], 125, 'mm', 'OMSPRINT', 'p.4', 'Ø 125 zadaj')
F('brake.shoe_width', ['colibri_14tls','colibri_15_touring_sport'], 25, 'mm', 'OMC15', 'p.7', 'Širina zavornih čeljusti 25 mm')
F('wheel.tyre', ['colibri_14v','colibri_14vn_14','colibri_14tl','colibri_14tls']+ALL15, '2.50-18 (front and rear)', None, 'OM14TLS', 'p.11', 'Plašč in notranja guma 2,50" — 18"', note='TMS lists 23" x 2.5" for 14 VN - not supported by the 14 VN manual (2,50"-18")')
F('wheel.tyre_dynamic_od', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport'], 570, 'mm', 'OM14TLS', 'p.11', 'Dinamični zunanji premer 570 mm')
F('wheel.spokes', ['colibri_14vn_14','colibri_14tls'], 'Ø2.75 x 178 mm, 2 x 36', None, 'OM14TLS', 'p.11', 'Špice — Ø 2,75 x 178 mm (2 x 36 kosov)')
F('wheel.spokes', 'colibri_15_touring_sport', 'Ø2.75 x 150 mm, 2 x 36', None, 'OMC15', 'p.7', 'Špice — Ø 2,75 x 150 mm (2 x 36 kosov)', note='shorter spokes: larger-diameter 140/125 mm hubs')
F('wheel.rim', ['colibri_14tls','colibri_15_touring_sport'], 'steel sheet rim, cast Al hub with steel liner, plug-in axles', None, 'OMC15', 'p.7', 'Pesto kolesa z jeklenim notranjim obročem je vlito iz AL zlitine ... Kolesa z vtičnimi osmi; Platišče iz jeklene pločevine')
F('wheel.tyre', 'tomos_15_sprint', '2.75-16 (front and rear)', None, 'OMSPRINT', 'p.4', 'Dimenzije plaščev 2,75" x 16"')
F('wheel.tyre', 'tomos_14tlc', '2.75-16 (front and rear)', None, 'BR1976', 'p.3 14 TLC (dLib OCR)', 'Veličina spoljašnjih guma 16" X 2,75"', note='verify-t14_t15: was cited to the Sprint manual; 14 TLC value is in BR1976 and TMS Table 3 (16" x 2.75")')
F('wheel.tyre.front', ['tomos_14tl_1980','tomos_15slc'], '2.50-17', None, 'TN14M', 'p.4', 'Dimenzije gum - spredaj 2,50"X17", zadaj 2,75"X17"', note='TMS Table 3 says 16" x 2.75" for 14 TL 1980 and 15 SLC - contradicted by TN, PC14TL80 (044.967 Plašč 2,5 x 17") and OM15SL 15 SLC supplement')
F('wheel.tyre.rear', ['tomos_14tl_1980','tomos_15slc'], '2.75-17', None, 'TN14M', 'p.4', 'zadaj 2,75"X17"')
F('wheel.tyre.front', 'tomos_ptt_77', '2.50-17', None, 'LFPTT77', 'text', 'plašč spredaj 2,5" x 17", plašč zadaj 2,75" x 17"', note='TMS says 18" x 2.5"')
F('wheel.tyre.rear', 'tomos_ptt_77', '2.75-17', None, 'LFPTT77', 'text', 'plašč zadaj 2,75" x 17"')
F('wheel.tyre', 'tomos_90_electronic', '2.75-17 (front and rear; catalogue lists 2.5x17 front)', None, 'BR1976', 'p.4', 'Napred i pozadi spoljne gume veličine 17" x 2,75"', note='PCE90 group 13 ref 37 044.967 Plašč 2,5" x 17" (front) - conflict')
F('wheel.tyre', 'nl_4l', '2.50-18 (22 x 2 x 2.50)', None, 'WIKI4L', 'Technische gegevens', 'Velgmaat: 18"; Bandenmaat: 22 x 2 X 2,50', verified=False, conf='medium')
F('wheel.spokes', 'nl_4l', 'Ø3 x 178 mm', None, 'WIKI4L', 'Technische gegevens', 'Spaken: 3 mm -178 mm lang', verified=False, conf='medium')
F('wheel.tyre_pressure', 'tomos_15_sprint', 'front 1.8 atm, rear 2.0 atm (2.8 with pillion)', None, 'OMSPRINT', 'p.4', 'Tlak v prednji zračnici 1,8 atm; v zadnji 2 atm; 2,8 atm s sovoznikom')
F('wheel.tyre_pressure', ['tomos_14tl_1980','tomos_15slc'], 'front 1.7 bar, rear 2.1 bar', None, 'TN14M', 'p.4', 'Pritisk v prednji gumi 1,7 bar; v zadnji gumi 2,1 bar')
F('wheel.bearings.front', ['tomos_14tl_1980','tomos_15slc','colibri_15_touring_sport'], '2 x 6201 (12x32x10)', None, 'PC14TL80', 'group 15 ref 7 (page image verified)', 'Kroglični ležaj 12 x 32 x 10, qty 2')
F('wheel.bearings.rear', ['tomos_15slc','nl_4l','colibri_15_touring_sport'], '6203-2Z (17x40x12) + 6201-Z', None, 'PC15SLC80', 'p.46 group 16 refs 2 (044.226, qty 1), 8 (044.225, qty 2)', 'Kroglični ležaj 6203-2 Z; Kroglični ležaj 6201-Z', verified=True, conf='high', note='verify-t14_t15: page image read; same codes in TF4L (4L rear wheel refs 2, 8) and 044.226 in PCC15 p.67 (OCR)')
# vehicle dims / mass
F('vehicle.length', ['colibri_14vn_14','colibri_14tls','colibri_15_touring_sport','colibri_15sl','tomos_15_sprint','tomos_14tl_1980','tomos_15slc','tomos_ptt_77'], 1850, 'mm', 'OM14TLS', 'p.9 sl.1', 'dimensioned drawing 1850', note='verify-t14_t15: 1850 also printed in OM14VN p.5, OMC15 p.5, LF15SL73, OMSPRINT p.4, TN14M p.4 (14 M + 15 SLC), LFPTT77')
F('vehicle.length', 'nl_4l', 1850, 'mm', 'WIKI4L', 'Technische gegevens', 'Lengte: 1850 mm', verified=False, conf='medium')
F('vehicle.width', ['colibri_14vn_14','colibri_14tls'], 660, 'mm', 'OM14TLS', 'p.9 sl.1', 'front-view dimension 660')
F('vehicle.height', ['colibri_14vn_14','colibri_14tls'], 960, 'mm', 'OM14TLS', 'p.9 sl.1', 'front-view dimension 960')
F('vehicle.width', ['colibri_15_touring_sport','colibri_15sl','tomos_15_sprint'], 610, 'mm', 'OMC15', 'p.4 front view', '610')
F('vehicle.height', 'colibri_15_touring_sport', 930, 'mm', 'OMC15', 'p.5 sl.1', '930', note='same manual p.7 "višina vozila 960 mm"; 15 SL leaflet 960; Sprint 960; TMS Sprint 930')
F('vehicle.height', ['colibri_15sl','tomos_15_sprint'], 960, 'mm', 'LF15SL73', 'p.3', 'dolžina 1850 mm, višina 960 mm, širina 610 mm', note='verify-t14_t15: Sprint 960 is printed in OMSPRINT p.4 ("Višina 960 mm"); TMS prints 1850 x 610 x 930 for the Sprint (conflict, factory doc preferred)')
F('vehicle.wheelbase', ['tomos_14tl_1980','tomos_15slc'], 1160, 'mm', 'TN14M', 'p.4', 'Medosna razdalja 1160 mm (14 M and 15 SLC)')
F('vehicle.wheelbase', 'tomos_ptt_77', 1185, 'mm', 'LFPTT77', 'text', 'medosje 1185 mm', note='PTT 77 = 14 TLS pressed-steel chassis - best factory wheelbase for the pressed-steel 14/15 frame')
F('vehicle.width', 'tomos_ptt_77', 810, 'mm', 'LFPTT77', 'text', 'največja širina pri krmilu 810 mm, širina pri torbah 620 mm in višina pri krmilu 980 mm')
F('vehicle.height', 'tomos_ptt_77', 980, 'mm', 'LFPTT77', 'text', 'višina pri krmilu 980 mm')
F('vehicle.length', 'tomos_90_electronic', 1880, 'mm', 'TMS', 'Table 3', '1880 x 800 x 980')
F('vehicle.width', 'tomos_90_electronic', 800, 'mm', 'TMS', 'Table 3', '1880 x 800 x 980')
F('vehicle.height', 'tomos_90_electronic', 980, 'mm', 'TMS', 'Table 3', '1880 x 800 x 980')
F('vehicle.dims_lwh', 'colibri_14v', '1850 x 650 x 960', 'mm', 'TMS', 'Table 3', '1850 x 650 x 960')
F('vehicle.dims_lwh', 'colibri_14tl', '1850 x 650 x 1020', 'mm', 'TMS', 'Table 3', '1850 x 650 x 1020')
F('vehicle.dims_lwh', 'colibri_15tl', '1850 x 610 x 950', 'mm', 'TMS', 'Table 3', '1850 x 610 x 950')
F('vehicle.dims_lwh', 'tomos_14tlc', '1850 x 650 x 1020', 'mm', 'TMS', 'Table 3', '1850 x 650 x 1020')
F('vehicle.dims_lwh', 'tomos_15_sprint', '1850 x 610 x 930', 'mm', 'TMS', 'Table 3', '1850 x 610 x 930', note='Sprint OM: 1850 / 610 / 960')
F('vehicle.dims_lwh', 'tomos_15slc', '1850 x 650 x 1020', 'mm', 'TMS', 'Table 3', '1850 x 650 x 1020')
F('vehicle.dims_lwh', 'nl_4l', '1850 x 680 x 1150 (with small handlebar)', 'mm', 'WIKI4L', 'Technische gegevens', 'Lengte 1850; Breedte 680; Hoogte 1150 mm (met klein stuurtje !)', verified=False, conf='medium')
F('vehicle.mass', 'colibri_14vn_14', 65, 'kg', 'OM14VN', 'p.4', 'Teža vozila 65 kg; Skupna dopustna obremenitev 205 kg')
F('vehicle.mass', 'colibri_14tls', 65, 'kg', 'OM14TLS', 'p.8', 'Teža vozila 65 kg. Skupna dopustna obremenitev 220 kg')
F('vehicle.mass', 'colibri_15_touring_sport', 65, 'kg', 'OMC15', 'p.4 (file 004)', 'Motorno kolo COLIBRI 15 ... Teža vozila 65 kg. Skupna dopustna obremenitev 210 kg', variant='Colibri 15 Sport', note='verify-t14_t15: split from a combined "60 / 65" text row')
F('vehicle.mass', 'colibri_15_touring_sport', 61, 'kg', 'LFC15T', 'leaflet_c15_14touring_005.jpg', 'TEŽINA BEZ GORIVA 61 KG, DOZVOLJENO OPTEREĆENJE 205 KG, DUŽINA 1850 MM, VISINA 1020 MM, ŠIRINA 650 MM', variant='Colibri 15 Touring', note='verify-t14_t15: OM14VN p.4 prints 60 kg for "Colibri 15 Touring" (= leaflet Colibri-14 Touring weight); TMS 61 dry')
F('vehicle.mass', 'colibri_15sl', 65, 'kg', 'LF15SL73', 'p.3', 'teža 65 kg, nosilnost 150 kg')
F('vehicle.mass', 'tomos_15_sprint', 67, 'kg', 'OMSPRINT', 'p.4', 'Teža 67 kg ... Dovoljena skupna obremenitev 220 kg')
F('vehicle.mass', 'tomos_14tl_1980', 62, 'kg', 'TN14M', 'p.4', 'Teža vozila 62 kg (14 M); 65 kg (15 SLC)')
F('vehicle.mass', 'tomos_15slc', 65, 'kg', 'TN14M', 'p.4', 'Teža vozila 65 kg')
F('vehicle.mass', 'tomos_ptt_77', 75, 'kg', 'LFPTT77', 'text', 'Teža vozila brez goriva 75 kg ... Največja dovoljena skupna teža 230 kg')
F('vehicle.mass', 'tomos_90_electronic', 70, 'kg', 'BR1976', 'p.4', 'bez goriva 70 kg, maksimalna dozvoljena ukupna težina 230 kg')
F('vehicle.mass', 'tomos_14tlc', 63, 'kg', 'BR1976', 'p.3', 'Težina vozila bez goriva je 63 kg')
F('vehicle.mass', 'nl_4l', 57, 'kg', 'WIKI4L', 'Technische gegevens', 'Ledig gewicht: 57 kg', verified=False, conf='medium')
F('vehicle.vmax', 'colibri_14vn_14', 68, 'km/h', 'OM14VN', 'p.4', 'Največja hitrost 68 km/h')
F('vehicle.vmax', 'colibri_14tls', 70, 'km/h', 'BR1976', 'p.3', 'maksimalna brzina 70 km/h', note='TMS 72')
F('vehicle.vmax', ['tomos_14tlc','tomos_14tl_1980'], 72, 'km/h', 'LF14TL80', 'text', 'Največja hitrost vožnje je 72 km na uro', note='TN14M gives 75 km/h for 14 M')
F('vehicle.vmax', 'colibri_15_touring_sport', 80, 'km/h', 'OMC15', 'p.4', 'Največja hitrost 80 km/h')
F('vehicle.vmax', ['colibri_15sl','tomos_15_sprint','tomos_15slc'], 85, 'km/h', 'OMSPRINT', 'p.4', 'Max. hitrost 85 km/h')
F('vehicle.vmax', 'tomos_ptt_77', 65, 'km/h', 'LFPTT77', 'text', 'največja hitrost 65 km/h')
F('vehicle.vmax', 'tomos_90_electronic', 100, 'km/h', 'BR1976', 'p.4', 'maksimalna brzina 100 km/h', note='TMS text 104 km/h')
F('vehicle.gradeability', ['colibri_14tls','tomos_15_sprint'], 25, '%', 'OMSPRINT', 'p.4', 'Maksimalni vzpon 25 %', note='verify-t14_t15: 14 TLS value is in BR1976 p.3 ("savlađivanje uspona 25% kod opterećenja 80 kg") and TMS, not in OMSPRINT')
# hard points read off factory drawings
F('drawing.scale', 'colibri_15_touring_sport', 1.64, 'mm/px', 'EST', 'OMC15 file 005.jpg (1357x1920), 1850 mm arrow x 140->1261 px; 930 mm arrow y 127->700 px', '1850/1121 = 1.650; 930/573 = 1.623', verified=False, conf='medium', kind='estimated', tol='±2 %')
F('vehicle.wheelbase', 'colibri_15_touring_sport', 1186, 'mm', 'EST', 'OMC15 005.jpg axles (320,520) and (1043,516) px x 1.64', 'axle-to-axle 723 px', verified=False, conf='medium', kind='estimated', tol=25, note='agrees with PTT 77 factory 1185 mm (same pressed-steel chassis)')
F('chassis.seat_top_height', 'colibri_15_touring_sport', 820, 'mm', 'EST', 'OMC15 005.jpg seat top y≈200 px, ground y≈700 px', '(700-200) x 1.64', verified=False, conf='low', kind='estimated', tol=30)
F('chassis.steering_head.top', 'colibri_15_touring_sport', [1185, 853], 'mm [x from rear axle, y above ground]', 'EST', 'OMC15 005.jpg head-tube top ≈(496,180) px', 'x=(1043-496)*1.64 forward of rear axle, y=(700-180)*1.64', verified=False, conf='low', kind='estimated', tol=30)
F('chassis.swingarm_pivot', 'colibri_15_touring_sport', [454, 372], 'mm [x from rear axle, y above ground]', 'EST', 'OMC15 005.jpg pivot ≈(767,473) px', '(1043-767)*1.64, (700-473)*1.64', verified=False, conf='low', kind='estimated', tol=30)
F('drawing.scale', 'tomos_15slc', 2.33, 'mm/px', 'EST', 'TN14M file 005.jpg (1920x971) sl.3, axles (1158,368)/(1655,363) px, wheelbase 1160 mm', '1160/497 = 2.334', verified=False, conf='medium', kind='estimated', tol='±3 %', note='tyre OD in the drawing ≈260 px -> 607 mm vs nominal 2.75-17 ≈570 mm: drawing not strictly to scale')

# verify-t14_t15: colibri_15_touring_sport merges two factory specs (TMS; LFC15T vs OMC15/LFC15S).
# Rows below were read in OMC15 ("Colibri 15", 5.3 KM = Sport) or are Sport/SL-class values cited from the Sprint manual: tag them.
SPORT_ONLY = {'engine.compression_ratio','engine.power','engine.torque','engine.cooling','carb.model','carb.venturi','carb.main_jet','carb.idle_jet',
  'carb.needle_clip','carb.float_mass','carb.intake_silencer','ignition.type','ignition.timing_btdc','ignition.spark_plug','ignition.spark_plug_gap',
  'gearbox.overall_ratios','gearbox.speed_per_1000rpm','drive.sprocket.front.teeth','drive.sprocket.rear.teeth','fuel.consumption','electrical.headlamp_dia',
  'chassis.head_angle','suspension.front.travel','suspension.front.oil','brake.front.drum_dia','brake.rear.drum_dia','wheel.spokes','vehicle.width',
  'vehicle.height','vehicle.vmax','vehicle.mass','drawing.scale','vehicle.wheelbase','chassis.seat_top_height','chassis.steering_head.top','chassis.swingarm_pivot'}
for f in FACTS:
    if 'colibri_15_touring_sport' in f['models'] and f.get('variant') is None and f['key'] in SPORT_ONLY and f['source']['doc'] in ('OMC15','OM15SL','OMSPRINT','EST'):
        f['variant'] = 'Colibri 15 Sport (OMC15 "Colibri 15", 5.3 KM) - not the 15 Touring' if len(f['models']) == 1 else 'colibri_15_touring_sport: Colibri 15 Sport only'
    if 'colibri_15_touring_sport' in f['models'] and f.get('variant') is None and f['source']['doc'] == 'OM14VN' and f['key'] in ('drive.sprocket.front.teeth','electrical.headlamp_dia','ignition.spark_plug','suspension.front.oil'):
        f['variant'] = 'Colibri 15 Touring (per OM14VN)'
