# Build parts.json + fiche/ images for the Tomos BT50/CTX family from the hand-transcribed TSVs.
# Run from anywhere:  python3 -I research/tomos/bt50_ctx/_scripts/build_parts.py
# Reads only our own TSVs and our own page renders (no downloaded file is executed).
import json, os, re, sys
from collections import defaultdict, OrderedDict
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
P = lambda *a: os.path.join(ROOT, *a)

GROUPS = {
 1: ('OKROV MOTORJA', 'Crankcase', 'crankcase'),
 2: ('VALJ, BAT, MOTORNA GRED, SKLOPKA', 'Cylinder, piston, crankshaft, clutch', 'cylinder_crank_clutch'),
 3: ('MENJALNIK', 'Gearbox', 'gearbox'),
 4: ('PRETIČNI MEHANIZEM', 'Gear-shift mechanism', 'shift'),
 5: ('ZAGONSKI MEHANIZEM', 'Kick-start mechanism', 'kickstart'),
 6: ('VŽIGALNIK', 'Ignition / magneto', 'ignition'),
 7: ('UPLINJAČ', 'Carburettor', 'carburettor'),
 8: ('IZPUŠNI IN SESALNI GLUŠNIK', 'Exhaust and intake silencer', 'exhaust_intake'),
 '8a': ('IZPUŠNI GLUŠNIK (model D)', 'Exhaust (model D)', 'exhaust_model_d'),
 9: ('OKVIR, REZERVOAR, ZADNJE VILICE', 'Frame, fuel tank, swingarm', 'frame_tank_swingarm'),
 10: ('SEDEŽ, BLATNIKI, POKROVI, NALEPKE', 'Seat, mudguards, covers, decals', 'seat_mudguards_covers'),
 11: ('PREDNJE VILICE', 'Front fork', 'front_fork'),
 12: ('KRMILO, ROČAJI, PREDNJA ZAVORA, MERILNIK HITROSTI', 'Handlebar, controls, front brake, speedometer', 'handlebar_controls'),
 13: ('PREDNJE KOLO', 'Front wheel', 'front_wheel'),
 14: ('ZADNJE KOLO', 'Rear wheel', 'rear_wheel'),
 15: ('ELEKTRIČNA OPREMA', 'Electrical equipment', 'electrical'),
}

def gkey(g):
    return int(g) if str(g).isdigit() else g

CATS = [
 dict(id='ctx80', tsv='ctx80_221900.tsv', model='CTX 80 (type no. 221.900)', applies=['ctx_80'],
      source='obnovi_ctx80', pdf='raw/obnovi/katalog_CTX_80.pdf',
      render='raw/render/ctx_hi', diag_page=lambda g: 2*int(g)+1, table_page=lambda g: 2*int(g)+2, qtycols=None),
 dict(id='bt50s', tsv='bt50s.tsv', model='BT 50 S', applies=['bt_50'],
      source='obnovi_bt50s', pdf='raw/obnovi/katalog_BT_50_S.pdf',
      render='raw/render/bt_hi', diag_page=lambda g: 2*int(g)+1, table_page=lambda g: 2*int(g)+2, qtycols=None),
 dict(id='atx50c', tsv='atx50c.tsv', model='ATX 50 C (models A=226100, B=226640/228840, C=226800, D=226820)',
      applies=['atx_50'], source='obnovi_atx50c', pdf='raw/obnovi/katalog_ATX_50C.pdf',
      render='raw/render/pc_atx50c',
      # ATX catalogue: diagram on the even page before the table; group order 1..8,8a,9,10,11,11a,11b,12,12a,13,14,15
      diag_page=None, table_page=None, qtycols=['A', 'B', 'C', 'D']),
]
ATX_ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '8a', '9', '10', '11', '11a', '11b', '12', '12a', '13', '14', '15']
ATX_DIAG = {g: 8 + 2*i for i, g in enumerate(ATX_ORDER)}   # group 2 -> p10 (table p11), 13 -> p40/41, 14 -> p42/43

def read_tsv(path):
    rows = []
    for ln in open(path, encoding='utf-8'):
        if ln.startswith('#') or not ln.strip():
            continue
        rows.append(ln.rstrip('\n').split('\t'))
    return rows

def save_fiche(cat, g, page):
    src = P(cat['render'], 'p-%02d.png' % page)
    if not os.path.exists(src):
        return None
    if cat['id'] == 'atx50c':
        slug = g if not str(g)[0].isdigit() else {'2':'cylinder_crank_clutch','8':'exhaust_intake','8a':'exhaust_model_d','9':'frame_tank_swingarm','10':'seat_mudguards_covers','13':'front_wheel','14':'rear_wheel'}.get(str(g),'g'+str(g))
        dst = 'fiche/atx50c_p%02d_%s.png' % (page, slug)
    else:
        dst = 'fiche/%s_g%s_p%02d.png' % (cat['id'], str(g).zfill(2), page)
    if not os.path.exists(P(dst)):
        im = Image.open(src).convert('L')
        if im.width > 1400:
            im = im.resize((1400, round(im.height * 1400 / im.width)))
        im.save(P(dst), optimize=True)
    return dst

os.makedirs(P('fiche'), exist_ok=True)
out_cats = []
partno_index = defaultdict(lambda: {'names': set(), 'catalogues': set()})
total_rows = 0
for cat in CATS:
    rows = read_tsv(P('parts', cat['tsv']))
    by_g = OrderedDict()
    for r in rows:
        by_g.setdefault(r[0], []).append(r)
    assemblies = []
    for g, rs in by_g.items():
        gk = gkey(g)
        sl, en, slug = GROUPS.get(gk, GROUPS.get(int(re.sub(r'\D', '', g) or 0), ('?', '?', 'group')))
        if cat['id'] == 'atx50c':
            dp = ATX_DIAG.get(g)
            tp = int(rs[0][1])
        else:
            dp = cat['diag_page'](g)
            tp = cat['table_page'](g)
        fiche = save_fiche(cat, g, dp) if dp else None
        parts = []
        for r in rs:
            if cat['qtycols']:
                grp, page, ref, pn, qa, qb, qc, qd, nsl, nen = r
                qty = {'A': qa, 'B': qb, 'C': qc, 'D': qd}
                appl = [m for m, q in qty.items() if q not in ('', '-', '0')]
                item = OrderedDict(ref=ref, partNo=pn, name=nsl, name_en=nen,
                                   qtyByModel={k: (int(v) if v.isdigit() else v) for k, v in qty.items()},
                                   applicability=['atx_50.' + m for m in appl])
            else:
                grp, page, ref, pn, q, nsl = r
                item = OrderedDict(ref=ref, partNo=pn, name=nsl, qty=(int(q) if q.isdigit() else q),
                                   applicability=list(cat['applies']))
            if ref == '-':
                item['note'] = 'listed without diagram ref (assembly / kit / alternative)'
            item['verified'] = False
            item['verification'] = 'hand transcription from scan image, pdf p.%s; not cross-checked against a second copy' % page
            parts.append(item)
            partno_index[pn]['names'].add(nsl)
            partno_index[pn]['catalogues'].add(cat['id'])
            total_rows += 1
        assemblies.append(OrderedDict(
            code='a_%s_g%s_%s' % (cat['id'], g, slug), catalogueGroup=g, name=sl, name_en=en,
            diagram=fiche, diagramPdfPage=dp, tablePdfPage=tp, parts=parts, count=len(parts)))
    out_cats.append(OrderedDict(id=cat['id'], model=cat['model'], appliesTo=cat['applies'],
                                source=cat['source'], localPdf=cat['pdf'], assemblies=assemblies,
                                rows=sum(a['count'] for a in assemblies),
                                groupsTranscribed=[a['catalogueGroup'] for a in assemblies]))

shared = OrderedDict()
for pn, d in sorted(partno_index.items()):
    if len(d['catalogues']) > 1 and pn not in ('-', ''):
        shared[pn] = OrderedDict(catalogues=sorted(d['catalogues']), names=sorted(d['names']))

doc = OrderedDict(
    family='tomos/bt50_ctx',
    members=['cross_50_junior', 'cross_50_senior', 'bt_50', 'at_50', 'atx_50', 'ntx_50', 'ctx_80', 'ts_50'],
    generated_by='_scripts/build_parts.py from parts/*.tsv (hand transcriptions)',
    catalogueSources=[
        OrderedDict(id='obnovi_ctx80', title='TOMOS CTX 80 (221.900) Rezervni deli', lang='sl',
                    url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20CTX%2080.pdf', pages=38,
                    note='scan, no text layer; dealer stamp jurec.hr; groups 1-15 complete (569 rows)'),
        OrderedDict(id='obnovi_bt50s', title='TOMOS BT 50 S Rezervni deli', lang='sl',
                    url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20BT%2050%20S.pdf', pages=32,
                    note='scan, no text layer; groups 1-15 complete (493 rows); same file as wiki.tomosforum.nl BT_50_S_Exploded_V.pdf'),
        OrderedDict(id='obnovi_atx50c', title='TOMOS ATX 50 C Katalog rezervnih delov (SL/EN/HR, models A-D)', lang='sl/en/hr',
                    url='https://obnovi.si/katalogi/Katalog%20rezervnih%20delov%20Tomos%20ATX%2050C.pdf', pages=48,
                    note='scan with unusable OCR layer; transcribed groups 2, 8, 8a, 9, 10, 13, 14 (315 rows); groups 1, 3-7, 11, 11a, 11b, 12, 12a, 15 NOT transcribed (diagrams still copied to fiche/)'),
        OrderedDict(id='tf_bt50n', title='TOMOS BT 50 N exploded views / parts list', lang='de/sl',
                    url='https://wiki.tomosforum.nl/images/', pages=17, note='downloaded (raw/tomosforum/BT_50_N_Exploded_V.pdf), NOT transcribed'),
    ],
    partNumberConventions=OrderedDict(
        format='6-digit Tomos "šifra" (e.g. 221055). Kits marked KPL. No colour suffix codes exist; colour/finish is in the name: LAKIRAN (painted, e.g. "LAKIRAN ČRNO") vs GRUNDIRAN (primer only).',
        groups={str(k): v[0] + ' / ' + v[1] for k, v in GROUPS.items()},
        atxModels='A=226100, B=226640 (index p.2 also prints 228840), C=226800, D=226820 (D uses the BT 50 cylinder 211640, F100 plug, own exhaust 226822/221820, 102-link chain)'),
    catalogues=out_cats,
    sharedPartNumbers=shared,
    totals=OrderedDict(rows=total_rows, perCatalogue={c['id']: c['rows'] for c in out_cats},
                       assemblies=sum(len(c['assemblies']) for c in out_cats),
                       sharedPartNumbersAcrossCatalogues=len(shared)),
    verification='All rows hand-read from page images (no OCR available). Two CTX names are cut off at the scan edge (group 2 refs 30 and 42). CTX group 15 page is skewed: names aligned to numbers by row count. Treat partNo as verified=false until checked against a second copy (e.g. tomosforum scans).',
)

# fiche for untranscribed ATX groups too
# ATX catalogue pages by CONTENT (its own sequence differs from BT/CTX: no separate shift group;
# 4=kick-start, 5=magneto, 6/7=two carburettor variants, 11/11a/11b=three fork variants, 12/12a=two handlebar variants)
ATX_CONTENT = [(8,'crankcase'),(10,'cylinder_crank_clutch'),(12,'gearbox'),(14,'kickstart'),(16,'magneto'),
               (18,'carburettor_1'),(20,'carburettor_2'),(22,'exhaust_intake'),(24,'exhaust_model_d'),
               (26,'frame_tank_swingarm'),(28,'seat_mudguards_covers'),(30,'front_fork_1'),(32,'front_fork_2'),
               (34,'front_fork_3'),(36,'handlebar_controls_1'),(38,'handlebar_controls_2'),(40,'front_wheel'),
               (42,'rear_wheel'),(44,'electrical')]
extra = []
for page, slug in ATX_CONTENT:
    f = save_fiche(CATS[2], slug, page)
    if f: extra.append(f)
doc['fiche_all_atx_groups'] = extra
json.dump(doc, open(P('parts.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('rows', total_rows, {c['id']: c['rows'] for c in out_cats}, 'shared', len(shared), 'fiche', len(os.listdir(P('fiche'))))
