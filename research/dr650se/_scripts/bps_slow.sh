#!/bin/bash
# Slow fetch of bike-parts-suz fiche pages; stops on verification wall (no circumvention).
# usage: bps_slow.sh <index-url> <outdir>
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
idx="$1"; out="$2"; mkdir -p "$out"
if [ ! -s "$out/index.html" ] || grep -q "Verification required" "$out/index.html"; then curl -sL -A "$UA" -o "$out/index.html" "$idx"; sleep 8; fi
grep -q "Verification required" "$out/index.html" && { echo "BLOCKED at index"; exit 2; }
path=$(echo "$idx" | sed 's#https://www.bike-parts-suz.com##'); prefix=${path%/*}
grep -o "href=\"$prefix/[A-Z-]*/[^\"]*\"" "$out/index.html" | sed 's/href="//; s/"$//' | sort -u | while read l; do
  cat=$(echo "$l" | awk -F/ '{print $(NF-5)}'); asm=$(echo "$l" | awk -F/ '{print $(NF-4)}')
  f="$out/${cat}__${asm}.html"
  if [ -s "$f" ] && ! grep -q "Verification required" "$f"; then continue; fi
  curl -sL -A "$UA" -o "$f" "https://www.bike-parts-suz.com$l"
  if grep -q "Verification required" "$f"; then rm -f "$f"; echo "BLOCKED at $asm"; exit 2; fi
  echo "ok $asm"; sleep 12
done
