# Cross-check parts.json rows against CMSNL embedded fiche JSON (read-only parse of saved HTML).
import json, re, sys, os, collections
base = sys.argv[1]
p = json.load(open(os.path.join(base, 'parts.json')))
rawdir = os.path.join(base, 'raw', 'cmsnl-xt600-1987-2kf-europe')
pat = re.compile(r'"fieldcollection_CMSPartBlockList","hotspots":[^,]*,"partCode":"([^"]*)","quantity":(\d+|null),"reference":"([^"]*)"')
res = collections.Counter(); bad = []
per_row = {}
for a in p['assemblies']:
    f = os.path.join(rawdir, a['catalogueRef'] + '.html')
    if not os.path.exists(f):
        res['nofile'] += len(a['parts']); continue
    t = open(f, encoding='utf-8', errors='replace').read()
    blocks = set(); byref = collections.defaultdict(set)
    for code, q, ref in pat.findall(t):
        blocks.add((code, q, ref)); byref[(code, ref)].add(q)
    for i, r in enumerate(a['parts']):
        code = r['partNo'].replace('-', '')
        code_s = code[:-2] if code.endswith('00') and len(code) == 12 else code
        cands = [(c, rr) for (c, rr) in byref if c in (code, code_s) and rr == r['ref']]
        key = (a['catalogueRef'], i)
        if not cands:
            # any ref
            anyref = [k for k in byref if k[0] in (code, code_s)]
            if anyref:
                st = 'ref_mismatch'
            else:
                st = 'not_in_fiche'
        else:
            qs = set().union(*[byref[c] for c in cands])
            st = 'ok' if str(r.get('qty')) in qs else 'qty_mismatch'
            if st == 'qty_mismatch': bad.append((a['catalogueRef'], r['ref'], r['partNo'], r.get('qty'), qs, r.get('notes')))
        if st != 'ok' and st != 'qty_mismatch': bad.append((a['catalogueRef'], r['ref'], r['partNo'], r.get('qty'), st, (r.get('notes') or '')[:60]))
        res[st] += 1; per_row[key] = st
print(dict(res))
for b in bad[:60]: print(b)
json.dump({f'{k[0]}#{k[1]}': v for k, v in per_row.items()}, open(sys.argv[2], 'w'))
