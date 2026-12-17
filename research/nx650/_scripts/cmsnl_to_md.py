import json,sys,re
src, title, url_base, out_md, out_json, fiche_dir = sys.argv[1:7]
d=json.load(open(src))
def key(k):
    return k
res={'title':title,'source_url':url_base,'nature':'dealer fiche site (CMSNL, reproduces Honda parts catalogue diagrams + parts lists)','assemblies':[]}
lines=[f'# {title}\n',f'Source: {url_base} (CMSNL online parts fiche; diagrams are Honda parts-catalogue illustrations, fig codes like MN93-F2900A).\n','Retrieved 2026-12-16. Columns: ref = callout number on diagram; qty = quantity per assembly as listed; serial = frame/engine serial applicability if given.\n']
import os
fiche=sorted(os.listdir(fiche_dir))
for k in sorted(d):
    v=d[k]; code=re.sub(r'(%20)+','_',k.replace('.html',''))
    img=[f for f in fiche if f.startswith(code+'_')]
    a={'code':code,'assembly':v.get('assembly'),'page_url':url_base+k,'diagram_url':v.get('diagram_url'),'diagram_file':(f'fiche/{os.path.basename(fiche_dir)}/'+img[0]) if img else None,'parts':v['parts']}
    res['assemblies'].append(a)
    lines.append(f"\n## {code} {v.get('assembly')}\n")
    lines.append(f"Page: {url_base}{k}  \nDiagram: {a['diagram_file']}\n")
    lines.append('| ref | part number | name | qty | serial/notes |\n|---|---|---|---|---|')
    for p in v['parts']:
        sn=' '.join(x for x in [p.get('serial_from') or '', ('-'+p['serial_to']) if p.get('serial_to') else '', p.get('notes') or ''] if x)
        lines.append(f"| {p['ref']} | {p['part_number']} | {p['name'] or ''} | {p['qty']} | {sn} |")
json.dump(res,open(out_json,'w'),indent=1,ensure_ascii=False)
open(out_md,'w').write('\n'.join(lines)+'\n')
print(len(res['assemblies']), sum(len(a['parts']) for a in res['assemblies']))
