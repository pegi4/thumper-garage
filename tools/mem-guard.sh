#!/usr/bin/env bash
# Start (or restart) the swarm memory guard as its own small user service. Log: build/mem-guard.log
#   tools/mem-guard.sh [start|stop|status]
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
U=thumper-mem-guard
case "${1:-start}" in
  stop) systemctl --user stop $U ;;
  status) systemctl --user status $U --no-pager | head -8; tail -5 build/mem-guard.log ;;
  start) mkdir -p build; systemctl --user stop $U 2>/dev/null || true
    systemd-run --user -q --collect --unit=$U -p MemoryMax=300M -p Restart=always -p StandardOutput=append:"$PWD/build/mem-guard.log" -p StandardError=append:"$PWD/build/mem-guard.log" \
      --setenv=ROOTS="$PWD/.claude/worktrees:$HOME/.t3/worktrees/motors3d" "$(command -v node)" "$PWD/tools/mem-guard.mjs"
    systemctl --user is-active $U ;;
esac
