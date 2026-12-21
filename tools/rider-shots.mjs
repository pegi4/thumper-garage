// Capture live ride cameras plus close-ups from the same paused ride.
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const out = 'build/iteration-03/rider';
fs.mkdirSync(out,{ recursive:true });
const release = await acquireChromeSlot();
const server = await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}});
let browser;
try {
  await server.listen();
  browser = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:GPU_ARGS});
  const probe = await browser.newPage();
  console.log(await assertGpu(probe));
  await probe.close();
  async function open(w,h,mobile=false){
    const page = await browser.newPage();
    page.on('pageerror', e => {console.error(e);process.exitCode=1;});
    await page.setViewport({width:w,height:h,isMobile:mobile,hasTouch:mobile});
    return page;
  }
  for (const bike of (process.argv.slice(2).length ? process.argv.slice(2) : ['tomos_apn6','xr650r','dr650se'])) {
    const page = await open(bike==='dr650se'?768:1360,bike==='dr650se'?480:850);
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${bike}&oem=1&mode=ride&t=2&cam=helmet&shot=1`);
    await page.waitForFunction('window.__ready && window.__ride',{timeout:45000});
    if (bike==='dr650se' && !await page.evaluate(()=>window.__ride.model.userData?.oem)) throw Error('Missing OEM bike');
    await page.screenshot({path:`${out}/${bike}-helmet.png`});
    for (const view of ['front','side','back','standing','helmetStanding','chase']) {
      const png = await page.evaluate(view => {
        const {rider,viewer:v,model,cam} = window.__ride;
        const c = v.camera;
        if (v.renderer.getContext().isContextLost()) throw Error('WebGL context lost');
        rider.setFirstPerson(false);
        if (view === 'standing') {
          model.pose({steer:.12,throttle:.6});
          model.rig.steer.updateWorldMatrix(true,false);
          for(let i=0;i<120;i++) rider.update(1/60,{speed:19,rough:.4,lean:.12});
        }
        if (view === 'helmetStanding') {
          rider.setFirstPerson(true);
          rider.update(1/60,{speed:19,lean:.12});
          for(let i=0;i<60;i++) cam.update(1/60,window.__ride._camCtx());
        } else if (view === 'chase') {
          cam.setMode('chase');
          window.__ride.simulate(2);
        } else {
          const seat=model.geometry.seat;
          const local=(x,y,z)=>model.root.localToWorld(seat.clone().add(c.position.clone().set(x,y,z)));
          const pos={front:[2.2,.7,.7],side:[.4,.4,2.8],back:[-2,.65,.3],standing:[-.25,.65,-2.8]}[view];
          c.position.copy(local(...pos));
          c.lookAt(local(.16,.18,0));
          c.fov=38;
          c.updateProjectionMatrix();
        }
        v.render();
        return v.renderer.domElement.toDataURL();
      },view);
      fs.writeFileSync(`${out}/${bike}-${view}.png`,Buffer.from(png.split(',')[1],'base64'));
      console.log(bike,view);
    }
    await page.close();
  }

  for(const bike of ['tomos_apn6','xr650r']) {
    const page = await open(844,390,true);
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?bike=${bike}&mode=ride&t=5&cam=helmet&shot=1`);
    await page.waitForFunction('window.__ready && window.__ride',{timeout:45000});
    await page.screenshot({path:`${out}/${bike}-phone.png`});
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
  release();
}
