// Local history uses the checkpoint's own footers. A reviewed sidecar accounts
// for older work without rewriting Git authors, commit bodies or signed history.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseWork, formatWork } from './model-trailers.mjs';
import { renderModelHistory } from './model-history-view.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (args, cwd = root) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 << 20 });

export function parseTrailers(text) {
  const work = new Map();
  for (const line of text.split('\n')) {
    if (/^AI-Work:/i.test(line)) {
      const row = parseWork(line.slice('AI-Work:'.length));
      work.set(formatWork(row), { ...row, source: 'trailer' });
    } else if (/^Co-authored-by:\s*Claude Opus 5\.5(?:\s*<[^<>]+>)?\s*$/i.test(line)) {
      work.set('opus', { model: 'claude-opus-5.5', roles: ['coauthor'], harness: 'unknown', effort: 'unknown', source: 'legacy' });
    }
  }
  return [...work.values()];
}

export function records(log, evidence = {}) {
  const fields = log.split('\0');
  if (fields.pop() !== '' || fields.length % 4) throw Error('Truncated Git log');
  const rows = [];
  let inRange = false;
  const since = evidence.coordinator;
  for (let i = 0; i < fields.length; i += 4) {
    const [hash, date, title, footers] = fields.slice(i, i + 4);
    const key = hash.slice(0, 12);
    if (since && key === since.through) inRange = true;
    const work = parseTrailers(footers);
    if (!work.length) {
      const older = (evidence.credits?.[key] || []).map(parseWork);
      if (inRange && !older.some(item => item.roles.includes('coordination'))) older.push(parseWork(since.work));
      for (const row of older) work.push({ ...row, source: 'verified' });
    }
    if (since && key === since.from) inRange = false;
    rows.push({ hash, date, title, work });
  }
  return rows;
}

export function history(cwd = root) {
  const path = resolve(cwd, 'tools/model-evidence.json');
  const evidence = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const log = git(['log', '--first-parent', '-z', '--format=%H%x00%cs%x00%s%x00%(trailers:only,unfold)'], cwd);
  return records(log, evidence);
}

export function select(rows, { model = '', role = '', query = '' } = {}) {
  const contains = (str, q) => str.toLowerCase().includes(q.toLowerCase());
  return rows.filter(r => (!query || contains(r.title, query) || r.hash.startsWith(query)) &&
    ((!model && !role) || r.work.some(w => contains(w.model, model) && (!role || w.roles.includes(role)))));
}

export function summaries(rows) {
  const counts = new Map();
  for (const row of rows) {
    for (const id of new Set(row.work.map(w => w.model))) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

// Export only reviewed milestone labels, dates and model credits. Private
// Git IDs, messages, file paths and human identities stay in the local log.
export function publicRows(rows) {
  return rows.filter(r => r.work.length).map(({ date, title, work }, index, list) => ({
    hash: 'M' + String(list.length - index).padStart(4, '0'), date, title, work,
  }));
}

export function markdown(rows) {
  const plain = s => s.replace(/[&<>|\x60*_\[\]#~!\\@]/g, c => '&#' + c.charCodeAt(0) + ';');
  const lines = [
    '# Thumper Garage model contributions', '',
    'Each row represents one development milestone. A model may have worked on only part of it. Coordination covers planning and integration oversight. The tests role credits writing tests, and verification credits running checks and reviewing results.', '',
    'Earlier credits come from explicit co-author footers, recorded checkpoint sessions and accepted edits matched to the code. Some roles and effort settings were never recorded. Recent checkpoints use structured Git footers.', '',
    '| Date | Milestone | Contributions |', '|---|---|---|',
  ];
  for (const { date, title, work } of rows) {
    const details = work.map(w => {
      const info = [w.harness, w.effort].filter(x => x && x !== 'unknown').join(', ');
      return '**' + plain(w.model) + '**' + (info ? ' (' + plain(info) + ')' : '') + ' · ' + w.roles.join(', ');
    });
    lines.push('| ' + date + ' | ' + plain(title) + ' | ' + details.join('<br>') + ' |');
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    model: { type: 'string' }, role: { type: 'string' }, query: { type: 'string' },
    json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log('npm run models -- [--model deepseek] [--role implementation] [--query Tomos] [--json]');
  } else {
    const rows = select(history(), values);
    if (values.json) console.log(JSON.stringify(rows, null, 2));
    else {
      console.log(rows.length, 'checkpoints,', rows.filter(r => r.work.length === 0).length, 'without credits');
      for (const [id, count] of summaries(rows)) console.log(' ', id, count);
      for (const r of rows.slice(0, 12))
        console.log(r.hash.slice(0, 7), r.title, '\n  ', r.work.map(w => w.model + ' (' + w.roles.join(', ') + ')').join(' · ') || 'unattributed');
      const report = resolve(root, 'build', 'model-history.html');
      mkdirSync(dirname(report), { recursive: true });
      writeFileSync(report, renderModelHistory(rows));
      console.log(report);
    }
  }
}
