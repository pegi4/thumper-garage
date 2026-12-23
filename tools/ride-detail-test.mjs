// Chrome integration check: geometry cost, visible changes, fallback and restoration.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const VIT_ALT = { rims:'gold', intake:'vit401g1-intake-snorkel-out', exhaust:'vit401g1-leovince-lv10' };
const release = await acquireChromeSlot();
const server = await createServer({ cacheDir: 'build/.vite-ride-detail', logLevel:'error', server:{ host:'127.0.0.1', port:0, hmr:false } });
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', args:GPU_ARGS });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:1 });
  await assertGpu(page);
  await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?bike=xr650r&quality=low&game=free');
  await page.waitForFunction(()=>window.__ready);
  const fixtures = ['xr650r','xr650r-mod','tomos_apn6','tomos_apn6-mod','sm610','sm610-mod','tomos_a35','tomos_a35-mod','sx125','sx125-mod','vit401g1','vit401g1-mod','fz6','fz6-mod','vit401g2','vit401g2-mod','f900xr','f900xr-mod','xr650l','xt600','nx650','dr650se','oem'];
  const selected = process.env.BIKE ? fixtures.filter(id => id.split('-')[0] === process.env.BIKE) : fixtures;
  assert.ok(selected.length, 'No detail fixtures for ' + process.env.BIKE);
  for (const id of selected) {
    const bike=id==='oem'?'dr650se':id.split('-')[0];
    if (id==='oem') {
      await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?bike=dr650se&oem=1&quality=low&game=free');
      await page.waitForFunction(()=>window.__ready);
      assert.ok(await page.evaluate(()=>window.__app.model.userData?.oem));
    }
    const stats = await page.evaluate(async (bike,modified,vitAlt) => {
      const app = window.__app;
      const newRoadBike = bike==='vit401g2' || bike==='f900xr';
      const paint = modified ? 1 : 0;
      if (newRoadBike) {
        await app.switchBike(bike,{colorIndex:paint});
        if (app.state.colorIndex!==paint || app.config.config.paint!==paint)
          throw Error(bike+' fixture paint not applied');
        app.config.reset();
      } else if (app.model.id !== bike) await app.switchBike(bike);
      if (app.model.id !== bike) throw Error('Could not load '+bike);
      if (modified) {
        const c = app.config;
        if (bike==='vit401g1') {
          const has=(list,id)=>list.some(o=>o.id===id);
          if (!has(c.options.exhaust,vitAlt.exhaust) || !has(c.options.intake,vitAlt.intake) ||
              !has(c.options.rims,vitAlt.rims)) throw Error('Vitpilen fixture option missing');
          c.setConfig(vitAlt);
          if (c.config.rims!==vitAlt.rims || c.config.intake!==vitAlt.intake || c.config.exhaust!==vitAlt.exhaust)
            throw Error('Vitpilen alternate settings not applied');
        } else if (newRoadBike) {
          const rims=c.options.rims.find(o=>o.id!=='oem')?.id;
          if (!rims) throw Error(bike+' fixture rim option missing');
          const exhaust=c.options.exhaust[1]?.id;
          c.setConfig({rims,...(exhaust ? {exhaust} : {})});
          if (c.config.rims!==rims || (exhaust && c.config.exhaust!==exhaust))
            throw Error(bike+' modified settings not applied');
        } else {
          c.setConfig({exhaust:c.options.exhaust[1].id});
        }
        if (bike==='tomos_a35') c.setConfig({acc:{rack:'removed'}});
        app.setXray(true);
      }
      const code=app.config.encode();
      const settingsBefore = localStorage.getItem('thg.ride.settings');
      const original = new Map();
      app.model.root.traverse(o=>{ if(o.isMesh) original.set(o,[o.visible,o.castShadow]); });
      const WorkerClass = window.Worker;
      if (bike==='xt600') {
        // Force a cold entry here, even if the previous ride left reusable buffers.
        (await import('/src/sim/world-jobs.js')).releasePreparation();
        window.Worker = class { constructor() {throw Error('Module workers blocked');} };
      }
      try {
        await app.setMode('ride');
        if (bike==='xt600' && await app.ride._shadowBatch?.detail?.ready) throw Error('Expected worker fallback');
      } finally { window.Worker = WorkerClass; }
      const ride=app.ride, v=app.viewer, gl=v.renderer.getContext();
      if (!app.rideActive) throw Error('Failed to enter '+bike);
      const detail=ride._shadowBatch?.detail;
      // The exact internal-visibility and original batching comparisons
      // below exercise the full-detail set, also used in helmet view.
      if (detail) detail.enabled=false;
      const hidden = ride._hiddenInternals;
      const shot = () => {
        v.render();
        const pixels = new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      };
      const a=shot(), low=v.sceneStats(app.model.root);
      for(const o of hidden) o.visible=true;
      const b=shot(), full=v.sceneStats(app.model.root);
      for(const o of hidden) o.visible=false;
      const changedPixels = (a,b) => {
        let changed=0;
        for(let i=0;i<a.length;i+=4) if (Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>8) changed++;
        return changed;
      };
      const changed=changedPixels(a,b);
      // Exact before/after visibility check in fixed chase views, at
      // rest and articulated pose, with the headlight off and on. When hidden
      // meshes are restored for the comparison, reproduce Ride's small-caster
      // castShadow rule (they were invisible during its entry traversal).
      const sxNewIds=new Set(`
        valve_intake_left valve_intake_right valve_exhaust_left valve_exhaust_right
        valve_spring_intake_left valve_spring_intake_right
        valve_spring_exhaust_left valve_spring_exhaust_right
        bucket_intake_left bucket_intake_right bucket_exhaust_left bucket_exhaust_right
        camshaft_intake camshaft_exhaust cam_sprocket_intake cam_sprocket_exhaust
        crank_timing_gear primary_gear
        gear_1_input gear_1_output gear_2_input gear_2_output
        gear_3_input gear_3_output gear_4_input gear_4_output
        gear_5_input gear_5_output gear_6_input gear_6_output
        clutch_disc clutch_pressure clutch_spring clutch_pack
        oil_filter oil_pump water_pump_impeller water_pump_shaft
        balancer balancer_drive
      `.trim().split(/\s+/));
      const vitNewIds=new Set(`
        valve_intake_left valve_intake_right valve_exhaust_left valve_exhaust_right
        valve_spring_intake_left valve_spring_intake_right
        valve_spring_exhaust_left valve_spring_exhaust_right
        rocker_intake rocker_exhaust
        camshaft_intake camshaft_exhaust cam_sprocket_intake cam_sprocket_exhaust
        crank_timing_gear primary_gear
        gear_1_input gear_1_output gear_2_input gear_2_output
        gear_3_input gear_3_output gear_4_input gear_4_output
        gear_5_input gear_5_output gear_6_input gear_6_output
        clutch_pack oil_pump balancer balancer_drive
      `.trim().split(/\s+/));
      const viewsChecked = [];
      const scopedParts = {
        sx125: sxNewIds, vit401g1: vitNewIds,
        vit401g2: new Set(['valve_intake_left','valve_intake_right','valve_exhaust_left','valve_exhaust_right',
          'valve_spring_intake_left','valve_spring_intake_right','valve_spring_exhaust_left','valve_spring_exhaust_right']),
        f900xr: new Set(hidden.map(o => o.userData.partId).filter(id => id?.startsWith('valve_'))),
        fz6: new Set(hidden.map(o => o.userData.partId).filter(id =>
          /^(?:(?:piston|conrod)_[1-4]|valve_(?:intake|exhaust)_[1-4]_[12]|pump_drive_gear)$/.test(id))),
      }[bike];
      const baselineCastShadow = o => {
        if (!o.castShadow || o.isInstancedMesh || o.isSkinnedMesh) return o.castShadow;
        const g=o.geometry;
        if(!g.boundingSphere) g.computeBoundingSphere();
        const m=o.matrixWorld.elements;
        const sx=Math.hypot(m[0],m[1],m[2]), sy=Math.hypot(m[4],m[5],m[6]), sz=Math.hypot(m[8],m[9],m[10]);
        return g.boundingSphere.radius*Math.max(sx,sy,sz)>=.125;
      };
      if (newRoadBike && hidden.some(baselineCastShadow))
        throw Error(bike+' culling removed a ride shadow caster');
      const checkViews = (label,subset) => {
        if (!scopedParts) return;
        const meshes=subset==='all' ? hidden : hidden.filter(o=>scopedParts.has(o.userData.partId));
        if (!meshes.length) throw Error(bike+' has an empty '+subset+' fixture');
        const camera=v.camera;
        const saved={pos:camera.position.clone(),quat:camera.quaternion.clone(),fov:camera.fov,near:camera.near,far:camera.far};
        app.model.root.updateMatrixWorld(true);
        const center=app.model.root.localToWorld(app.model.root.position.clone().set(.78,.62,0));
        const views=[
          ['rear_left',[-3.4,1.6,-2.1]], ['rear_right',[-3.4,1.6,2.1]],
          ['left',[0,1.05,-3.2]], ['right',[0,1.05,3.2]],
          ['front_right',[3,1.5,2.2]], ['top_rear',[-1.8,3.2,-.9]],
        ];
        for(const headlight of [false,true]) {
          ride.effects.setHeadlight(headlight);
          for(const [view,offset] of views) {
            camera.position.copy(new camera.position.constructor(...offset).add(center));
            camera.lookAt(center);
            camera.updateMatrixWorld(true);
            camera.updateProjectionMatrix();
            const shown=shot();
            const cast=meshes.map(o=>o.castShadow);
            for(const o of meshes) { o.visible=true; o.castShadow=baselineCastShadow(o); }
            const restored=shot();
            meshes.forEach((o,i)=>{ o.visible=false; o.castShadow=cast[i]; });
            let exact=0, over8=0, max=0;
            for(let i=0;i<shown.length;i+=4) {
              const d=Math.max(Math.abs(shown[i]-restored[i]),Math.abs(shown[i+1]-restored[i+1]),Math.abs(shown[i+2]-restored[i+2]));
              if(d) exact++;
              if(d>8) over8++;
              if(d>max) max=d;
            }
            viewsChecked.push({name:`${label}:${headlight?'lightOn':'lightOff'}:${subset}:${view}`,exact,over8,max});
          }
        }
        ride.effects.setHeadlight(true);
        camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat);
        camera.fov=saved.fov; camera.near=saved.near; camera.far=saved.far;
        camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
      };
      checkViews('rest','all');
      checkViews('rest','specific');
      const {updateRideBatches} = await import('/src/sim/ride-detail.js');
      const remaining = new Set(ride._batches.map(({mesh}) => mesh.geometry));
      for (const geo of remaining) geo.addEventListener('dispose', () => remaining.delete(geo));
      let batchPixels=0, saved=0;
      for (const t of [0,1]) {
        if (t) {
          ride.effects.setHeadlight(true);
          app.model.pose({steer:.35, frontTravel:.04, rearTravel:.04, throttle:.8, frontBrake:.6, rearBrake:.7, clutch:1, crankAngle:2, frontWheelAngle:2, rearWheelAngle:3});
          updateRideBatches(ride._batches);
        }
        const setBatches = on => {
          for (const {mesh,sources} of ride._batches) {
            mesh.visible=on;
            for (const o of sources) o.visible=!on;
          }
        };
        const merged=shot(), ms=v.sceneStats(app.model.root);
        setBatches(false);
        const reference=shot(), rs=v.sceneStats(app.model.root);
        setBatches(true);
        if (ms.triangles!==rs.triangles) throw Error('Triangle mismatch');
        saved=rs.drawCalls-ms.drawCalls;
        batchPixels+=changedPixels(merged,reference);
      }
      checkViews('posed','all');
      checkViews('posed','specific');
      let lodPixels=null;
      if (bike!=='xt600' && !app.model.userData?.internals) {
        v.stop();
        if (!await detail?.ready) throw Error('Missing ride mesh on '+bike);
        ride.cam.setMode('chase');
        ride.cam.snap();
        ride.cam.update(0,ride._camCtx());
        const reference=shot();
        detail.enabled=true;
        lodPixels=changedPixels(reference,shot());
        if (!detail.active || lodPixels>400) throw Error('Chase LOD mismatch '+bike+' '+lodPixels);
      }
      const worker=ride.world.buildTimes.textureWorker;
      const hiddenIds=[...new Set(hidden.map(o=>o.userData.partId).filter(Boolean))].sort();
      await app.setMode('garage');
      if (app.config.encode()!==code || (modified && !app.state.xray)) throw Error('Garage config changed');
      const hudCleared=(document.querySelector('#ride-hud')?.childElementCount ?? 0)===0;
      const garageClean=app.state.mode==='garage' && !app.rideActive && !window.__ride && hudCleared;
      if (remaining.size) throw Error('Leaked ride geometries');
      const internalsVisible=hidden.every(o=>o.visible);
      const restored=[...original].every(([o,[visible,casts]])=>o.visible===visible && o.castShadow===casts);
      const settingsRestored=localStorage.getItem('thg.ride.settings')===settingsBefore;
      await app.setMode('explode',{instant:true});
      const exT=app.explode.value;
      const movers=app.model.parts.filter(p=>{
        const d=p.explodeDelay||0;
        return p.explodeLocal.lengthSq()>0 && exT>d+1e-6;
      });
      const explodeMoved=movers.length>0 && movers.every(p=>{
        const d=p.explodeDelay||0;
        const k=Math.min(1,Math.max(0,(exT-d)/Math.max(1e-3,1-d)));
        return p.object.position.distanceTo(p.basePos)>p.explodeLocal.length()*k*k*(3-2*k)*.999;
      });
      const explodeVisible=[...original].every(([o,[visible]])=>o.visible===visible);
      await app.setMode('garage',{instant:true});
      const explodeRestored=app.model.parts.every(p=>p.object.position.distanceTo(p.basePos)<1e-9);
      const finalRestored=[...original].every(([o,[visible,casts]])=>o.visible===visible && o.castShadow===casts);
      const finalSettings=localStorage.getItem('thg.ride.settings')===settingsBefore;
      const finalHudCleared=(document.querySelector('#ride-hud')?.childElementCount ?? 0)===0;
      return { changed, batchPixels, lodPixels, saved, full:full.triangles, low:low.triangles,
        trianglesSaved:full.triangles-low.triangles, hidden:hidden.length, hiddenIds, viewsChecked,
        restored, internalsVisible, settingsRestored:settingsRestored&&finalSettings,
        garageClean, finalHudCleared,
        explodeMoved, explodeVisible, explodeRestored, finalRestored, worker };
    },bike,id.endsWith('-mod'),VIT_ALT);
    if (id.endsWith('-mod')) await page.evaluate(()=>window.__app.setXray(false));
    const {hiddenIds,viewsChecked,...shown}=stats;
    const viewLog=(name,views)=>views?.length?`${name}=${views.length} exact=${views.reduce((a,x)=>a+x.exact,0)} over8=${views.reduce((a,x)=>a+x.over8,0)} max=${Math.max(...views.map(x=>x.max))}`:'';
    console.log(id,shown,hiddenIds.length?`hiddenIds=${hiddenIds.length}`:'',
      viewLog('views',viewsChecked));
    assert.ok(stats.restored && stats.finalRestored);
    assert.ok(stats.internalsVisible);
    assert.ok(stats.settingsRestored);
    assert.ok(stats.garageClean && stats.finalHudCleared,'HUD, ride and garage restored on '+bike);
    assert.ok(stats.explodeMoved && stats.explodeVisible && stats.explodeRestored);
    assert.ok(stats.batchPixels<10);
    if (bike==='xr650r'||bike==='tomos_apn6') assert.ok(stats.saved>=25);
    assert.equal(stats.worker,bike!=='xt600');
    if (id==='oem') assert.equal(stats.saved+stats.hidden,0);
    else assert.ok(stats.hidden>0 && stats.low<stats.full);
    if (bike==='sm610') {
      for (const want of ['gear_1_output','gear_2_output','gear_3_output','valve_intake_left','rocker_exhaust',
        'clutch_pack','primary_gear','balancer_drive','decompressor','balancer','starter_idler','oil_pump',
        'valve_intake_left_spring','valve_intake_right_spring','valve_exhaust_left_spring','valve_exhaust_right_spring'])
        assert.ok(hiddenIds.includes(want),'SM 610 should hide '+want);
      for (const keep of ['crankcase_left','crankcase_right','cylinder_head','header_left','header_right','collector','muffler'])
        assert.ok(!hiddenIds.includes(keep),'SM 610 must keep visible '+keep);
      assert.ok(stats.hidden>=35,'SM 610 hidden mesh count');
    }
    if (bike==='tomos_a35') {
      for (const want of ['reduction_pinion','reduction_gear','clutch_hub_1','clutch_shoes_1','clutch_hub_2','clutch_shoes_2'])
        assert.ok(hiddenIds.includes(want),'A35 should hide '+want);
      assert.ok(stats.hidden>=20,'A35 hidden mesh count');
    }
    if (bike==='vit401g1') {
      for (const want of ['valve_intake_left','valve_intake_right','valve_exhaust_left','valve_exhaust_right',
        'valve_spring_intake_left','valve_spring_intake_right','valve_spring_exhaust_left','valve_spring_exhaust_right',
        'rocker_intake','rocker_exhaust','camshaft_intake','camshaft_exhaust','cam_sprocket_intake','cam_sprocket_exhaust',
        'crank_timing_gear','primary_gear','gear_1_input','gear_1_output','gear_2_input','gear_2_output',
        'gear_3_input','gear_3_output','gear_4_input','gear_4_output','gear_5_input','gear_5_output',
        'gear_6_input','gear_6_output','clutch_basket','clutch_friction_plates','clutch_pressure_plate','clutch_pack',
        'mainshaft','shift_drum','shift_forks','crankshaft','piston','conrod','wrist_pin','magneto_rotor',
        'stator','oil_pump','balancer','balancer_drive','cam_chain_guides'])
        assert.ok(hiddenIds.includes(want),'Vitpilen should hide '+want);
      for (const keep of ['countershaft','cam_chain','crankcase_left','crankcase_right','clutch_cover',
        'oil_filler','stator_cover','water_pump_cover','cylinder','cylinder_head','valve_cover','spark_plug',
        'frame','tank','seat','front_fender','rear_fender','drive_chain','front_sprocket','rear_sprocket',
        'shift_lever','throttle_body','radiator','header','muffler','battery','speedometer'])
        assert.ok(!hiddenIds.includes(keep),'Vitpilen must keep visible '+keep);
      assert.ok(stats.hidden>=75,'Vitpilen hidden mesh count');
      assert.ok(stats.trianglesSaved>=120000,'Vitpilen saved triangles');
      assert.ok(stats.saved>=100,'Vitpilen saved draw calls');
    }
    if (bike==='sx125') {
      for (const want of ['valve_intake_left','valve_exhaust_right','valve_spring_intake_left',
        'valve_spring_exhaust_right','bucket_intake_right','bucket_exhaust_left',
        'camshaft_intake','camshaft_exhaust','cam_sprocket_intake','cam_sprocket_exhaust',
        'crank_timing_gear','primary_gear','gear_1_input','gear_6_output','gear_3_output',
        'clutch_disc','clutch_pressure','clutch_spring','clutch_pack','oil_filter','oil_pump',
        'water_pump_impeller','water_pump_shaft','balancer','balancer_drive'])
        assert.ok(hiddenIds.includes(want),'SX 125 should hide '+want);
      for (const keep of ['countershaft','cam_chain','crankcase_left','crankcase_right','cylinder','cylinder_head','valve_cover',
        'clutch_cover','stator_cover','oil_filter_cover','water_pump_cover','thermostat_cover',
        'spark_plug','starter_motor','header','muffler','frame','fuel_tank','seat','frontFender',
        'rearFender','handlebar','shift_lever','front_tire','rear_tire'])
        assert.ok(!hiddenIds.includes(keep),'SX 125 must keep visible '+keep);
      assert.ok(stats.hidden>=80,'SX 125 hidden mesh count');
      assert.ok(stats.trianglesSaved>=120000,'SX 125 saved triangles');
    }
    if (bike==='fz6') {
      for (const want of ['piston_1','conrod_4','valve_intake_1_2','valve_exhaust_4_1',
        'main_gear_6','counter_gear_1','pump_drive_gear'])
        assert.ok(hiddenIds.includes(want),'Fazer should hide '+want);
      for (const keep of ['spark_plug_1','countershaft','cam_chain','clutch_cover','radiator','water_pump',
        'camshaft_intake','camshaft_exhaust','crankshaft','mainshaft','pump_chain','oil_pump',
        'valve_cover','cylinder_head','selector_shaft','front_rim','muffler','drive_chain','speedometer'])
        assert.ok(!hiddenIds.includes(keep),'Fazer must keep visible '+keep);
      assert.ok(stats.trianglesSaved>=100000, 'Fazer hidden triangles');
    }
    if (bike==='vit401g2') {
      for (const want of ['piston','conrod','valve_intake_left','valve_spring_exhaust_right',
        'cam_sprocket_intake','gear_1_input','gear_6_output','clutch_friction_plates','water_pump_rotor'])
        assert.ok(hiddenIds.includes(want),'Vitpilen Gen 2 should hide '+want);
      for (const keep of ['crankshaft','cam_chain','cam_chain_guides','countershaft','primary_gear',
        'clutch_basket','clutch_pack','oil_pump','oil_pump_shaft','clutch_cover','stator_cover',
        'water_pump_cover','crankcase_left','crankcase_right','cylinder_head','valve_cover','spark_plug',
        'frame','tank_cover','seat','radiator','header','muffler','drive_chain','front_sprocket','rear_sprocket'])
        assert.ok(!hiddenIds.includes(keep),'Vitpilen Gen 2 must keep visible '+keep);
      assert.ok(stats.trianglesSaved>=90000,'Vitpilen Gen 2 hidden triangles');
    }
    if (bike==='f900xr') {
      for (const want of ['piston_1','piston_2','conrod_2','valve_intake_1_2','follower_exhaust_2_1',
        'camshaft_exhaust','main_gear_6','counter_gear_1','clutch_hub','alternator_rotor','water_impeller'])
        assert.ok(hiddenIds.includes(want),'F 900 XR should hide '+want);
      for (const keep of ['crankshaft','cam_chain','pump_chain','countershaft','selector_shaft',
        'case_upper','case_lower','alternator_cover','clutch_cover','water_pump','timing_cover','valve_cover',
        'spark_plug_1','oil_filter','frame','tank_cover','seat','radiator','header','muffler','drive_chain',
        'front_sprocket','rear_sprocket','windscreen'])
        assert.ok(!hiddenIds.includes(keep),'F 900 XR must keep visible '+keep);
      assert.ok(stats.trianglesSaved>=100000,'F 900 XR hidden triangles');
    }
    if (['sx125','vit401g1','fz6','vit401g2','f900xr'].includes(bike)) {
      assert.equal(viewsChecked.length,48,bike+' fixed views');
      const differences=viewsChecked.filter(v=>v.exact || v.over8 || v.max);
      assert.deepEqual(differences,[],bike+' changed pixels '+JSON.stringify(differences));
    }
    assert.ok(stats.changed<100, 'Check visible changes on '+bike);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
  release();
}
