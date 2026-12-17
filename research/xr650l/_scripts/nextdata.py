import json,sys,re
html=open(sys.argv[1],encoding='utf-8',errors='replace').read()
m=re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',html,re.S)
d=json.loads(m.group(1))
json.dump(d,open(sys.argv[2],'w'),indent=1)
