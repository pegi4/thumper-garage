// Merge blind --identify runs and retries locally. No network or credentials.
// node tools/ai-identify-report.mjs <output-directory> <run-directory> [...]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const [dest, ...runs] = process.argv.slice(2);
if (!dest || !runs.length) throw Error('Supply an output directory and at least one identification run directory');
const read = f => JSON.parse(fs.readFileSync(f,'utf8'));
const items = new Map(), stimuli = new Map(), models = new Map();
let prompt;
for (const run of runs) {
  const rep = read(path.join(run,'report.json'));
  assert.ok(rep.settings.identify && rep.settings.layout==='concat', 'Expected a direct recording identification run');
  prompt ??= rep.prompt;
  assert.equal(rep.prompt,prompt,'Different prompts');
  const model = rep.model;
  if (!models.has(model)) models.set(model,{ model, calls:new Map(), cost:0, failed:0 });
  const result = models.get(model);
  const local = new Map(rep.items.map(it=>[it.id,it]));
  for (const it of local.values()) {
    assert.equal(it.kind,'pair');
    items.set(it.id,it);
  }
  const folder=path.join(run,'calls');
  for(const name of fs.readdirSync(folder).filter(n=>n.endsWith('.json')).sort()){
    const t=read(path.join(folder,name));
    assert.equal(t.model,model);
    assert.ok(t.callId.startsWith(rep.run+'/'));
    result.cost+=t.usage?.cost ?? t.cost;
    if(!t.ok){result.failed++;continue;}
    assert.equal(t.modelServed,model);
    assert.ok(['AB','BA'].includes(t.order));
    assert.ok(['A','B'].includes(t.answer.recording));
    const key=t.itemId+'/'+t.rep;
    for(const slot of ['A','B']){
      const role=t['role'+slot],f=t['file'+slot];
      assert.equal(role,slot===t.order[0]?'render':'real');
      assert.equal(f,local.get(t.itemId).files[role]);
      const hash=createHash('sha256').update(fs.readFileSync(f)).digest('hex');
      const stimulus=t.itemId+'/'+role;
      if(stimuli.has(stimulus)) assert.equal(stimuli.get(stimulus),hash,'Stimulus mismatch '+stimulus);
      stimuli.set(stimulus,hash);
    }
    const pair = result.calls.get(key) ?? {id:t.itemId,rep:t.rep};
    assert.ok(!pair[t.order], 'Duplicate valid trial '+key+' '+t.order);
    pair[t.order]={slot:t.answer.recording,correct:t['role'+t.answer.recording]==='real',cue:t.answer.cue};
    result.calls.set(key,pair);
  }
}
function summarize(m) {
  const pairs=[...m.calls.values()].sort((a,b)=>a.id.localeCompare(b.id)||a.rep-b.rep);
  const outputs=pairs.flatMap(p=>[p.AB,p.BA]);
  assert.ok(outputs.every(Boolean),'Missing order, retry failed calls before comparing models');
  const both=pairs.filter(p=>p.AB.correct && p.BA.correct).length;
  const neither=pairs.filter(p=>!p.AB.correct && !p.BA.correct).length;
  const sameSlot=pairs.length-both-neither;
  const first=outputs.filter(t=>t.slot==='A').length;
  const correct=outputs.filter(t=>t.correct).length;
  assert.equal(correct,2*both+sameSlot);
  return {model:m.model,cost:m.cost,failed:m.failed,correct,total:outputs.length,both,neither,sameSlot,first,pairs};
}
const rows=[...models.values()].map(summarize).sort((a,b)=>b.correct-a.correct);
const ids=rows[0].pairs.map(p=>[p.id,p.rep]);
assert.ok(ids.length>0);
for(const r of rows)assert.deepEqual(r.pairs.map(p=>[p.id,p.rep]),ids,'Cannot compare different trial sets');
for(const id of items.keys())assert.ok(ids.some(([k])=>k===id),'Missing pair '+id);
const cost=rows.reduce((s,r)=>s+r.cost,0);
const md=['# Blind motorcycle recording test','','Each call received one simulated engine and one real recording in an unlabeled audio file. The model chose A or B. Reversing each pair gives two calls per comparison. Always choosing the first clip scores 50%.','',
'| Model | Correct calls | Real both ways | Simulation both ways | Same slot | Chose first | USD |',
'|---|---:|---:|---:|---:|---:|---:|',
...rows.map(r=>'| '+[r.model,r.correct+'/'+r.total,r.both,r.neither,r.sameSlot,r.first,'$'+r.cost.toFixed(5)].join(' | ')+' |'),
'', 'Total $'+cost.toFixed(5)+' including retries. '+rows.reduce((s,r)=>s+r.failed,0)+' failed requests were excluded from scoring. The pairs, not the two presentations of each pair, are the units of comparison.',
'', '## Correct choices per pair', '',
'| Bike and clip | Condition | Reference / simulation RPM | Seconds | '+rows.map(r=>r.model.split('/').pop()).join(' | ')+' |',
'|---|---|---:|---:|'+rows.map(()=>'---:|').join('')];
for(const [i,[id]] of ids.entries()){
 const it=items.get(id),m=it.meta;
 md.push('| '+[id,m.kind,m.rpmReal+' / '+m.rpmModel,it.durS,...rows.map(r=>Number(r.pairs[i].AB.correct)+Number(r.pairs[i].BA.correct))].join(' | ')+' |');
}
md.push('','A score of 2 means the model picked the recording in both orders. A score of 1 means it stayed with the same slot. A score of 0 means it picked the simulation both times.',
'', '## Limits', '', 'The test measures which source the model selected. Real recordings can give away their origin through background noise, microphone characteristics and compression. RPM labels are estimates. Generated idle speeds can differ. These trials cannot establish how convincing a sound is to a rider. Model explanations in the JSON file are unverified hypotheses.',
'','## Prompt','',prompt,'');
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(path.join(dest,'identification.json'),JSON.stringify({rows,cost,items:[...items.values()],prompt},null,2));
fs.writeFileSync(path.join(dest,'IDENTIFICATION.md'),md.join('\n'));
console.log(md.slice(0,12).join('\n'));
