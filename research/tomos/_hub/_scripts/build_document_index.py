"""Build research/tomos/_hub/document-index.json from the hub's raw index captures.
Run: python3 -I build_document_index.py <hub_dir>   (reads <hub_dir>/raw/*, never executes downloaded content)
"""
import json, os, re, sys, urllib.parse
hub = sys.argv[1]; raw = os.path.join(hub, 'raw')
docs = []
def add(**k):
    k.setdefault('access', 'public, no login'); k.setdefault('licence', 'none stated (factory copyright, Tomos d.o.o. defunct 2019); research use, do not redistribute')
    docs.append(k)

# 1. obnovi.si factory parts catalogues (Slovenian "Katalog rezervnih delov")
fam = {'14TL ':'14tl','14TL 15TL 14TLS':'14tl','15 SLC':'15slc','90 Electronic':'90-electronic','A3 SL L S':'automatic-a3','A35S A35L A35SL':'automatic-a35',
       'A3MS A3ML':'automatic-a3','Alpino':'alpino','APN4':'apn4','APN6':'apn6','APN6S Alpino':'apn6','ATX 50C':'atx50','BT 50 S':'bt50','Colibri 15':'colibri-15',
       'Colibri A5':'colibri-a5','Colibri T12 T12N':'colibri-t12','CTX 80':'ctx80','Flexer 25 XL':'flexer','Hip Hop':'hip-hop','Racing':'racing','Sprint Targa Targa':'sprint-targa',
       'Youngster':'youngster','Umo 04 1987':'(stationary engine UMO 04)'}
for line in open(os.path.join(raw, 'obnovisi', 'heads.tsv'), encoding='utf-8'):
    p = line.split('\t')[0]
    name = urllib.parse.unquote(p).split('Tomos ', 1)[1][:-4]
    size = re.search(r'content-length: (\d+)', line); size = int(size.group(1)) if size else None
    f = fam.get(name, '(outboard motor)' if 'izvenkrm' in name else None)
    add(title=f'Katalog rezervnih delov Tomos {name.strip()}', type='parts-catalogue', lang='sl (+ multilingual tables typical of Tomos catalogues; verify)', year=None,
        family=f, url='https://obnovi.si' + p, bytes=size, holder='obnovi.si (Slovenian Tomos parts shop)', format='PDF scan',
        status='to-fetch by family researcher', note='Listed on https://obnovi.si/sl-si/information/katalogi-rezervnih-delov ; HEAD 200 checked 2026-12-17')

# 2. tomosforum.nl wiki PDFs (Dutch community wiki)
wf = {'APN_4':'apn4','APN_6':'apn6','ATX':'atx50','BT_50_N':'bt50','BT_50_S':'bt50','Colibri_ATM':'colibri-atm','Colibri_T12':'colibri-t12','Flexer':'flexer',
      'Instruction_manual_AT50':'at50/atx50','TX_50':'tx50','Tomos3_':'(outboard T3)','Tomos_A3_werk':'automatic-a3','Workshopmanual_NTX':'at50/bt50/atx50/ntx50'}
types = {'Exploded':'parts-catalogue (exploded views + part numbers)','Instruction':'owner-manual','werkplaats':'workshop-manual','Workshop':'workshop-manual'}
for x in json.load(open(os.path.join(raw, 'tomosforum', 'allimages_full.json'))):
    if x['mime'] != 'application/pdf': continue
    f = next((v for k, v in wf.items() if x['name'].startswith(k)), None)
    t = next((v for k, v in types.items() if k.lower() in x['name'].lower()), 'other')
    note = 'Wiki upload ' + x['timestamp'][:10]
    if x['name'] == 'APN_6_Exploded_V.pdf':
        note += '; checked: 42 pages, cover "TOMOS APN 6 S (227.110) REZERVNI DELI", watermark www.obnovi-si.si'
    add(title=x['name'], type=t, lang='see document', year=None, family=f, url=x['url'], bytes=x['size'], holder='tomosforum.nl wiki (MediaWiki)',
        format='PDF', status='to-fetch by family researcher', note=note)
# image-page manuals on the wiki (series of JPG/GIF pages)
series = {'Alles_over_4L':('4L "Alles over uw bromfiets" booklet (NL)','4l','owner/workshop booklet'),
          'Tomos_bedienings_en_onderhoudshandleiding':('Tomos bedienings- en onderhoudshandleiding (NL)','see wiki page','owner-manual'),
          'Tomos_streetmate_parts_manual':('Streetmate parts manual','streetmate','parts-catalogue'),
          'A35p':('A35 werkplaatshandleiding pages','automatic-a35','workshop-manual'),
          'Werkplaatsboek_4l':('4L werkplaatsboek (NL)','4l','workshop-manual'),
          'Tomos_buitenboord_motor_tomos3':('Tomos 3 outboard manual pages','(outboard T3)','workshop-manual'),
          'Tomos_streetmate_workshop_manual':('Streetmate workshop manual','streetmate','workshop-manual'),
          'Tomosrevivalom':('Revival owner manual pages','revival','owner-manual'),
          'Onderdelen_catalogus_Tomos_AT50_Pagina':('Onderdelen catalogus Tomos AT50 (NL)','at50','parts-catalogue'),
          '4l_exploded_view':('4L exploded views + technische gegevens','4l','parts-catalogue (exploded views)'),
          'Tomos_revival_2003_exploded_view':('Revival 2003 exploded view','revival','parts-catalogue (exploded views)'),
          '4l_onderhoud_en_bediening':('4L onderhoud en bediening (NL)','4l','owner-manual')}
imgs = json.load(open(os.path.join(raw, 'tomosforum', 'allimages_full.json')))
for pre, (title, f, t) in series.items():
    n = [x for x in imgs if x['name'].startswith(pre)]
    if n:
        add(title=title, type=t, lang='nl/en (see pages)', year=None, family=f, url='https://wiki.tomosforum.nl/index.php?title=Speciaal:Bestanden (prefix ' + pre + ')',
            bytes=sum(x['size'] for x in n), holder='tomosforum.nl wiki', format=f'{len(n)} page images', status='to-fetch by family researcher', note='image series, list in raw/tomosforum/allimages_full.json')

# 3. dlib.si factory brochures (Koper central library collection of Tomos printed ephemera)
vehicle_ids = {'IMG-0MZHJFCF':'range brochure 1976 (APN 4/4H/4K, 14 TLS/TLC, 15 SL, Sprint, 90 Electronic, Automatic, Cross 50) sr-hr',
 'IMG-16W0GYAI':'Automatic 3 ML (EN) 1984','IMG-2F0YMPIT':'Automatic 3 MS (EN) 1986','IMG-5BETKIIO':'Automatic A3 range (IT) 1987','IMG-ARV7CDV6':'Snorfiets A3 DG Disco / A3 B / ATX (NL) 1989',
 'IMG-DXZFWZHH':'Cross 50 / Junior (sr-hr/sl) 1978','IMG-EPZCKUKE':'Colibri (A5, Giugiaro design) (sl) 1989','IMG-EZHDOCW8':'Sa Tomosom na Arktik (Colibri T-12 expedition) 1968',
 'IMG-FLKE8JYG':'BT 50 (sr-hr) 1985','IMG-HVEFETHT':'Automatic 3 MS (EN) 1986','IMG-JPJBJ5MM':'unnamed 1992 (no OCR text)','IMG-L8UX2CV6':'Tomos razno / service network 1966',
 'IMG-MJEO4GJE':'Cross 50 Junior launch 1973','IMG-MN9BGCRL':'Tomos vozila: APN 4 M / 4 MS (sl) 1981','IMG-NDHROROQ':'Automatic 3 M (EN) 1984','IMG-OARWCZET':'Automatic 3 ML (EN) 1987',
 'IMG-PMBP4IWB':'Automatic 3 MS (EN) 1984','IMG-RKFMUU9N':'Automatic range (IT) 1987','IMG-SIPK2BWW':'Automatic 3 ML (EN?) 1986','IMG-TRJJISDI':'APN 6 leaflet (sl) 1986, print code T-01-038-SL',
 'IMG-VCL7IJQH':'Tomos 14 TL (sl/sr-hr) 1980','IMG-WXYNCRAW':'BT 50 S + ATX 50 C (sl) 1988','IMG-X3F9TXED':'Motorno kolo PTT \'77 (sl/sr-hr) 1977'}
fmap = {'IMG-0MZHJFCF':'(range)','IMG-16W0GYAI':'automatic-a3','IMG-2F0YMPIT':'automatic-a3','IMG-5BETKIIO':'automatic-a3','IMG-ARV7CDV6':'automatic-a3/atx50','IMG-DXZFWZHH':'cross-50',
 'IMG-EPZCKUKE':'colibri-a5','IMG-EZHDOCW8':'colibri-t12','IMG-FLKE8JYG':'bt50','IMG-HVEFETHT':'automatic-a3','IMG-MJEO4GJE':'cross-50','IMG-MN9BGCRL':'apn4','IMG-NDHROROQ':'automatic-a3',
 'IMG-OARWCZET':'automatic-a3','IMG-PMBP4IWB':'automatic-a3','IMG-RKFMUU9N':'automatic-a3','IMG-SIPK2BWW':'automatic-a3','IMG-TRJJISDI':'apn6','IMG-VCL7IJQH':'14tl','IMG-WXYNCRAW':'bt50/atx50','IMG-X3F9TXED':'ptt-77'}
for d in json.load(open(os.path.join(raw, 'dlib_index.json'))):
    if d['id'] not in vehicle_ids and d['id'] not in ('DOC-8N2BUC8S', 'IMG-028UZ8SS', 'IMG-EDGTXJNA', 'IMG-HEVSPKIO', 'IMG-MS35Y7X8'): continue
    pdf = next((s for s in d['streams'] if s.endswith('/PDF')), None)
    size = next((f for f in d['files'] if 'PDF' in f), None)
    if d['id'] == 'DOC-8N2BUC8S':
        add(title='Brovinsky, B. (2015) Motorcycles from Koper: an overview of the development of the Slovenian motorcycle industry (TMS permanent exhibition). ISBN 978-961-6464-45-1', type='history-book (with model spec tables)',
            lang='en', year=2015, family='(all)', url='https://www.dlib.si/details/URN:NBN:SI:DOC-8N2BUC8S', bytes=None, holder='Technical Museum of Slovenia, via dLib.si', format='PDF ' + (size or '') + ' + OCR TXT',
            status='TXT downloaded to _hub/raw/dlib_txt/DOC-8N2BUC8S.txt (also in research/tomos/raw/dlib by the lineup task)', access='public, free (dLib "Prost dostop")', licence='(c) TMS; free online access, no reuse licence stated')
        continue
    add(title=f"dLib '{d['title']}' - {vehicle_ids.get(d['id'], 'poster/photo record, no file')}", type='factory brochure/leaflet' if d['files'] else 'poster/photo record (catalogue entry only, no file online)',
        lang='see title', year=d['year'], family=fmap.get(d['id'], {'IMG-028UZ8SS':'cross-50','IMG-EDGTXJNA':'(range poster)','IMG-HEVSPKIO':'at50','IMG-MS35Y7X8':'colibri-a5'}.get(d['id'])),
        url='https://www.dlib.si/details/URN:NBN:' + 'SI:' + d['id'], pdf_stream=('https://www.dlib.si/stream/' + pdf) if pdf else None, bytes=None, holder=(d['izvor'] or '') ,
        format=('PDF ' + size) if size else 'none online', status='OCR TXT downloaded to _hub/raw/dlib_txt/' + d['id'] + '.txt' if d['files'] else 'metadata only',
        access='public, free ("Prost dostop"); stream needs a session cookie from the details page', licence='none stated; dLib terms of use')

# 4. Wayback copies of official tomos.si downloads (2016-2018 "Prenosi" page)
for line in open(os.path.join(raw, 'wayback', 'cdx_pdf_tomos.si.txt')):
    u, ts, ln = line.split()
    if 'wp-content' not in u: continue
    name = u.split('/')[-1].split('?')[0]
    t = 'parts-catalogue' if re.search(r'spare|catal|RACING|HIP-HOP|Alpino|TT50|KATALOG-RD', name, re.I) else ('owner-manual' if re.search('NITRO-web|TWISTER-web', name) else 'press/brochure')
    if 'KATALOG-2016' in name or 'E-lite-Catalogue' in name: t = 'product brochure (range)'
    if re.search('TEST|Menetproba|Telegraph|Alpen|MSL|magazin|Scooterxpress|AM_2011|twister-125.pdf', name): t = 'press article'
    add(title='tomos.si Prenosi: ' + name, type=t, lang='see document', year=int(ts[:4]), family=None, url=f'https://web.archive.org/web/{ts}/{u}', bytes=int(ln) if ln.isdigit() else None,
        holder='Tomos d.o.o. official site (archived by the Wayback Machine)', format='PDF', status='to-fetch by family researcher (late models 2009-2018)', access='public via web.archive.org')
for line in open(os.path.join(raw, 'wayback', 'cdx_pdf_tomosusa.com.txt')):
    u, ts, ln = line.split()
    add(title='Tomos USA ' + u.split('/')[-1], type='product brochure (US range)', lang='en', year=int(ts[:4]), family='(US range)', url=f'https://web.archive.org/web/{ts}/{u}', bytes=int(ln),
        holder='Tomos USA (archived)', format='PDF', status='to-fetch', access='public via web.archive.org')

# 5. Others found by hand
other = [
 dict(title='Tomos A3 Engine Repair Manual (Bullet/Silver Bullet 1979-83, US)', type='workshop-manual', lang='en', family='automatic-a3', url='http://www.luckymopedmanuals.com/manuals/tomos/TomosA3EngineRepairManual.pdf', bytes=6154951, holder='Lucky 2 Strokes (US dealer) free manuals'),
 dict(title='Tomos Bullet Owners Manual (1989-91 Bullet/Golden Bullet, US)', type='owner-manual', lang='en', family='automatic-a3', url='http://www.luckymopedmanuals.com/manuals/tomos/TomosBulletOwnersManual.pdf', bytes=1716290, holder='Lucky 2 Strokes'),
 dict(title='Tomos Moped Advertisements (collected US ads)', type='advertising', lang='en', family='(US range)', url='http://www.luckymopedmanuals.com/manuals/tomos/TomosMopedAdvertisements.pdf', bytes=5413179, holder='Lucky 2 Strokes'),
 dict(title='Tomos Targa / Targa LX Spare Parts catalogue (1996-97, US)', type='parts-catalogue', lang='en', family='sprint-targa', url='http://www.luckymopedmanuals.com/manuals/tomos/TomosTargaSpareParts.pdf', bytes=3250441, holder='Lucky 2 Strokes'),
 dict(title='Tomos Colibri / A35 workshop manual (Tomos Koper, EN; 1977mopeds.com stamp)', type='workshop-manual', lang='en', family='automatic-a35/colibri-a5', url='https://archive.org/download/manualzilla-id-6026062/6026062.pdf', bytes=12165285, holder='Internet Archive (manualzilla mirror)'),
 dict(title='Tomos Streetmate A52/A55 Information and Tuning Manual (community)', type='tuning-guide (community)', lang='en', family='streetmate', url='https://www.tomosforum.nl/uploads/Pim/Tomos_Streetmate_A55_-_Information_and_Tuning_Manual.pdf', bytes=652823, holder='tomosforum.nl'),
 dict(title='Haynes: Tomos A3K, A3M, A3MS & A3ML Mopeds Owners Workshop Manual (Shoemark/Churchill) ISBN 9781850108252', type='workshop-manual (third-party)', lang='en', family='automatic-a3', url='https://archive.org/details/tomosa3a3ma3msa30000pete', bytes=None, holder='Internet Archive lending library', access='LOGIN REQUIRED (controlled lending) - not used', licence='(c) Haynes'),
 dict(title='Tomos product catalogue NL 2011/2012 (Katalog_NL_2011_LR.pdf)', type='product brochure (range)', lang='nl', family='(NL range 2011-12)', url='https://web.archive.org/web/2014/http://admin.tomos.si/static//Content/DownloadItem/Katalog_NL_2011_LR.pdf', bytes=None, holder='tomos.si/nl/download (archived)'),
 dict(title='Tomos brochure 2012 (IT price-list attachment)', type='product brochure (range)', lang='it', family='(range 2012)', url='https://asset.moto.it/pricelist/moto/1eb4e33eec6795e3450b97a72b9ce4e8/brochure_tomos_2012.pdf', bytes=None, holder='moto.it'),
 dict(title='Zagradnik, M. (1986) Tehnicna dokumentacija delovne organizacije Tomos Koper. Arhivi IX (1986) 1-2, pp. 12-14', type='archival study (describes the factory drawing archive)', lang='sl (de/it summary)', family='(all)', url='https://www.arhivsko-drustvo.si/wp-content/uploads/Arhivi_p/Arhivi_1986_1-2.pdf', bytes=5344321, holder='Arhivsko drustvo Slovenije', status='downloaded: _hub/raw/arhivi1986/'),
 dict(title='ManualsLib Tomos list: A3 E Golden Bullet OM (26/25 pp), A35 WM (45/52 pp), A3 1988 WM (31 pp), AT50/ATX50/BT50/NTX50 WM (63 pp), Classic XL 45 UM (86), Nitro 50 UM (116), Revival UM (26), Flexer 45 UM (22), T-3/T-4 outboard WM (66)', type='mixed (viewer pages, PDF download behind a form)', lang='en/multi', family='(several)', url='https://www.manualslib.com/brand/tomos/', bytes=None, holder='ManualsLib', access='public viewer; download needs a captcha form - view only'),
]
for o in other:
    o.setdefault('status', 'to-fetch by family researcher'); o.setdefault('year', None); o.setdefault('format', 'PDF')
    add(**o)
json.dump({'generated_by': 'research/tomos/_hub/_scripts/build_document_index.py', 'date': '2026-12-17', 'count': len(docs), 'documents': docs},
          open(os.path.join(hub, 'document-index.json'), 'w'), indent=1, ensure_ascii=False)
import collections
print(len(docs)); print(collections.Counter(d['type'].split(' (')[0] for d in docs).most_common())
