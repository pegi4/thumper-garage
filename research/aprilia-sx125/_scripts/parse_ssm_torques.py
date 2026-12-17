#!/usr/bin/env python3
"""Parse the tightening-torque tables (PDF pages 14-60) of the RS 125/Tuono 125 E4 SSM text dump.
Usage: python3 -I parse_ssm_torques.py <paged.txt> <out.json>"""
import json, re, sys
src, out = sys.argv[1], sys.argv[2]
page = None; section = None; table = None; rows = []; last = None
HEAD = re.compile(r'^\s{15,}([A-Z][A-Z0-9 /&\-\.]{3,})\s*$')
ROW = re.compile(r'^\s*(\d+|-)\s+(\S.*?\S)\s{2,}(M\d[\w.,x×]*|Ø[\s\d.x]*|-|Self[- ]tapping(?: Ø)?|\S+)\s+(\d+|-)\s+((?:\d[\d.,]*(?:\s*[-+/]+\s*[\d.,]+)?\s*Nm|\d[\d.,]*\s*[-]\s*[\d.,]+\s*Nm)[^\n]*?)(?:\s{2,}(\S.*))?$')
for line in open(src, encoding='utf-8'):
    line = line.rstrip('\n')
    m = re.match(r'==== PDF PAGE (\d+) ====', line)
    if m:
        page = int(m.group(1)); last = None; continue
    if page is None or page < 14: continue
    if page > 60: break
    s = line.strip()
    if s in ('Chassis', 'Engine'): section = s; continue
    if s in ('Front side', 'Central part', 'Back side'): continue
    h = HEAD.match(line)
    if 'Overhaul data' in s: break
    if h and 'Nm' not in line and not h.group(1).startswith('CHAR'):
        table = h.group(1).strip(); last = None; continue
    r = ROW.match(line)
    if r and table:
        pos, desc, typ, qty, torque, notes = r.groups()
        last = {'page': page, 'section': section, 'table': table, 'pos': pos, 'desc': desc.strip(), 'type': typ.strip(),
                'qty': int(qty) if qty.isdigit() else None, 'torque_raw': torque.strip(), 'notes': (notes or '').strip(), 'line': s}
        rows.append(last); continue
    if last and s and not s.startswith(('CHAR -', 'RS 125', 'Characteristics', 'pos.', 'Specification')):
        # continuation of a wrapped description / torque / note cell
        parts = re.split(r'\s{2,}', s)
        last.setdefault('wrap', []).append(s)
for r in rows:
    w = ' '.join(r.pop('wrap', []))
    if w:
        r['continuation'] = w
        tm = re.search(r'([\d.]+\s*lb ft\))', w)
        if '(' in r['torque_raw'] and ')' not in r['torque_raw'] and tm:
            r['torque_raw'] += ' ' + tm.group(1); w = w.replace(tm.group(1), '').strip()
        rest = re.sub(r'\s{2,}', ' ', w).strip()
        if re.fullmatch(r'[+\d°)\s.lbft(]*', rest):
            r['torque_raw'] += ' ' + rest; rest = ''
        if rest: r['desc'] = (r['desc'] + ' ' + rest).replace('- ', '').strip() if r['desc'].endswith('-') else r['desc'] + ' ' + rest
    t = r['torque_raw']
    m = re.match(r'([\d.]+)\s*(?:\+/-\s*([\d.]+))?\s*(?:-\s*([\d.]+))?\s*Nm', t)
    if m:
        a = float(m.group(1))
        if m.group(3): r['nm_min'] = a; r['nm_max'] = float(m.group(3)); r['nm'] = round((a + float(m.group(3))) / 2, 2)
        else: r['nm'] = a
        if m.group(2): r['nm_tol'] = float(m.group(2))
    if '+' in t and '°' in (t + r.get('continuation', '') + r['notes']): r['angle'] = True
json.dump(rows, open(out, 'w'), indent=1, ensure_ascii=False)
print(len(rows), 'rows;', sum(1 for r in rows if r['section'] == 'Engine'), 'engine;', sum(1 for r in rows if 'nm' not in r), 'unparsed torque')
