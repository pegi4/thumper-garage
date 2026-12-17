#!/usr/bin/env bash
# fetch_flipbook.sh <base-url-of-flipbook-dir> <outdir> [maxpages]
# Downloads FlipBuilder page images files/page/N.jpg until first non-image. Data only, never executed.
set -u
B="$1"; O="$2"; MAX="${3:-200}"; UA="Mozilla/5.0 (X11; Linux x86_64) research-client"
mkdir -p "$O"
for i in $(seq 1 "$MAX"); do
  ct=$(curl -sS -A "$UA" -o "$O/p$(printf %03d $i).jpg" -w "%{content_type}" "$B/files/page/$i.jpg")
  case "$ct" in image/*) ;; *) rm -f "$O/p$(printf %03d $i).jpg"; echo "$O: $((i-1)) pages"; break;; esac
  sleep 0.3
done
