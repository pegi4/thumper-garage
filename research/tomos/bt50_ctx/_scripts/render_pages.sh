#!/usr/bin/env bash
# Render the downloaded PDFs (untrusted data, only read by poppler) to grayscale PNG pages.
# Usage: tools/heavy.sh bash research/tomos/bt50_ctx/_scripts/render_pages.sh <family_dir> [dpi]
set -euo pipefail
B="$1"; DPI="${2:-100}"
out="$B/raw/render"; mkdir -p "$out"
render() { local pdf="$1" tag="$2"; mkdir -p "$out/$tag"; pdftoppm -gray -r "$DPI" -png "$pdf" "$out/$tag/p"; }
render "$B/raw/obnovi/katalog_ATX_50C.pdf" pc_atx50c
render "$B/raw/obnovi/katalog_BT_50_S.pdf" pc_bt50s
render "$B/raw/obnovi/katalog_CTX_80.pdf" pc_ctx80
render "$B/raw/tomosforum/ATX_Exploded_V.pdf" tf_atx
render "$B/raw/tomosforum/BT_50_N_Exploded_V.pdf" tf_bt50n
render "$B/raw/tomosforum/BT_50_S_Exploded_V.pdf" tf_bt50s
render "$B/raw/tomosforum/Instruction_manual_AT50,ATX.pdf" om_at50_atx
render "$B/raw/tomosforum/Workshopmanual_NTX_ATX.pdf" wm_ntx_atx
du -sh "$out"/*
