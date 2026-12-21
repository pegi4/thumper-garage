// Offline unit tests for tools/model-trailers.mjs. No Git, no network, no
// other files. Run with:  node tools/model-trailers-test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ROLES, EFFORTS, PREFIX, parseWork, formatWork, buildTrailers,
} from './model-trailers.mjs';

test('allowlists match the agreed spellings exactly', () => {
  assert.deepEqual(ROLES, [
    'coordination', 'documentation', 'implementation', 'integration', 'research', 'review', 'tests', 'verification',
  ]);
  assert.deepEqual(EFFORTS, [
    'high', 'low', 'max', 'medium', 'none', 'persistent', 'ultra', 'unknown', 'xhigh',
  ]);
});

test('parseWork returns a normalized object for both example rows', () => {
  assert.deepEqual(
    parseWork('implementation,tests|deepseek/deepseek-v4-flash-0731|pi|low'),
    { roles: ['implementation', 'tests'], model: 'deepseek/deepseek-v4-flash-0731', harness: 'pi', effort: 'low' },
  );
  assert.deepEqual(
    parseWork('integration,verification|gpt-6.3-astra|codex|persistent'),
    { roles: ['integration', 'verification'], model: 'gpt-6.3-astra', harness: 'codex', effort: 'persistent' },
  );
});

test('parseWork accepts every valid role and effort and provider-less models', () => {
  const row = roles => parseWork(`${roles}|aaa|pi|low`);
  for (const role of ROLES) assert.equal(row([role]).roles[0], role);
  for (const effort of EFFORTS) {
    assert.equal(parseWork(`implementation|aaa|pi|${effort}`).effort, effort);
  }
  assert.equal(parseWork('review|fz6.fazer_2k4-9|pi|none').model, 'fz6.fazer_2k4-9');
  // Optional provider segment.
  assert.equal(parseWork('implementation|openrouter/gpt-6.3-astra|x|medium').model, 'openrouter/gpt-6.3-astra');
});

test('parseWork de-duplicates repeated and whitespace-padded roles', () => {
  const parsed = parseWork('implementation, tests,implementation | aaa | pi | medium');
  assert.deepEqual(parsed.roles, ['implementation', 'tests']);
  assert.equal(parsed.harness, 'pi');
});

test('formatWork emits the exact canonical trailer line', () => {
  assert.equal(
    formatWork({ roles: ['implementation', 'tests'], model: 'deepseek/deepseek-v4-flash-0731', harness: 'pi', effort: 'low' }),
    'AI-Work: implementation,tests | deepseek/deepseek-v4-flash-0731 | pi | low',
  );
});

test('round trips: parse(format(x)) and format(parse(row))', () => {
  const rows = [
    'implementation,tests|deepseek/deepseek-v4-flash-0731|pi|low',
    'integration,verification|gpt-6.3-astra|codex|persistent',
    'review|m-0|codex|high',
    'coordination|m-1|pi|unknown',
  ];
  for (const row of rows) {
    const parsed = parseWork(row);
    const canonical = `${PREFIX} ${parsed.roles.join(',')} | ${parsed.model} | ${parsed.harness} | ${parsed.effort}`;
    // parse -> format, then the formatted line re-parses back to the same object.
    assert.equal(formatWork(parsed), canonical);
    assert.equal(formatWork(parseWork(canonical.slice(PREFIX.length + 1))), canonical);
    assert.deepEqual(parseWork(canonical.slice(PREFIX.length + 1)), parsed);
  }
});

test('buildTrailers dedupes identical rows and keeps first-seen order', () => {
  const lines = buildTrailers([
    'implementation|m|pi|low',
    'implementation|m|pi|low',
    'tests|m|codex|medium',
  ]);
  assert.deepEqual(lines, [
    'AI-Work: implementation | m | pi | low',
    'AI-Work: tests | m | codex | medium',
  ]);
});

test('malformed rows are rejected: shape, prefixes, controls, identities', () => {
  const throws = (value, re) => assert.throws(() => parseWork(value), re);
  throws('', /empty/);
  throws('   ', /empty/);
  throws(42, /must be a string/);
  throws('tests|sk-example|codex|high', /credential/);
  throws('a|b|c', /fields/);
  throws('a|b|c|d|e', /fields/);
  throws('|m|pi|low', /Empty role/);
  throws('implementation,,tests|m|pi|low', /Empty role/);
  throws('bogus|m|pi|low', /Unknown role/);
  throws('implementation|m|pi|bogus', /Unknown effort/);
  throws('implementation|M|pi|low', /Invalid model/);
  throws('implementation|a b|pi|low', /Invalid model/);
  throws('implementation|a/b/c|pi|low', /Invalid model/);
  throws('implementation|https://x|pi|low', /Invalid model/);
  throws('implementation|a@secret|pi|low', /Invalid model/);
  throws('implementation|m|PI|low', /Invalid harness/);
  throws('implementation|m|pi x|low', /Invalid harness/);
  throws('implementation|m|pi|Low', /Unknown effort/);
  throws('implementation|m|pi|lo\x00w', /control characters/);
  throws('AI-Work: implementation|m|pi|low', /AI-Work prefix/);
  // Embedded (non-boundary) control character is caught, not just trimmed away.
  throws('implementation|m|pi|lo\nw', /control characters/);
});

test('formatWork rejects non-objects and malformed members', () => {
  assert.throws(() => formatWork(null));
  assert.throws(() => formatWork('implementation|m|pi|low'));
  assert.throws(() => formatWork([1, 2]));
  assert.throws(() => formatWork({ roles: ['bogus'], model: 'm', harness: 'pi', effort: 'low' }));
  assert.throws(() => formatWork({ roles: ['implementation'], model: 'UPPER', harness: 'pi', effort: 'low' }));
});

test('buildTrailers rejects a non-array', () => {
  assert.throws(() => buildTrailers('implementation|m|pi|low'), /must be an array/);
});

console.log('model-trailers tests passed');
