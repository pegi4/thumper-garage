#!/usr/bin/env python3
"""Build a self-contained, offline blind listening report for the APN 6 trial.

Reads only the synthesized paired WAVs named in key.json and writes one HTML
file with inline audio. Standard library only; no network, no tracking.
"""
import argparse
import base64
import hashlib
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DEFAULT_DATA = ROOT / "build/iteration-03/apn-audio"
RADIATION_DATA = ROOT / "build/iteration-04/apn-radiation"

# point code, plain label, plain detail, is unchanged idle control
POINTS = [
    ("wot_bt104", "Rider view · 4th gear", "Open throttle · ≈6,090 rpm", False),
    ("wot_bt81", "Rider view · 3rd gear", "Open throttle · ≈5,990 rpm", False),
    ("wot_bt161", "Rider view · 3rd gear", "Open throttle · ≈5,016 rpm", False),
    ("wot_rk2", "Dyno · full throttle", "≈6,375 rpm", False),
    ("idle_rider", "Rider view · idle", "Closed throttle · ≈1,710 rpm", True),
]

RADIATION_POINTS = [
    *POINTS[:4],
    ("idle_rider", "Rider view · idle", "Closed throttle · ≈1,710 rpm", False),
    ("wot_helmet", "Helmet · 4th gear", "Open throttle · ≈6,090 rpm", False),
    ("wot_side", "Side view · 4th gear", "Open throttle · ≈6,090 rpm", False),
    ("idle_hv", "Handheld position · idle", "Warm idle · closed throttle", False),
    ("idle_helmet", "Helmet · idle", "Warm idle · closed throttle", False),
    ("switch", "Moving listener", "Switches between the side and helmet", False),
]

HTML = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; media-src data:; img-src data:">
<title>Thumper Garage · APN 6 sound check</title>
<style>
:root{
  --bg:#0e0b08; --panel:#17120d; --panel2:#1e1711; --line:#34281c;
  --amber:#ffb23e; --amber2:#ffd38a; --dim:#b7a690; --faint:#7d6d5b;
  --ok:#9bd17a; --bad:#e8846a; --radius:16px;
}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:var(--bg);color:var(--dim);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  -webkit-text-size-adjust:100%}
body{background:radial-gradient(1100px 520px at 50% -180px,#2a1b0c 0%,var(--bg) 62%)}
main{max-width:720px;margin:0 auto;padding:0 16px calc(40px + env(safe-area-inset-bottom))}
header{padding:30px 2px 16px}
.brand{display:flex;align-items:center;gap:9px;font-size:11px;letter-spacing:.2em;
  font-weight:700;color:var(--amber);text-transform:uppercase}
.brand i{width:9px;height:9px;border-radius:50%;background:var(--amber);
  box-shadow:0 0 14px #ffb23e88;display:block}
h1{font-size:clamp(25px,6vw,34px);line-height:1.1;margin:12px 0 10px;color:#f7ead7;
  letter-spacing:-.02em;font-weight:750}
.lede{margin:0;max-width:56ch;font-size:15px;line-height:1.55;color:var(--dim)}
.progress-wrap{margin:18px 0 12px}
.progress-top{display:flex;justify-content:space-between;align-items:baseline;
  font-size:12.5px;letter-spacing:.03em;color:#cfbc9f;margin-bottom:7px}
.progress-top b{color:var(--amber2);font-weight:650}
.bar{height:7px;border-radius:99px;background:#241a11;overflow:hidden;border:1px solid #2d2117}
.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#c47a1e,var(--amber));
  border-radius:99px;transition:width .25s ease}
.dots{display:flex;gap:7px;flex-wrap:wrap;margin:13px 1px 0}
.dots button{min-width:34px;height:34px;padding:0 7px;border-radius:10px;border:1px solid var(--line);
  background:#17110c;color:var(--faint);font:600 12px/1 inherit;cursor:pointer}
.dots button.answered{color:var(--amber2);border-color:#6b4a20;background:#23180d}
.dots button.current{outline:2px solid var(--amber);outline-offset:1px;color:#fff4df}
.card{margin-top:15px;background:linear-gradient(180deg,#1c150f,#15100b);
  border:1px solid var(--line);border-radius:var(--radius);padding:20px;
  box-shadow:0 18px 50px #00000055, inset 0 1px 0 #ffffff09}
.kicker{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;
  letter-spacing:.14em;text-transform:uppercase;color:var(--amber);font-weight:700}
.qtitle{font-size:clamp(20px,5vw,25px);color:#f8edda;margin:12px 0 4px;line-height:1.2;
  font-weight:720;letter-spacing:-.01em}
.qdetail{margin:0 0 4px;font-size:13px;color:var(--faint)}
.prompt{margin:15px 0 13px;font-size:15px;color:#d8c6ae}
.player-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.btn{appearance:none;border:0;font:650 15px/1.2 inherit;border-radius:13px;padding:0 14px;
  min-height:52px;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;
  transition:transform .08s ease,background .15s ease,border-color .15s ease,color .15s ease}
.btn:active{transform:scale(.98)}
.btn:disabled{opacity:.42;cursor:default;transform:none}
.btn-play{background:linear-gradient(180deg,#f2a52f,#d98818);color:#1b1207;
  box-shadow:0 8px 20px #e6942040}
.btn-play.playing{background:linear-gradient(180deg,#ffe0a6,#ffc45e);color:#1b1207;
  box-shadow:0 0 0 2px #ffb23e66,0 8px 22px #ffb23e45}
.transport{display:flex;align-items:center;gap:9px;margin-top:10px;flex-wrap:wrap}
.btn-ghost{background:#1e1610;color:var(--amber2);border:1px solid var(--line);min-height:42px;
  padding:0 14px;font-size:13px;border-radius:11px}
.btn-ghost:hover{border-color:#6b4a20}
.status{font-size:12px;color:var(--faint);margin-left:auto;min-height:16px}
.votes{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:18px}
.btn-vote{background:#1d160f;color:#d9c7ae;border:1px solid var(--line);min-height:58px;
  font-size:13px;line-height:1.25;padding:8px 6px;border-radius:12px}
.btn-vote small{display:block;font-weight:500;font-size:10.5px;color:var(--faint);margin-top:3px}
.btn-vote.selected{background:linear-gradient(180deg,#3a2910,#2a1d0b);color:#ffdfaa;
  border-color:var(--amber);box-shadow:inset 0 0 0 1px #ffb23e55}
.btn-vote.selected small{color:#e3bd82}
.btn-vote:disabled{opacity:.55;cursor:default}
.notes{margin-top:15px}
.notes label{display:block;font-size:11px;letter-spacing:.1em;text-transform:uppercase;
  color:var(--faint);margin-bottom:6px;font-weight:600}
textarea{width:100%;min-height:62px;resize:vertical;background:#100c08;color:#e7d7c0;
  border:1px solid var(--line);border-radius:11px;padding:10px 11px;font:14px/1.45 inherit;outline:none}
textarea:focus{border-color:#8a5c22;box-shadow:0 0 0 3px #ffb23e18}
.nav{display:flex;justify-content:space-between;gap:10px;margin-top:16px;padding-top:14px;
  border-top:1px solid #281f16}
.hints{margin:13px 3px 0;font-size:11.5px;line-height:1.55;color:#6e5f4f}
kbd{font:600 10.5px/1 inherit;background:#1d160f;border:1px solid #3a2c1f;border-bottom-width:2px;
  border-radius:5px;padding:2px 5px;color:#cbb69a}
.panel{margin-top:16px;border:1px solid var(--line);border-radius:var(--radius);padding:20px;
  background:linear-gradient(180deg,#1c150f,#141009)}
.panel h2{margin:0 0 7px;font-size:20px;color:#f8edda;letter-spacing:-.01em}
.panel p{margin:0 0 12px;font-size:14px;line-height:1.55}
.panel.control{border-style:dashed;border-color:#4c3a25}
.btn-reveal{width:100%;background:linear-gradient(180deg,#f2a52f,#d98818);color:#1b1207;min-height:50px}
.results{margin-top:16px}
.sumgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:14px 0}
.sum{border:1px solid var(--line);border-radius:12px;background:#120d09;padding:12px 10px;text-align:center}
.sum b{display:block;font-size:26px;color:var(--amber2);line-height:1.1;margin-bottom:5px}
.sum span{font-size:11px;line-height:1.3;display:block;color:var(--faint)}
.rows{margin-top:14px;border-top:1px solid #2a2016}
.row{padding:12px 0;border-bottom:1px solid #241b13}
.row:last-child{border-bottom:0}
.rowhead{display:flex;justify-content:space-between;gap:10px;align-items:baseline}
.rowhead strong{font-size:14px;color:#ecdfcb;font-weight:650}
.pill{font-size:11px;border-radius:99px;padding:3px 8px;background:#261b10;color:var(--amber2);
  border:1px solid #48331b;white-space:nowrap}
.meta{font-size:12px;color:var(--faint);margin-top:5px;line-height:1.5}
.note-line{font-size:12.5px;color:#c5b298;margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere}
.section-label{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--faint);
  font-weight:700;margin:20px 0 4px}
.hidden{display:none !important}
@media (max-width:420px){
  .card,.panel{padding:16px}
  .votes{grid-template-columns:1fr}
  .btn-vote{min-height:48px}
  .sumgrid{grid-template-columns:repeat(3,1fr);gap:6px}
  .sum b{font-size:22px}
}
</style>
</head>
<body>
<main>
  <header>
    <div class="brand"><i></i>Thumper Garage</div>
    <h1>APN 6 sound check</h1>
    <p class="lede">Listen to each pair on headphones or your phone speaker. Pick the clip that sounds more natural, or choose No difference.</p>
  </header>

  <div class="progress-wrap">
    <div class="progress-top"><span id="progressLabel">0 of 0 answered</span><span>Blind listening</span></div>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="bar"><i id="barFill"></i></div>
    <div class="dots" id="dots"></div>
  </div>

  <section class="card" id="card" aria-live="polite">
    <div class="kicker" id="qKicker">Question 1</div>
    <h2 class="qtitle" id="qTitle"></h2>
    <p class="qdetail" id="qDetail"></p>
    <p class="prompt">Which sounds more natural?</p>
    <div class="player-row">
      <button class="btn btn-play" id="playA" type="button">Play A</button>
      <button class="btn btn-play" id="playB" type="button">Play B</button>
    </div>
    <div class="transport">
      <button class="btn btn-ghost" id="replay" type="button">Replay last</button>
      <button class="btn btn-ghost" id="stop" type="button">Stop</button>
      <span class="status" id="status"></span>
    </div>
    <div class="votes" role="group" aria-label="Your judgement">
      <button class="btn btn-vote" type="button" data-vote="A">A<small>sounds more natural</small></button>
      <button class="btn btn-vote" type="button" data-vote="B">B<small>sounds more natural</small></button>
      <button class="btn btn-vote" type="button" data-vote="tie">No difference</button>
    </div>
    <div class="notes">
      <label for="note">Notes (optional)</label>
      <textarea id="note" maxlength="1000" placeholder="Sharp ticks, lost body, roughness…"></textarea>
    </div>
    <div class="nav">
      <button class="btn btn-ghost" id="prev" type="button">← Previous</button>
      <button class="btn btn-ghost" id="next" type="button">Next →</button>
    </div>
  </section>

  <p class="hints"><kbd>A</kbd> / <kbd>B</kbd> play · <kbd>S</kbd> stop · <kbd>R</kbd> replay · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> vote · <kbd>←</kbd> <kbd>→</kbd> move. Only one clip plays at a time.</p>

  <section class="panel hidden" id="completion">
    <h2>All clips judged</h2>
    <p id="completionText"></p>
    <button class="btn btn-reveal" id="reveal" type="button">Reveal conditions &amp; summarize</button>
  </section>

  <section class="panel results hidden" id="results" aria-live="polite"></section>
</main>

<script>
const DATA = __DATA__;
const CANDIDATE = "__CANDIDATE__";
const COND_NAMES = { stock: "Stock", film: "Longer bearing impacts", cover: "Cover vibration" };
const COND_NOTE = {
  film: "The trial spreads each bearing impact over a longer time at higher speeds.",
  cover: "The trial adds vibration of the engine cover driven by cylinder pressure and changes bearing noise at higher speeds."
};
const STORE = "__STORE__";
const player = new Audio();
player.preload = "auto";
let current = 0;
let playing = null;
let lastPlayed = null;
let playSeq = 0;
let state = { votes: {}, notes: {}, revealed: false };

function loadState() {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && typeof saved === "object") {
      if (saved.votes && typeof saved.votes === "object") {
        for (const q of DATA) if (["A", "B", "tie"].includes(saved.votes[q.id])) state.votes[q.id] = saved.votes[q.id];
      }
      if (saved.notes && typeof saved.notes === "object") {
        for (const q of DATA) if (typeof saved.notes[q.id] === "string") state.notes[q.id] = saved.notes[q.id].slice(0, 1000);
      }
      state.revealed = saved.revealed === true && allAnswered();
    }
  } catch (e) {}
}
function saveState() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
}
function allAnswered() { return DATA.every(q => state.votes[q.id]); }
function conditionOrder(q) {
  try { return JSON.parse(atob(q.key)); } catch (e) { return ["unknown", "unknown"]; }
}
function voteLabel(choice, q) {
  if (choice === "tie") return "No difference";
  const order = conditionOrder(q);
  const side = choice === "A" ? order[0] : order[1];
  return choice + " · " + (COND_NAMES[side] || side);
}

function render() {
  const q = DATA[current];
  const answered = Object.keys(state.votes).filter(id => DATA.some(x => x.id === id)).length;
  document.getElementById("progressLabel").textContent = answered + " of " + DATA.length + " answered";
  const pct = DATA.length ? Math.round(100 * answered / DATA.length) : 0;
  document.getElementById("barFill").style.width = pct + "%";
  document.getElementById("bar").setAttribute("aria-valuenow", String(pct));

  const dots = document.getElementById("dots");
  dots.replaceChildren();
  DATA.forEach((item, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = String(i + 1);
    b.title = item.label;
    b.setAttribute("aria-label", "Question " + (i + 1) + ": " + item.label);
    if (i === current) b.classList.add("current");
    if (state.votes[item.id]) b.classList.add("answered");
    b.addEventListener("click", () => goTo(i));
    dots.appendChild(b);
  });

  document.getElementById("qKicker").textContent = "Question " + (current + 1) + " of " + DATA.length + (q.pair ? " · pair " + q.pair : "");
  document.getElementById("qTitle").textContent = q.label;
  document.getElementById("qDetail").textContent = q.detail;
  document.getElementById("note").value = state.notes[q.id] || "";
  document.getElementById("prev").disabled = current === 0;
  document.getElementById("next").disabled = current === DATA.length - 1;
  document.getElementById("next").textContent = current === DATA.length - 1 ? "Last question" : "Next →";

  document.querySelectorAll("[data-vote]").forEach(btn => {
    const v = btn.getAttribute("data-vote");
    btn.classList.toggle("selected", state.votes[q.id] === v);
    btn.disabled = state.revealed;
    btn.setAttribute("aria-pressed", state.votes[q.id] === v ? "true" : "false");
  });

  document.getElementById("replay").disabled = !lastPlayed;
  renderPlayState();
  renderCompletion();
  if (state.revealed) renderResults();
}

function renderPlayState() {
  const q = DATA[current];
  const isA = playing && playing.id === q.id && playing.side === "A";
  const isB = playing && playing.id === q.id && playing.side === "B";
  const a = document.getElementById("playA");
  const b = document.getElementById("playB");
  a.textContent = isA ? "Playing A…" : "Play A";
  b.textContent = isB ? "Playing B…" : "Play B";
  a.classList.toggle("playing", !!isA);
  b.classList.toggle("playing", !!isB);
  const status = document.getElementById("status");
  if (isA || isB) status.textContent = "Playing " + (isA ? "A" : "B");
  else if (playing) status.textContent = "";
  else status.textContent = "";
  document.getElementById("stop").disabled = !playing;
  document.getElementById("replay").disabled = !lastPlayed;
}

function stopAudio() {
  playSeq++;
  try { player.pause(); player.currentTime = 0; } catch (e) {}
  playing = null;
  renderPlayState();
}

function play(id, side) {
  const q = DATA.find(x => x.id === id);
  if (!q) return;
  const seq = ++playSeq;
  try { player.pause(); player.currentTime = 0; } catch (e) {}
  player.src = side === "A" ? q.a : q.b;
  lastPlayed = { id: id, side: side };
  playing = { id: id, side: side };
  renderPlayState();
  const p = player.play();
  if (p && p.catch) {
    p.catch(() => {
      if (seq === playSeq) {
        playing = null;
        renderPlayState();
      }
    });
  }
}

player.addEventListener("ended", () => { playing = null; renderPlayState(); });
player.addEventListener("pause", () => {
  if (playing && player.ended) { playing = null; renderPlayState(); }
});
player.addEventListener("error", () => { playing = null; renderPlayState(); });

function goTo(i) {
  if (i < 0 || i >= DATA.length || i === current) return;
  stopAudio();
  current = i;
  render();
}

function setVote(choice) {
  if (state.revealed) return;
  const q = DATA[current];
  if (!q) return;
  if (state.votes[q.id] === choice) delete state.votes[q.id];
  else state.votes[q.id] = choice;
  saveState();
  render();
}

function renderCompletion() {
  const panel = document.getElementById("completion");
  const done = allAnswered();
  panel.classList.toggle("hidden", !done || state.revealed);
  document.getElementById("reveal").classList.toggle("hidden", state.revealed);
  if (done && !state.revealed) {
    document.getElementById("completionText").textContent =
      "You answered all " + DATA.length + " questions. Reveal which condition was A and B and see the vote summary.";
  }
}

function addText(parent, tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  parent.appendChild(el);
  return el;
}

function renderResults() {
  const box = document.getElementById("results");
  box.classList.remove("hidden");
  box.replaceChildren();

  const comparisons = DATA.filter(q => !q.control);
  const controls = DATA.filter(q => q.control);
  const tally = { stock: 0, [CANDIDATE]: 0, tie: 0 };
  comparisons.forEach(q => {
    const v = state.votes[q.id];
    if (!v) return;
    if (v === "tie") { tally.tie++; return; }
    const order = conditionOrder(q);
    const side = v === "A" ? order[0] : order[1];
    if (side === "stock") tally.stock++;
    else if (side === CANDIDATE) tally[CANDIDATE]++;
  });

  addText(box, "h2", "", "Conditions revealed");
  addText(box, "p", "", controls.length
    ? "The votes cover the open-throttle comparisons. Identical idle clips are counted separately."
    : "Both clips in each pair came from the simulator. The order varied across pairs.");

  const grid = document.createElement("div");
  grid.className = "sumgrid";
  const cells = [
    [tally.stock, "Stock"],
    [tally[CANDIDATE], COND_NAMES[CANDIDATE]],
    [tally.tie, "No difference"]
  ];
  cells.forEach(([n, label]) => {
    const c = document.createElement("div");
    c.className = "sum";
    addText(c, "b", "", String(n));
    addText(c, "span", "", label);
    grid.appendChild(c);
  });
  box.appendChild(grid);

  addText(box, "div", "section-label", "Comparisons (" + comparisons.length + ")");
  const rows = document.createElement("div");
  rows.className = "rows";
  comparisons.forEach(q => {
    const order = conditionOrder(q);
    const row = document.createElement("div");
    row.className = "row";
    const head = document.createElement("div");
    head.className = "rowhead";
    addText(head, "strong", "", q.label);
    addText(head, "span", "pill", voteLabel(state.votes[q.id], q));
    row.appendChild(head);
    const aName = COND_NAMES[order[0]] || order[0];
    const bName = COND_NAMES[order[1]] || order[1];
    addText(row, "div", "meta", "A was " + aName + " · B was " + bName + (q.pair ? " · pair " + q.pair : ""));
    if (state.notes[q.id]) addText(row, "div", "note-line", "Note: " + state.notes[q.id]);
    rows.appendChild(row);
  });
  box.appendChild(rows);

  if (controls.length) {
    addText(box, "div", "section-label", "Idle consistency check (" + controls.length + ")");
    const crows = document.createElement("div");
    crows.className = "rows";
    controls.forEach(q => {
      const row = document.createElement("div");
      row.className = "row";
      const head = document.createElement("div");
      head.className = "rowhead";
      addText(head, "strong", "", q.label);
      addText(head, "span", "pill", voteLabel(state.votes[q.id], q));
      row.appendChild(head);
      addText(row, "div", "meta", "A and B are the same idle render. This pair checks whether identical clips are judged differently.");
      if (state.notes[q.id]) addText(row, "div", "note-line", "Note: " + state.notes[q.id]);
      crows.appendChild(row);
    });
    box.appendChild(crows);
  }

  const box2 = document.createElement("div");
  box2.style.marginTop = "18px";
  addText(box2, "p", "", "Stock uses the original simulation. " + COND_NOTE[CANDIDATE]);
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "btn btn-ghost";
  reset.textContent = "Reset all votes & notes";
  reset.addEventListener("click", resetAll);
  box2.appendChild(reset);
  box.appendChild(box2);
}

function resetAll() {
  if (!confirm("Clear all votes, notes and revealed results?")) return;
  stopAudio();
  state = { votes: {}, notes: {}, revealed: false };
  lastPlayed = null;
  try { localStorage.removeItem(STORE); } catch (e) {}
  current = 0;
  document.getElementById("results").classList.add("hidden");
  document.getElementById("results").replaceChildren();
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("playA").addEventListener("click", () => play(DATA[current].id, "A"));
document.getElementById("playB").addEventListener("click", () => play(DATA[current].id, "B"));
document.getElementById("stop").addEventListener("click", stopAudio);
document.getElementById("replay").addEventListener("click", () => {
  if (!lastPlayed) return;
  const i = DATA.findIndex(q => q.id === lastPlayed.id);
  if (i < 0) return;
  if (i !== current) { stopAudio(); current = i; render(); }
  play(lastPlayed.id, lastPlayed.side);
});
document.querySelectorAll("[data-vote]").forEach(btn => {
  btn.addEventListener("click", () => setVote(btn.getAttribute("data-vote")));
});
document.getElementById("prev").addEventListener("click", () => goTo(current - 1));
document.getElementById("next").addEventListener("click", () => goTo(current + 1));
document.getElementById("note").addEventListener("input", e => {
  state.notes[DATA[current].id] = e.target.value.slice(0, 1000);
  saveState();
});
document.getElementById("reveal").addEventListener("click", () => {
  if (!allAnswered()) return;
  state.revealed = true;
  saveState();
  render();
  document.getElementById("results").scrollIntoView({ behavior: "smooth", block: "start" });
});
document.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target;
  if (t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT" || t.isContentEditable)) return;
  const k = e.key.toLowerCase();
  const q = DATA[current];
  if (!q) return;
  if (k === "a") { e.preventDefault(); play(q.id, "A"); }
  else if (k === "b") { e.preventDefault(); play(q.id, "B"); }
  else if (k === "s") { e.preventDefault(); stopAudio(); }
  else if (k === "r") { e.preventDefault(); if (lastPlayed) document.getElementById("replay").click(); }
  else if (k === "1") { e.preventDefault(); setVote("A"); }
  else if (k === "2") { e.preventDefault(); setVote("B"); }
  else if (k === "3") { e.preventDefault(); setVote("tie"); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); goTo(current - 1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); goTo(current + 1); }
});

loadState();
render();
</script>
</body>
</html>
"""


def read_wav_pair(path):
    """Return two WAV byte strings split at the 0.5 s gap using header frame size."""
    raw = path.read_bytes()
    if raw[:4] != b"RIFF" or raw[8:12] != b"WAVE":
        raise ValueError(f"not a RIFF/WAVE file: {path.name}")
    fmt = None
    data_start = data_size = None
    pos = 12
    while pos + 8 <= len(raw):
        cid = raw[pos:pos + 4]
        size = struct.unpack_from("<I", raw, pos + 4)[0]
        start = pos + 8
        end = min(start + size, len(raw))
        if cid == b"fmt " and end - start >= 16:
            fmt = struct.unpack_from("<HHIIHH", raw, start)
        elif cid == b"data":
            data_start, data_size = start, end - start
        pos = start + size + (size & 1)
    if fmt is None or data_start is None:
        raise ValueError(f"missing fmt/data chunk: {path.name}")
    tag, channels, rate, byte_rate, block_align, bits = fmt
    if tag != 1 or channels < 1 or rate < 1:
        raise ValueError(f"unsupported WAV format: {path.name}")
    frame = block_align or (channels * bits // 8)
    if frame != channels * bits // 8 or frame < 1:
        raise ValueError(f"inconsistent frame size: {path.name}")
    total = data_size // frame
    gap = rate // 2
    if total <= gap + 1 or (total - gap) % 2:
        raise ValueError(f"unexpected paired layout: {path.name}")
    half = (total - gap) // 2
    gap_start = data_start + half * frame
    second_start = gap_start + gap * frame
    pcm1 = raw[data_start:gap_start]
    pcm2 = raw[second_start:second_start + half * frame]
    if len(pcm1) != half * frame or len(pcm2) != half * frame:
        raise ValueError(f"half split is not exact: {path.name}")
    if pcm1 + raw[gap_start:second_start] + pcm2 != raw[data_start:data_start + data_size]:
        raise ValueError(f"halves do not reconstruct source audio: {path.name}")

    def wrap(pcm):
        header = (b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVE" +
                  b"fmt " + struct.pack("<IHHIIHH", 16, tag, channels, rate,
                                        byte_rate, block_align, bits) +
                  b"data" + struct.pack("<I", len(pcm)))
        wav = header + pcm
        if struct.unpack_from("<I", wav, 40)[0] != len(pcm):
            raise ValueError(f"bad generated WAV size: {path.name}")
        return wav

    return wrap(pcm1), wrap(pcm2), pcm1 == pcm2


def build(data_dir, out_path, seeds, all_seeds, candidate="film"):
    key = json.loads((data_dir / "key.json").read_text())
    seed_list = list(seeds)
    points = []
    protocol = RADIATION_POINTS if candidate == "cover" else POINTS
    for point, label, detail, control in protocol:
        for seed in seed_list:
            qid = f"{point}_s{seed}"
            if qid in key:
                points.append((qid, point, label, detail, control, seed))
    if not points:
        raise SystemExit("no matching synthesized pairs in key.json")
    pair_counts = {}
    questions = []
    digest = hashlib.sha256()
    idle_checks = 0
    for qid, point, label, detail, control, seed in points:
        if all_seeds:
            pair_counts[point] = pair_counts.get(point, 0) + 1
            pair_no = pair_counts[point]
        else:
            pair_no = 0
        wav_a, wav_b, same = read_wav_pair(data_dir / (qid + ".wav"))
        order = key[qid]["order"]
        if not isinstance(order, list) or len(order) != 2 or sorted(order) != [candidate, "stock"]:
            raise ValueError(f"key order for {qid} must contain stock and {candidate}")
        if control:
            if not same:
                raise ValueError(f"idle pair {qid} is not identical")
            idle_checks += 1
        digest.update(qid.encode("ascii"))
        digest.update(json.dumps(order).encode("ascii"))
        digest.update(wav_a)
        digest.update(wav_b)
        questions.append({
            "id": f"q{len(questions) + 1}",
            "label": label,
            "detail": detail,
            "control": control,
            "pair": pair_no if all_seeds else 0,
            "a": "data:audio/wav;base64," + base64.b64encode(wav_a).decode("ascii"),
            "b": "data:audio/wav;base64," + base64.b64encode(wav_b).decode("ascii"),
            "key": base64.b64encode(json.dumps(order).encode("ascii")).decode("ascii"),
        })
    payload = json.dumps(questions, separators=(",", ":")).replace("</", "<\\/")
    store_id = "apn6-listen-" + digest.hexdigest()[:16]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    page = HTML.replace("__CANDIDATE__", candidate).replace("__STORE__", store_id)
    out_path.write_text(page.replace("__DATA__", payload), encoding="utf-8")
    return len(questions), out_path, idle_checks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=11, help="pair seed to include (default: 11)")
    parser.add_argument("--all", action="store_true", help="include every seed in key.json")
    parser.add_argument("--trial", choices=["film", "cover"], default="film")
    parser.add_argument("--data", type=Path, help="directory with key.json and paired WAVs")
    parser.add_argument("--out", type=Path, help="output HTML path")
    args = parser.parse_args()
    if args.data is None:
        args.data = RADIATION_DATA if args.trial == "cover" else DEFAULT_DATA
    if args.out is None:
        args.out = args.data / "listen.html"
    seeds = sorted({int(k.rsplit("_s", 1)[1]) for k in json.loads((args.data / "key.json").read_text())}) if args.all else [args.seed]
    count, path, idle_checks = build(args.data, args.out, seeds, args.all, args.trial)
    size = path.stat().st_size
    print(f"wrote {path} ({size:,} bytes, {count} questions, exact halves verified, {idle_checks} identical idle checks)")


if __name__ == "__main__":
    main()
