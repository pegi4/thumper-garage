#!/bin/sh
# usage: download.sh <bike-id> <videoId> [section e.g. "*1:40-2:50"]
# Audio only, native container (no re-encode), polite sleeps, no cookies/login.
set -e
ROOT=/home/pegi4/Documents/motors3d/research/sounds/yt-raw
bike=$1; id=$2; sec=$3
mkdir -p "$ROOT/$bike"
if [ -n "$sec" ]; then SEC="--download-sections $sec"; else SEC=""; fi
/home/pegi4/.local/bin/yt-dlp -f '251/140/bestaudio' --no-playlist --sleep-requests 1 --sleep-interval 2 \
  --no-mtime --no-write-info-json --no-write-thumbnail --no-cache-dir $SEC \
  -o "$ROOT/$bike/%(id)s.%(ext)s" "https://www.youtube.com/watch?v=$id" 2>&1 | grep -v -E "JavaScript runtime|EJS" | tail -2
