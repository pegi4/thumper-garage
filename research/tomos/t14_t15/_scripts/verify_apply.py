"""verify-t14_t15 (adversarial verification, 2026-12-17).
Adds a `verification` object to every entry of dimensions.json and service-data.json.
build_data.py runs this at the end. To run it on its own: python3 -I _scripts/verify_apply.py (cwd research/tomos/t14_t15).
Status values:
  verified       - the verifier re-read the cited page image and the value, models and quote match
  verified-ocr   - the verifier re-read the cited OCR text (dLib) - no local page image to read the digits from
  corrected      - the verifier changed the value, models, source or loc (see note, prefixed "verify-t14_t15:")
  added          - the verifier added this row from a page image
  community-text - the verifier re-read the community transcription (WIKI4L); not a factory document
  unverifiable   - estimate or catalogue OCR that was not re-measured / not on a checked page
"""
import json

DATE = '2026-12-17'
IMG = {
    'OM14TLS': 'raw/render/14tls_p6_7.jpg, 14tls_p8_9.jpg, 14tls_p10.jpg',
    'OM14VN': 'raw/render/14vn_p4_5.jpg, 14vn_p6_7.jpg',
    'OMC15': 'raw/render/c15om_p4_5.jpg; OM15SL raw/render/15sl_p5_6.jpg, 15sl_p7_8.jpg (same text)',
    'OM15SL': 'raw/dvotaktol/navodilo-za-uporabo-in-vzdrzevanje-motornega-kolesa-tomos-colibri-15-sl/003.jpg (Dodatek 15 SLC); raw/render/15sl_p5_6.jpg, 15sl_p7_8.jpg',
    'OMSPRINT': 'raw/render/sprint_p4_5.jpg',
    'TN14M': 'raw/render/tn_p3.jpg (printed p.4)',
    'LF15SL73': 'raw/render/15sl_leaf_34.jpg',
    'TMS': 'raw/render/tms-72.png, tms-73.png',
    'LFC15T': 'references/leaflet_c15_14touring_004.jpg, _005.jpg',
    'PC15SLC80': 'raw/render/PC15SLC80/p-46.png, p-48.png',
    'PCE90': 'raw/render/PCE90/p-26.png, p-56.png',
}
# Per-entry remarks (key, doc) -> extra note. Kept short; the full log is VERIFICATION.md.
REMARK = {
    ('chassis.frame', 'OMSPRINT'): 'quote is the Sprint manual; tube frame of 14 TLC and 90 E is in BR1976, of 14 TL 1980 in LF14TL80 ("lahki cevni konstrukciji"), of 15 SLC in the OM15SL Dodatek ("cevni okvir") - all re-read',
    ('engine.cylinder_material', 'OM14TLS'): 'quote verified; the reading "SL = siva litina (grey cast iron)" is an interpretation, not printed',
    ('engine.scavenging', 'OM14TLS'): 'quote verified ("z vzratnim tokom izplakovanja" = reverse/loop scavenging); "piston-port" is an interpretation, not printed',
    ('gearbox.oil', 'OMC15'): '400 cm3 printed for every listed model; the SAE 30 grade is printed only in OMC15 and LFPTT77',
    ('vehicle.mass', 'TN14M'): '14 TL 1980 value is the 14 M column; LF14TL80 and TMS also give 62 kg for the 1980 14 TL',
    ('vehicle.wheelbase', 'TN14M'): '1160 mm is printed for 14 M and 15 SLC; applied to the 1980 14 TL through the lineup alias "14 TL (1980) / 14 M" - no 14 TL wheelbase is printed anywhere',
    ('wheel.tyre_pressure', 'TN14M'): '14 M column applied to the 1980 14 TL via the lineup alias',
    ('engine.torque', 'TN14M'): '14 M column applied to the 1980 14 TL via the lineup alias',
    ('vehicle.vmax', 'BR1976'): 'TMS prints 72 km/h for 14 TLS (BR1976: 70) - factory brochure preferred',
}

NL4L_REMOVED = {('drive.chain.pitch', 'OMSPRINT'), ('gearbox.oil', 'OMC15'), ('vehicle.length', 'OM14TLS'), ('gearbox.speeds', 'TMS')}

def status_for(e):
    note = e.get('note') or ''
    doc = e['source']['doc']
    if (e['key'], doc) in NL4L_REMOVED and not (e['key'] == 'gearbox.speeds' and e.get('value') != 4):
        return 'corrected', 'nl_4l removed from models (it was cited to a factory document that does not cover the Dutch 4L; 4L now has its own WIKI4L row); values for the remaining models re-read: ' + IMG.get(doc, doc)
    if 'verify-t14_t15: added' in note:
        return 'added', 'see note'
    if 'verify-t14_t15' in note and any(k in note for k in ('was ', 'replaces', 'split', 'moved', 'not identical', 'NOT identical', 'conflict resolved', 'ref was', 'part number is', 'loc was', 'not in OMSPRINT')):
        return 'corrected', 'see note'
    if doc in IMG:
        return 'verified', 'page image re-read by the verifier: ' + IMG[doc]
    if doc == 'PC14TL80':
        if 'ref 7' in e['source']['loc']:
            return 'verified', 'page p.44 was image-checked by the researcher; 035.072 (6201) also printed in PC15SLC80, PCE90, PC14TLS, PCC15 and TF4L'
        return 'verified', 'page image re-read by the verifier: raw/render/PC14TL80/p-24.png'
    if doc == 'BR1976':
        return 'verified-ocr', 'dLib OCR text re-read (../raw/dlib/items/IMG-0MZHJFCF.txt); model blocks and layout matched to the brochure page image raw/render/br76_34.jpg (digits too small to read at 100 dpi)'
    if doc in ('LFPTT77', 'LF14TL80'):
        return 'verified-ocr', 'dLib OCR text re-read; the Slovene and Serbo-Croatian halves give the same figure; no local page image, so verified=false by this file\'s definition'
    if doc == 'WIKI4L':
        return 'community-text', 'raw/tomosforum/4L_exploded_technische_gegevens.wikitext re-read; community transcription'
    if doc == 'EST':
        return 'unverifiable', 'drawing estimate, not re-measured by the verifier'
    if doc == 'PCC15':
        return 'unverifiable', 'catalogue OCR only (page not image-checked); the same code 201.832 "92 links" is printed in PC14TL80 and PC15SLC80 p.48'
    return 'unverifiable', 'not re-checked'

def apply(path):
    d = json.load(open(path))
    counts = {}
    for e in d['entries']:
        st, how = status_for(e)
        v = dict(status=st, by='verify-t14_t15', date=DATE, method=how)
        r = REMARK.get((e['key'], e['source']['doc']))
        if r: v['remark'] = r
        if e['source']['doc'] in ('LFPTT77', 'LF14TL80') and e.get('verified'):
            e['verified'] = False
            v['remark'] = (v.get('remark', '') + ' verified flag set false by the verifier (OCR only); confidence kept').strip()
        e['verification'] = v
        counts[st] = counts.get(st, 0) + 1
    tot = d.get('totals', {})
    tot['verifiedTrue'] = sum(1 for e in d['entries'] if e.get('verified'))
    tot['verifiedFalse'] = sum(1 for e in d['entries'] if not e.get('verified'))
    tot['verification'] = counts
    d['totals'] = tot
    if not any('verify-t14_t15' in n for n in d['notes']):
        d['notes'].append('verify-t14_t15 (2026-12-17): every entry has verification{status, method}; see VERIFICATION.md. colibri_15_touring_sport merges two factory specs - read entry.variant (Colibri 15 Touring 4.2 KM vs Colibri 15 Sport 5.3 KM).')
    json.dump(d, open(path, 'w'), indent=1, ensure_ascii=False)
    print(path, counts, 'verified', tot['verifiedTrue'], '/', len(d['entries']))

for p in ('dimensions.json', 'service-data.json'):
    apply(p)
