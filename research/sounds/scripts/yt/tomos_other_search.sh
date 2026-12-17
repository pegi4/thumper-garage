#!/bin/sh
# Polite metadata-only YouTube search for the tomos-other reference set.
# usage: tomos_other_search.sh <outdir> <tag> <N> <query...>
# Writes <outdir>/<tag>.jsonl (flat-playlist metadata, no media). No cookies, no login.
out=$1; tag=$2; n=$3; shift 3
/home/pegi4/.local/bin/yt-dlp --flat-playlist --dump-json --sleep-requests 1 --no-warnings \
  "ytsearch$n:$*" > "$out/$tag.jsonl" 2> "$out/$tag.err"
echo "$tag: $(wc -l < "$out/$tag.jsonl") results; err: $(head -c 300 "$out/$tag.err")"
