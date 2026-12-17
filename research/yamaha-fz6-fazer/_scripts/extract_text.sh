#!/bin/bash
# Extract text layers (pdftotext -layout) of every downloaded PDF into text/. Run via tools/heavy.sh.
D=/home/pegi4/Documents/motors3d/research/yamaha-fz6-fazer
for f in $D/raw/unz-*/*.pdf $D/raw/fazer-hispania/*.pdf; do
  o=$D/text/$(basename "$f" .pdf).txt
  [ -s "$o" ] || pdftotext -layout "$f" "$o"
done
