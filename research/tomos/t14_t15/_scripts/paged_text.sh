#!/usr/bin/env bash
# usage: paged_text.sh <pdf> <out.txt>  -- per-page pdftotext -layout with ==== PDF PAGE n ==== markers
set -euo pipefail
pdf="$1"; out="$2"; n=$(pdfinfo "$pdf" | awk '/^Pages:/{print $2}')
: > "$out"
for ((i=1;i<=n;i++)); do echo "==== PDF PAGE $i ====" >> "$out"; pdftotext -layout -f $i -l $i "$pdf" - >> "$out"; done
