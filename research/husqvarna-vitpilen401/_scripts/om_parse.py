#!/usr/bin/env python3
"""Generic key/value parser for the owner's-manual technical-data dumps (text/om-techdata/<doc>.txt).
Import: from om_parse import parse_doc  -> {key: {'v': str, 'page': int, 'line': str}}
Keys: '<section> / <header> / <label>' with section = numbered chapter title (Engine, Chassis, ...).
Torque tables are skipped (lines with 'Nm (')."""
import re
TORQUE = re.compile(r'\bNm\b|Loctite|lbf ft')
def parse_doc(path):
    out = {}; section = ''; header = None; hind = 0; last = None
    for raw in open(path, encoding='utf-8'):
        m0 = re.match(r'p(\d+)\|(.*)$', raw.rstrip('\n'))
        if not m0: continue
        page, line = int(m0.group(1)), m0.group(2)
        if TORQUE.search(line) or re.search(r'TECHNICAL (DATA|SPECIFICATIONS)\s+\d+$', line) or re.match(r'^\s*\d{2,3}\s*$', line):
            continue
        h = re.match(r'^\s*(\d+\.\d+(?:\.\d+)?)\s+(\S.*?)\s*$', line)
        if h and not re.search(r'\s{2,}', h.group(2)):
            section = h.group(2); header = None; last = None; continue
        ind = len(line) - len(line.lstrip())
        m = re.match(r'^(\s*)(\S.*?\S|\S)\s{2,}(\S.*?)\s*$', line)
        if m:
            label, val = m.group(2), m.group(3)
            if header and ind > hind:
                key = f'{section} / {header} / {label}'
            else:
                key = f'{section} / {label}'; header = None
            out.setdefault(key, {'v': val, 'page': page, 'line': line.strip()})
            last = key
        else:
            txt = line.strip()
            if not txt: continue
            if last and ind >= 30 and txt[0].islower():
                out[last]['v'] += ' ' + txt; continue
            if len(txt) < 60 and not txt.endswith('.'):
                header, hind = txt, ind; last = None
    return out
if __name__ == '__main__':
    import sys, json
    print(json.dumps(parse_doc(sys.argv[1]), indent=1, ensure_ascii=False))
