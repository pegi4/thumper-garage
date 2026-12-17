import re, json, sys
T=open('/home/pegi4/Documents/motors3d/research/dr650se/text/partscat-M1-E24-2020-5-1st.paged.txt',errors='replace').read().replace('\f','')
idx=T[T.index('==== PDF PAGE 447 ===='):]
figs=json.load(open(sys.argv[1]))
got=set((f['fig'],p['ref'],p['partNo']) for f in figs for p in f['parts'])
lastpn=None; pairs=[]
for line in idx.splitlines():
    # columns: tokens "PN  FIG-REF" or bare "FIG-REF" continuing previous PN in same column -> approximate by position
    for m in re.finditer(r'(\d{5}-[0-9A-Z]{5}(?:-[0-9A-Z]{3})?)\s+(\d{3}[A-Z])-(\d{1,3}(?:-\d)?)',line):
        pairs.append((m.group(2),m.group(3),m.group(1)))
miss=[p for p in pairs if p not in got]
print(len(pairs),'index pairs;',len(miss),'missing'); print(miss[:80])
