#!/usr/bin/env bash
# Render exploded-view (diagram) pages of the downloaded catalogues to fiche/*.png (100 dpi gray).
# usage: tools/heavy.sh bash _scripts/render_fiche.sh <family_dir>
set -euo pipefail
F="$1"; cd "$F"
r() { # pdf prefix pages...
  pdf="$1"; pre="$2"; shift 2
  for p in "$@"; do pdftoppm -r 100 -gray -png -f "$p" -l "$p" -singlefile "$pdf" "fiche/${pre}_p$(printf %02d "$p")"; done
}
r raw/obnovi/A3MS_A3ML.pdf a3ms1985 5 7 9 11 13 15 17 19 21 23 25 27 29 31 33 35 37 39 41
r raw/obnovi/A3_SL_L_S.pdf a3slls 3 5 7 9 11 13 15 17 19 21 23 25 27 29 31 33 35 37 39 41 43 45
r raw/obnovi/Sprint_Targa_Targa.pdf sprint_targa2001 6 8 10 12 14 16 18 20 22 24 26 28 30 32 34 36 38 40 42 44
r raw/obnovi/A35S_A35L_A35SL.pdf a35slsl $(seq 3 19)
r raw/obnovi/Colibri_A5.pdf colibri_a5 $(seq 2 19)
