#!/usr/bin/env node
// Early memory guard for agent swarms on the Linux host. The kernel and systemd-oomd act on whole
// sessions and only when memory is nearly gone; this acts sooner and only on one worker job at a time.
//   node tools/mem-guard.mjs            (start it with tools/mem-guard.sh so it outlives the agent session)
// It may only kill node / chrome / python / blender / ffmpeg processes whose working directory is inside a linked worktree
// or whose parents lead to one. Agent CLIs, servers and anything started from the main checkout are never candidates.
//   WARN_MB=6000 KILL_MB=3500 PROC_MB=9500 POLL_MS=1000 ROOTS=dir:dir
import fs from 'node:fs';

const num = (k, d) => Number(process.env[k]) || d;
const WARN = num('WARN_MB', 6000), KILL = num('KILL_MB', 3500), PROC = num('PROC_MB', 9500), POLL = num('POLL_MS', 1000);
const ROOTS = (process.env.ROOTS || '').split(':').filter((r) => r.length > 8).map((r) => r.replace(/\/?$/, '/'));
if (!ROOTS.length) throw Error('Set ROOTS to the worktree folders this guard may act in.');
const JOB = /^(node|MainThread|chrome|python[\d.]*|blender|ffmpeg)$/;
const PROTECTED = /(^|\/)(claude|codex|pi|t3|opencode)(\s|$)|t3 serve|\/@openai\/codex\//;
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const log = (s) => console.log(`${new Date().toISOString()} ${s}`);
const available = () => Number(/MemAvailable:\s+(\d+)/.exec(read('/proc/meminfo'))[1]) / 1024;

function scan() {
  const all = new Map();
  for (const pid of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(pid)) continue;
    const status = read(`/proc/${pid}/status`);
    const rss = /VmRSS:\s+(\d+)/.exec(status);
    if (!rss) continue;
    let cwd = ''; try { cwd = fs.readlinkSync(`/proc/${pid}/cwd`) + '/'; } catch { /* another user's process */ }
    all.set(pid, { pid, name: /Name:\s+(.*)/.exec(status)[1], ppid: /PPid:\s+(\d+)/.exec(status)[1], rss: rss[1] / 1024, cwd, cmd: read(`/proc/${pid}/cmdline`).replace(/\0/g, ' ').slice(0, 300) });
  }
  return all;
}
const inRoots = (p) => ROOTS.some((r) => p.cwd.startsWith(r));
function candidates(all) {
  return [...all.values()].filter((p) => {
    if (!JOB.test(p.name) || PROTECTED.test(p.cmd)) return false;
    for (let q = p, n = 0; q && n < 12; q = all.get(q.ppid), n++) {
      if (inRoots(q)) return true;
      if (PROTECTED.test(q.cmd)) return false;
    }
    return false;
  }).sort((a, b) => b.rss - a.rss);
}
let warned = 0;
log(`START warn<${WARN} kill<${KILL} per-process>${PROC} MB roots=${ROOTS.join(',')}`);
for (;;) {
  const free = available();
  let victim = null, why = '';
  if (free < WARN || Date.now() % 5000 < POLL) {
    const list = candidates(scan());
    if (free < KILL) { victim = list[0]; why = `only ${free | 0} MB available`; if (!victim) log(`WARN ${why}, and no worker job to stop`); }
    else if (list[0]?.rss > PROC) { victim = list[0]; why = `one process over ${PROC} MB`; }
    else if (free < WARN && Date.now() - warned > 60000) {
      warned = Date.now();
      log(`WARN ${free | 0} MB available; largest: ${list.slice(0, 3).map((p) => `${p.pid} ${p.rss | 0} MB ${p.cmd.slice(0, 90)}`).join(' | ')}`);
    }
  }
  if (victim) {
    log(`KILL ${victim.pid} ${victim.rss | 0} MB (${why}): ${victim.cwd} ${victim.cmd}`);
    try { process.kill(Number(victim.pid), 'SIGKILL'); } catch (e) { log(`WARN kill failed: ${e.code}`); }
  }
  await new Promise((r) => setTimeout(r, POLL));
}
