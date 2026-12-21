// Unit tests for tools/model-history-view.mjs.
// Run: node tools/model-history-view-test.mjs
import assert from 'node:assert/strict';
import { renderModelHistory } from './model-history-view.mjs';

// Pulls the JSON payload back out of the emitted <script id="report-data"> so we can
// verify the exact data the browser would receive after JSON.parse.
function payload(html) {
  const m = /<script id="report-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m, 'report-data script block present');
  return JSON.parse(m[1]);
}

// Count closing script tags in the raw output. Escaped data must never add one.
function countClosingScriptTags(html) {
  return (html.match(/<\/script>/g) || []).length;
}

// ---------------------------------------------------------------------------
// Empty output
// ---------------------------------------------------------------------------
{
  const html = renderModelHistory([]);
  const d = payload(html);
  assert.equal(d.summary.commits, 0);
  assert.equal(d.summary.work, 0);
  assert.deepEqual(d.summary.models, {});
  assert.ok(html.includes('<!doctype html>'));
  // Totals rendered into the stats band.
  assert.ok(html.includes('id="st-commits"'));
  console.log('ok  empty rows');
}

// Non-array / undefined input is treated as empty, does not throw.
{
  const html = renderModelHistory(undefined);
  assert.equal(payload(html).summary.commits, 0);
  console.log('ok  undefined rows tolerated');
}

// ---------------------------------------------------------------------------
// Ordinary case
// ---------------------------------------------------------------------------
{
  const rows = [
    { hash: 'a1b2c3d4', date: '2026-12-21', title: 'Tomos APN first ride',
      work: [
        { roles: ['implementation', 'tests'], model: 'deepseek/deepseek-v4-flash-0731',
          harness: 'pi', effort: 'low', source: 'trailer' },
        { roles: ['coauthor'], model: 'anthropic/claude-opus', harness: 'hero',
          effort: 'high', source: 'verified' },
      ] },
    { hash: 'f00f00f0', date: '2026-12-19', title: 'Lean the steering geometry',
      work: [
        { roles: ['implementation'], model: 'deepseek/deepseek-v4-flash-0731',
          harness: 'pi', effort: 'low', source: 'legacy' },
      ] },
    { hash: '0000bbbb', date: '2026-12-18', title: 'Milestone: idle cruise', work: [] },
  ];
  const html = renderModelHistory(rows);
  const d = payload(html);
  assert.equal(d.summary.commits, 3);
  assert.equal(d.summary.work, 3); // (2 + 1 + 0)
  // Distinct commits per model, each counted once.
  assert.equal(d.summary.models['deepseek/deepseek-v4-flash-0731'], 2);
  assert.equal(d.summary.models['anthropic/claude-opus'], 1);
  // Facet values present and ordered.
  assert.deepEqual(d.facets.models, ['deepseek/deepseek-v4-flash-0731', 'anthropic/claude-opus']);
  assert.ok(d.facets.roles.includes('coauthor'));
  assert.deepEqual(d.facets.sources, ['trailer', 'verified', 'legacy']);
  // All three commits represented.
  assert.equal(d.rows.length, 3);
  assert.equal(d.rows[0].co, true); // shared-credit badge for the coauthored commit
  assert.equal(d.rows[2].co, false);
  assert.equal(d.rows[2].work.length, 0);
  // Titles rendered verbatim in the HTML.
  assert.ok(html.includes('Tomos APN first ride'));
  assert.ok(html.includes('Milestone: idle cruise'));
  console.log('ok  ordinary case + distinct-per-model counts');
}

// ---------------------------------------------------------------------------
// Distinct counting: duplicate model in one work list counts once.
// ---------------------------------------------------------------------------
{
  const rows = [
    { hash: '00000001', date: '2026-01-01', title: 'One commit, two entries same model',
      work: [
        { roles: ['implementation'], model: 'same-model', harness: 'pi', effort: 'low', source: 'trailer' },
        { roles: ['tests'], model: 'same-model', harness: 'pi', effort: 'low', source: 'trailer' },
      ] },
  ];
  const d = payload(renderModelHistory(rows));
  assert.equal(d.summary.models['same-model'], 1);
  assert.equal(d.summary.work, 2);
  console.log('ok  duplicate model in one commit counted once');
}

// ---------------------------------------------------------------------------
// Malformed / hostile strings — HTML + script + Unicode escaping
// ---------------------------------------------------------------------------
{
  const hostile = {
    title: `</script><script>alert('xss')</script><svg onload=boom> & " '`,
    work: [
      { roles: ['implementation', '<b>'], model: `"><img src=x onerror=1>`,
        harness: 'pi</script>', effort: 'low ', source: 'trailer', extra: 'ignored' },
    ],
  };
  const rows = [{ hash: '<script>', date: '2026-12-21', title: hostile.title, work: hostile.work }];
  const html = renderModelHistory(rows);

  // Data embedded in the script must never add extra closing script tags. There are
  // exactly two: the report-data block and the logic block.
  assert.equal(countClosingScriptTags(html), 2,
    'hostile data must not introduce extra </script> terminators');
  // The raw output must not contain the literal closing-tag payload or open tags.
  assert.ok(!html.includes('</script><script>alert'), 'raw output must not carry script breakout');
  assert.ok(!html.includes('<svg onload'), 'raw output must carry no markup breakout');

  // After JSON.parse the data comes back exactly as authored (round-trip integrity).
  const d = payload(html);
  assert.equal(d.rows.length, 1);
  assert.equal(d.rows[0].title, hostile.title);
  assert.equal(d.rows[0].work[0].model, '"><img src=x onerror=1>');
  assert.equal(d.rows[0].work[0].harness, 'pi</script>');
  assert.ok(d.rows[0].work[0].roles.includes('<b>'));
  console.log('ok  HTML/script injection strings escaped and round-tripped');
}

// Unicode content (CJK, emoji, RTL), line separators, control chars.
{
  const title = `Milestone \u{1F600} \u4F60\u597D (\u0627\u0644\u0639\u0631\u0628\u064A\u0629)`;
  const sep = 'a\u2028b\u2029c\u0000d';
  const rows = [{ hash: 'cafe', date: '2026-12-21', title,
    work: [{ roles: ['implementation'], model: sep, harness: 'pi', effort: 'low', source: 'trailer' }] }];
  const html = renderModelHistory(rows);
  const d = payload(html);
  assert.equal(d.rows[0].title, title);
  assert.equal(d.rows[0].work[0].model, sep);
  assert.ok(!html.includes('\u2028'), 'raw output must escape the JS line separator');
  assert.ok(html.includes('\u4F60\u597D'), 'CJK preserved for the browser');
  console.log('ok  Unicode + line separators escaped and preserved');
}

// ---------------------------------------------------------------------------
// Structural sanity of the emitted document
// ---------------------------------------------------------------------------
{
  const rows = [
    { hash: 'abc', date: '2026-01-02', title: 'T', work: [
      { roles: ['implementation'], model: 'mm', harness: 'pi', effort: 'low', source: 'trailer' } ] },
  ];
  const html = renderModelHistory(rows);
  // Native accessible controls present.
  for (const id of ['q', 'f-model', 'f-role', 'f-source', 'clear', 'list']) {
    assert.ok(html.includes(`id="${id}"`), `missing control/region #${id}`);
  }
  // No network, no resources, no external deps.
  assert.ok(!/https?:\/\//.test(html), 'must not reference any URLs');
  assert.ok(!html.includes('<link'), 'must not load external stylesheets');
  assert.ok(!html.includes('src="http'), 'must not load remote scripts');
  // Responsive breakpoint present for 360px phones.
  assert.ok(html.includes('@media(max-width:560px)'), 'mobile breakpoint present');
  console.log('ok  document structure: controls, offline-only, responsive');
}

console.log('\nAll model-history-view tests passed.');
