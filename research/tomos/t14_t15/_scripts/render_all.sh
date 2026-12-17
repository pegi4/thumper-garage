#!/usr/bin/env bash
# Render every catalogue page to raw/render/<cat>/p-NN.png (100 dpi, gray). Run through tools/heavy.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
declare -A F=([PC14TL80]=tomos_14TL [PC15SLC80]=tomos_15_SLC [PCE90]=tomos_90_Electronic [PC14TLS]=tomos_14TL_15TL_14TLS [PCC15]=tomos_Colibri_15)
for c in "${!F[@]}"; do mkdir -p raw/render/$c; pdftoppm -r 100 -gray -png raw/obnovi/${F[$c]}.pdf raw/render/$c/p; done
