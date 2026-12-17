# Parse workshop manual section X torque tables (PDF pages 465-473) from ManualsLib text-layer JSON.
import json, re, sys
base = sys.argv[1]
out = []
section = None
for p in range(465, 474):
    d = json.load(open(f"{base}/p{p:03d}.json"))
    t = d['text']
    lines = [l for l in t.split('\n') if not re.match(r'^(COPPIE DI SERRAGGIO|TORQUE WRENCH SETTINGS|COUPLES DE SERRAGE|ANZIEHMOMENTE|PARES DE TORSION|Part\. N\.|X\.\d+|Applicazione/|COPPIE DI SERRAGGIO \(|- 5%\)|\(\+/- 5%\))', l)]
    txt = ' '.join(lines)
    txt = re.sub(r'\s+', ' ', txt)
    # section markers
    pos = 0
    pat = re.compile(r'((?:M[\d,]+x[\d,\.]+)|(?:ø[\d,]+))\s*(\([^)]*\))?\s*(\(\*\)\s*\(\*\)\s*\(\*\)|([\d,\.]+)\s*Nm\s*(\+\s*90°)?)\s*([\d,\.]+\s*Kgm(\+90°)?)?\s*([\d\.,]+\s*ft/?lb(\+90°)?)?')
    for m in pat.finditer(txt):
        name = txt[pos:m.start()].strip()
        pos = m.end()
        for sec in ('MOTORE/ ENGINE', 'MOTOTELAIO/ CHASSIS'):
            if sec in name:
                section = 'engine' if sec.startswith('MOTORE') else 'chassis'
                name = name.split(sec)[-1]
                name = re.sub(r'^.*?Aplicación', '', name).strip()
        if name.startswith('(*)'):
            name = re.sub(r'^\(\*\):.*?(ft/lb\.|Nm\.)\s*', '', name)
        name = re.sub(r'^\d?\s*(lb|ft/lb)\s+', '', name)
        if name in ('MOTEUR','CHASSIS') or name.endswith('MOTEUR') or name.endswith('CHASSIS') or name.startswith('MOTEUR') or name.startswith('CHASSIS'):
            name = {'engine':'Dado fiss. testa/ Cylinder head fastening nut','chassis':'Vite fiss. inferiore telaio posteriore/ Rear frame lower fastening screw'}[section]
        parts = [s.strip() for s in name.split('/')]
        en = parts[1] if len(parts) > 1 else parts[0]
        it = parts[0]
        nm = m.group(4)
        out.append({'pdfPage': p, 'manualPage': f"X.{p-463}", 'group': section, 'item_en': en, 'item_it': it,
                    'thread': m.group(1), 'threadlocker': (m.group(2) or '').strip('() ') or None,
                    'torque_Nm': (nm.replace(',', '.') + (' +90°' if m.group(5) else '')) if nm else 'see note (*): 10-12 Nm twice',
                    'kgm': (m.group(6) or '').strip() or None, 'ftlb': (m.group(8) or '').strip() or None})
print(json.dumps(out, indent=1, ensure_ascii=False))
