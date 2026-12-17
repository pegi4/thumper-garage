#!/bin/sh
# Scan every XR650R / XR650L YouTube reference file (whole-file timeline; chunks of 300 s for long files).
# usage: xr_scan_all.sh <outdir>   (outdir OUTSIDE research/sounds/yt-raw)
S=/home/pegi4/Documents/motors3d/research/sounds/scripts/yt/xr_single_analyse.py
RAW=/home/pegi4/Documents/motors3d/research/sounds/yt-raw
OUT=$1; mkdir -p "$OUT"
for bike in xr650r xr650l; do
  for f in "$RAW/$bike"/*; do
    case "$f" in *.webm|*.m4a|*.opus) ;; *) continue;; esac
    id=$(basename "$f"); id=${id%.*}
    [ -s "$OUT/$id.txt" ] && continue
    d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f" | cut -d. -f1)
    if [ "$d" -gt 320 ]; then
      ss=0; : > "$OUT/$id.txt"
      while [ "$ss" -lt "$d" ]; do
        systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 /usr/bin/python3 -I "$S" scan "$f" "$OUT/${id}__$ss.json" --fmin 7 --fmax 75 --hop 0.2 --ss $ss --t 300 >> "$OUT/$id.txt" 2>&1
        ss=$((ss+300))
      done
    else
      hop=0.1; [ "$d" -gt 150 ] && hop=0.2
      systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 /usr/bin/python3 -I "$S" scan "$f" "$OUT/$id.json" --fmin 7 --fmax 75 --hop $hop > "$OUT/$id.txt" 2>&1
    fi
    echo "done $bike $id"
  done
done
