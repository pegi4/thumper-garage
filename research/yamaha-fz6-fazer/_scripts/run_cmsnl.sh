#!/bin/bash
# Scrape the CMSNL fiche for the S1 FZ6-S/FZ6-N catalogues used in parts.json (England market where available).
D=/home/pegi4/Documents/motors3d/research/yamaha-fz6-fazer
S=$D/_scripts/cmsnl_scrape.py
run(){ id=$1; tag=$2; fiche=$3; python3 -I $S x_model$id $D/raw/cmsnl-$tag $D/data/cmsnl_$tag.json $fiche ${tag}_ 2>$D/raw/cmsnl-$tag.log; echo "done $tag"; }
run 45361 fz6s-2005-5vx6-england $D/fiche/fz6s-2005-5vx6-england
run 45346 fz6s-2004-5vx1-england -
run 45375 fz6s-2006-5vxb-england -
run 45391 fz6ss-2006-5vxd-england -
run 45406 fz6s-2007-5vxl-england -
run 43060 fz6n-2005-1b33-england -
