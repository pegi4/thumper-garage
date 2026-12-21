#!/usr/bin/env bash
# A single focused Node check on our Linux development host. Give the test and
# its children a separate cgroup so a large assertion report cannot evict T3.
set -euo pipefail
if (( !$# )); then
  echo 'Usage: npm run worker:test -- [node options] path/to/test.mjs [arguments]' >&2
  exit 2
fi

ulimit -c 0
exec systemd-run --user --scope --quiet \
  -p MemoryMax=1G -p MemorySwapMax=0 -p OOMPolicy=kill \
  -p CPUQuota=100% -p TasksMax=64 -p RuntimeMaxSec=200s -p TimeoutStopSec=5s \
  -- timeout --kill-after=5s 180s nice -n 15 node "$@"
