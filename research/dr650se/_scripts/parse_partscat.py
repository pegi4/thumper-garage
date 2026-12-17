# usage: python3 -I parse_partscat.py paged.txt out.json label
import re, sys, json
src, out, label = sys.argv[1], sys.argv[2], sys.argv[3]
import unicodedata
t = open(src, encoding='utf-8', errors='replace').read()
t = unicodedata.normalize('NFKC', t).replace('\u30fb', '.').replace('\u2212', '-')
pages = re.split(r'==== PDF PAGE (\d+) ====\n', t)
row = re.compile(r'(?:^|\s{2,})(\d{1,3}(?:-\d{1,2})?[A-Z]?)\s+(\d{5}-[0-9A-Z]{5,6}(?:-?[0-9A-Z]{3,4})?)\s*(\S.*?)\s*$')
hdr = re.compile(r'FIG\.\s*(\d+[A-Z]?)\s*\(([A-Z]-\d+)\)\s*(.+?)\s*$')
figs = []
for i in range(1, len(pages), 2):
    pg = int(pages[i]); body = pages[i+1]
    cur = None
    for line in body.splitlines():
        m = hdr.search(line)
        if m and cur is None:
            cur = {'fig': m.group(1), 'code': m.group(2), 'title': m.group(3).strip(), 'pdf_page': pg, 'parts': []}
            figs.append(cur)
            continue
        if cur is None: continue
        m = row.search(line)
        if m:
            ref, pn, rest = m.groups()
            rest = re.sub(r'\s*DR650SE?K\S*\s+E\S+.*$', '', rest)
            toks = re.split(r'\s{2,}', rest.strip())
            desc = toks[0]; tail = '  '.join(toks[1:])
            mq = re.match(r'^(\d{1,3}|AR)\b\s*(.*)$', tail)
            if mq: qty, rem = mq.group(1), mq.group(2)
            else:
                mq2 = re.match(r'^(.*?)\s+(\d{1,3})$', desc)
                if mq2 and not tail: desc, qty, rem = mq2.group(1), mq2.group(2), ''
                else: qty, rem = None, tail
            cur['parts'].append({'ref': ref, 'part_no': pn, 'description': desc.strip(), 'qty': qty, 'remarks': (rem or '').strip()})
        else:
            s = line.strip()
            # continuation line of description, e.g. "(BRIDGESTONE)" under a row
            if cur['parts'] and re.match(r'^\s{20,}\S', line) and len(s) < 40 and not re.search(r'\d{5}-|DR650|CYLINDER HEAD-C', s) and line.find(s) > 100:
                cur['parts'][-1]['description'] += ' ' + s
json.dump({'source': label, 'figures': figs}, open(out, 'w'), indent=1, ensure_ascii=False)
print(len(figs), 'figures', sum(len(f['parts']) for f in figs), 'rows')
for f in figs: print(f['fig'], f['code'], f['title'], f['pdf_page'], len(f['parts']))
