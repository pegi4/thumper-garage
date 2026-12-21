import assert from 'node:assert/strict';
import { parseTrailers, records, select, summaries, publicRows, markdown } from './model-history.mjs';
import { formatWork } from './model-trailers.mjs';

const dev = 'AI-Work: implementation,tests | deepseek/deepseek-v4-flash-0731 | pi | low';
const review = 'AI-Work: review,verification | gpt-6.3-astra | codex | persistent';
const old = 'Co-Authored-By: Claude Opus 5.5 <agent@example.invalid>';
const gitLog = [
  ['a'.repeat(40), '2026-12-21', 'Tame the exhaust', [dev, dev, review].join('\n')],
  ['b'.repeat(40), '2026-12-20', 'Test audio', ''],
  ['c'.repeat(40), '2026-12-19', 'Record a baseline', ''],
  ['d'.repeat(40), '2026-12-18', 'Optimize & check <thumbnail> | [link](x)', old],
  ['e'.repeat(40), '2026-12-17', 'Original rolling chassis', 'Co-authored-by: Engineer <human@example.invalid>'],
].flat().join('\0') + '\0';
const rows = records(gitLog, {
  coordinator: { from: 'c'.repeat(12), through: 'b'.repeat(12), work: 'coordination|gpt-6.3-astra|codex|unknown' },
  credits: { ['b'.repeat(12)]: ['tests|deepseek/deepseek-v4-flash-0731|pi|unknown'] },
});
assert.equal(rows.length, 5);
assert.deepEqual(rows[0].work.map(formatWork), [dev, review]);
assert.equal(rows[1].work.length, 2);
assert.equal(rows[2].work[0].source, 'verified');
assert.equal(rows[3].work[0].model, 'claude-opus-5.5');
assert.equal(rows[3].work[0].source, 'legacy');
assert.equal(rows[4].work.length, 0);
assert.deepEqual(summaries(rows).map(([, count]) => count), [3, 2, 1]);
assert.equal(select(rows, { model: 'DeepSeek', role: 'review' }).length, 0);
assert.equal(select(rows, { model: 'astra', role: 'verification' }).length, 1);
assert.equal(select(rows, { query: 'Exhaust' })[0].title, rows[0].title);
assert.throws(() => parseTrailers('AI-Work: invalid'));
assert.throws(() => records('not delimited'));
const filtered = publicRows(rows);
assert.equal(filtered.length, 4);
assert.ok(!JSON.stringify(filtered).includes(rows[0].hash));
assert.ok(!JSON.stringify(filtered).includes('@example.invalid'));
const report = markdown(filtered);
assert.ok(!report.includes('<thumbnail>') && !report.includes('[link]'));
assert.ok(report.includes('deepseek/deepseek-v4-flash-0731'));
console.log('Model history attribution, mixed roles, filters and public redaction passed');
