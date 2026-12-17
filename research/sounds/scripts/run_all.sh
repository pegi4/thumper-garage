#!/bin/sh
# Analyse every recording in research/sounds/raw/*/ (audio files only) -> research/sounds/analysis/<slug>.{json,png}
# PY: python with numpy+scipy+matplotlib (e.g. a venv). Extra per-slug args are read from segments.txt
# lines of the form "<slug> <args...>" (manual segments / f0 range overrides).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$HERE")
PY=${PY:-python3}
for d in "$ROOT"/raw/*/; do
  slug=$(basename "$d")
  for f in "$d"*; do
    case "$f" in *.ogg|*.wav|*.mp3|*.flac|*.opus|*.oga) ;; *) continue;; esac
    extra=$(grep "^$slug " "$HERE/segments.txt" 2>/dev/null | cut -d' ' -f2- || true)
    echo "== $slug $extra"
    # shellcheck disable=SC2086
    "$PY" -I "$HERE/analyse_recording.py" "$f" "$ROOT/analysis/$slug.json" "$ROOT/analysis/$slug.png" --label "$slug" $extra
  done
done
