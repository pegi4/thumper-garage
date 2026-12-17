#!/usr/bin/env bash
# usage: wb.sh <url> <outfile>   -- polite fetch with retries (Wayback is flaky)
url="$1"; out="$2"
for i in 1 2 3 4; do
  curl -s -L --compressed -m 120 -A "Mozilla/5.0 (X11; Linux x86_64) research-client" -o "$out" -w "%{http_code} %{size_download}\n" "$url" > "$out.status"
  code=$(cut -d' ' -f1 "$out.status")
  if [ "$code" = "200" ] && ! grep -q "Temporarily Offline" "$out" 2>/dev/null; then cat "$out.status"; rm -f "$out.status"; exit 0; fi
  sleep $((i*15))
done
echo "FAIL $(cat "$out.status")"; rm -f "$out.status"; exit 1
