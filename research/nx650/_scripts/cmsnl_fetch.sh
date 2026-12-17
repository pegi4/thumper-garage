#!/bin/bash
# usage: cmsnl_fetch.sh <modelid> <slug>
MID=$1; SLUG=$2
D=/home/pegi4/Documents/motors3d/research/nx650
R=$D/raw/cmsnl-$SLUG; F=$D/fiche/$SLUG
mkdir -p $R $F
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
curl -sL -A "$UA" -o $R/index.html "https://www.cmsnl.com/x_model$MID/partslist/"
for a in $(grep -oE 'partslist/[^"]+\.html' $R/index.html | sed 's#partslist/##' | sort -u); do
  [ -s $R/$a ] || { curl -sL -A "$UA" -o $R/$a "https://www.cmsnl.com/x_model$MID/partslist/$a"; sleep 1; }
done
python3 -I $D/_scripts/cmsnl_parse.py $R/parsed.json $R/[EF]*.html > $R/parse.log
python3 -I - $R/parsed.json $F <<'PY'
import json,sys,re,subprocess
d=json.load(open(sys.argv[1]))
for k,v in d.items():
    u=v.get('diagram_url')
    if not u: continue
    code=k.replace('.html','')
    name=re.sub(r'[^A-Za-z0-9]+','-',v.get('assembly') or 'x').strip('-').lower()
    ext=u.rsplit('.',1)[1]
    out=f"{sys.argv[2]}/{code}_{name}.{ext}"
    subprocess.run(['curl','-sL','-A','Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0','-o',out,u])
PY
echo done $SLUG
