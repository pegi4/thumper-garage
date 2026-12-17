import re,sys
txt=open(sys.argv[1],encoding='utf-8',errors='replace').read()
pages=re.split(r'==== PDF PAGE (\d+) ====\n',txt)[1:]
PN=re.compile(r'(?<![\w.])[0-9oOuUBmlI@AvW?Q]{2,3}[.,"\'][0-9oOuUBlIO]{3}(?![\w.])')
for i in range(0,len(pages),2):
    n=int(pages[i]); body=pages[i+1]
    k=len(PN.findall(body))
    lines=[l.strip() for l in body.splitlines() if re.search(r'[A-ZČŠŽ]{4,}',l)]
    foot=[l.strip() for l in body.splitlines() if re.search(r'NMP|\d+/\d+|Skupina|Section|SKUPINA|Siika',l)]
    print(n,k,'|',' / '.join(lines[:3])[:110],'|',' '.join(foot)[:60])
