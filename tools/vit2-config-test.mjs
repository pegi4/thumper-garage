// Final two street bikes. Validate the workshop, 3D service numbers, powertrain
// and acoustic options together, including v1 URLs written by earlier builds.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BIKES, bikeById } from '../src/bikes/registry.js';
import { SPECS, soundHints } from '../src/data/specs.js';
import { buildOptions, stockConfig, resolveConfig, CONFIG_BIKES } from '../src/config/options.js';
import { buildPartsList, partsListText } from '../src/config/parts-list.js';
import { encodeConfig, decodeConfig, normalizeConfig } from '../src/config/state.js';
import { applyConfig, resetModel, configuredExhaustOutlet } from '../src/config/slots.js';
import { engineFor } from '../src/audio/physical/bikes.js';
import { compileConfig } from '../src/audio/physical/config.js';
import { SoundHub } from '../src/ui/sound-hub.js';
import * as exhausts from '../src/audio/exhausts.js';
import { bikeKeyForIndex } from '../src/ui/bike-keys.js';

const ids = ['xr650r','xr650l','xt600','dr650se','nx650','tomos_apn6','tomos_a35','sm610','sx125','vit401g1','fz6','vit401g2','f900xr'];
assert.deepEqual(CONFIG_BIKES.slice(0,ids.length),ids);
assert.deepEqual(BIKES.slice(0,ids.length).map(b=>b.id),ids);
for (const [i,id] of ids.entries()) {
  const code = encodeConfig(stockConfig(id));
  assert.equal(code.split('.')[1],i.toString(36));
  assert.equal(decodeConfig(code).bike,id);
  if (i>=10) assert.equal(bikeKeyForIndex(i),null);
}
const fiche = JSON.parse(readFileSync(new URL('../research/husqvarna-vitpilen401/parts.json', import.meta.url))).assemblies;
const eu = new Map(fiche.filter(a=>a.generation===2).map(a=>[a.slug,a.items]));
const wheelCodes = {
  vit401g2: Array(2).fill(['A61609001044C1','A61610001044C1']),
  f900xr: [['36318531205','36318567893'],['36318550395','36319457007']],
};
const hub = new SoundHub({exhausts});
const compact = n => n.replaceAll(' ', '');
const last = {};
for (const id of ['vit401g2','f900xr']) {
  const vit = id==='vit401g2', specs=SPECS[id];
  const options = buildOptions(id,specs), data = options.data;
  const engine = engineFor(id,specs);
  const {default: bike} = await bikeById(id).load();
  const total = vit ? 195 : 215;
  assert.equal(engine.soundOnly,false);
  assert.deepEqual(engine.pos.outlet,specs.sound.outlet_m);
  assert.deepEqual([options.paint.length,options.exhaust.length,options.intake.length],
    vit ? [2,4,2] : [2,10,1]);
  assert.equal(soundHints(id).firingHzAtIdle, vit ? 13.33 : 20.83);
  hub.setBike(id,specs);
  assert.equal(hub.exhaustId,id+'-stock');
  if (vit) {
    for (const row of [data.rims.front,data.rims.rear,...data.stockExhaustParts,...data.stockIntakeParts]) {
      const [,slug,ref] = row.src.match(/C8-WCM-2024-VIT ([-a-z0-9]+) #([0-9]+)$/);
      assert.ok(eu.get(slug).some(r => r.ref===ref && r.partNo===row.partNo),row.src);
    }
    assert.ok(eu.get('rear-wheel').some(r => r.ref==='98' && r.partNo==='SPA214G433K118B'));
    assert.equal(data.tyres.oem.brand,'Michelin Power 6');
  }
  for (const paint of [0,1]) {
    const model = bike.build({specs,colorIndex:paint});
    const base = stockConfig(id,{colorIndex:paint});
    const bill = await buildPartsList(base,{specs});
    const rows = section => bill.sections.find(s=>s.id===section).lines;
    const painted = rows('paint');
    const text=partsListText(bill);
    assert.doesNotMatch(text,/undefined|NaN|\bnull\b/);
    assert.equal(model.parts.length,total);
    assert.deepEqual(model.geometry.exhaustOutlet.toArray(),specs.sound.outlet_m);
    assert.deepEqual(rows('wheels').slice(0,2).map(w=>compact(w.partNo)),wheelCodes[id][paint]);
    assert.deepEqual(rows('wheels').slice(2).map(w=>w.kind),['fitment','fitment']);
    assert.deepEqual(['front_rim','rear_rim'].map(k=>compact(model.partById.get(k).info.partNo)),wheelCodes[id][paint]);
    if (vit && paint===0) {
      assert.equal(painted.length,0);
      assert.match(text,/unconfirmed/);
      assert.equal(model.partById.get('tank_cover_r').info.partNo,undefined);
    } else if (vit) {
      assert.deepEqual(painted.map(x=>x.partNo).sort(),
        ['A61708062010ACA','A61708063010ACA','A61735031000CCB','A61735032000CCB']);
    } else {
      const leg = painted.find(x => x.partNo === (paint ? '31429467894' : '31428358765'));
      assert.equal(leg.qty,2);
      assert.equal(painted.some(x => x.partNo==='46638403847'),paint===0);
      assert.ok(painted.some(x=>x.partNo===(paint ? '46639444495' : '46639444493')));
    }
    const preview = await buildPartsList({...base,rims:'silver'},{specs});
    assert.ok(preview.sections.find(s=>s.id==='wheels').lines.every(x=>x.kind==='fitment'&&!x.partNo));
    for (const ex of options.exhaust) for (const inlet of options.intake) {
      const cfg=normalizeConfig({...base,exhaust:ex.id,intake:inlet.id});
      assert.deepEqual(decodeConfig(encodeConfig(cfg)),cfg);
      const sound=compileConfig(id,specs,cfg);
      assert.equal(sound.exhaust.meta.optionId,ex.id);
      assert.equal(sound.intake.meta.intakeId,inlet.id);
      assert.equal(sound.exhaust.ports.length,vit?1:2);
      assert.equal(sound.exhaust.outlets.length,1);
      const result=applyConfig(model,model.completeSlots,resolveConfig(cfg,specs));
      assert.deepEqual(result.hidden,[]);
      assert.deepEqual(result.runtime,[]);
      assert.equal(configuredExhaustOutlet(model),null);
      assert.equal(model.parts.length,total);
      if (ex.id!==base.exhaust) {
        assert.match(ex.visual.label,/3D exhaust retained/);
        assert.equal(ex.visual.kind,'sound-only');
        assert.ok(result.notes.some(n=>/stock .*exhaust/.test(n)),JSON.stringify({id,ex:ex.id,intake:inlet.id,notes:result.notes}));
      }
      assert.equal(hub.setExhaust(ex.id).id,ex.id);
      hub.setIntake(inlet.id);
      assert.equal(hub.intakeId,inlet.id);
    }
    const restored = applyConfig(model,model.completeSlots,resolveConfig(base,specs));
    assert.deepEqual(restored.notes,[], 'Restoring the pipe clears the acoustic-only warning');
    resetModel(model);
    model.dispose();
  }
  last[id]=hub.exhaustId;
  assert.equal(hub.setExhaust('vit401g1-stock'),null);
  assert.equal(hub.exhaustId,last[id]);
  console.log(id,total,'parts, 2 finishes,',options.exhaust.length*options.intake.length,'audio combinations and workshop codes passed');
}
for (const id of Object.keys(last)) {
  hub.setBike(id,SPECS[id]);
  assert.equal(hub.exhaustId,last[id]);
}
