#!/bin/sh
# usage: run_segs.sh <segments.txt> <outdir>   (memory-capped; one file at a time)
ROOT=/home/pegi4/Documents/motors3d
OUT=$2; mkdir -p "$OUT"
grep -v '^#' "$1" | while read bike id ext segs; do
  [ -z "$bike" ] && continue
  systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 nice python3 -I "$ROOT/research/sounds/scripts/yt/yt_single_analyse.py" seg \
    "$ROOT/research/sounds/yt-raw/$bike/$id.$ext" "$OUT/$id.seg.json" $segs > "$OUT/$id.seg.txt" 2>&1
  echo "$bike $id done"
done
