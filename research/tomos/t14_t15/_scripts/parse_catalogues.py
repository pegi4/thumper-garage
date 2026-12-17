"""Parse the OCR text layer of the 5 Tomos parts catalogues into rows.
Run: python3 -I _scripts/parse_catalogues.py  (cwd = research/tomos/t14_t15). Reads text/*.paged.txt only."""
import re, json, sys, collections
sys.path.insert(0, '_scripts')
from catalogues import CATS

PN_CHARS = r'0-9oOuUBmlIi@AvWwQDSsZz?$t'
PN0 = re.compile(r'(?<![\w.])(?:([0-9A-Za-z@?$]{2,4})\s?[.,"\'\u2019:]\s?([0-9A-Za-z@?$]{2,3})|(\d{3})([A-Za-z])(\d{2}))(?![\w.])')
class _PN:
    def _ok(self, m, line):
        return m.start() <= 32 and sum(ch.isdigit() for ch in m.group(0)) >= 3
    def search(self, line):
        for m in PN0.finditer(line):
            if self._ok(m, line): return m
        return None
    def findall(self, body):
        out = []
        for l in body.splitlines():
            m = self.search(l)
            if m: out.append(m.group(0))
        return out
PN = _PN()
CLEAN = re.compile(r'^\d{3}\.\d{3}$')
REF = re.compile(r'^\s{0,24}([0-9tlIiOoLB|\'{]{1,3}|—|-{1,2})?\s+$')  # verify-t14_t15: was \s{0,12}, which dropped right-aligned single-digit refs (rows 1-9)

def norm_simple(a, b):
    m = {'o':'0','O':'0','Q':'0','D':'0','l':'1','I':'1','i':'1','t':'1','j':'1','J':'1','S':'5','s':'5','Z':'2','z':'2','g':'9','b':'6','G':'6'}
    return ''.join(m.get(c, c) for c in a) + '.' + ''.join(m.get(c, c) for c in b)

def read_pages(path):
    txt = open(path, encoding='utf-8', errors='replace').read()
    parts = re.split(r'==== PDF PAGE (\d+) ====\n', txt)[1:]
    return {int(parts[i]): parts[i+1] for i in range(0, len(parts), 2)}

def parse_ref(s):
    if s is None: return None
    s = s.strip()
    if s in ('—', '-', '--'): return '—'
    m = {'t':'1','l':'1','I':'1','i':'1','L':'1','|':'1','\'':'1','{':'1','O':'0','o':'0','B':'8'}
    r = ''.join(m.get(c, c) for c in s)
    return r if r.isdigit() else None

def split_cols(rest):
    return [c.strip() for c in re.split(r'\s{2,}', rest.strip()) if c.strip()]

QTY = re.compile(r'^(\d{1,2})[\s.,]*$')

def parse_catalogue(cid, meta):
    pages = read_pages(meta['text'])
    page2sec = {}
    for s, (sl, en, pg) in meta['sections'].items():
        for p in pg: page2sec[p] = s
    rows = []; diagrams = collections.defaultdict(list)
    for p, body in sorted(pages.items()):
        sec = page2sec.get(p)
        if sec is None: continue
        hits = PN.findall(body)
        lines = body.splitlines()
        is_table = len(hits) >= 3 or re.search(r'Kosov|Komad|Qty|Qt[e6é]|[SŠ]ifra|Sif ra', body)
        if not is_table:
            diagrams[sec].append(p); continue
        for i, line in enumerate(lines):
            m = PN.search(line)
            if not m: continue
            pre = line[:m.start()]
            if not REF.match(pre) and pre.strip() != '':
                continue
            if len(pre) > 30: continue
            refraw = pre.strip() or None
            a, b = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4) + m.group(5))
            raw = a + '.' + b
            pn = norm_simple(a, b)
            rest = line[m.end():]
            cols = split_cols(rest)
            row = dict(catalogue=cid, section=sec, page=p, refRaw=refraw, ref=parse_ref(refraw), partNoRaw=raw,
                       partNoNorm=pn, line=line.strip())
            std = False; qty = None
            if meta['fmt'] == '1980':
                # qty name_sl name_en name_fr   (qty may sit before the SL name)
                if cols and QTY.match(cols[0]):
                    qty = int(QTY.match(cols[0]).group(1)); cols = cols[1:]
                elif cols and re.match(r'^(\d)\b', cols[0]):
                    qty = int(cols[0][0]); cols[0] = cols[0][1:].lstrip(' .')
                if cols and qty is None and re.match(r'^(\d{1,2})\s+\S', cols[0]):
                    qty = int(cols[0].split()[0]); cols[0] = cols[0].split(None, 1)[1]
                row['name_sl'] = cols[0] if cols else None
                row['name_en'] = cols[1] if len(cols) > 1 else None
                row['name_fr'] = cols[2] if len(cols) > 2 else None
                # wrapped EN/FR on next line(s)
                if len(cols) < 3 and i + 1 < len(lines) and not PN.search(lines[i+1]):
                    nxt = split_cols(lines[i+1])
                    if nxt and row['name_en'] is None and len(nxt) >= 2:
                        row['name_en'], row['name_fr'] = nxt[-2], nxt[-1]
                        if qty is None:
                            for c in nxt:
                                if QTY.match(c): qty = int(QTY.match(c).group(1))
            else:
                # name_sl ... [N] qty ; next line = SR-HR name
                if cols and QTY.match(cols[-1]):
                    qty = int(QTY.match(cols[-1]).group(1)); cols = cols[:-1]
                if cols and cols[-1] == 'N':
                    std = True; cols = cols[:-1]
                row['name_sl'] = ' '.join(cols) if cols else None
                # look ahead for SR name, N flag, qty on following lines (until next part number)
                j = i + 1; extra = []
                while j < len(lines) and j <= i + 3 and not PN.search(lines[j]):
                    t = lines[j].strip()
                    if t:
                        c2 = split_cols(lines[j])
                        if c2 and QTY.match(c2[-1]) and qty is None:
                            qty = int(QTY.match(c2[-1]).group(1)); c2 = c2[:-1]
                        if c2 and c2[-1] == 'N': std = True; c2 = c2[:-1]
                        if c2: extra.append(' '.join(c2))
                    j += 1
                row['name_sr'] = extra[0] if extra else None
                if not row['name_sl'] and extra:
                    row['name_sl'] = extra[0]; row['name_sr'] = extra[1] if len(extra) > 1 else None
            if re.search(r'\sN\s', ' ' + rest + ' ') : std = True
            row['qty'] = qty; row['std'] = std
            rows.append(row)
    return rows, dict(diagrams)

def main():
    allrows = {}; alldiag = {}
    for cid, meta in CATS.items():
        r, d = parse_catalogue(cid, meta); allrows[cid] = r; alldiag[cid] = d
    clean = collections.Counter(r['partNoNorm'] for rows in allrows.values() for r in rows if CLEAN.match(r['partNoNorm']))
    json.dump(dict(rows=allrows, diagrams=alldiag, clean=clean), open('parts/_parsed_raw.json', 'w'), ensure_ascii=False, indent=0)
    for cid, rows in allrows.items():
        n = len(rows); c = sum(1 for r in rows if CLEAN.match(r['partNoNorm'])); q = sum(1 for r in rows if r['qty'] is not None)
        rf = sum(1 for r in rows if r['ref'] is not None)
        print(cid, 'rows', n, 'cleanPN', c, 'qty', q, 'ref', rf, 'diagram pages', sum(len(v) for v in alldiag[cid].values()))
main()
