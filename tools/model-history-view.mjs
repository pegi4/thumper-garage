// Self-contained, offline HTML report generator for a model/harness contribution
// history. No network, no telemetry, no dependencies, no file I/O.
//
//   renderModelHistory(rows) -> string  (a complete, standalone HTML document)
//
// rows are newest first:
//   { hash, date:'YYYY-MM-DD', title, work:[ { roles:[...], model, harness, effort, source } ] }
// `hash` and `work` are optional; `work` may be empty. `source` is trailer|legacy|verified.
// Every user-supplied value is escaped for both HTML and embedded <script>, including
// `</script>`, `<!--`, U+2028/U+2029 and all Unicode. Rendering builds the DOM with
// textContent only, so no string can ever be interpreted as markup.
//
// Usage from a generator script:
//   import { renderModelHistory } from './model-history-view.mjs';
//   fs.writeFileSync('report.html', renderModelHistory(rows));

export function renderModelHistory(rows) {
  const entries = Array.isArray(rows) ? rows : [];

  // ----- Normalize and derive data (pure, defensive) -------------------------
  const norm = entries.map((raw, idx) => {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const work = Array.isArray(obj.work)
      ? obj.work
          .filter(w => w && typeof w === 'object')
          .map(w => ({
            roles: Array.isArray(w.roles) ? w.roles.filter(r => typeof r === 'string') : [],
            model: typeof w.model === 'string' ? w.model : '',
            harness: typeof w.harness === 'string' ? w.harness : '',
            effort: typeof w.effort === 'string' ? w.effort : '',
            source: typeof w.source === 'string' ? w.source : '',
          }))
      : [];
    return {
      id: String(raw && raw.hash ? raw.hash : '') || `commit-${idx}`,
      date: typeof obj.date === 'string' ? obj.date : '',
      title: typeof obj.title === 'string' ? obj.title : '',
      work,
    };
  });

  // Distinct commits per model (counted once, keyed by row index so two rows with the
  // same hash each count). No claims about lines.
  const modelCounts = new Map();
  for (const row of norm) {
    const seen = new Set();
    for (const w of row.work) {
      const m = w.model.trim();
      if (m && !seen.has(m)) {
        seen.add(m);
        modelCounts.set(m, (modelCounts.get(m) || 0) + 1);
      }
    }
  }

  const totalCommits = norm.length;
  const totalWork = norm.reduce((n, r) => n + r.work.length, 0);

  // Ordered distinct values for the filter selects.
  const uniq = (pick) => {
    const out = [];
    const seen = new Set();
    for (const row of norm) for (const w of row.work) {
      const v = String(pick(w)).trim();
      if (v && !seen.has(v)) { seen.add(v); out.push(v); }
    }
    return out;
  };
  const names = new Map([
    ['gpt-6.3-astra', 'OpenAI · GPT-6.3 Astra'],
    ['claude-opus-5.5', 'Claude Opus 5.5'],
    ['deepseek/deepseek-v4-flash-0731', 'DeepSeek V4 Flash 0731'],
    ['deepseek/deepseek-v4.1-flash-1214', 'DeepSeek V4.1 Flash 1214'],
    ['moonshotai/kimi-k3.1-pro', 'Kimi K3.1 Pro'],
  ]);
  const models = uniq(w => w.model);
  const roles = [...new Set(norm.flatMap(r => r.work.flatMap(w => w.roles)))];
  const harnesses = uniq(w => w.harness);
  const efforts = uniq(w => w.effort);
  const sources = uniq(w => w.source);

  // "Unknown" means: at least one work entry has no value for that field, or the row's
  // work is empty (so nothing known about it).
  const hasUnknown = (pick) =>
    norm.some(row => row.work.length === 0 || row.work.some(w => String(pick(w)).trim() === ''));


  // ----- Report data handed to the inline script (JSON, < escaped) -------------
  const data = {
    names: [...names],
    rows: norm.map(r => ({
      id: r.id, date: r.date, title: r.title,
      co: r.work.length === 0 ? false : r.work.some(w => w.roles.includes('coauthor')),
      work: r.work.map(w => ({
        model: w.model, roles: w.roles, harness: w.harness, effort: w.effort, source: w.source,
      })),
    })),
    summary: {
      commits: totalCommits,
      work: totalWork,
      models: Object.fromEntries([...modelCounts.entries()].map(([m, c]) => [m, c])),
    },
    facets: {
      models, roles, harnesses, efforts, sources,
      unknownModel: hasUnknown(w => w.model),
      unknownRole: hasUnknown(w => w.roles.join('') ),
      unknownSource: hasUnknown(w => w.source),
    },
  };

  // Neutralize anything that could terminate the surrounding <script> block or be
  // interpreted as markup: `<` becomes \u003c, and the JS line separators too.
  const safeJson = JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  // ----- Static HTML ----------------------------------------------------------
  const esc = (s) => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    // U+2028/U+2029 / U+0085 are valid in HTML but unsafe in JS and some parsers;
    // emit their numeric references so browsers render them unchanged.
    .replace(/\u2028/g, '&#8232;').replace(/\u2029/g, '&#8233;');

  const option = (label, value) =>
    `<option value="${esc(value)}">${esc(label)}</option>`;

  const modelFacet = data.facets.models.map(m => option(names.get(m) || m, m)).join('');
  const roleFacet = data.facets.roles.map(r => option(r, r)).join('');
  const sourceFacet = data.facets.sources.map(s => option(s, s)).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Model contribution history</title>
<style>
  :root{
    --bg:#151210;--panel:#201b16;--panel2:#271f18;--edge:#3a2f22;
    --ink:#ece4d8;--muted:#c0b29f;--faint:#b7a791;
    --amber:#ffb347;--amber2:#ffd9a0;--orange:#e07b39;--rust:#b3502a;
    --steel:#8fb3c7;--green:#9ec493;--red:#e08a6b;
    --radius:10px;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
    --sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  }
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{
    background:
      radial-gradient(1200px 500px at 85% -10%, rgba(224,123,57,.14), transparent 60%),
      radial-gradient(900px 400px at -10% 0%, rgba(143,179,195,.08), transparent 55%),
      var(--bg);
    color:var(--ink);
    font-family:var(--sans);
    line-height:1.45;
    min-height:100vh;
  }
  .wrap{max-width:920px;margin:0 auto;padding:22px 16px 64px}

  h1{
    font-size:clamp(1.35rem,3.4vw,1.75rem);
    margin:0 0 2px;letter-spacing:.01em;
  }
  .subtitle{color:var(--muted);margin:0 0 18px;font-size:.95rem}

  /* Summary band */
  .stats{
    display:grid;grid-template-columns:repeat(3,1fr);gap:10px;
    margin:0 0 18px;
  }
  .stat{
    background:var(--panel);border:1px solid var(--edge);
    border-radius:var(--radius);padding:10px 12px;
  }
  .stat b{display:block;font-size:1.45rem;font-variant-numeric:tabular-nums;color:var(--amber)}
  .stat span{font-size:.78rem;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
  @media(max-width:560px){
    .wrap{padding:15px 12px 48px}
    .stats{gap:6px;margin-bottom:12px}
    .stat{padding:8px 10px}
    .stat span{font-size:.68rem}
  }

  /* Per-model contribution bars */
  .model-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,265px),1fr));gap:5px 20px;margin:0 0 16px}
  .pill{
    display:flex;align-items:center;gap:7px;justify-content:space-between;
    background:linear-gradient(to right,#44301c var(--coverage),#211b16 var(--coverage));
    cursor:pointer;border:1px solid transparent;border-radius:4px;
    padding:6px 9px;font-size:.83rem;color:var(--muted);text-align:left;
  }
  .pill:hover,.pill[aria-pressed=true]{border-color:var(--amber)}
  .pill b{overflow-wrap:anywhere;min-width:0}
  .pill .n{white-space:nowrap}
  .pill b{color:var(--ink);font-variant-numeric:tabular-nums}
  .pill .n{color:var(--amber);font-family:var(--mono)}

  /* Controls */
  .controls{
    position:relative;background:var(--panel);border:1px solid var(--edge);border-radius:var(--radius);
    padding:14px;display:grid;gap:12px;margin:0 0 16px;
  }
  .search-row{position:relative}
  .search-row input{
    width:100%;background:var(--panel2);border:1px solid var(--edge);color:var(--ink);
    border-radius:8px;padding:10px 12px 10px 34px;font-size:.95rem;
  }
  .search-row input:focus{outline:2px solid var(--amber);outline-offset:-1px;border-color:transparent}
  .search-row .lens{position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--faint);pointer-events:none;font-family:var(--mono)}
  .filters{display:grid;grid-template-columns:1.6fr 1fr 1fr auto;align-items:end;gap:10px}
  .field{display:flex;flex-direction:column;gap:4px;min-width:0}
  .field label{font-size:.72rem;color:var(--muted);text-transform:uppercase;letter-spacing:.07em}
  .field select{
    width:100%;background:var(--panel2);border:1px solid var(--edge);color:var(--ink);
    border-radius:8px;padding:9px 8px;font-size:.88rem;min-width:0;
  }
  .field select:focus{outline:2px solid var(--amber);outline-offset:-1px}
  @media(max-width:640px){.filters{grid-template-columns:1.35fr 1fr}.controls{gap:8px;padding:10px}.field select{font-size:.84rem;padding:8px 5px}}
  .clear{
    background:transparent;border:1px solid var(--edge);color:var(--muted);
    border-radius:8px;padding:8px 10px;font-size:.82rem;cursor:pointer;justify-self:start;
  }
  .clear:hover{color:var(--ink);border-color:var(--amber)}
  .result-line{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:2px 0 12px}
  .result-line .count{color:var(--muted);font-size:.85rem}
  .result-line .count b{color:var(--amber);font-variant-numeric:tabular-nums}

  /* Notices */
  .empty{
    background:var(--panel);border:1px dashed var(--edge);border-radius:var(--radius);
    padding:28px 16px;text-align:center;color:var(--muted);
  }

  /* Commit cards */
  .commit{
    background:var(--panel);border:1px solid var(--edge);border-left:3px solid var(--orange);
    border-radius:var(--radius);padding:13px 14px;margin:0 0 12px;
  }
  .commit.new{animation:pop .28s ease}
  @keyframes pop{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  .commit h3{margin:0 0 6px;font-size:1.02rem;line-height:1.3}
  .commit h3 .frag{color:var(--amber)}
  .meta{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin:0 0 10px;font-family:var(--mono);font-size:.76rem}
  .hash{color:var(--steel)}
  .date{color:var(--faint)}
  .hash,.date{background:var(--panel2);border:1px solid var(--edge);border-radius:999px;padding:2px 9px}

  .work{list-style:none;margin:0;padding:0;display:grid;gap:8px}
  .entry{
    background:var(--panel2);border:1px solid var(--edge);border-radius:8px;
    padding:9px 10px;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;
  }
  .model{font-family:var(--mono);font-size:.85rem;color:var(--amber2);word-break:break-all}
  .roles{font-size:.8rem;color:var(--ink)}
  .tag{
    font-size:.68rem;text-transform:uppercase;letter-spacing:.06em;
    border-radius:999px;padding:2px 8px;border:1px solid transparent;
  }
  .tag.harness{color:var(--steel);border-color:var(--steel)}
  .tag.effort{color:var(--green);border-color:var(--green)}
  .tag.source{color:var(--faint);border-color:var(--edge)}
  .tag.unknown{color:var(--red);border-color:var(--red)}
  .share{
    font-size:.72rem;color:var(--orange);border:1px solid var(--orange);
    border-radius:999px;padding:2px 8px;letter-spacing:.04em;text-transform:uppercase;
  }
  .no-work{font-size:.8rem;color:var(--faint);font-style:italic}

  footer{margin-top:22px;color:var(--faint);font-size:.72rem;text-align:center;font-family:var(--mono)}
  a{color:var(--amber)}
</style>
</head>
<body>
<main class="wrap">
  <h1>Model contribution history</h1>
  <p class="subtitle">Thumper Garage · Each role is credited separately. A shared commit counts once per model.</p>

  <section class="stats" aria-label="Summary">
    <div class="stat"><b id="st-commits">0</b><span>Commits</span></div>
    <div class="stat"><b id="st-work">0</b><span>Credits</span></div>
    <div class="stat"><b id="st-models">0</b><span>Models</span></div>
  </section>

  <div class="model-strip" id="model-strip" aria-label="Commits per model"></div>

  <section class="controls" aria-label="Filters">
    <div class="search-row">
      <span class="lens" aria-hidden="true">&#8981;</span>
      <input type="search" id="q" placeholder="Search milestone or title…" aria-label="Search milestone or title">
    </div>
    <div class="filters">
      <div class="field">
        <label for="f-model">Model</label>
        <select id="f-model" aria-label="Filter by model">
          <option value="">All models</option>
          ${modelFacet}
          ${data.facets.unknownModel ? option('Unknown / none', '__unknown__') : ''}
        </select>
      </div>
      <div class="field">
        <label for="f-role">Role</label>
        <select id="f-role" aria-label="Filter by role">
          <option value="">All roles</option>
          ${roleFacet}
          ${data.facets.unknownRole ? option('Unknown / none', '__unknown__') : ''}
        </select>
      </div>
      <div class="field">
        <label for="f-source">Source</label>
        <select id="f-source" aria-label="Filter by source">
          <option value="">All sources</option>
          ${sourceFacet}
          ${data.facets.unknownSource ? option('Unknown / none', '__unknown__') : ''}
        </select>
      </div>
      <button type="button" class="clear" id="clear">Reset all</button>
    </div>
  </section>

  <div class="result-line">
    <span class="count" id="count" aria-live="polite"></span>
    <span id="has-note" hidden style="color:var(--faint);font-size:.74rem">line counts are not tracked</span>
  </div>

  <div id="list"></div>
  <noscript><p class="empty">JavaScript is required to render the filtered history.</p></noscript>
  <footer>Latest checkpoint · <span id="generated"></span></footer>
</main>

<script id="report-data" type="application/json">${safeJson}</script>
<script>
(() => {
  'use strict';
  const data = JSON.parse(document.getElementById('report-data').textContent);

  // Native, accessible helper hooks.
  const $ = (sel) => document.querySelector(sel);
  const names = new Map(data.names);
  const list = $('#list');
  const countEl = $('#count');
  const q = $('#q');
  const fModel = $('#f-model');
  const fRole = $('#f-role');
  const fSource = $('#f-source');

  // Global summary.
  $('#st-commits').textContent = data.summary.commits;
  $('#st-work').textContent = data.summary.work;
  $('#st-models').textContent = Object.keys(data.summary.models).length;

  // Per-model contribution counts (distinct commits per model, counted once).
  const strip = $('#model-strip');
  const modelOrder =
    data.facets.models.length
      ? data.facets.models
      : Object.keys(data.summary.models);
  for (const m of modelOrder.sort((a, b) =>
    (data.summary.models[b] || 0) - (data.summary.models[a] || 0) || a.localeCompare(b))) {
    const n = data.summary.models[m] || 0;
    const p = document.createElement('button');
    p.type = 'button';
    p.className = 'pill';
    p.title = m;
    p.dataset.model = m;
    p.style.setProperty('--coverage', (100 * n / data.summary.commits) + '%');
    p.addEventListener('click', () => { fModel.value = fModel.value === m ? '' : m; render(); });
    p.appendChild(document.createElement('b'));
    p.querySelector('b').textContent = names.get(m) || m;
    const num = document.createElement('span');
    num.className = 'n';
    num.textContent = n + (n === 1 ? ' commit' : ' commits');
    p.appendChild(num);
    strip.appendChild(p);
  }

  $('#generated').textContent = data.rows[0]?.date || '';

  // Require all selected fields on the same contribution. A reviewer
  // should not match an implementation filter on a shared commit.
  function matches(row) {
    const needle = q.value.trim().toLowerCase();
    const milestone = (row.title + ' ' + row.id + ' ' + row.date).toLowerCase();
    const accepts = (choice, value) => !choice || (choice === '__unknown__' ? !value : choice === value);
    return (row.work.length ? row.work : [{ roles: [] }]).some(w => {
      const details = [w.model, names.get(w.model), w.harness, w.effort, w.source, ...w.roles].join(' ').toLowerCase();
      return (!needle || milestone.includes(needle) || details.includes(needle)) &&
        accepts(fModel.value, w.model) && accepts(fSource.value, w.source) &&
        (!fRole.value || (fRole.value === '__unknown__' ? !w.roles.length : w.roles.includes(fRole.value)));
    });
  }

  function tagNode(cls, text) {
    const s = document.createElement('span');
    s.className = 'tag ' + cls;
    s.textContent = text;
    return s;
  }

  // Build one commit card using only textContent (no injection ever possible).
  function card(row) {
    const article = document.createElement('article');
    article.className = 'commit';

    const h3 = document.createElement('h3');
    const frag = document.createElement('span');
    frag.className = 'frag';
    const fragText = row.co ? ' (shared credit)' : '';
    frag.textContent = fragText;
    h3.appendChild(document.createTextNode(row.title));
    if (row.co) h3.appendChild(frag);
    article.appendChild(h3);

    const meta = document.createElement('div');
    meta.className = 'meta';
    if (row.id) {
      const h = document.createElement('span');
      h.className = 'hash';
      h.textContent = '#' + row.id.slice(0, 7);
      h.title = row.id;
      meta.appendChild(h);
    }
    if (row.date) {
      const d = document.createElement('time');
      d.className = 'date';
      d.textContent = row.date;
      d.dateTime = row.date;
      meta.appendChild(d);
    }
    article.appendChild(meta);

    const ul = document.createElement('ul');
    ul.className = 'work';
    if (row.work.length === 0) {
      const li = document.createElement('li');
      const em = document.createElement('em');
      em.className = 'no-work';
      em.textContent = 'No recorded contributions in this commit.';
      li.appendChild(em);
      ul.appendChild(li);
    } else {
      for (const w of row.work) {
        const li = document.createElement('li');
        li.className = 'entry';

        const m = document.createElement('span');
        m.className = 'model';
        m.textContent = names.get(w.model) || w.model || 'unknown model';
        m.title = w.model;
        li.appendChild(m);

        const roles = document.createElement('span');
        roles.className = 'roles';
        roles.textContent = w.roles.join(' · ');
        li.appendChild(roles);

        if (w.harness && w.harness !== 'unknown') li.appendChild(tagNode('harness', w.harness));
        if (w.effort && w.effort !== 'unknown') li.appendChild(tagNode('effort', w.effort + ' effort'));
        li.appendChild(tagNode('source', w.source || 'unknown'));

        if (w.roles.includes('coauthor')) {
          const s = document.createElement('span');
          s.className = 'share';
          s.textContent = 'shared';
          li.appendChild(s);
        }
        ul.appendChild(li);
      }
    }
    article.appendChild(ul);
    return article;
  }

  function render() {
    for (const button of strip.children) button.setAttribute('aria-pressed', String(fModel.value === button.dataset.model));
    const visible = data.rows.filter(matches);
    list.textContent = '';
    for (const r of visible) list.appendChild(card(r));
    if (visible.length === 0) {
      const d = document.createElement('div');
      d.className = 'empty';
      d.textContent = 'No commits match these filters.';
      list.appendChild(d);
    }
    const total = data.rows.length;
    countEl.textContent = visible.length === total
      ? 'Showing all ' + total + (total === 1 ? ' commit' : ' commits')
      : 'Showing ' + visible.length + ' of ' + total + (total === 1 ? ' commit' : ' commits');
  }

  function reset() {
    q.value = '';
    fModel.value = '';
    fRole.value = '';
    fSource.value = '';
    render();
  }

  q.addEventListener('input', render);
  fModel.addEventListener('change', render);
  fRole.addEventListener('change', render);
  fSource.addEventListener('change', render);
  $('#clear').addEventListener('click', reset);

  render();
})();
</script>
</body>
</html>
`;
}
