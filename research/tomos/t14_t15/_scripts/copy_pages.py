import sys, os, glob, json
from PIL import Image
R = 'raw/dvotaktol/'
def save(src, dst, maxside):
    im = Image.open(src); im.load()
    if im.mode not in ('RGB', 'L'): im = im.convert('RGB')
    s = maxside / max(im.size)
    if s < 1: im = im.resize((round(im.size[0]*s), round(im.size[1]*s)), Image.LANCZOS)
    im.save(dst, 'JPEG', quality=80, optimize=True)
    return dict(file=dst, src=src, size=im.size)
idx = []
manuals = {'om14vn': 'navodila-za-uporabo-in-vzdrzevanje-tomos-colibri-14-vn', 'om14tls': 'navodila-za-uporabo-in-vzdrzevanje-14tls-14tlc-apn4-apn4H',
           'omc15': 'navodila-za-uporabo-in-vzdrzevanje-motornega-kolesa-Colibri-15', 'om15sl': 'navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-colibri-15-sl',
           'omsprint': 'navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-sprint', 'tn14m_15slc': 'tehnicno-navodilo-tomos-14-m-15-slc'}
for k, d in manuals.items():
    for f in sorted(glob.glob(R + d + '/*.jpg'))[:14]:
        idx.append(dict(kind='page', doc=k, **save(f, f'pages/{k}_{os.path.basename(f)}', 1500)))
for k, d in {'e90_wiring_battery': 'elektroshema-tomos-90-electronic-izvedba-z-akumulatorjem', 'e90_wiring_drycell': 'elektroshema-tomos-90-electronic-izvedba-s-suho-baterijo'}.items():
    for f in sorted(glob.glob(R + d + '/*.jpg')):
        idx.append(dict(kind='page', doc=k, **save(f, f'pages/{k}.jpg', 2000)))
for f in sorted(glob.glob('raw/tomosforum/Werkplaatsboek_4l_*.jpg') + glob.glob('raw/tomosforum/4l_onderhoud*')):
    idx.append(dict(kind='page', doc='4l_community_scan', **save(f, 'pages/4l_' + os.path.splitext(os.path.basename(f))[0].lower() + '.jpg', 1500)))
for f in ['raw/render/tms-72.png', 'raw/render/tms-73.png']:
    idx.append(dict(kind='page', doc='tms_table3', **save(f, 'pages/' + os.path.basename(f)[:-4] + '_table3.jpg', 1800)))
refs = {'brochure1976': 'brosura-tomos-1976', 'poster_90e': 'poster-tomos-90-electronic', 'poster_sprint': 'poster-tomos-sprint-electronic',
        'leaflet_c15sport': 'colibri-15-sport', 'leaflet_c15_14touring': 'letak-colibri-15-14-touring', 'leaflet_15sl_1973': 'letak-colibri-15-sl',
        'leaflet_metalia1973': 'letak-metalia-commerce-tomos-1973', 'ad_colibri14v': 'tomos-koper-moped-colibri-14V-reklama', 'calendar1971': 'tomos-koledar-1971'}
for k, d in refs.items():
    for f in sorted(glob.glob(R + d + '/*.jpg')):
        idx.append(dict(kind='reference', doc=k, **save(f, f'references/{k}_{os.path.basename(f)}', 1600)))
draw = {'drawing_colibri15_om_005.jpg': R + manuals['omc15'] + '/005.jpg', 'drawing_14m_15slc_tn_005.jpg': R + manuals['tn14m_15slc'] + '/005.jpg',
        'drawing_sprint_om_007.jpg': R + manuals['omsprint'] + '/007.jpg', 'grid_colibri15_om_005.jpg': 'raw/render/g_c15.jpg', 'grid_tn_005.jpg': 'raw/render/g_tn5.jpg'}
for n, f in draw.items():
    idx.append(dict(kind='reference', doc='calibration', **save(f, 'references/' + n, 2000)))
for f in sorted(glob.glob('raw/tomosforum/Tomos_4l_opgewerkt_*.jpg')):
    idx.append(dict(kind='reference', doc='4l_restored_community', **save(f, 'references/' + os.path.basename(f).lower(), 1600)))
json.dump(idx, open('pages_references_index.json', 'w'), indent=1)
print(len([i for i in idx if i['kind']=='page']), len([i for i in idx if i['kind']=='reference']))
