import re,sys,json
t=open(sys.argv[1]).read(); d=json.load(open(sys.argv[2]))
got=set((p['part_no'],p['ref']) for f in d['figures'] for p in f['parts'])
pages=re.split(r'==== PDF PAGE (\d+) ====\n',t)
lo,hi=int(sys.argv[3]),int(sys.argv[4])
for i in range(1,len(pages),2):
    if not lo<=int(pages[i])<=hi: continue
    for l in pages[i+1].splitlines():
        for m in re.finditer(r'(\d{1,3}(?:-\d{1,2})?)\s+(\d{5}-[0-9A-Z]{5}(?:-[0-9A-Z]{3})?)',l):
            if (m.group(2),m.group(1)) not in got: print(pages[i],'|',l.strip()[:150])
