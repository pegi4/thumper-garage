#!/bin/sh
# run auto analysis for all files of fz6 (i4) and f900xr (t270), one at a time, 2G cap
R=/home/pegi4/Documents/motors3d/research/sounds/yt-raw
W=/home/pegi4/Documents/motors3d/research/sounds/yt-raw/_work/fz6-f900xr; S=$(cd "$(dirname "$0")" && pwd); cd "$W"
for f in $R/fz6/*; do id=$(basename "$f"); id=${id%.*}
  systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 python3 -I "$S/fb_analyse.py" "$f" i4 out/fz6_$id.json
done
for f in $R/f900xr/*; do id=$(basename "$f"); id=${id%.*}
  systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 python3 -I "$S/fb_analyse.py" "$f" t270 out/f900xr_$id.json
done
