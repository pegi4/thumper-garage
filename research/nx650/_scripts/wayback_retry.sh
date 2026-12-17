#!/bin/bash
D=/home/pegi4/Documents/motors3d/research/nx650/raw/wayback-eikholt-sm-1991; cd $D
UA="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"
for round in 1 2 3; do
for f in "NX650%20R%20Section%2018%20Electric%20start%20system.pdf" "NX650%20Q%20Section%2017%20Ignition%20system.pdf" "NX650%20C%20Section%203%20Maintenance.pdf" "Nx650%20E%20Section%20%205%20Engine%20removal%20%20installation.pdf" "NX650%20F%20Section%206%20%20Cylinder%20head%20valves.pdf" "NX650%20G%20Section%207%20Cylinder%20piston.pdf" "NX650%20L%20Section%2012%20Front%20wheel%20suspension%20steering.pdf" "NX650%20S%20Section%2019%20Lights%20Instruments%20Switches.pdf" "NX650%20Y%20Section%2022%20Service%20manual%20Index.pdf" "Only%20Pages%20.zip"; do
  out=$(python3 -I -c "import urllib.parse,sys;print(urllib.parse.unquote(sys.argv[1]))" "$f")
  ok=0
  if [ -s "$out" ]; then
    case "$out" in *.zip) file -b "$out" | grep -q Zip && ok=1;; *) pdfinfo "$out" >/dev/null 2>&1 && ok=1;; esac
  fi
  [ $ok = 1 ] && continue
  sleep 45
  curl -sL -m 300 -A "$UA" -o "$out.tmp" "https://web.archive.org/web/2004id_/http://www.eikholt.net/hpalt/download/$f"
  if file -b "$out.tmp" | grep -q -E 'PDF|Zip'; then mv "$out.tmp" "$out"; else rm -f "$out.tmp"; fi
  echo "$round $out $(stat -c %s "$out" 2>/dev/null)"
done
done
echo finished
