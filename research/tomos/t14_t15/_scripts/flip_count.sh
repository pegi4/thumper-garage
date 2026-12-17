#!/usr/bin/env bash
# usage: flip_count.sh <flipbook dir URL>  -> prints number of pages (probes files/thumb/N.jpg)
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
B="$1"; ok(){ [ "$(curl -s -o /dev/null -I -A "$UA" -w '%{http_code}' "$B/files/thumb/$1.jpg")" = 200 ]; }
lo=0; hi=1; while ok $hi; do lo=$hi; hi=$((hi*2)); [ $hi -gt 1024 ] && break; done
while [ $((hi-lo)) -gt 1 ]; do mid=$(((lo+hi)/2)); if ok $mid; then lo=$mid; else hi=$mid; fi; done; echo $lo
