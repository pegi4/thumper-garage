# parse_ocr6s.py <layout.txt> <out.tsv> : rows from OCR text layer of APN6S/Alpino catalogue (codes may contain OCR errors)
import re, sys
src, out = sys.argv[1], sys.argv[2]
txt = open(src, encoding='utf-8', errors='replace').read()
pages = txt.split('\f')
R = re.compile(r'^\s{0,6}(\d{1,3}[a-z]?)?\s+([0-9OIl|]{3}[ .]?[0-9OIl|]{2,3}\s?\d?[A-Z0-9]{0,3})\s+(\S.*?)(?:\s{2,}(\S.*?))?(?:\s{2,}(\S.*?))?\s*$')
rows = []
for pi, p in enumerate(pages):
    for l in p.split('\n'):
        m = R.match(l)
        if not m: continue
        ref, pn, sl, en, sr = m.groups()
        code = pn.replace('O','0').replace('I','1').replace('l','1').replace('|','1').replace(' ','').replace('.','')
        flag = '' if re.fullmatch(r'\d{6}', code) else 'ocr-code-check'
        if pn != code and not flag: flag = 'ocr-normalised'
        if not re.search(r'[A-Za-z]{3}', sl or ''): continue
        rows.append([str(pi+1), ref or '', code, (sl or '').strip(), (en or '').strip(), (sr or '').strip(), flag])
with open(out, 'w', encoding='utf-8') as f:
    f.write('#pdfpage\tref\tpartNo\tname_sl\tname_en\tname_sr\tflag\n')
    for r in rows: f.write('\t'.join(r) + '\n')
print(len(rows), 'rows;', sum(1 for r in rows if r[6]=='ocr-code-check'), 'code-check')
