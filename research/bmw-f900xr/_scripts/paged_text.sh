#!/usr/bin/env bash
# Write <out> with "==== PDF PAGE n ====" markers, using pdftotext -layout per page (pdftotext only; nothing executed from raw/).
set -euo pipefail
pdf="$1"; out="$2"; n=$(pdfinfo "$pdf" | awk '/^Pages:/{print $2}')
: > "$out"
for p in $(seq 1 "$n"); do echo "==== PDF PAGE $p ====" >> "$out"; pdftotext -layout -f "$p" -l "$p" "$pdf" - >> "$out"; done
