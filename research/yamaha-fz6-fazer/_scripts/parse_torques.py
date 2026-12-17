# Parse Yamaha SM "TIGHTENING TORQUES" tables (pdftotext -layout). usage: parse_torques.py <txt> <page>[,<page>..] <engine|chassis> <out.json>
import sys,re,json
pages=open(sys.argv[1],encoding='utf-8',errors='replace').read().split('\f')
pp=[int(x) for x in sys.argv[2].split(',')]; kind=sys.argv[3]
FAST=r'(?:Bolt|Nut|Screw|Clamp|Union bolt|Stud bolt|Plug|–|-)'
if kind=='engine':
    rx=re.compile(r'^\s*(?P<item>\S.*?)\s{2,}(?P<fast>'+FAST+r')\s+(?P<thr>M\d+)\s+(?P<qty>\d+)\s+(?P<rest>.*)$')
else:
    rx=re.compile(r'^\s*(?P<item>\S.*?)\s{2,}(?P<thr>M\d+|–)\s+(?P<rest>\S.*)$')
rows=[]
for p in pp:
    last=None
    for l in pages[p-1].split('\n'):
        if re.match(r'^\s*NOTE',l): last=None; continue
        if not l.strip() or re.search(r'Thread|Tightening|Item|size\s+Nm|TIGHTENING|^\s*\d-\d+\s*$',l): continue
        if kind=='engine' and last is not None and re.match(r'^\s*'+FAST+r'\s+M\d+\s+\d+\s',l):
            l=' '+last['item']+'   '+l.strip()
        m=rx.match(l)
        if m:
            rest=re.split(r'\s{2,}',m.group('rest').strip())
            nm=None;mkg=None;ftlb=None;rem=[]
            # first three numeric-ish tokens are Nm, m·kg, ft·lb (may include '+ 150_')
            nums=[t for t in rest]
            vals=[];
            for t in nums:
                if len(vals)<3 and re.match(r'^(1st |2nd )?[\d.]+(\s*\+\s*\d+_)?$',t): vals.append(t)
                elif len(vals)<3 and re.match(r'^See NOTE',t): rem.append(t)
                else: rem.append(t)
            r={'item':m.group('item').strip(),'fastener':m.group('fast') if kind=='engine' else None,'thread':m.group('thr'),
               'qty':int(m.group('qty')) if kind=='engine' else None,'Nm':vals[0] if vals else None,'mkg':vals[1] if len(vals)>1 else None,
               'ftlb':vals[2] if len(vals)>2 else None,'remarks':' '.join(rem) or None,'pdfPage':p,'raw':[l.rstrip()]}
            rows.append(r); last=r
        elif last is not None:
            t=l.strip()
            # continuation: wrapped item name or wrapped remark / second torque stage
            if re.match(r'^2nd ',t):
                last['Nm']=(last['Nm'] or '')+' / '+t; last['raw'].append(l.rstrip())
            elif len(l)-len(l.lstrip())>60:
                last['remarks']=((last['remarks'] or '')+' '+t).strip(); last['raw'].append(l.rstrip())
            else:
                last['item']+=' '+t; last['raw'].append(l.rstrip())
for r in rows:
    r['Nm']=r['Nm'].replace('_','°') if r['Nm'] else None
    for k in ('mkg','ftlb'):
        if r[k]: r[k]=r[k].replace('_','°')
json.dump(rows,open(sys.argv[4],'w'),indent=1,ensure_ascii=False); print(len(rows),'rows')
