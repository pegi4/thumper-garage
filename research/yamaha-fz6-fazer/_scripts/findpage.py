# usage: python3 -I findpage.py <txt> <regex> [context_lines]
# Prints PDF page number (form-feed separated pdftotext output) and matching lines.
import sys,re
t=open(sys.argv[1],encoding='utf-8',errors='replace').read().split('\f')
rx=re.compile(sys.argv[2],re.I); ctx=int(sys.argv[3]) if len(sys.argv)>3 else 0
for i,p in enumerate(t,1):
    L=p.split('\n')
    for j,l in enumerate(L):
        if rx.search(l):
            print(f'p{i}: '+' | '.join(x.strip() for x in L[max(0,j-ctx):j+ctx+1]))
