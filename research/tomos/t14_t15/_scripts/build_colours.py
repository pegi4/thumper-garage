import json
O = 'observed in factory print photo (colour of scanned print; no factory paint name/code printed)'
def C(model, year, scheme, parts, doc, loc, ref, conf='medium'):
    return dict(model=model, year=year, scheme=scheme, parts=parts, code=None, source=dict(doc=doc, loc=loc, nature=O), reference_images=ref, verified=False, confidence=conf)
rows = [
 C('colibri_14tls', '1976', 'dark green', {'frame': 'dark green', 'tank': 'dark green', 'leg_shield': 'dark green', 'seat': 'black'}, 'brochure POT 5/1976 (dLib IMG-0MZHJFCF / dvotaktol brosura-tomos-1976)', 'p.3', ['references/brochure1976_003.jpg']),
 C('colibri_14tls', '1973', 'red, chrome tank flanks', {'frame': 'red', 'tank': 'red with chrome side panels'}, 'Metalia Commerce 1973 leaflet', 'p.2-3', ['references/leaflet_metalia1973_002.jpg', 'references/leaflet_metalia1973_003.jpg'], 'low'),
 C('tomos_14tlc', '1976', 'light blue metallic', {'tank': 'light blue metallic', 'frame': 'light blue metallic', 'seat': 'black', 'mudguards': 'chrome'}, 'brochure POT 5/1976', 'p.3', ['references/brochure1976_003.jpg']),
 C('colibri_15sl', '1973', 'red / silver', {'frame': 'red', 'tank': 'red top, silver sides with TOMOS badge', 'headlamp_shell': 'red', 'mudguards': 'silver painted', 'seat': 'black'}, 'Colibri 15 SL leaflet POT 3/73', 'p.1-4', ['references/leaflet_15sl_1973_001.jpg', 'references/leaflet_15sl_1973_004.jpg']),
 C('colibri_15sl', '1976', 'red, silver/chrome tank flanks', {'frame': 'red', 'tank': 'red with silver/chrome flanks', 'seat': 'black'}, 'brochure POT 5/1976', 'p.3', ['references/brochure1976_003.jpg']),
 C('colibri_15sl', '1973', 'red, chrome tank', {'frame': 'red', 'tank': 'red with chrome panels'}, 'Metalia Commerce 1973 leaflet ("Colibri 15 LS")', 'p.2-3', ['references/leaflet_metalia1973_002.jpg', 'references/leaflet_metalia1973_003.jpg'], 'low'),
 C('tomos_15_sprint', '1975-76', 'light blue metallic / black', {'tank': 'light blue metallic, "sprint TOMOS" decal', 'side_covers': 'light blue metallic', 'frame': 'black', 'mudguards': 'chrome'}, 'brochure POT 5/1976 + Sprint electronic poster', 'brochure p.4; poster p.1', ['references/brochure1976_004.jpg', 'references/poster_sprint_001.jpg']),
 C('tomos_90_electronic', '1976-77', 'green metallic / white band / black', {'tank': 'green metallic with white TOMOS band', 'side_covers': 'green metallic', 'frame': 'black'}, 'brochure POT 5/1976', 'p.4', ['references/brochure1976_004.jpg']),
 C('tomos_90_electronic', '1976-77', 'orange-red with silver tank knee panels and "electronic 90" side cover', {'tank': 'orange-red, silver panels, TOMOS logo', 'side_covers': 'orange-red', 'frame': 'orange-red'}, 'brochure POT 5/1976 cover + 90 electronic poster', 'brochure p.1; poster p.1', ['references/brochure1976_001.jpg', 'references/poster_90e_001.jpg']),
 C('colibri_15tl', '1973', 'light blue', {'frame': 'light blue', 'tank': 'light blue'}, 'Metalia Commerce 1973 leaflet', 'p.2-3', ['references/leaflet_metalia1973_003.jpg'], 'low'),
 C('colibri_14tl', '1973', 'light blue', {'frame': 'light blue', 'tank': 'light blue'}, 'Metalia Commerce 1973 leaflet', 'p.2-3', ['references/leaflet_metalia1973_003.jpg'], 'low'),
 C('colibri_15_touring_sport', '1971', 'red, chrome tank panels', {'frame': 'red', 'tank': 'red with chrome knee panels'}, 'Colibri 15 Sport leaflet; Colibri 15/14 Touring leaflet', 'inner pages (verify-t14_t15: the covers cited before show riders, not the bike)', ['references/leaflet_c15sport_003.jpg', 'references/leaflet_c15sport_005.jpg', 'references/leaflet_c15_14touring_004.jpg', 'references/leaflet_c15_14touring_005.jpg']),
 dict(model='nl_4l', year=None, scheme='orange (community video title "oranje tomos 4l")', parts={}, code=None, source=dict(doc='YouTube title (community)', loc=None, nature='community'), reference_images=['references/tomos_4l_opgewerkt_1.jpg'], verified=False, confidence='low'),
]
# verify-t14_t15 (2026-12-17): every scheme re-looked at in the cited print (hue only; no paint names/codes exist)
VCHK = {('colibri_14tls','1976'):'brochure p.3 (raw/render/br76_34.jpg): green bike, black seat - matches', ('colibri_14tls','1973'):'Metalia p.2: red, chrome tank panels - matches',
        ('tomos_14tlc','1976'):'brochure p.3: light blue tank/frame, chrome mudguards - matches', ('colibri_15sl','1973'):'leaflet POT 3/73 (raw/render/15sl_leaf_34.jpg): red, silver tank sides, silver mudguards - matches; Metalia 1973 p.3 labels the same red bike "Colibri 15 LS" (red, chrome tank) - matches',
        ('colibri_15sl','1976'):'brochure p.3: orange-red, silver tank flanks - matches (print looks more orange than the 1973 red)', ('tomos_15_sprint','1975-76'):'brochure p.4: blue tank "sprint TOMOS", black frame, chrome mudguards - matches',
        ('tomos_90_electronic','1976-77'):'brochure p.4 green bike with white TOMOS band, black frame - matches',
        ('colibri_15tl','1973'):'Metalia p.3: light blue - matches', ('colibri_14tl','1973'):'Metalia p.2: light blue - matches',
        ('colibri_15_touring_sport','1971'):'inner leaflet pages: red frame/tank/mudguard, chrome tank knee panels, black seat - matches; covers show riders only'}
for r in rows:
    k = VCHK.get((r['model'], r['year']))
    if r['model'] == 'tomos_90_electronic' and r['scheme'].startswith('orange'): k = None
    r['verification'] = dict(status=('verified-visual' if k else 'unverifiable'), by='verify-t14_t15', date='2026-12-17', remark=(k or ('community video title, not a factory document' if r['model'] == 'nl_4l' else 'not re-checked by the verifier')))
painted = [dict(part='frame', painted='213.522', unpainted='213.523', catalogue='PC14TL80/PC15SLC80', verification='verify-t14_t15: PC14TL80 p.28 ref 1 image re-read: 213.523 Okvir / 213.522 Okvir (lakiran)'),
           dict(part='front mudguard', painted='206.103', unpainted='205.906', catalogue='PC14TL80'),
           dict(part='rear mudguard', painted='214.916', unpainted='214.917', catalogue='PC14TL80'),
           dict(part='mudguard stays / supports', note='several stays listed as "(lakir.)" painted with unpainted alternative codes', catalogue='PC14TL80 p.28')]
json.dump(dict(family='Tomos t14_t15', notes=['No factory paint names or RAL/Tomos paint codes found in any public source (catalogues list no colour suffixes; Tomos part numbers do not encode colour).',
  'Catalogues distinguish only painted ("lakiran") vs unpainted (primer) part numbers at the same ref - see paintedVsUnpainted.',
  'All colours below are observed in scanned factory print (verified=false: print/scan colour shift; treat hue as approximate).',
  'For exact hues: owner-measured samples of original paint (hidden surfaces under tank/side covers) are needed.'],
  colours=rows, paintedVsUnpainted=painted), open('colours.json', 'w'), indent=1, ensure_ascii=False)
print(len(rows))
