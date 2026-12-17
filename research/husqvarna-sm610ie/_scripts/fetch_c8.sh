#!/usr/bin/env bash
# Fetch Hunter Valley Motorsports (c8software) Husqvarna fiche pages + diagram images.
# Usage: fetch_c8.sh <year/model-slug> ...   (pages saved as untrusted data under raw/c8-huntervalley/)
# Never executes anything downloaded.
set -u
ROOT=/home/pegi4/Documents/motors3d/research/husqvarna-sm610ie
OUT=$ROOT/raw/c8-huntervalley
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
B=https://c8software.com.au/bikeshop/huntervalley/partFinder/fiche/husqvarna
H=https://c8software.com.au
for m in "$@"; do
  d=$OUT/$(echo "$m" | tr / _)
  mkdir -p "$d/img"
  idx=$OUT/$(echo "$m" | tr / _).index.html
  [ -s "$idx" ] || curl -sL -A "$UA" -o "$idx" "$B/$m"
  for a in $(grep -oi "partFinder/fiche/husqvarna/$m/[a-z0-9-]*" "$idx" | sort -u | sed 's#.*/##'); do
    f=$d/$a.html
    if [ ! -s "$f" ]; then
      curl -sL -A "$UA" -o "$f" "$B/$m/$a"; sleep 1
    fi
    for img in $(grep -o 'src="/bikeshop/huntervalley/img/fiche/[^"]*"' "$f" | sed 's/src="//;s/"$//' | sort -u); do
      bn=$(basename "$img")
      if [ ! -s "$d/img/$bn" ]; then
        curl -sL -A "$UA" -o "$d/img/$bn" "$H$img"; sleep 0.5
      fi
      echo "$a $bn" >> "$d/img/map.txt"
    done
    echo "$m $a $(wc -c < "$f")"
  done
done
