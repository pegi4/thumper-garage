#!/bin/sh
ROOT=/home/pegi4/Documents/motors3d
OUT=$2; mkdir -p "$OUT"
grep -v '^#' "$1" | while read bike id ext segs; do
  [ -z "$bike" ] && continue
  systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 nice python3 -I "$ROOT/research/sounds/scripts/yt/yt_single_analyse.py" trans \
    "$ROOT/research/sounds/yt-raw/$bike/$id.$ext" "$OUT/$id.trans.json" $segs > "$OUT/$id.trans.txt" 2>&1
  echo "$bike $id trans done"
done
