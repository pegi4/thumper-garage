#!/bin/bash
# one Blender job inside the project's memory-capped queue. BLENDER: the program, FOREST_DL: see where.py
here=$(dirname "$(realpath "$0")"); f=$1; shift; exec "$here/../heavy.sh" "${BLENDER:-blender}" -b -P "$here/$f" -- "$@" 2>&1 | grep -v "^Fra\|Saved\|^$\|INFO\|HIPEW"
