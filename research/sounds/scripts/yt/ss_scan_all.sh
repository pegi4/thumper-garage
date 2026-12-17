#!/bin/sh
# Small singles (sx125, sm610, vit401): frame scan of every downloaded file, long files in 200 s chunks.
# usage: ss_scan_all.sh <outdir>   (outputs <outdir>/<bike>/<id>[.cNNN].json + .txt)
# Each python run is capped: systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0, one at a time.
HERE=$(cd "$(dirname "$0")" && pwd)
RAW=$(cd "$HERE/../../yt-raw" && pwd)
OUT=$1
for b in sx125 sm610 vit401; do
  mkdir -p "$OUT/$b"
  for f in "$RAW/$b"/*; do
    id=$(basename "$f"); id=${id%.*}
    dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f" | cut -d. -f1)
    if [ "$dur" -le 260 ]; then
      [ -s "$OUT/$b/$id.json" ] || systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 \
        python3 -I "$HERE/ss_single_analyse.py" scan "$f" "$OUT/$b/$id.json" > "$OUT/$b/$id.txt" 2>&1
    else
      t=0
      while [ "$t" -lt "$dur" ]; do
        e=$((t + 200)); c=$(printf %04d $t)
        [ -s "$OUT/$b/$id.c$c.json" ] || systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 \
          python3 -I "$HERE/ss_single_analyse.py" scan "$f" "$OUT/$b/$id.c$c.json" --t0 $t --t1 $e > "$OUT/$b/$id.c$c.txt" 2>&1
        t=$e
      done
    fi
    echo "done $b $id"
  done
done
