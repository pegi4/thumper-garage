#!/bin/sh
# usage: ss_seg_run.sh <bike> <spec file> <outdir>
# spec lines: <videoId> t0:t1:condition[:f0hint] [...]   -> <outdir>/<bike>/<videoId>.seg.json (+ .seg.txt)
HERE=$(cd "$(dirname "$0")" && pwd)
RAW=$(cd "$HERE/../../yt-raw" && pwd)
b=$1; spec=$2; out=$3; mkdir -p "$out/$b"
grep -v '^#' "$spec" | while read -r id segs; do
  [ -z "$id" ] && continue
  f=$(ls "$RAW/$b/$id".* | head -1)
  # shellcheck disable=SC2086
  systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 \
    python3 -I "$HERE/ss_single_analyse.py" seg "$f" "$out/$b/$id.seg.json" $segs > "$out/$b/$id.seg.txt" 2>&1
  echo "done $id"
done
