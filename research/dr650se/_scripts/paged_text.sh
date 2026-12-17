#!/bin/bash
# usage: paged_text.sh in.pdf out.txt  -- writes text with ==== PDF PAGE n ==== markers
in="$1"; out="$2"; n=$(pdfinfo "$in" | awk '/^Pages:/{print $2}'); : > "$out"
for ((p=1;p<=n;p++)); do echo "==== PDF PAGE $p ====" >> "$out"; pdftotext -layout -f $p -l $p "$in" - >> "$out"; done
