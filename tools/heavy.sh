#!/usr/bin/env bash
# Run one heavy job (build123d CAD, Blender, clearance/validate/chassis checks, bake) inside its own
# memory-capped systemd scope, one at a time machine-wide. If the job runs away, the kernel kills only
# that scope (exit 137), not the agent session that started it.
#   tools/heavy.sh <command> [args...]
#   env: MEM=8G (hard RAM cap, no swap)  CPUS=8 (cores)  NICE=10
# Why: on 2026-12-17 one clearance script grew to 24.5 GB and the OOM killer took down the whole session twice.
set -euo pipefail
[ $# -gt 0 ] || { echo "usage: tools/heavy.sh <command> [args...]" >&2; exit 2; }
exec 9>/tmp/motors3d-heavy.lock
if ! flock -n 9; then echo "[heavy] another heavy job is running; waiting..." >&2; flock 9; fi
MEM="${MEM:-8G}"; CPUS="${CPUS:-8}"
echo "[heavy] MemoryMax=$MEM CPUs=$CPUS: $*" >&2
set +e
systemd-run --user --scope -q -p MemoryMax="$MEM" -p MemorySwapMax=0 -p CPUQuota="$((CPUS * 100))%" \
  nice -n "${NICE:-10}" "$@"
rc=$?
[ $rc -eq 137 ] && echo "[heavy] KILLED: exceeded MemoryMax=$MEM. Fix the memory use; don't just raise the cap." >&2
exit $rc
