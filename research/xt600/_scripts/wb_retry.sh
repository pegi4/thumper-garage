#!/bin/bash
# Retry Wayback CDX lookups for xt600.ru manuals; download if captured. Prints concise status only.
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
B=/home/pegi4/Documents/motors3d/research/xt600/raw
FILES="XT600_Service-manual_1987_2KF-ME1.pdf XT600_Service-manual_1988_3AJ-AE1.pdf XT600_Repair-manual_EN.zip xt600z-3aj6_spec.rar"
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  allok=1
  for f in $FILES; do
    slug=xt600ru-$(echo $f | tr 'A-Z' 'a-z' | sed 's/\.[a-z]*$//')
    [ -s "$B/$slug/$f" ] && file "$B/$slug/$f" | grep -qiE "PDF|Zip|RAR" && continue
    allok=0
    for host in "xt600.ru/files/$f" "xt600.ru:80/files/$f" "www.xt600.ru/files/$f"; do
      r=$(curl -s -m 60 -A "$UA" "https://web.archive.org/cdx/search/cdx?url=$host&output=txt&limit=3&filter=statuscode:200")
      if echo "$r" | grep -q "Temporarily Offline\|<html"; then echo "attempt $attempt: wayback offline"; continue; fi
      ts=$(echo "$r" | awk 'NF>=2{print $2; exit}')
      orig=$(echo "$r" | awk 'NF>=3{print $3; exit}')
      if [ -n "$ts" ]; then
        mkdir -p "$B/$slug"
        curl -sL -m 600 -A "$UA" "https://web.archive.org/web/${ts}id_/$orig" -o "$B/$slug/$f"
        echo "attempt $attempt: $f ts=$ts -> $(file -b "$B/$slug/$f" | cut -c1-60)"
        break
      else
        echo "attempt $attempt: $f not captured at $host"
      fi
      sleep 2
    done
  done
  [ $allok = 1 ] && { echo "all done"; exit 0; }
  sleep 90
done
