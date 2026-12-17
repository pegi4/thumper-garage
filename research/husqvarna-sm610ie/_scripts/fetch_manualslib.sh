#!/usr/bin/env bash
# Fetch public ManualsLib (manualslib.mx mirror) page views, keep only the extracted text layer per page.
# Usage: fetch_manualslib.sh <manual-id> <slug> <outdir-name> <first> <last>
# Example: fetch_manualslib.sh 246578 Husqvarna-Sm-610 manualslib-mx-wm2007 1 503
set -u
ROOT=/home/pegi4/Documents/motors3d/research/husqvarna-sm610ie
ID=$1; SLUG=$2; OUT=$ROOT/raw/$3; A=$4; B=$5
mkdir -p "$OUT/pages"
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
TMP=$(mktemp -d)
for p in $(seq "$A" "$B"); do
  j=$OUT/pages/p$(printf %03d "$p").json
  [ -s "$j" ] && continue
  curl -sL --max-time 60 -A "$UA" -o "$TMP/p.html" "https://www.manualslib.mx/manual/$ID/$SLUG.html?page=$p"
  python3 -I "$ROOT/_scripts/ml_extract.py" "$TMP/p.html" "$j" "$p" || echo "extract fail $p"
  sleep 1.5
done
rm -rf "$TMP"
echo done
