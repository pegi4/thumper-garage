#!/usr/bin/env bash
# Fetch c8software partFinder Husqvarna fiche pages + diagram images from a dealer site.
# Usage: SITE=wcm|hv fetch_c8.sh <year/model-slug> ...   e.g. SITE=wcm fetch_c8.sh 2018/vitpilen-401-eu
#   wcm = West Coast Motorcycles (westcoastmotorcycles.com.au)  -> raw/c8-wcm/      (full row lists)
#   hv  = Hunter Valley Motorsports (c8software.com.au/bikeshop/huntervalley) -> raw/c8-huntervalley/
#         (HV hides some rows on 2024+ catalogues; used only for MY2025 which WCM does not carry)
# Pages are saved as untrusted data and are never executed.
set -u
ROOT=/home/pegi4/Documents/motors3d/research/husqvarna-vitpilen401
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
case "${SITE:-wcm}" in
  wcm) H=https://westcoastmotorcycles.com.au; P=/partFinder/fiche/husqvarna; IMGRE='/img/fiche/[^"]*'; OUT=$ROOT/raw/c8-wcm ;;
  hv)  H=https://c8software.com.au; P=/bikeshop/huntervalley/partFinder/fiche/husqvarna; IMGRE='/bikeshop/huntervalley/img/fiche/[^"]*'; OUT=$ROOT/raw/c8-huntervalley ;;
esac
mkdir -p "$OUT"
for m in "$@"; do
  d=$OUT/$(echo "$m" | tr / _)
  mkdir -p "$d/img"
  idx=$OUT/$(echo "$m" | tr / _).index.html
  [ -s "$idx" ] || { curl -sL -m 60 -A "$UA" -o "$idx" "$H$P/$m"; sleep 1; }
  : > "$d/img/map.txt"
  for a in $(grep -oi "partFinder/fiche/husqvarna/$m/[a-z0-9-]*" "$idx" | sort -u | sed 's#.*/##'); do
    f=$d/$a.html
    if [ ! -s "$f" ]; then
      curl -sL -m 60 -A "$UA" -o "$f" "$H$P/$m/$a"; sleep 1
    fi
    for img in $(grep -o "src=\"$IMGRE\"" "$f" | sed 's/src="//;s/"$//' | sort -u); do
      bn=$(basename "$img")
      if [ ! -s "$d/img/$bn" ]; then
        curl -sL -m 60 -A "$UA" -o "$d/img/$bn" "$H$img"; sleep 0.5
      fi
      echo "$a $bn" >> "$d/img/map.txt"
    done
    echo "$m $a $(wc -c < "$f")"
  done
done
