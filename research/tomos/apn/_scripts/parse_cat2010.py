# parse_cat2010.py <layout.txt> <catalogue-id> <out.tsv>
# Parses born-digital Tomos 2010 parts catalogues (pdftotext -layout). Input is data only.
import re, sys
src, cid, out = sys.argv[1], sys.argv[2], sys.argv[3]
lines = open(src, encoding='utf-8', errors='replace').read().replace('Ţ','Ž').replace('ţ','ž').split('\n')
PN = re.compile(r'^(?:L\s+)?(\d{5,6}(?:[A-Z]{1,3}\d{0,2})?)$')
group = None; rows = []; page = 0; pend = None; inrows = False
for l in lines:
    if '\f' in l: page += l.count('\f')
    s = l.replace('\f', ''); st = s.strip()
    if not st: continue
    if st.startswith(('Verzija', 'Št.dela')): inrows = True; continue
    if st.startswith(('Tomos reserves', 'Pridržujemo', 'A6G-ALPINO Katalog', 'A8-HIP HOP')): inrows = False; continue
    if re.fullmatch(r"[A-ZČŠŽ ,\.\-]{6,}", st) and re.search(r"[A-ZČŠŽ]{3,}", st) and st not in ('TOMOS D.O.O.','MOTOINDUSTRIJA','SLOVENIJA'):
        group = st; inrows = False; continue
    if st in ('od', 'do'): pend = st; continue
    if not inrows or not group: continue
    toks = re.split(r'\s{2,}|\t', st)
    # find part-number token
    idx = None
    for k, t in enumerate(toks):
        t2 = t.split()[-1] if t.split() else t
        if PN.match(t.strip()) or (len(t.split())>1 and PN.match(t2) and all(re.fullmatch(r'\d{1,3}|[A-Z]|-|od|do|\d\d\.\d\d', x) for x in t.split()[:-1])):
            idx = k; break
    pre = ' '.join(toks[:idx]).split() if idx is not None else []
    if idx is None:
        m = re.match(r'^(\d{1,3})\s+(.+?)\s{2,}([\d,\.]+)$', st)
        if m:
            nm = m.group(2); mm = re.match(r'^(?:[A-Z]\s+)?(\d{6}[A-Z0-9]*)\s+(.*)$', nm)
            if mm: rows.append([cid, group, str(page+1), m.group(1), mm.group(1), mm.group(2), m.group(3), ''])
            else: rows.append([cid, group, str(page+1), m.group(1), '', nm, m.group(3), 'no-partno'])
        continue
    tokpn = toks[idx].split()
    pre += tokpn[:-1]; pn = tokpn[-1]
    rest = toks[idx+1:]
    qty = rest[-1] if rest and re.fullmatch(r'[\d,\.]+', rest[-1]) else ''
    name = ' '.join(rest[:-1] if qty else rest)
    ints = [x for x in pre if re.fullmatch(r'\d{1,3}', x)]
    flags = [x for x in pre if re.fullmatch(r'[A-Z]', x)]
    chg = [x for x in pre if x in ('od','do') or re.fullmatch(r'\d\d\.\d\d', x)]
    if pend and not chg: chg = [pend]
    pend = None
    ref = ints[0] if ints else ''
    sub = ints[1] if len(ints) > 1 else ''
    rows.append([cid, group, str(page+1), ref + ('/' + sub if sub else ''), pn, name, qty, ' '.join(flags + chg)])
with open(out, 'w', encoding='utf-8') as f:
    f.write('#catalogue\tgroup\tpdfpage\tref\tpartNo\tname_sl\tqty\tflags\n')
    for r in rows: f.write('\t'.join(r) + '\n')
print(cid, len(rows), 'rows', len(set(r[1] for r in rows)), 'groups')
