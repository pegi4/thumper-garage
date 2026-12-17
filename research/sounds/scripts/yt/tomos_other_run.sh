#!/bin/sh
# Analyse every audio file of the given bikes -> <outdir>/<bike>/<id>.json (one at a time, 2G cap).
# usage: tomos_other_run.sh <outdir> <bike-id>...
out=$1; shift
PY=/home/pegi4/Documents/motors3d/.asset-venv/bin/python
HERE=/home/pegi4/Documents/motors3d/research/sounds/scripts/yt
for bike in "$@"; do
  mkdir -p "$out/$bike"
  for f in /home/pegi4/Documents/motors3d/research/sounds/yt-raw/$bike/*; do
    case "$f" in *.info.json|*.part) continue;; esac
    id=$(basename "$f"); id=${id%.*}
    [ -s "$out/$bike/$id.json" ] && continue
    fmax=300; [ "$bike" = tomos-racers ] && fmax=320
    systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 "$PY" -I "$HERE/tomos_other_analyse.py" "$f" "$out/$bike/$id.json" --fmax $fmax 2>&1 | grep -v Warning | head -3
    echo "$bike $id done"
  done
done
