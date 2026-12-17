import json, sys, collections
sys.path.insert(0, '_scripts')
from facts import FACTS, DOCS
MEMBERS = ['colibri_14v','colibri_14vn_14','colibri_14tl','colibri_14tls','tomos_14tlc','tomos_14tl_1980','colibri_15_touring_sport','colibri_15tl','colibri_15sl','colibri_15slh','tomos_15_sprint','tomos_15slc','tomos_ptt_77','tomos_90_electronic','nl_4l','st50_nl']
DIM_PREFIX = ('vehicle.', 'chassis.', 'wheel.', 'suspension.', 'brake.', 'drawing.')
def entry(f):
    d = DOCS[f['source']['doc']]
    e = dict(key=f['key'], models=f['models'], value=f['value'] if not isinstance(f['value'], str) or f['unit'] else None,
             unit=f['unit'], tag=d['type'], verified=f['verified'], confidence=f['confidence'],
             source=dict(type=d['type'], doc=f['source']['doc'], title=d['title'], url=d.get('url'), file=d.get('file'), loc=f['source']['loc'], quote=f['source']['quote']))
    if isinstance(f['value'], str) and not f['unit']:
        e['value_text'] = f['value']
    if f.get('tol') is not None: e['tol'] = f['tol']
    if f.get('note'): e['note'] = f['note']
    if f.get('variant'): e['variant'] = f['variant']
    return e
# TMS Table 3 rows as compact per-model secondary facts
TMS = [
 ('colibri_14v',1969,'2 (2.7)',None,4,'magneto 6V/17W','105 drum','steel sheet','18x2.5','64 wet','1850x650x960',65,'tank 13 l'),
 ('colibri_14vn_14',1971,'2.6 (3.5)',None,4,None,'105',None,'23"x2.5" (sic)','64 wet','1810x660x960',68,'tank 13 l'),
 ('colibri_14vn_14',1971,'2.6 (3.5); 3 (4.2) from 1972',None,4,None,'105',None,'18x2.5','60 dry','1850x650x1020','68 (72)','Colibri 14 row; tank 11 l'),
 ('colibri_15_touring_sport',1971,'3 (4.2)',None,5,None,'105',None,'18x2.5','61 dry','1850x610x960',76,'15 Touring row; 11 l'),
 ('colibri_15_touring_sport',1971,'3.9 (5.3)',None,5,None,'140/125',None,'18x2.5','65 wet','1850x610x960',80,'15 Sport row; new forks, handlebar, headlight, open chain guard'),
 ('colibri_14tl',1973,'3 (4.2)',6500,4,None,'105',None,'18x2.5','61 dry','1850x650x1020',72,'2.4 l/100 km; load 160 kg'),
 ('colibri_14tls','1973-77','3 (4.2)',6500,'5 (sic; factory docs: 4)',None,'105',None,None,'65','1850x650x1020',72,'2.2 l/100 km; leg shield'),
 ('colibri_15tl',1973,'3 (4.2)',6500,5,None,'105',None,None,'61 dry','1850x610x950',78,None),
 ('colibri_15sl','1973-77','4.4 (6)',8200,5,None,'140/125',None,'18x2.5','65','1850x610x960',85,'2.8 l/100 km; load 150 kg'),
 ('colibri_15slh',1974,'4.4 (6)',8200,5,None,'140/125',None,None,'73','L 1850',85,'semi-rise bars, mirror, panniers, backrest'),
 ('tomos_14tlc','1974-76','3 (4.2)',None,4,'magneto 6V/20-15W','136 drum','tubular','16x2.75','63','1850x650x1020',72,'load 160 kg'),
 ('tomos_15_sprint','1975-76','4.4 (6)',None,5,'electronic 6V 25/18W','136','tubular','16x2.75','67 dry','1850x610x930',85,'11 l'),
 ('tomos_ptt_77',1977,'3 (4.2)',None,4,'magneto 6V/20W','136','steel sheet','18x2.5','75 dry','1850x810x980',65,'5.5 l APN tank; load 155'),
 ('tomos_90_electronic','1976-77','6.6 (9)',7500,5,'thyristor 6V 25/20W','140/125','tubular','17x2.75','70 dry','1880x800x980',100,'90 cc 48x48; 3.7 l/100; load 160; 11.6 l'),
 ('tomos_14tl_1980',1980,'3 (4.2)',None,4,'magneto 12V/50W','105','tubular','16x2.75','62 dry','1850x650x1020',72,None),
 ('tomos_15slc',1981,'4.4 (6)',None,5,'magneto 12V/50W','140/125','tubular','16x2.75','65 dry','1850x650x1020',85,'headlight 130 mm; forks/tank/engine as 15 SL'),
]
tms_rows = [dict(model=r[0], year=r[1], power_kW_KM=r[2], rpm=r[3], gears=r[4], ignition=r[5], brakes_mm=r[6], frame=r[7], tyres=r[8], weight_kg=r[9], LxWxH_mm=r[10], vmax_kmh=r[11], extras=r[12]) for r in TMS]
TMSsrc = dict(type='secondary', doc='TMS', title=DOCS['TMS']['title'], url=DOCS['TMS']['url'], loc='PDF pp.72-73 (Appendix Table 3)', note='read from page images; values as printed; conflicts with factory docs flagged in entries')
dims, serv = [], []
for f in FACTS:
    (dims if f['key'].startswith(DIM_PREFIX) else serv).append(entry(f))
def tot(lst):
    c = collections.Counter(e['tag'] for e in lst)
    cov = collections.Counter(m for e in lst for m in e['models'])
    return dict(entries=len(lst), bySourceType=dict(c), verifiedTrue=sum(e['verified'] for e in lst), verifiedFalse=sum(not e['verified'] for e in lst), perModel={m: cov.get(m, 0) for m in MEMBERS})
notes = ['entry = {key, models[], value|value_text, unit, tag, verified, confidence, source{type,doc,title,url,file,loc,quote}}; DATA-MODEL fact record {v,unit,src,tag,verified} maps value->v, source->src',
 'verified=true: value read by this task directly from the cited factory page image (or TMS table image); verified=false: OCR text layer, community transcription (4L) or drawing estimate',
 'page numbers "p.N" for dvotaktol manuals = printed page; file NNN.jpg in raw/dvotaktol/<slug>/ is the flipbook page image',
 'conflicts are kept as separate entries and explained in note; see VERIFICATION.md',
 'st50_nl: no data beyond the image-only ST50 parts catalogue (raw/dvotaktol/katalog-st50, not transcribed) - treat as nl_4l derivative until read']
json.dump(dict(family='Tomos Colibri 14 / 15 new generation, Sprint, 90 Electronic, Dutch 4L (1969-1983)', members=MEMBERS, notes=notes, entries=dims, tmsTable3=dict(source=TMSsrc, rows=tms_rows), totals=tot(dims)), open('dimensions.json','w'), indent=1, ensure_ascii=False)
json.dump(dict(family='Tomos t14_t15', members=MEMBERS, notes=notes+['2-stroke port timing: NOT found in any public factory document (gap)'], entries=serv, totals=tot(serv)), open('service-data.json','w'), indent=1, ensure_ascii=False)
print('dims', tot(dims)['entries'], 'serv', tot(serv)['entries'])
# verify-t14_t15: annotate every entry with verification{status, method}
exec(open('_scripts/verify_apply.py').read())
