# Parse pdftotext -layout output of the Tomos Nitro 125 / Twister 50 / Twister 125 parts books
# into catalogue rows. Input files are untrusted text; this script only reads them.
# usage: python3 -I parse_catalogues.py <text_dir> <out_json>
import sys, re, json, os
tdir, out = sys.argv[1], sys.argv[2]
ROW = re.compile(r'^\s*(\d{1,3}[A-Z]?)\s+(\d{6})\s+(.*?)\s+(\d{1,3})\s*$')
ROW_NOQTY = re.compile(r'^\s*(\d{1,3}[A-Z]?)\s+(\d{6})\s+(.*?)\s*$')
SEC_TW = re.compile(r'^\s*([EF]-\d{2})\s{2,}(.+?)\s*$')
docs = {
  'nitro125': ('nitro125_spare_parts.txt', 'TOMOS-NITRO125-SPC-2010', ['nitro_125'], '237505'),
  'twister50': ('twister50_katalog_rd.txt', 'TOMOS-TWISTER50-KRD-2010', ['twister_50'], '237510'),
  'twister125': ('twister125_katalog_rd.txt', 'TOMOS-TWISTER125-KRD-2010', ['twister_125'], '237515'),
}
GROUP_KW = [('frame','FRAME|OKVIR'),('engine','CYLINDER|HEAD|CAM|CRANK|VALJ|GLAVA|GRED|OKROV|POKROV MOTORJA|POKROVI MOTORJA|SHROUD|FUN COVER|OIL PUMP|STARTER|MAGNETO|VŽIGALNIK'),
  ('drivetrain','DRIVE|PULLEY|TRANSMISSION|VARIATOR|SKLOPKA|PRENOS'),('fuel','CARBUR|UPLINJ|FUEL|REZERVOAR|AIR CLEANER|DUŠILEC SESALNI'),
  ('exhaust','EXHAUST|MUFFLER|IZPUŠ'),('electrical','LIGHT|ŽAROMET|SVETILKA|SPEEDO|MERILNIK|HARNESS|ELEKTRI|BATTERY|BATERIJA'),
  ('front','FORK|VILICE|HANDLE PIPE|KRMILO|STEERING'),('brakes','BRAKE|CALIPER|MASTER|ZAVORA'),('wheels','WHEEL|KOLO'),
  ('bodywork','COVER|POKROV|PANEL|PLOŠČA|BODY|FENDER|BLATNIK|SEAT|SEDEŽ|GRIP'),('controls','STAND|STOJALO|LEVER|SWITCH|CABLE')]
def group_of(t):
    for g, kw in GROUP_KW:
        if re.search(kw, t.upper()): return g
    return 'hardware'
rows = []
for key, (fn, docid, models, typecode) in docs.items():
    txt = open(os.path.join(tdir, fn), encoding='utf-8', errors='replace').read()
    pages = txt.split('\f')
    section, code, prev_caps = None, None, []
    for pno, ptxt in enumerate(pages, 1):
        lines = ptxt.splitlines()
        for i, ln in enumerate(lines):
            if key.startswith('twister'):
                m = SEC_TW.match(ln)
                if m and not ROW.match(ln):
                    code, section = m.group(1), m.group(2); continue
            else:
                s = ln.strip()
                if re.search(r'Denomination\s+Quantity', s):
                    # heading = nearest preceding all-caps line on this page
                    for j in range(i-1, -1, -1):
                        c = lines[j].strip()
                        if c and c.upper() == c and re.search(r'[A-Z]{3}', c) and 'TOMOS' not in c and 'MODIFICATION' not in c:
                            section = re.sub(r'\s+', ' ', c); code = 'p%02d' % pno; break
                    continue
            m = ROW.match(ln)
            qty = None
            if m:
                ref, pn, mid, qty = m.group(1), m.group(2), m.group(3), int(m.group(4))
            else:
                m2 = ROW_NOQTY.match(ln)
                if not m2 or section is None: continue
                ref, pn, mid = m2.groups()
            parts = [p for p in re.split(r'\s{2,}', mid.strip()) if p]
            en, si = (parts[0], ' '.join(parts[1:])) if len(parts) >= 2 else (mid.strip(), None)
            if section is None: continue
            rows.append({'catalogue': docid, 'typeCode': typecode, 'appliesTo': models,
                         'ficheCode': code, 'assembly': section, 'group': group_of(section),
                         'ref': ref, 'partNo': pn, 'oemName': en, 'oemNameSl': si,
                         'nameSplitConfident': len(parts) >= 2 or key == 'nitro125',
                         'qty': qty, 'pdfPage': pno,
                         'src': {'doc': docid, 'page': pno}, 'verified': False,
                         'confidence': 'high' if qty is not None else 'medium'})
json.dump(rows, open(out, 'w'), ensure_ascii=False, indent=0)
from collections import Counter
print(len(rows), Counter(r['catalogue'] for r in rows), Counter(r['qty'] is None for r in rows))
print('sections', Counter((r['catalogue'], r['ficheCode']) for r in rows).__len__())
