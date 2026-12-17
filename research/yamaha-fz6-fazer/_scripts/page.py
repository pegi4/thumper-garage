# usage: python3 -I page.py <txt> <pdfpage> [<pdfpage2>]  -> print page text
import sys
t=open(sys.argv[1],encoding='utf-8',errors='replace').read().split('\f')
a=int(sys.argv[2]); b=int(sys.argv[3]) if len(sys.argv)>3 else a
for i in range(a,b+1):
    print(f'=================== PDF page {i}'); print(t[i-1])
