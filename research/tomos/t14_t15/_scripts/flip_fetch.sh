#!/usr/bin/env bash
# usage: flip_fetch.sh <name> <npages> <flipbook dir URL> -> raw/dvotaktol/<name>/NNN.jpg (files/page/N.jpg); skips existing
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
cd "$(dirname "$0")/../raw/dvotaktol"; mkdir -p "$1"
for ((i=1;i<=$2;i++)); do f=$(printf "%s/%03d.jpg" "$1" $i); [ -s "$f" ] && continue
  curl -s -A "$UA" -o "$f" "$3/files/page/$i.jpg"; sleep 0.3; done
echo "done $1 $(ls $1 | wc -l)"
