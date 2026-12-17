#!/usr/bin/env bash
# Render the exploded-view (diagram) pages of each factory catalogue to fiche/<catalogue>/pNN_<slug>.png
# usage (from family dir): tools/heavy.sh bash _scripts/render_fiche.sh
set -euo pipefail
while IFS=$'\t' read -r cid pdf page title; do
  [ -n "$cid" ] || continue
  slug=$(echo "$title" | tr 'A-ZČŠŽ' 'a-zcsz' | sed 's/[^a-z0-9]\+/-/g; s/^-//; s/-$//' | cut -c1-48)
  mkdir -p "fiche/$cid"
  out=$(printf "fiche/%s/p%02d_%s" "$cid" "$page" "$slug")
  [ -f "$out.png" ] && continue
  pdftoppm -f "$page" -l "$page" -r 120 -gray -png -singlefile "$pdf" "$out"
done < _work/diagram_pages.tsv
