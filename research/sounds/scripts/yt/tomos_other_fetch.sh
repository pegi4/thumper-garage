#!/bin/sh
# Polite audio-only fetch for local measurement (never committed / shipped).
# usage: tomos_other_fetch.sh <bike-id> <videoId>...
# -> research/sounds/yt-raw/<bike-id>/<videoId>.<native ext> + .info.json (metadata)
# No cookies, no login, no bypass. Stops on sign-in / bot-check messages.
bike=$1; shift
dir=/home/pegi4/Documents/motors3d/research/sounds/yt-raw/$bike
mkdir -p "$dir"
for id in "$@"; do
  ls "$dir/$id".* 2>/dev/null | grep -qv "info.json$" && { echo "skip $id (have)"; continue; }
  err=$(/home/pegi4/.local/bin/yt-dlp -f bestaudio --no-playlist --write-info-json --no-write-comments \
     --match-filter "duration<1200" --sleep-requests 1 --sleep-interval 2 --no-progress --no-warnings \
     -o "$dir/%(id)s.%(ext)s" "https://www.youtube.com/watch?v=$id" 2>&1 >/dev/null)
  case "$err" in *"Sign in"*|*"bot"*|*"confirm you"*) echo "STOP: $id -> $err"; exit 3;; esac
  [ -n "$err" ] && echo "err $id: $(echo "$err" | head -c 200)"
  echo "ok $id: $(ls "$dir/$id".* 2>/dev/null | grep -v info.json)"
done
