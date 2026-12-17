# build_deliverables.py <apn-dir>
# Builds service-data.json, parts.json, dimensions.json, colours.json for the Tomos APN family
# from the hand-made fact files in text/ (jsonl) and the catalogue transcriptions (tsv).
# Inputs are data only (no code from downloads is executed). Run with python3 -I.
import json, os, re, sys, collections

BASE = sys.argv[1]
T = os.path.join(BASE, 'text')
GEN = 'tools: research/tomos/apn/_scripts/build_deliverables.py (python3 -I); facts hand-read from page images/text'

# --------------------------------------------------------------------------- sources
SRC = {
 'TN-APN6': dict(title='Tehnično navodilo Tomos APN 6 (owner technical instructions, 6 V points / 18 in. era)', type='oem-manual', lang='sl',
   url='https://dvotaktol.com/images/katalogi/tehnicno_navodilo_tomos_apn_6/tehnicno_navodilo_tomos_apn_6.html', local='raw/dvotaktol/apn6_tn/p001-p015.jpg', pages=15),
 'OM-APN6S-ALP': dict(title='Navodilo za uporabo Tomos APN 6S Alpino (owner manual, 12 V electronic / 17 in.)', type='oem-manual', lang='sl',
   url='https://dvotaktol.com/images/katalogi/2025/navodilo_za_uporabo_tomos_apn_6s_alpino/navodilo_za_uporabo_tomos_apn_6s_alpino.html', local='raw/dvotaktol/apn6s_alpino_om/', pages=27),
 'OM-APN4': dict(title='Navodila za uporabo in vzdrževanje motornega kolesa Tomos 14 TLS, 14 TLC, APN 4, APN 4H', type='oem-manual', lang='sl',
   url='https://dvotaktol.com/images/katalogi/2025/navodila_za_uporabo_in_vzdrzevanje_motornega_kolesa_tomos_14tls_14_tlc_apn4_apn4h/navodila_za_uporabo_in_vzdrzevanje_motornega_kolesa_tomos_14tls_14_tlc_apn4_apn4h.html', local='raw/dvotaktol/apn4_om/', pages=47),
 'PC-APN6': dict(title='Katalog nadomestnih delov Tomos APN 6 (late 12 V / 17 in. APN 6, points magneto, Bing 1/12/346)', type='oem-parts-catalogue', lang='sl',
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6.pdf', local='raw/obnovi/APN6.pdf', pages=44),
 'PC-APN6S-ALP': dict(title='Katalog rezervnih delov / Spare parts catalogue APN 6 S, ALPINO, 1998 (models A-E, SL/EN/SR)', type='oem-parts-catalogue', lang='sl/en/sr',
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN6S%20Alpino.pdf', local='raw/obnovi/APN6S_Alpino.pdf', pages=57),
 'PC-A6G-ALPINO-2010': dict(title='A6G-ALPINO Katalog rezervnih delov (c) 2010 Tomos d.o.o. (model A6G ALPINO B)', type='oem-parts-catalogue', lang='sl',
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Alpino.pdf', local='raw/obnovi/Alpino.pdf', pages=34),
 'PC-A8-HIPHOP-2010': dict(title='A8-HIP HOP PTT Katalog rezervnih delov (c) 2010 (type 241040), incl. colour-code/RAL table', type='oem-parts-catalogue', lang='sl',
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20Hip%20Hop.pdf', local='raw/obnovi/Hip_Hop.pdf', pages=42),
 'PC-APN4-4H': dict(title='Katalog nadomestnih delov Tomos APN-4, APN-4 H (flipbook, SL/SR)', type='oem-parts-catalogue', lang='sl/sr',
   url='https://dvotaktol.com/images/katalogi/2025/katalog_nadomestnih_delov_tomos_apn_4_apn_4_h/katalog_nadomestnih_delov_tomos_apn_4_apn_4_h.html', local='raw/dvotaktol/apn4_4h_cat/', pages=83),
 'PC-APN4-OBNOVI': dict(title='Katalog rezervnih delov Tomos APN4 (scan, not transcribed)', type='oem-parts-catalogue', lang='sl',
   url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20APN4.pdf', local='raw/obnovi/APN4.pdf', pages=56),
 'PC-COLIBRI-APN4': dict(title='Katalog nadomestnih delov za moped Colibri APN 4 (flipbook, not transcribed)', type='oem-parts-catalogue', lang='sl',
   url='https://dvotaktol.com/images/katalogi/2025/katalog_nadomestnih_delov_za_moped_colibri_apn_4/katalog_nadomestnih_delov_za_moped_colibri_apn_4.html', local='raw/dvotaktol/colibri_apn4_cat/', pages=82),
 'TF-APN6S-EXPL': dict(title="tomosforum wiki 'APN_6_Exploded_V.pdf' = 'APN 6 S (227.110) REZERVNI DELI' (CCITT scan)", type='oem-parts-catalogue', lang='sl',
   url='https://wiki.tomosforum.nl/images/7/7b/APN_6_Exploded_V.pdf', local='raw/tomosforum/APN_6_Exploded_V.pdf', pages=42),
 'TF-APN4-EXPL': dict(title="tomosforum wiki 'APN_4_Exploded_V.pdf'", type='oem-parts-catalogue', lang='sl',
   url='https://wiki.tomosforum.nl/images/7/70/APN_4_Exploded_V.pdf', local='raw/tomosforum/APN_4_Exploded_V.pdf', pages=56),
 'LF-APN6-1986-SL': dict(title="Leaflet 'Tomos APN 6', print code T-01-038-SL, Gorenjski tisk Kranj 1986 (dLib IMG-TRJJISDI)", type='oem-brochure', lang='sl',
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-TRJJISDI', local='../_hub/raw/dlib_txt/IMG-TRJJISDI.txt', pages=2),
 'LF-APN6-1986-POSTER': dict(title="'Tomos APN 6 poster' (1986 leaflet, colour photos; dvotaktol watermark)", type='oem-brochure', lang='sh',
   url='https://dvotaktol.com/images/katalogi/2025/tomos_apn_6_poster/tomos_apn_6_poster.html', local='raw/dvotaktol/apn6_poster/', pages=2),
 'LF-APN4M-1981': dict(title="Leaflet 'Tomos vozila: APN 4 M / 4 MS', Pot 1/1981 (dLib IMG-MN9BGCRL)", type='oem-brochure', lang='sh',
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-MN9BGCRL', local='../_hub/raw/dlib_txt/IMG-MN9BGCRL.txt', pages=2),
 'BR-1976': dict(title="Range brochure 'Tomos' 1976 (APN 4/4H/4K, Tricikel...), Pot 5/1976 (dLib IMG-0MZHJFCF)", type='oem-brochure', lang='sl',
   url='https://www.dlib.si/details/URN:NBN:SI:IMG-0MZHJFCF', local='../_hub/raw/dlib_txt/IMG-0MZHJFCF.txt', pages=None),
 'LF-AOS-AON': dict(title="Leaflet 'Colibri A-OS, A-ON kolo s pomožnim motorjem'", type='oem-brochure', lang='sl',
   url='https://dvotaktol.com/images/katalogi/2025/colibri_aos_aon_kolo_s_pomoznim_motorjem/colibri_aos_aon_kolo_s_pomoznim_motorjem.html', local='raw/dvotaktol/a_on_leaflet/', pages=2),
 'TMS-2015': dict(title="Brovinsky, 'Motorcycles from Koper' (Tehniški muzej Slovenije 2015), Appendix Table 4", type='secondary', lang='en',
   url='(see research/tomos/SOURCES-HUB.md)', local='../raw/dlib/brovinsky-2015-motorcycles-from-koper.text', pages=None),
 'TFW-4L-TECH': dict(title="wiki.tomosforum.nl '4L Exploded View en technische gegevens' (Dutch Tomos 4L, same 38x43 4-speed engine family)", type='community', lang='nl',
   url='https://wiki.tomosforum.nl/index.php?title=4L_Exploded_View_en_technische_gegevens', local='raw/web/tfw_4L_Exploded_View_en_technische_gegevens.json', pages=None),
 'SLWIKI-APN6': dict(title='sl.wikipedia Tomos APN 6', type='secondary', lang='sl', url='https://sl.wikipedia.org/wiki/Tomos_APN_6', local=None, pages=None),
 'COMMONS': dict(title='Wikimedia Commons photos of APN-family bikes (CC BY-SA / CC0)', type='photo', lang='-', url='https://commons.wikimedia.org/wiki/Category:Tomos_mopeds', local='references/commons/', pages=None),
}
KIND = {'oem-manual': 'oem-manual', 'oem-parts-catalogue': 'oem-catalogue', 'oem-brochure': 'oem-brochure', 'secondary': 'secondary',
        'community': 'community', 'photo': 'photo-observation'}

def load_jsonl(fn):
    p = os.path.join(T, fn)
    return [json.loads(l) for l in open(p, encoding='utf-8') if l.strip()]

# ----------------------------------------------------------------- inline facts (dLib OCR / TMS text, read in this pass)
def F(key, v, unit, doc, page, quote, applies, note=None):
    d = {'key': key, 'unit': unit, 'doc': doc, 'page': page, 'quote': quote, 'applies': applies}
    d['value' if isinstance(v, (int, float, list)) else 'value_text'] = v
    if note: d['note'] = note
    return d
A6 = ['apn_6']; A4 = ['apn_4']; A4M = ['apn_4m_ms']; TRI = ['tricikel_1976']; AON = ['colibri_a_on']
INLINE = [
 F('engine.displacement', 49, 'cm3', 'LF-APN6-1986-SL', 'tech table', 'Prostornina 49 cm3', A6),
 F('engine.bore', 38, 'mm', 'LF-APN6-1986-SL', 'tech table', 'Vrtina/gib 38/43 mm', A6),
 F('engine.stroke', 43, 'mm', 'LF-APN6-1986-SL', 'tech table', 'Vrtina/gib 38/43 mm', A6),
 F('engine.compression_ratio', 6.5, ':1', 'LF-APN6-1986-SL', 'tech table', 'Kompresijsko razmerje 6,5:1', A6),
 F('engine.power', 1.85, 'kW@5000rpm', 'LF-APN6-1986-SL', 'tech table', '1,85 kW pri 5000 min-1', A6),
 F('engine.torque', 4.02, 'N·m@3500rpm', 'LF-APN6-1986-SL', 'tech table', '4,02 J pri 3500 min-1', A6),
 F('vehicle.vmax', 48, 'km/h', 'LF-APN6-1986-SL', 'tech table', '48 km/h', A6),
 F('vehicle.fuel_consumption', 2.2, 'l/100km', 'LF-APN6-1986-SL', 'tech table', '2,2 l/100 km', A6),
 F('fuel.tank_capacity', 4, 'l', 'LF-APN6-1986-SL', 'tech table', 'rezervoar 4 l z rezervo', A6),
 F('tyre.front.pressure', 1.7, 'bar', 'LF-APN6-1986-SL', 'tech table', '1,7/2,2 bar', A6),
 F('tyre.rear.pressure', 2.2, 'bar', 'LF-APN6-1986-SL', 'tech table', '1,7/2,2 bar', A6),
 F('tyre.size', '18" x 2,50" front and rear', None, 'LF-APN6-1986-SL', 'tech table', '18" x 2,50"', A6),
 F('vehicle.length', 1820, 'mm', 'LF-APN6-1986-SL', 'tech table', 'dolžina 1820', A6),
 F('vehicle.mass_dry', 55, 'kg', 'LF-APN6-1986-SL', 'tech table', '55 kg', A6),
 F('vehicle.payload', 150, 'kg', 'LF-APN6-1986-SL', 'tech table', 'nosilnost 150', A6),
 F('equipment', 'large rear lamp, drum brakes, large luggage carrier, single seat with a small tool compartment beneath it', None, 'LF-APN6-1986-SL', 'text',
   'Velika zadnja luč ... bobnaste zavore. Velik prtljažnik. Pod sedežno klopjo za eno osebo je predalček za priročno orodje.', A6),
 F('engine.compression_ratio', 6.5, ':1', 'LF-APN4M-1981', 'tech table', 'kompresija 6,5:1', A4M),
 F('engine.power', 1.84, 'kW@5000rpm', 'LF-APN4M-1981', 'tech table', '1,84 kW pri 5000', A4M),
 F('engine.torque', 4.02, 'N·m@3500rpm', 'LF-APN4M-1981', 'tech table', '4,02 J pri 3500', A4M),
 F('vehicle.vmax', 48, 'km/h', 'LF-APN4M-1981', 'tech table', '48 km/h', A4M),
 F('fuel.tank_capacity', 5.4, 'l', 'LF-APN4M-1981', 'tech table', '5,4 l sa rezervom', A4M),
 F('suspension.front.travel', 65, 'mm', 'LF-APN4M-1981', 'tech table', 'hod prednje viljuške 65', A4M),
 F('suspension.rear.travel', 60, 'mm', 'LF-APN4M-1981', 'tech table', 'zadnje 60', A4M),
 F('electrical.generator', 'magneto 6 V 17 W', None, 'LF-APN4M-1981', 'tech table', 'magnet 6 V 17 W', A4M),
 F('ignition.spark_plug', 'BOSNA F 70', None, 'LF-APN4M-1981', 'tech table', 'BOSNA F 70', A4M),
 F('vehicle.length', 1810, 'mm', 'LF-APN4M-1981', 'tech table', 'dužina 1810', A4M),
 F('vehicle.mass_dry', 55, 'kg', 'LF-APN4M-1981', 'tech table', '55 kg (APN 4 M)', ['apn_4m']),
 F('vehicle.mass_dry', 61, 'kg', 'LF-APN4M-1981', 'tech table', '61 kg (APN 4 MS)', ['apn_4ms']),
 F('fuel.mix', '1:25, 86-octane petrol', None, 'LF-APN4M-1981', 'tech table', 'mješavina 1:25, 86 oktana', A4M),
 F('frame.construction', 'pressed steel sheet frame; 4 MS leg shield doubles as footrest', None, 'LF-APN4M-1981', 'text', 'okvir od presovanog čeličnog lima', A4M),
 F('engine.compression_ratio', 6.5, ':1', 'BR-1976', 'APN 4 table', 'kompresija 6,5', A4),
 F('engine.power', 2.5, 'KS@5000rpm', 'BR-1976', 'APN 4 table', '2,5 KS pri 5000', A4),
 F('vehicle.gradeability', 25, '%', 'BR-1976', 'APN 4 table', 'vzpon 25 %', A4),
 F('lighting.headlight', 'bilux 6 V 15/15 W', None, 'BR-1976', 'APN 4 table', 'bilux 6V 15/15W', A4),
 F('lighting.tail', '6 V 2,4 W', None, 'BR-1976', 'APN 4 table', 'zadnja 6V 2,4W', A4),
 F('brake.drum', '105 x 25 mm drums front and rear', 'mm', 'BR-1976', 'APN 4 table', 'zavore 105x25', A4),
 F('fuel.tank_capacity', 5.5, 'l', 'BR-1976', 'APN 4 table', 'rezervoar iz prešane pločevine 5,5 l', A4),
 F('vehicle.mass_dry', 62, 'kg', 'BR-1976', 'APN 4 H', '62 kg', ['apn_4h']),
 F('engine.compression_ratio', 8, ':1', 'BR-1976', 'Tricikel table', 'kompresija 8:1', TRI),
 F('engine.power', 2.4, 'KS@5000rpm', 'BR-1976', 'Tricikel table', '2,4 KS pri 5000', TRI),
 F('vehicle.vmax', 40, 'km/h', 'BR-1976', 'Tricikel table', '40 km/h', TRI),
 F('vehicle.gradeability', 32, '%', 'BR-1976', 'Tricikel table', '32 %', TRI),
 F('tyre.front.size', '8" x 3,5" (two front wheels)', None, 'BR-1976', 'Tricikel table', 'spredaj 8"x3,5"', TRI),
 F('tyre.rear.size', '16" x 2,75"', None, 'BR-1976', 'Tricikel table', 'zadaj 16"x2,75"', TRI),
 F('fuel.tank_capacity', 11, 'l', 'BR-1976', 'Tricikel table', '11 l (rezerva 2 l)', TRI),
 F('vehicle.mass_dry', 100, 'kg', 'BR-1976', 'Tricikel table', '100 kg', TRI),
 F('vehicle.payload', 150, 'kg', 'BR-1976', 'Tricikel table', 'nosilnost 150', TRI),
 F('vehicle.length', 2350, 'mm', 'BR-1976', 'Tricikel table', 'dolžina 2350', TRI),
 F('vehicle.width', 1000, 'mm', 'BR-1976', 'Tricikel table', 'širina 1000', TRI),
 F('vehicle.height', 1030, 'mm', 'BR-1976', 'Tricikel table', 'višina 1030', TRI),
 F('vehicle.wheelbase', 1450, 'mm', 'BR-1976', 'Tricikel table', 'medosna razdalja 1450', TRI),
 F('cargo.platform', '1000 x 1000', 'mm', 'BR-1976', 'Tricikel table', 'platforma 1000x1000', TRI),
 F('brake.drum', '105 mm on all three wheels; foot brake on front pair, hand brake on rear', 'mm', 'BR-1976', 'Tricikel table', 'bobnaste 105 mm', TRI),
 F('engine.power', 2.25, 'KM', 'TMS-2015', 'Appendix Table 4', 'A-ON ... 2.25 KM', AON),
 F('vehicle.length', 1810, 'mm', 'TMS-2015', 'Appendix Table 4', '1810x625x990', AON),
 F('vehicle.width', 625, 'mm', 'TMS-2015', 'Appendix Table 4', '1810x625x990', AON),
 F('vehicle.height', 990, 'mm', 'TMS-2015', 'Appendix Table 4', '1810x625x990', AON),
 F('vehicle.mass_dry', 55, 'kg', 'TMS-2015', 'Appendix Table 4', '55 kg', AON),
 F('electrical.generator', '6 V / 21 W magneto', None, 'TMS-2015', 'Appendix Table 4', 'APN 4 M/MS ... 6V/21W', A4M, 'conflicts with 1981 leaflet 6 V 17 W'),
 F('electrical.generator', '12 V / 50 W magneto, platinum (points) or electronic', None, 'TMS-2015', 'Appendix Table 4', 'APN 6 ... 12V/50W platinum or electronic', A6),
 F('fuel.tank_capacity', 5.8, 'l', 'TMS-2015', 'Appendix Table 4', 'Model 1996: 5.8 l tank', ['apn_6s'], 'model 1996'),
 F('tyre.front.size', '2.25 x 17', None, 'TMS-2015', 'Appendix Table 4', 'front 2.25x17', ['apn_6s'], 'model 1996; OM says 2 1/2-17'),
 F('tyre.rear.size', '2.75 x 17', None, 'TMS-2015', 'Appendix Table 4', 'rear 2.75x17', ['apn_6s']),
 F('engine.compression_ratio', 5.5, ':1', 'SLWIKI-APN6', 'infobox', 'Kompresijsko razmerje 5.5:1', A6, 'unsourced on the wiki; contradicted by factory 6,5:1'),
 F('carb.model', 'Bing 12 (older) / Dell\'Orto 14-12 (newer)', None, 'SLWIKI-APN6', 'text', 'Bing 12 ... Dell\'orto 14-12', A6 + ['apn_6s'], 'confirmed by PC-APN6S-ALP p.21/23'),
]

facts = []
for fn in ['facts_TN_APN6.jsonl', 'facts_OM_APN6S_ALPINO.jsonl', 'facts_OM_APN4.jsonl', 'facts_LF_AON.jsonl', 'facts_TFW_4L.jsonl', 'facts_PC_APN6S_ALP.jsonl']:
    facts += load_jsonl(fn)
facts += INLINE
DOCKIND = {'TN-APN6': 'oem-manual', 'OM-APN6S-ALP': 'oem-manual', 'OM-APN4': 'oem-manual', 'LF-AOS-AON': 'oem-brochure', 'TFW-4L-TECH': 'community',
           'PC-APN6S-ALP': 'oem-catalogue'}
def kind_of(doc):
    if doc in DOCKIND: return DOCKIND[doc]
    return KIND.get(SRC.get(doc, {}).get('type'), 'secondary')

# ----------------------------------------------------------------- service-data.json
SECT = [('engine', r'^engine\.'), ('carburettor', r'^(carb|carburettor)'), ('ignition', r'^ignition\.'), ('transmission', r'^(gearbox|clutch)'),
        ('final_drive', r'^drive\.|^rear_sprocket'), ('suspension', r'^suspension\.'), ('brakes', r'^brake'), ('wheels_tyres', r'^(tyre|wheel|tyres)'),
        ('electrical', r'^(lighting|electrical|headlamp|headlight|tail_lamp|indicators|brake_light|regulator|horn|speedometer|instruments)'),
        ('fuel', r'^fuel'), ('fluids_lubrication', r'^(lubrication|gearbox_oil|fork_oil|rear_damper_oil)'),
        ('maintenance_adjustment', r'^(maintenance|controls|torque|running_in|exhaust\.service|main_bearing|gearbox_endfloat|points_gap|needle_clip|main_jet|spark_plug|ignition_timing)'),
        ('vehicle', r'^(vehicle|cargo|dry_mass|length|width|height|tank)'), ('identification', r'^(model_codes|frame_number|engine_number|frame_by_model)')]
def section_of(k):
    for s, rx in SECT:
        if re.search(rx, k): return s
    return 'equipment_layout_notes'
sections = collections.OrderedDict((s, []) for s, _ in SECT)
sections['equipment_layout_notes'] = []
for f in facts:
    k = f['key']
    if f['doc'] == 'TFW-4L-TECH':
        k2 = {'bore': 'engine.bore', 'stroke': 'engine.stroke', 'displacement': 'engine.displacement', 'compression_ratio': 'engine.compression_ratio',
              'max_torque': 'engine.torque', 'max_rpm': 'engine.max_rpm', 'cylinder_material': 'engine.cylinder_material', 'ignition': 'ignition.type',
              'chain': 'drive.chain.size', 'spokes': 'wheel.spokes', 'tyre': 'tyre.size', 'tank': 'fuel.tank_capacity', 'overall_ratios': 'gearbox.overall_ratio',
              'rear_sprocket_options': 'drive.sprocket.rear.options', 'gearbox_oil': 'fluids_lubrication.gearbox_oil'}.get(k, k)
        k = k2
    v = f.get('value', f.get('value_text'))
    row = {'item': k, 'value': v, 'unit': f.get('unit'), 'applies': f.get('applies', []),
           'source': {'doc': f['doc'], 'page': f.get('page'), 'quote': f.get('quote')}, 'kind': kind_of(f['doc']),
           'verified': f['doc'] not in ('SLWIKI-APN6',),
           'verification': ('read directly from the source page/text in this pass' if f['doc'] not in ('SLWIKI-APN6', 'TMS-2015', 'TFW-4L-TECH')
                            else 'secondary/community source, quoted verbatim; not a factory document')}
    if f.get('note'): row['note'] = f['note']
    if f['doc'] == 'TFW-4L-TECH': row['applies'] = ['related:tomos_4l'] ; row['note'] = 'Dutch Tomos 4L (same 38x43 4-speed engine family); use only as a cross-check for APN 4'
    sections[section_of(k)].append(row)

conflicts = [
 {'item': 'engine.compression_ratio', 'values': {'6.5:1': 'TN-APN6 p.2; LF-APN6-1986-SL; LF-APN4M-1981; OM-APN4 p.8; BR-1976', '9:1': 'OM-APN6S-ALP p.7 (6S/Alpino)',
   '10:1': 'tomos.si 2012 Alpino 45 page (lineup.json)', '7.0:1': 'TFW-4L-TECH (Dutch 4L)', '5.5:1': 'SLWIKI-APN6 (unsourced)'},
  'resolution': 'unresolved: the 6,5:1 figure is consistent across all 1970s-80s factory papers for the 6 V APN 4/APN 6; the 9:1 (1990s 6S/Alpino OM) and 10:1 (2006+ A6G engine with A56 cylinder 233701) belong to later heads/cylinders. Different measuring convention (trapped vs geometric) is also possible. Model per variant.'},
 {'item': 'vehicle.wheelbase', 'values': {'1180 mm': 'TN-APN6 p.2 (18 in. wheels)', '1175 mm': 'OM-APN6S-ALP p.7 (17 in. wheels)'}, 'resolution': 'both valid: different wheel size/fork generation'},
 {'item': 'fuel.tank_capacity APN 6S', 'values': {'5.8 l': 'OM-APN6S-ALP p.7, TMS-2015 (model 1996)', '4 l': 'TN-APN6, LF-APN6-1986 (APN 6)'},
  'resolution': 'PC-APN6S-ALP p.31 shows the APN 6S uses the same tank part 217575 as the APN 6 (PC-APN6 p.25) and the 2010 Alpino; so either 4 l is quoted without reserve/to a different fill level or the 5.8 l figure is wrong. Unresolved - measure a real tank.'},
 {'item': 'tank Alpino 1988-1998', 'values': {'4.8 l': 'OM-APN6S-ALP p.7', '4 l': 'TMS-2015'}, 'resolution': 'Alpino uses a different painted tank 226756 + rear cover 226754/226753 (PC-APN6S-ALP p.31); OM value preferred'},
 {'item': 'magneto output APN 4 M/MS', 'values': {'6 V 17 W': 'LF-APN4M-1981', '6 V 21 W': 'TMS-2015'}, 'resolution': 'factory leaflet preferred'},
 {'item': 'APN 6 electrical system / wheel size', 'values': {'6 V 17 W points, 2 1/2-18': 'TN-APN6, LF-APN6-1986', '12 V 25/25 W bulb, regulator 221582, Bing, 2 1/2-17 tyres, still points + Bosch HT coil': 'PC-APN6'},
  'resolution': 'two APN 6 sub-variants: early 6 V/18 in. (1981-86) and late 12 V/17 in. (c.1987-89, matches TMS "12V/50W platinum or electronic" for 1989).'},
 {'item': 'final drive', 'values': {'12/34': 'OM-APN4 p.10 (APN 4)', '13/32 + 94-roller chain': 'PC-APN6 p.11, p.37', '12/33': 'PC-A6G-ALPINO-2010', '12/37': 'PC-A8-HIPHOP-2010', '32 or 34 rear': 'TFW-4L-TECH'},
  'resolution': 'per-variant gearing; all valid'},
 {'item': 'APN 6 introduction year', 'values': {'1981': 'TMS-2015 (Zagreb Fair 1981), sl.wiki, en.wiki', '1975': 'cyclechaos / bikez-type databases'}, 'resolution': '1981 (factory-history sources)'},
]
svc = {'bike': 'Tomos APN family (A-ON, APN 4/4H/4K/KS/4M/MS, APN 6, APN 6S, Alpino, Alpino 45/A6G, Hip Hop, Tricikel)',
       'generated_by': GEN,
       'conventions': {'value': 'as printed (decimal comma converted); ranges as [min,max]', 'kind': 'oem-manual | oem-catalogue | oem-brochure | secondary | community',
                       'applies': 'lineup.json member ids (apn_4m/apn_4ms split where the source splits them; related:* = sibling model, cross-check only)',
                       'page': 'printed page of the document, or flipbook/PDF page where stated'},
       'sources': [dict(id=k, **v) for k, v in SRC.items()],
       'sections': sections, 'conflicts': conflicts,
       'gaps': ['No factory port timing (inlet/transfer/exhaust degrees) found for any APN engine; no factory port map',
                'No factory workshop manual for APN 6/6S found online (only owner manuals); the 4L Werkplaats Handleiding scans on wiki.tomosforum.nl cover the sibling 4L engine',
                'No squish/head volume, piston-to-port data; piston is 38 x 55 mm, pin 10 (PC-APN6S-ALP p.7) only',
                'Carburettor settings for Dell\'Orto SHA 14-12P beyond main jet (49/51) not in the catalogue; PHVA 14 (2010 Alpino/Hip Hop): MJ 52, needle A07, needle jet 209 GA, idle 25']}
svc['totals'] = {s: len(r) for s, r in sections.items()}
svc['totals']['all_rows'] = sum(len(r) for r in sections.values())

# ----------------------------------------------------------------- parts.json
GRP_EN = {
 'OHIŠJE MOTORJA - PUHALO': 'crankcase, fan', 'VALJ-BAT-MOTORNA GRED-SKLOPKA': 'cylinder, piston, crankshaft, clutch', 'MENJALNIK': 'gearbox', 'PRETIKALO': 'gearshift',
 'ZAGONSKA GRED': 'kickstart shaft', 'MAGNET': 'flywheel magneto', 'UPLINJAČ': 'carburettor', 'IZPUŠNI GLUŠNIK': 'exhaust silencer',
 'OKVIR-PREDNJI BLATNIK': 'frame, front mudguard', 'REZERVOAR-SEDEŽ': 'fuel tank, seat', 'NIHAJNE VILICE-ŠČITNIK-BLAŽILEC-STOJALO': 'swingarm, chain guard, shock absorbers, stand',
 'PREDNJE VILICE': 'front fork', 'KRMILO-ROČAJI-BOVDENI': 'handlebar, controls, cables', 'PREDNJE KOLO': 'front wheel', 'ZADNJE KOLO': 'rear wheel',
 'ELEKTRIČNA OPREMA': 'electrical equipment', 'ORODJE': 'tools', 'OKROVI MOTORJA': 'crankcase', 'VALJ,BAT,MOTORNA GRED,SKLOPKA': 'cylinder, piston, crankshaft, clutch',
 'PRETIČNI MEHANIZEM': 'gearshift mechanism', 'ZAGONSKI MEHANIZEM': 'kickstart mechanism', 'MAGNETNI VŽIGALNIK': 'magneto / CDI ignition', 'OKVIR, BLATNIKI': 'frame, mudguards',
 'IZPUŠNI GLUŠNIK,REZERVOAR, SEDEŽ': 'exhaust, tank, seat', 'IZPUŠNI GLUŠNIK,REZERVOAR,SEDEŽ': 'exhaust, tank, seat',
 'ZADNJE VILICE,VZMETNI BLAŽILEC,STOJALO': 'swingarm, shock absorber, stand', 'KRMILO,ROČAJI,BOVDEN VLEKI,MERILNIK HITR.': 'handlebar, controls, cables, speedometer',
 'OKVIR, PREDNJI PRTLJAŽNIK': 'frame, front carrier', 'ROČAJI, NOŽNI ZAVORNI VZVOD': 'controls, foot brake lever', 'KRMILO, MERILNIK HITROSTI': 'handlebar, speedometer',
 'POKROVI,NALEPKE': 'covers, decals', 'BLATNIKI': 'mudguards', 'DODATNA OPREMA': 'accessories'}
def slug(s):
    s = s.lower()
    for a, b in (('č', 'c'), ('š', 's'), ('ž', 'z')): s = s.replace(a, b)
    return re.sub(r'[^a-z0-9]+', '_', s).strip('_')[:40]
def norm(pn):
    return re.sub(r'[^0-9A-Z]', '', pn or '')[:6] if pn else ''

def read_tsv(fn):
    rows = []
    for l in open(os.path.join(T, fn), encoding='utf-8'):
        if l.startswith('#') or not l.strip(): continue
        rows.append(l.rstrip('\n').split('\t'))
    return rows

APN6_FICHE = {1: 'apn6_g01_crankcase_fan.jpg', 2: 'apn6_g02_cylinder_piston_crank_clutch.jpg', 3: 'apn6_g03_gearbox.jpg', 4: 'apn6_g04_gearshift.jpg',
 5: 'apn6_g05_kickstart.jpg', 6: 'apn6_g06_magneto_ignition.jpg', 7: 'apn6_g07_carburettor.jpg', 8: 'apn6_g08_exhaust.jpg', 9: 'apn6_g09_frame_mudguards_sidecover.jpg',
 10: 'apn6_g10_tank_seat.jpg', 11: 'apn6_g11_swingarm_shocks_stand.jpg', 12: ['apn6_g12_front_fork_a.jpg', 'apn6_g12_front_fork_b.jpg'],
 13: 'apn6_g13_handlebar_controls_cables.jpg', 14: 'apn6_g14_front_wheel.jpg', 15: ['apn6_g15_rear_wheel_a.jpg', 'apn6_g15_rear_wheel_b.jpg'],
 16: 'apn6_g16_electrics.jpg', 17: 'apn6_g17_tools.jpg'}
APN6_GROUPS = ['OHIŠJE MOTORJA - PUHALO', 'VALJ-BAT-MOTORNA GRED-SKLOPKA', 'MENJALNIK', 'PRETIKALO', 'ZAGONSKA GRED', 'MAGNET', 'UPLINJAČ', 'IZPUŠNI GLUŠNIK',
 'OKVIR-PREDNJI BLATNIK', 'REZERVOAR-SEDEŽ', 'NIHAJNE VILICE-ŠČITNIK-BLAŽILEC-STOJALO', 'PREDNJE VILICE', 'KRMILO-ROČAJI-BOVDENI', 'PREDNJE KOLO', 'ZADNJE KOLO',
 'ELEKTRIČNA OPREMA', 'ORODJE']

catalogues = []
# APN 6
asm = collections.OrderedDict()
for r in read_tsv('pc_apn6_transcription.tsv'):
    g, img, ref, pn, qty, name, flag = (r + [''] * 7)[:7]
    gi = int(g)
    a = asm.setdefault(gi, {'code': f'a_apn6-g{gi:02d}_{slug(GRP_EN.get(APN6_GROUPS[gi-1], APN6_GROUPS[gi-1]))}', 'catalogueCodes': [str(gi)],
        'name': APN6_GROUPS[gi-1], 'name_en': GRP_EN.get(APN6_GROUPS[gi-1]), 'diagrams': (lambda d: d if isinstance(d, list) else [d])(APN6_FICHE[gi]),
        'pdfPages': set(), 'parts': []})
    a['pdfPages'].add(int(img) + 1)
    it = {'ref': ref, 'partNo': pn, 'partNoNorm': norm(pn), 'qty': qty, 'name': name, 'applicability': ['apn_6 (late 12 V / 17 in.)'], 'componentOf': a['code']}
    if flag: it['flag'] = flag
    a['parts'].append(it)
for a in asm.values(): a['pdfPages'] = sorted(a['pdfPages']); a['diagram'] = a['diagrams'][0]
catalogues.append({'id': 'PC-APN6', 'models': {'apn_6': 'single model, no model columns'}, 'assemblies': list(asm.values()),
  'notes': 'Transcribed visually from the 150-dpi page scans (OCR layer unusable). pdfPages = PDF page numbers. Unclear digits flagged in `flag`. Diagrams in fiche/.'})

# APN 6S / Alpino 1998 (OCR + visual applicability for the pages read by eye)
VIS = {}
def vis(page, spec):
    for tok in spec.split(';'):
        tok = tok.strip()
        if not tok: continue
        pns, app = tok.rsplit(':', 1)
        for p in pns.split(','):
            VIS[(page, p.strip())] = app.strip()
vis(29, '223074:A;226664:B;226793:C;226778:D;226684:E;205919,026288,031932,031845,031075,217581,217753,226504,025192,206107,217174,202881,026327,031848,205958,260091,202402,217544,222173,031077:ABCDE;217442,031847:ABCD;226690:E;217452:ABDE;226729:C;226701,208323,222187,026289:E')
vis(31, '217575,217576,219693,030020,217577,217747,227112:ABE;208323,208326,219617,208324,044531,224056,227752,226604,217641,217646,200516,217647,026286,031845,031075:ABCDE;226756,222145,223759,226754,226753,219946,030040,027268,031928,226746,226757:CD')
vis(23, '226727,219589,219582,219593,219594,219595,031930,027057,219596,219871,219872,219873,219874,219583,219598,219626,219625,219624,219585,219584,219780,027064,031075,027083,219587,219588,219590,223026,219591,219592,223025,223027,227328,219623,031073,227324,227326,226662:BCDE;217879,230149:CD;219581,219580:BE')
vis(27, '217748,209712,217749,205316,203706,213280,205315,211697,031932,031845,031075,032027,205896,026288,227149:ABCDE')
vis(41, '219921,219922,222601,222600,201197,202303,222606,222607,027079,222608,222605,222604,217438,217437,214810,213576,205852,222603,200159,223255:ABCDE;226581,205872:BCDE;205014,222936,226430:A;226748,214837,222525:CD;226712,226554,226713,226775:E;222345,044702,227497,217155,213807,044406:CDE')
vis(51, '044701,026289,031845,219048,044443,044413,217121,044698,044416,026288,217753,227699,031932,031075,221582,031909:ABCDE;226488,025195:ABDE;222063,222002,213194,217385,221198,226585,226605,044697:BCDE;222068:A;027257,226741,227101,227102,214657,044693,044432,221863,219552,044689,219551,222515,222516:C')
MODELS6S = {'A': 'APN6S 226 600', 'B': 'APN6S 226 660', 'C': 'ALPINO 226 730', 'D': 'ALPINO 226 740', 'E': 'APN 6 S (PTT) 226 700'}
asm = collections.OrderedDict(); matched = set()
PAGE_GROUP = {5: 'crankcase, fan', 7: 'cylinder, piston, crankshaft, clutch', 9: 'gearbox', 11: 'gearbox / gearshift', 13: 'gearshift / kickstart', 15: 'kickstart / magneto',
 17: 'magneto (6a)', 19: 'magneto (6b, electronic)', 21: 'carburettor Bing 1/12/346 (7a)', 23: "carburettor Dell'Orto SHA 14-12P (7b)", 25: 'intake silencer / air filter',
 27: 'exhaust', 29: 'frame, mudguards', 31: 'fuel tank, seat, decals', 33: 'swingarm, shock absorbers, stand', 35: 'front fork (12a)', 37: 'front fork (12b)', 39: 'front fork (12c)',
 41: 'handlebar, controls, cables, speedometer', 43: 'front wheel', 45: 'front wheel (b)', 47: 'rear wheel', 49: 'rear wheel (b)', 51: 'electrical equipment', 53: 'electrical equipment (b)'}
for r in read_tsv('pc_apn6s_alpino_ocr.tsv'):
    pg, ref, pn, sl, en, sr, flag = (r + [''] * 7)[:7]
    pg = int(pg)
    grp = PAGE_GROUP.get(pg, f'page {pg}')
    a = asm.setdefault(grp, {'code': f'a_apn6s98-p{pg:02d}_{slug(grp)}', 'catalogueCodes': [], 'name': grp, 'pdfPages': [pg],
        'diagram': f'apn6s_alpino_1998 diagram on PDF page {pg-1} (see fiche/apn6s_alpino_1998_*.jpg)', 'parts': []})
    it = {'ref': ref, 'partNo': pn, 'partNoNorm': norm(pn), 'name': sl, 'name_en': en, 'componentOf': a['code'], 'source': 'OCR text layer'}
    if (pg, pn) in VIS:
        it['applicability'] = [MODELS6S[c] for c in VIS[(pg, pn)]]; it['applicabilityCodes'] = VIS[(pg, pn)]; it['applicabilityVerified'] = 'read from page image'
        matched.add((pg, pn))
    else:
        it['applicability'] = 'not captured (OCR drops the X/. model columns); see page image'
    if flag: it['flag'] = flag
    a['parts'].append(it)
unmatched = sorted(k for k in VIS if k not in matched)
for (pg, pn) in unmatched:
    grp = PAGE_GROUP.get(pg, f'page {pg}')
    a = asm.setdefault(grp, {'code': f'a_apn6s98-p{pg:02d}_{slug(grp)}', 'catalogueCodes': [], 'name': grp, 'pdfPages': [pg], 'parts': []})
    a['parts'].append({'ref': '', 'partNo': pn, 'partNoNorm': norm(pn), 'name': '(row read from page image; OCR missed it - name see image)', 'componentOf': a['code'],
                       'applicability': [MODELS6S[c] for c in VIS[(pg, pn)]], 'applicabilityCodes': VIS[(pg, pn)], 'source': 'page image'})
catalogues.append({'id': 'PC-APN6S-ALP', 'models': MODELS6S, 'assemblies': list(asm.values()),
  'notes': 'Rows from the OCR text layer (codes OCR-normalised O->0, l->1; 5 rows flagged ocr-code-check). Model applicability (X/.) read by eye from page images for PDF pages 23, 27, 29, 31, 41, 51 only. Spare-part code = "šifra"; "Šifra modela je napisana na kontrolnem listku".'})

def cat2010(fn, cid, models, prefix):
    asm = collections.OrderedDict()
    for r in read_tsv(fn):
        c, g, pg, ref, pn, name, qty, flags = (r + [''] * 8)[:8]
        a = asm.setdefault(g, {'code': f'a_{prefix}-{slug(GRP_EN.get(g, g))}', 'catalogueCodes': [g], 'name': g, 'name_en': GRP_EN.get(g), 'pdfPages': set(), 'parts': []})
        a['pdfPages'].add(int(pg))
        it = {'ref': ref, 'partNo': pn, 'partNoNorm': norm(pn), 'qty': qty, 'name': name, 'componentOf': a['code'], 'applicability': list(models.values())}
        m = re.match(r'^\d{6}([A-Z]{1,3}\d{0,2})$', pn or '')
        if m: it['finish'] = m.group(1)
        if flags: it['flags'] = flags
        a['parts'].append(it)
    for a in asm.values(): a['pdfPages'] = sorted(a['pdfPages'])
    return {'id': cid, 'models': models, 'assemblies': list(asm.values()),
            'notes': 'Parsed from the born-digital text layer (pdftotext -layout) with _scripts/parse_cat2010.py; qty as printed (some printed quantities look wrong, e.g. VALJ A56 qty 2). Finish suffix: LAK painted (colour to be stated), S91 black, C51 bright chrome, Z51 zinc. "od/do MM.YY" = fitted from/until.'}
catalogues.append(cat2010('pc_alpino_2010.tsv', 'PC-A6G-ALPINO-2010', {'B': 'A6G ALPINO (VIN type = VIN positions 4-11)'}, 'a6g2010'))
catalogues.append(cat2010('pc_hip_hop_2010.tsv', 'PC-A8-HIPHOP-2010', {'A': '241040 A8-HIP HOP PTT'}, 'hiphop2010'))

# cross-reference of shared part numbers
where = collections.defaultdict(set)
for c in catalogues:
    for a in c['assemblies']:
        for p in a['parts']:
            n = p.get('partNoNorm')
            if n and len(n) == 6 and not n.startswith('0'): where[n].add(c['id'])
shared = {n: sorted(v) for n, v in where.items() if len(v) >= 3}
KEYSHARED = {'217575': 'fuel tank (APN 6 = APN 6S = Alpino 2010)', '217748': 'exhaust silencer complete (APN 6 = 6S = Alpino 1998)', '217581': 'plastic side cover',
             '207797': 'rear sprocket Z32', '217442': 'front mudguard', '214810': 'handlebar', '221582': 'voltage regulator', '219999': 'carburettor Bing 1/12/346',
             '207747': 'cylinder head', '207405': 'piston 38 mm', '205611': 'crankshaft', '206068': 'centre stand (painted, low)'}
parts = {'bike': 'Tomos APN family', 'modelYear': 'APN 6 (c.1981-89), APN 6S/Alpino (1998 catalogue), A6G Alpino (2010), A8 Hip Hop PTT (2010)',
  'generated_by': GEN,
  'catalogueSources': [dict(id=k, **SRC[k]) for k in ('PC-APN6', 'PC-APN6S-ALP', 'PC-A6G-ALPINO-2010', 'PC-A8-HIPHOP-2010', 'PC-APN4-4H', 'PC-APN4-OBNOVI', 'PC-COLIBRI-APN4', 'TF-APN6S-EXPL', 'TF-APN4-EXPL')],
  'partNumberConventions': {'format': "6-digit 'šifra'; printed NNN.NNN in 1970s-80s books, NNNNNN later",
     'suffixes_2010': {'1,2...': 'different parts at the same diagram number', 'L': 'painted', 'C': 'chromed', 'G': 'primed (Hip Hop legend)', 'M': 'fits other types',
                       'N': 'unprotected (plastic)', 'P': 'fitted as required (shims)', 'Z': 'interchangeable replacement'},
     'finish_codes_2010': {'LAK': 'painted, state colour', 'GRU': 'primer grey', 'KOM': 'combination', 'M71': 'silver metallic ~RAL 9006', 'S91': 'black ~RAL 9017',
                           'S92': 'matt black ~RAL 9017', 'S01': 'white ~RAL 9003', 'C51': 'bright chrome', 'Z51': 'bright zinc'},
     'painted_vs_primed': 'APN 6: frame 223.078 painted / 223.074 primed; 1998: all frames supplied "GRUNDIRAN" (primed) - colour not in part number',
     'change_notation': "'01/00 do' = fitted until Jan 2000; '11/01 od' = fitted from Nov 2001"},
  'yearDifferences': [
     'APN 6 (late) -> APN 6S model A: same frame 223074 (Bing carb), same tank 217575, side cover 217581, exhaust 217748, head 207747, piston 207405',
     'APN 6S model B (226 660): own frame 226664, Dell\'Orto SHA 14-12P, brake-light switches and stop lamp 222063',
     'Alpino C (226 730): frame 226793, painted tank 226756 + rear tank cover, rear mudguard 226729 (D12), headlamp 226741 with pilot lamp, indicators, speedometer',
     'Alpino D (226 740): frame 226778, Alpino tank, speedometer, no indicators, headlamp 226488',
     'APN 6 S PTT E (226 700): frame 226684, front mudguard 226690, speedometer 226712, APN 6S tank',
     'A6G Alpino 2010: frame 242306LAK, A56 cylinder 233701 + piston A56-B, INEL CDI 12 V 80 W, Dell\'Orto PHVA 14 (233730), silencer 231299, sprockets 12/33, still tank 217575',
     'Hip Hop 2010: frame 241179/241043LAK, front disc D230, 16 in. wheels (tube 3.00/3.25-16), sprockets 12/37, A56 cylinder'],
  'catalogues': catalogues,
  'sharedPartNumbers': {'note': 'part numbers occurring in >=3 of the 4 transcribed catalogues', 'count': len(shared), 'key': KEYSHARED,
                        'list': dict(sorted(shared.items()))}}
tot = {}
for c in catalogues:
    tot[c['id']] = {'assemblies': len(c['assemblies']), 'rows': sum(len(a['parts']) for a in c['assemblies'])}
tot['all_rows'] = sum(v['rows'] for v in tot.values())
tot['apn6s_rows_with_visual_applicability'] = len(VIS)
parts['totals'] = tot
parts['verification'] = {'PC-APN6': 'visual transcription of every list page; 473 rows; digits flagged where unclear', 'PC-APN6S-ALP': 'OCR text, codes spot-checked on 6 pages by eye',
  'PC-A6G-ALPINO-2010/PC-A8-HIPHOP-2010': 'born-digital text layer; parser output spot-checked against the layout text', 'not_transcribed': ['PC-APN4-4H (only tank page read)', 'PC-APN4-OBNOVI', 'PC-COLIBRI-APN4', 'TF-APN6S-EXPL', 'TF-APN4-EXPL']}

# ----------------------------------------------------------------- dimensions.json
def D(key, comp, v, unit, src, note, verified=True, tag=None, tol=None, applies=None):
    e = {'key': key, 'component': comp, 'value': v, 'unit': unit, 'source': {'type': tag or kind_of(src), 'doc': src, 'url': SRC.get(src, {}).get('url'), 'note': note},
         'verified': verified, 'verification': 'quoted from the source page' if verified else 'estimated - see note'}
    if tol is not None: e['tol'] = tol
    if applies: e['applies'] = applies
    return e
LA = 'line drawing on the cover of PC-APN6S-ALP (1998), APN 6S (top figure), right side; image references/apn6s_alpino_1998_catalogue_cover_lineart.jpg (1240x1754 px). Read by eye on a 2x crop. Rear axle ~(217,985) px, front axle ~(627,990) px -> 410 px; scale = 1175 mm / 410 px = 2.87 mm/px. The drawing is not to scale: the front wheel measures ~207 px = ~595 mm vs ~560 mm for a 2 1/2-17 tyre, so expect 5-7 % error.'
dims = [
 D('vehicle.wheelbase', 'vehicle', 1180, 'mm', 'TN-APN6', "p.2 'Medosna razdalja 1180 mm' (6 V / 18 in. APN 6)", applies=['apn_6']),
 D('vehicle.wheelbase', 'vehicle', 1175, 'mm', 'OM-APN6S-ALP', "p.7 'medosna razdalja 1175 mm'", applies=['apn_6s', 'apn_6_alpino_1988']),
 D('vehicle.wheelbase', 'vehicle', 1450, 'mm', 'BR-1976', 'Tricikel table', applies=['tricikel_1976']),
 D('vehicle.length', 'vehicle', 1820, 'mm', 'TN-APN6', 'p.2', applies=['apn_6', 'apn_6s', 'apn_6_alpino_1988']),
 D('vehicle.length', 'vehicle', 1810, 'mm', 'LF-APN4M-1981', 'tech table', applies=['apn_4m_ms']),
 D('vehicle.length', 'vehicle', 1810, 'mm', 'TMS-2015', 'Appendix Table 4: 1810x625x990', applies=['colibri_a_on']),
 D('vehicle.width', 'vehicle', 625, 'mm', 'TMS-2015', 'Appendix Table 4', applies=['colibri_a_on']),
 D('vehicle.height', 'vehicle', 990, 'mm', 'TMS-2015', 'Appendix Table 4', applies=['colibri_a_on']),
 D('vehicle.length', 'vehicle', 1850, 'mm', 'TFW-4L-TECH', 'Dutch 4L: length 1850, width 680, height 1150 (small handlebar)', applies=['related:tomos_4l']),
 D('vehicle.length', 'vehicle', 2350, 'mm', 'BR-1976', 'Tricikel: 2350 x 1000 x 1030, platform 1000x1000', applies=['tricikel_1976']),
 D('vehicle.mass_dry', 'vehicle', 55, 'kg', 'TN-APN6', 'p.2', applies=['apn_6', 'apn_6s', 'apn_6_alpino_1988', 'apn_4', 'apn_4m']),
 D('wheel.front.tyre.size', 'wheel', '2 1/2-18', None, 'TN-APN6', 'p.2', applies=['apn_6']),
 D('wheel.rear.tyre.size', 'wheel', '2 1/2-18', None, 'TN-APN6', 'p.2', applies=['apn_6', 'apn_4']),
 D('wheel.front.tyre.size', 'wheel', '2 1/2-17 33J (226736)', None, 'PC-APN6S-ALP', 'PDF p.43 row 19', applies=['apn_6s', 'apn_6_alpino_1988']),
 D('wheel.rear.tyre.size', 'wheel', '2 3/4-17 38J (226737)', None, 'PC-APN6S-ALP', 'PDF p.49 row 35', applies=['apn_6s', 'apn_6_alpino_1988']),
 D('wheel.front.tyre.size', 'wheel', '2 1/2-17 (044.967); tube 2 3/4-17', None, 'PC-APN6', 'PDF p.35', applies=['apn_6 (late)']),
 D('wheel.tyre.od', 'wheel', 570, 'mm', 'OM-APN4', "p.11 'dinamični premer 570 mm' (2.50-18) - use as photo calibration scale for 18 in. bikes", applies=['apn_4', 'apn_4h', 'apn_6']),
 D('wheel.tyre.od', 'wheel', 560, 'mm', 'derived', '2 1/2-17: 431.8 mm rim + 2 x ~64 mm section height (2.5 in. x ~1.0 aspect) = ~560 mm; not measured', verified=False, tag='derived', tol=15, applies=['apn_6s', 'apn_6_alpino_1988']),
 D('wheel.hub.tube.size', 'wheel', '3.00/3.25-16 tube; front rim 1.85-16', None, 'PC-A8-HIPHOP-2010', 'ZRAČNICA 3.00/3.25-16; KOLO PRED AR-WF-1.85-16', applies=['hip_hop']),
 D('wheel.spokes', 'wheel', '36 per wheel, Ø2.75 x 178 mm (APN 4); 36 spokes 219.462 (APN 6)', None, 'OM-APN4', 'p.11; PC-APN6 PDF p.35', applies=['apn_4', 'apn_6']),
 D('brake.front.drum.diameter', 'brake', 105, 'mm', 'OM-APN4', 'p.11, shoes 25 mm wide; BR-1976 105x25', applies=['apn_4', 'apn_6']),
 D('brake.front.disc.diameter', 'brake', 230, 'mm', 'PC-A8-HIPHOP-2010', 'KOLUT ZAVORNI D230', applies=['hip_hop']),
 D('engine.bore', 'engine', 38, 'mm', 'TN-APN6', 'p.2', applies=['all APN']),
 D('engine.stroke', 'engine', 43, 'mm', 'TN-APN6', 'p.2', applies=['all APN']),
 D('engine.piston', 'engine', 'Ø38 x 55 mm, pin Ø10; oversize Ø38.5 (202420)', None, 'PC-APN6S-ALP', "PDF p.7 'BAT Ø38X55/10 KPL' 207405", applies=['apn_6', 'apn_6s']),
 D('engine.small_end_bush', 'engine', '10 x 14 x 13', 'mm', 'PC-APN6', 'PDF p.7 211.641', applies=['apn_6']),
 D('engine.main_bearings', 'engine', '2 x 17x40x12 (035.074/035070)', 'mm', 'PC-APN6', 'PDF p.7; also A6G 2010 035070', applies=['apn_6', 'apn_6s', 'alpino_45']),
 D('chassis.head.bearing_balls', 'chassis', '42 balls Ø5 mm (044.535) total', None, 'PC-APN6', 'PDF p.29', applies=['apn_6']),
 D('drive.sprocket.front.teeth', 'drive', 12, None, 'OM-APN4', 'p.10', applies=['apn_4', 'apn_4h']),
 D('drive.sprocket.rear.teeth', 'drive', 34, None, 'OM-APN4', 'p.10', applies=['apn_4', 'apn_4h']),
 D('drive.sprocket.front.teeth', 'drive', 13, None, 'PC-APN6', "PDF p.11 'Verižno kolo Z = 13' 207.130", applies=['apn_6']),
 D('drive.sprocket.rear.teeth', 'drive', 32, None, 'PC-APN6', "PDF p.37 'Verižno kolo Z= 32' 207.797; also 6S PDF p.47", applies=['apn_6', 'apn_6s']),
 D('drive.chain.links', 'drive', 94, 'rollers', 'PC-APN6', "PDF p.37 'Veriga - 94 valjčkov' 200.633; 1/2 x 3/16 in.", applies=['apn_6']),
 D('drive.chain.length', 'drive', 1193.8, 'mm', 'derived', '94 x 12.7 mm pitch', verified=False, tag='derived', tol=0, applies=['apn_6']),
 D('drive.sprocket.front.teeth', 'drive', 12, None, 'PC-A6G-ALPINO-2010', 'VERIŽNIK Z12 206303', applies=['alpino_45', 'hip_hop']),
 D('drive.sprocket.rear.teeth', 'drive', 33, None, 'PC-A6G-ALPINO-2010', 'VERIŽNIK Z33 231349', applies=['alpino_45']),
 D('drive.sprocket.rear.teeth', 'drive', 37, None, 'PC-A8-HIPHOP-2010', 'VERIŽNIK Z37 232937', applies=['hip_hop']),
 D('suspension.front.travel', 'suspension', 60, 'mm', 'TN-APN6', 'p.2 (APN 6); APN 4 = 65 (OM-APN4 p.11); 6S/Alpino = 70 (OM-APN6S-ALP p.7)', applies=['apn_6']),
 D('suspension.rear.travel', 'suspension', 60, 'mm', 'TN-APN6', 'p.2 (APN 6, APN 4); 6S/Alpino = 56 (OM-APN6S-ALP p.7)', applies=['apn_6', 'apn_4']),
 D('suspension.rear.shock.length', 'suspension', 298, 'mm', 'PC-A6G-ALPINO-2010', "'VZMETNI BLAŽILEC L=298-črn ščitnik vzmeti' 226601 (eye-to-eye assumed)", applies=['alpino_45']),
 D('lighting.headlight.diameter', 'electrical', 105, 'mm', 'TN-APN6', 'p.2 round headlamp Ø105 (APN 6, APN 4); 6S/Alpino rectangular', applies=['apn_6', 'apn_4']),
 D('controls.speedo_cable.length', 'controls', '700 (Alpino C/D) / 780 (PTT E; A6G 2010) / 900 (Hip Hop)', 'mm', 'PC-APN6S-ALP', 'PDF p.41; A6G 2010; Hip Hop 2010'),
 D('fuel.tank_capacity', 'fuel', 4, 'l', 'TN-APN6', 'p.2 (with reserve); 6S 5.8 / Alpino 4.8 (OM-APN6S-ALP p.7); APN 4 5.5 (OM-APN4 p.11)', applies=['apn_6']),
 # estimated hard points from the 1998 line drawing
 D('chassis.head.angle', 'chassis', 27, 'deg from vertical', 'derived', LA + ' Fork-leg line from ~(540,825) to axle (627,990) px.', verified=False, tag='estimated', tol=3, applies=['apn_6s']),
 D('chassis.swingarm.pivot', 'chassis', {'x_fwd_of_rear_axle': 360, 'z_above_rear_axle': 25}, 'mm', 'derived', LA + ' Pivot read at ~(342,977) px.', verified=False, tag='estimated', tol=40, applies=['apn_6s']),
 D('engine.crank_centre', 'engine', {'x_fwd_of_rear_axle': 575, 'z_above_rear_axle': 35}, 'mm', 'derived', LA + ' Crank centre = centre of the round right-hand cover ~(417,972) px.', verified=False, tag='estimated', tol=40, applies=['apn_6s']),
 D('chassis.head.top', 'chassis', {'x_fwd_of_rear_axle': 915, 'z_above_rear_axle': 525}, 'mm', 'derived', LA + ' Top of head tube ~(536,802) px.', verified=False, tag='estimated', tol=40, applies=['apn_6s']),
 D('seat.top.height', 'seat', 850, 'mm above ground', 'derived', LA + ' Seat top ~y 790 px, axle line ~y 987 px -> 565 mm above axle + ~280 mm axle height.', verified=False, tag='estimated', tol=60, applies=['apn_6s']),
 D('handlebar.top.height', 'controls', 1060, 'mm above ground', 'derived', LA + ' Grip top ~y 722 px.', verified=False, tag='estimated', tol=70, applies=['apn_6s']),
]
dimensions = {'bike': 'Tomos APN family', 'generated_by': GEN,
  'notes': ['Factory sources give no steering-head angle, trail, swingarm length or seat height for any APN model; the estimated entries come from the 1998 catalogue cover line drawing and must be replaced by owner measurements.',
            'Photo calibration: use the 2.50-18 dynamic tyre OD 570 mm (OM-APN4 p.11) for 18 in. bikes (APN 4, APN 6 1981-86) and the wheelbase 1180/1175 mm as a second scale.',
            'All Commons/leaflet photos in references/ are 3/4 views or perspective - not usable for mm/px without a perspective correction; only the 1998 line drawings are near-orthographic.'],
  'entries': dims}
dimensions['totals'] = {'entries': len(dims), 'verified': sum(1 for d in dims if d['verified']), 'estimated_or_derived': sum(1 for d in dims if not d['verified'])}

# ----------------------------------------------------------------- colours.json
colours = {'bike': 'Tomos APN family', 'generated_by': GEN,
 'colourCodeSystem': {'source': 'PC-A8-HIPHOP-2010 front matter (colour table) + PC-A6G-ALPINO-2010 legend',
    'quote': 'Barvna koda / Vrsta zaščite / Barva / Colour / Niansa barve / RAL podobno: LAK vse vse ALL; GRU temeljna siva gray; KOM vse kombin.; M71 kovinska srebrna silver standard 9006; S91 navadna črna black standard 9017; S92 navadna črna black mat 9017; S01 navadna bela white standard 9003; C51 KROMIRANO svetla; Z51 CINKANO svetla',
    'codes': {'M71': {'name': 'silver metallic', 'ral_similar': 'RAL 9006'}, 'S91': {'name': 'black', 'ral_similar': 'RAL 9017'}, 'S92': {'name': 'matt black', 'ral_similar': 'RAL 9017'},
              'S01': {'name': 'white', 'ral_similar': 'RAL 9003'}, 'C51': {'name': 'bright chrome'}, 'Z51': {'name': 'bright zinc plating'}, 'GRU': {'name': 'grey primer'},
              'LAK': {'name': 'painted - colour to be stated on the order'}, 'KOM': {'name': 'combination'}},
    'verified': True, 'note': 'Codes from the 2010 catalogues; no older (1970s-90s) paint codes found. Frame/tank colours of the 1981-1998 bikes are not coded in any catalogue (parts listed as primed "GRUNDIRAN" or "lakiran").'},
 'sources': ['LF-APN6-1986-POSTER', 'LF-AOS-AON', 'PC-APN6', 'PC-APN6S-ALP', 'PC-A6G-ALPINO-2010', 'PC-A8-HIPHOP-2010', 'COMMONS', 'TMS-2015'],
 'modelYearColours': [
   {'model': 'colibri_a_on', 'year': 1972, 'colour': 'red (frame, tank, mudguards, chain guard, fork legs); chrome handlebar; black saddle; silver engine', 'source': 'LF-AOS-AON photo', 'verified': True,
    'note': 'TMS-2015: A-ON "monochrome". Sister A-OS photographed pale green.', 'reference': 'references/colibri_aon_aos_leaflet_p1.jpg'},
   {'model': 'apn_4k_ks', 'year': 1977, 'colour': 'K monochrome; KS two-colour', 'source': 'TMS-2015 Appendix Table 4', 'verified': True, 'note': 'actual colours not named'},
   {'model': 'apn_6', 'year': 1986, 'colour': 'orange-red frame, swingarm and fork legs; black tank with grey "TOMOS" script; black seat; black plastic front mudguard and black side shroud with "APN 6" decal; silver engine/fan cowl; black silencer with chrome end; chrome carrier and handlebar; large rectangular red tail lamp; round headlamp Ø105 with chrome rim',
    'source': 'LF-APN6-1986-POSTER p.1 photo (factory leaflet)', 'verified': True, 'reference': 'references/apn6_1986_leaflet_rightside_colour.jpg'},
   {'model': 'apn_6s / apn_6_alpino_1988', 'year': 1998, 'colour': 'not stated; carrier 226504 painted black ("PRTLAŽNIK-LAK.ČRN"); frames supplied primed; decals APN-6S (227112), ALPINO (226746), ON-OFF-RES (226757)', 'source': 'PC-APN6S-ALP PDF p.29, p.31', 'verified': True},
   {'model': 'alpino_45', 'year': 2010, 'colour': "frame 242306LAK 'OKVIR A6G-ALPINO-PL.R.' (painted, colour to be stated); side shields 231236S91/231237S91 black; cover plate 231245S91 black; silencer heat shield 242153S91 black; handlebar 242199S91 black; carrier 226504 black; wheels 'srebrno' (silver); headlamp brackets 233166 chromed; seat hinges / plate Z51 zinc; mirror black; rear shocks black spring covers", 'source': 'PC-A6G-ALPINO-2010', 'verified': True,
    'note': "'PL.R.' in the frame name not decoded"},
   {'model': 'hip_hop', 'year': 2010, 'colour': 'covers 241056/57/58 LAK (colour to be stated - postal fleets ordered their own colour); footrests painted black; front carrier 241071LAK', 'source': 'PC-A8-HIPHOP-2010', 'verified': True},
 ],
 'observedOnSurvivors': [
   {'model': 'apn_4m', 'colour': 'bright green frame and mudguards, silver-grey tank/leg covers', 'file': 'references/commons/Tomos_APN_4M.JPG', 'licence': 'CC BY-SA 2.5 si, Mich973 (sl.wikipedia)', 'caption': 'TOMOS APN 4M moped (1981 production)'},
   {'model': 'apn_4m_ms', 'colour': 'mid blue, TOMOS tank decal, leg shield', 'file': 'references/commons/Tomos_APN_-_4MS.jpg', 'licence': 'CC BY-SA 4.0, Shabicht'},
   {'model': 'apn_4', 'colour': 'mid blue with panniers and indicators', 'file': 'references/commons/Tomos_APN4.jpg', 'licence': 'CC BY-SA 4.0, Shabicht'},
   {'model': 'apn_4', 'colour': 'pale blue (Colibri APN-4)', 'file': 'references/commons/Tomos_Colibri_APN4.jpg', 'licence': 'CC BY-SA 4.0, Shabicht'},
   {'model': 'apn_6', 'colour': 'silver/white frame with black tank (TOMOS) and black mudguard', 'file': 'references/commons/Tomos_APN_6.jpg', 'licence': 'CC BY-SA 4.0, Shabicht'},
   {'model': 'apn_6_alpino', 'colour': "red frame, black tank with 'Alpino' script, black side panels (file titled 'APN 4 Alpino')", 'file': 'references/commons/Tomos_APN_4_Alpino.jpg', 'licence': 'CC BY-SA 4.0, Shabicht'},
   {'model': 'apn_7', 'colour': "blue frame, chrome tank with TOMOS badge, 'APN 7' decal on side cover; also red and black examples", 'file': 'references/commons/Tomos_APN7.jpg, Tomos_APN_-_7.jpg, Tomos_APN7-1.jpg', 'licence': 'CC0, Shabicht'},
 ],
 'perPartAllocation': {'note': 'which parts carry body colour on the 1986 APN 6 (from the leaflet photo): frame, swingarm, fork sliders (painted/primed pairs 223.085/086, 223.088/089), headlamp brackets (222.531-534 painted/primed). Black: tank 217575, seat, plastic side cover 217581, front mudguard 217442 (plastic), silencer shell. Chrome: handlebar, carrier, rims, spokes.'},
 'nonBodyFinishes': {'engine': 'natural aluminium / silver crankcase and fan cowl', 'exhaust': 'black silencer shell 209.712 with bright end-piece 211.697', 'rims': 'chrome steel (APN 4/6); silver (Alpino 2010)'},
 'decalsAndEmblems': [
   {'part': '217.579', 'text': 'APN 6', 'qty': 2, 'where': 'plastic side cover, both sides', 'source': 'PC-APN6 PDF p.23', 'style': 'white/red lettering on black (leaflet photo)'},
   {'part': '227112', 'text': 'APN-6S', 'models': 'A,B,E', 'source': 'PC-APN6S-ALP PDF p.31'},
   {'part': '226746', 'text': 'ALPINO', 'models': 'C,D', 'source': 'PC-APN6S-ALP PDF p.31'},
   {'part': '226757', 'text': 'ON-OFF-RES.', 'models': 'C,D', 'source': 'PC-APN6S-ALP PDF p.31', 'where': 'by the fuel tap'},
   {'part': '232930', 'text': 'TOMOS', 'qty': 2, 'models': 'A6G Alpino 2010', 'source': 'PC-A6G-ALPINO-2010'},
   {'part': '241065', 'text': 'HIP HOP (kit)', 'source': 'PC-A8-HIPHOP-2010'},
   {'part': '206.717', 'text': 'TOMOS', 'qty': 2, 'models': 'APN 4/4H tank, plus trim strips 200.957/200.959', 'source': 'PC-APN4-4H flipbook p.41'}],
 'notes': ['No factory colour charts or paint codes for 1972-1998 were found; colours of those years come from factory photos only.',
           'Survivor photos may be repainted; they show which colours exist, not which were factory options.']}
colours['totals'] = {'modelYearEntries': len(colours['modelYearColours']), 'survivorObservations': len(colours['observedOnSurvivors']),
                     'colourCodes': len(colours['colourCodeSystem']['codes']), 'decals': len(colours['decalsAndEmblems'])}

for name, obj in (('service-data.json', svc), ('parts.json', parts), ('dimensions.json', dimensions), ('colours.json', colours)):
    with open(os.path.join(BASE, name), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1, default=lambda o: sorted(o) if isinstance(o, set) else str(o))
    print(name, json.dumps(obj.get('totals'), ensure_ascii=False))
print('unmatched visual rows', len(unmatched))
