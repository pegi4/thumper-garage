import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {reviewBike} from './bike-review.mjs';
import {collect, claudeSource, sourceRevision} from './run-bike-review.mjs';

const ok = {status:'checked', evidence:'Observed a full, finite cycle.', findings:[]};
const issue = {where:'bike.js:4', problem:'Missing pivot.', reproduce:'Pose the assembly.'};
const flagged = {...ok, findings:[issue]};
const blocked = {...ok, status:'blocked', evidence:'Missing local measurement.'};
const areas = ['motion','audio','workshop','ride'];
const pipeline = (items, run) => Promise.all(items.map(run));
function harness(results) {
  const phases = [], calls = [];
  return {
    phases, calls, pipeline, phase: name => phases.push(name),
    agent: async (prompt, {label,schema}) => {
      assert.match(prompt,/sm610/);
      assert.match(prompt,/npm run worker:test --/);
      assert.ok(JSON.stringify(schema).length < 4096);
      calls.push(label);
      return Object.hasOwn(results,label) ? results[label] : ok;
    },
  };
}
function scratch(t) {
  const root = mkdtempSync(join(tmpdir(),'garage-review-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  const read = file => JSON.parse(readFileSync(join(root,file),'utf8'));
  const reply = (name, value) => {
    const file = read(name+'.request.json').response;
    writeFileSync(join(root,file),typeof value === 'string' ? value : JSON.stringify(value));
    return file;
  };
  return {root, read, reply};
}

test('all four independent checks start before any reply, with no unnecessary second pass', async () => {
  const api = harness({});
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  const run = reviewBike('sm610',{...api, agent:async (...args) => {
    const value = api.agent(...args);
    await ready;
    return value;
  }});
  assert.deepEqual(api.calls,areas);
  release();
  const r = await run;
  assert.equal(r.status,'checked');
  assert.equal(r.checks.length,4);
  assert.equal(api.calls.length,4);
  assert.equal(api.phases.length,1);
});

test('only flagged areas get a second opinion and only confirmed issues survive', async () => {
  const api = harness({motion:flagged,ride:flagged,'verify-ride':flagged});
  const r = await reviewBike({bike:'sm610'},api);
  assert.deepEqual(api.calls,[...areas,'verify-motion','verify-ride']);
  assert.equal(api.phases.length,2);
  assert.equal(r.status,'needs fixes');
  assert.deepEqual(r.confirmed,[{area:'ride',...issue}]);
});

test('stopped, incomplete and malformed agents cannot report an all-clear', async () => {
  for (const bad of [null,blocked,{}, {...ok,evidence:' '}, {...ok, findings:[{}]}]) {
    const api = harness({audio:bad,ride:flagged,'verify-ride':bad});
    const r = await reviewBike('sm610',api);
    assert.equal(r.status,'incomplete');
    assert.deepEqual(r.missing,['audio','verify-ride']);
    assert.deepEqual(r.confirmed,[]);
  }
});

test('invalid bike input stops before dispatch', async t => {
  const api = harness({});
  for (const input of ['../foo', 'sm610\nother', {bike:['sm610']}, null])
    await assert.rejects(reviewBike(input,api),/registered bike/);
  assert.deepEqual(api.calls,[]);
  await assert.rejects(collect('missing_bike',scratch(t).root,'original'),/registered bike/);
});

test('replay keeps valid work and invalidates changed prompts and source revisions', async t => {
  const {root,read,reply} = scratch(t);
  const run = (revision='original') => collect('sm610',root,revision);
  assert.equal((await run()).pending.length,4);
  for (const area of areas) reply(area,area==='motion'?flagged:ok);
  assert.deepEqual((await run()).pending,['verify-motion.request.json']);
  const initial = reply('verify-motion',ok);
  const complete = await run();
  assert.equal(complete.status,'checked');
  assert.deepEqual(await run(),complete);
  reply('motion',{...ok,findings:[{...issue,where:'bike.js:6'}]});
  assert.deepEqual((await run()).pending,['verify-motion.request.json']);
  assert.notEqual(read('verify-motion.request.json').response,initial);
  reply('verify-motion',flagged);
  assert.equal((await run()).status,'needs fixes');
  assert.equal((await run('different')).pending.length,4);
  assert.equal(read('report.json').status,'incomplete');
  assert.equal((await run()).status,'needs fixes');
});

test('truncated or invalid local replies invalidate earlier success without discarding other areas', async t => {
  const {root,read,reply} = scratch(t);
  const run = () => collect('sm610',root,'revision');
  await run();
  for (const area of areas) reply(area,ok);
  assert.equal((await run()).status,'checked');
  for (const bad of ['{', null, {status:'checked'}, {...ok,surprise:true}, {...ok,evidence:' '},
    {...ok,findings:Array(4).fill(issue)}, {...ok,evidence:'x'.repeat(901)}]) {
    const file = reply('ride',bad);
    const r = await run();
    assert.deepEqual(r.invalid,[file]);
    assert.deepEqual(r.pending,['ride.request.json']);
    assert.equal(read('report.json').status,'incomplete');
    assert.equal(r.checks.length,3);
  }
});

test('source edits and renames both change the revision', t => {
  const {root} = scratch(t);
  const file=join(root,'rig.js');
  writeFileSync(file,'v1');
  const one=sourceRevision(root);
  writeFileSync(file,'v2');
  const two=sourceRevision(root);
  rmSync(file);
  writeFileSync(join(root,'pose.js'),'v2');
  assert.equal(new Set([one,two,sourceRevision(root)]).size,3);
});

test('exported Claude script is self-contained and agrees with Node using stub agents',async () => {
  const script=claudeSource();
  assert.match(script,/^export const meta = /);
  // Only compile the static code generated by this repository. Replies are data.
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const run = new AsyncFunction('args','phase','pipeline','agent',script.replace(/^export const meta/,'const meta'));
  for (const answers of [{},{motion:null},{audio:flagged,'verify-audio':flagged}]) {
    const a=harness(answers), b=harness(answers);
    const fromScript=await run({bike:'sm610'},a.phase,a.pipeline,a.agent);
    assert.deepEqual(fromScript,await reviewBike('sm610',b));
    assert.deepEqual(a.calls,b.calls);
  }
});
