#!/usr/bin/env bash
# TX 50 exploded views (tomosforum copy) + Colibri covers; usage: tools/heavy.sh bash _scripts/render_fiche2.sh <family_dir>
set -euo pipefail
cd "$1"
for p in $(seq 1 20); do pdftoppm -r 100 -gray -png -f $p -l $p -singlefile raw/tomosforum/TX_50_Exploded_V.pdf fiche/tx50_tf_p$(printf %02d $p); done
pdftoppm -r 100 -gray -png -f 1 -l 1 -singlefile raw/tomosforum/Colibri_ATM_Exploded_V.pdf references/colibri_50kmh_catalogue_cover_tf
pdftoppm -r 100 -gray -png -f 1 -l 1 -singlefile raw/obnovi/Colibri_A5.pdf references/colibri_a5_catalogue_cover_obnovi
