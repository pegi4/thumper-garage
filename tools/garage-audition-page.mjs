// Bundle the garage recorder takes, their photographs and trace data in one offline file.
// Capture fresh simulator output with tools/garage-audition.mjs before running this script.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { defaultAuditionDir as dir, portableInventory, auditionShiftRatio } from './portable-models.mjs';

const read = file => readFileSync(resolve(dir,file));
const report = JSON.parse(read('report.json'));
const models = [
  ['tomos_apn6', 'Tomos', 'APN 6', '49 cc · Two-stroke · Four-speed manual'],
  ['tomos_a35', 'Tomos', 'Automatic A35', '49 cc · Two-stroke · Two-speed automatic'],
  ['sm610', 'Husqvarna', 'SM 610 i.e.', '576 cc · Four-stroke · Six-speed manual'],
  ['sx125', 'Aprilia', 'SX 125', '2021 Euro 5 · 124.2 cc · Four-stroke · Six-speed manual'],
  ['vit401g1', 'Husqvarna', 'Vitpilen 401', 'Gen 1 · 373 cc · Four-stroke · Six-speed · Electric start · 15/45'],
  ['fz6', 'Yamaha', 'FZ6-S Fazer', '2005 S1 · 600 cc · Inline four · Six-speed · Twin outlets'],
  ['vit401g2', 'Husqvarna', 'Vitpilen 401 Gen 2', '2024 EU · 399 cc · Four-stroke · Six-speed · Under-engine exhaust'],
  ['f900xr', 'BMW', 'F 900 XR', '2020 K84 · 895 cc · Parallel twin · 270° crank · Six-speed'],
];
assert.deepEqual(models.map(([id]) => id), Object.keys(portableInventory));
const shortName = {
  tomos_a35: 'A35', sm610: 'SM 610', fz6: 'FZ6-S', vit401g1: '401 · G1', vit401g2: '401 · G2',
};

// The visual waveform uses peak levels. Preserve the WAV bytes and their relative gain.
function waveform(wav, count = 220) {
  const frames = (wav.length - 44) / 4;
  return Array.from({length:count}, (_, index) => {
    let peak = 0;
    for (let i=Math.floor(index*frames/count);i<Math.floor((index+1)*frames/count);i++) {
      const offset=44+i*4;
      peak=Math.max(peak,Math.abs(wav.readInt16LE(offset)),Math.abs(wav.readInt16LE(offset+2)));
    }
    return Math.max(2,Math.round(98*Math.sqrt(peak/32768)));
  });
}

const bikes = models.map(([id,maker,model,spec]) => {
  const b = report.bikes[id];
  assert.ok(b, `Missing ${id} take. Run tools/garage-audition.mjs ${id} first.`);
  const wav = read(id+'.wav');
  const exhaust = id === 'sx125' ? 'sx125-stock-e5' : id+'-stock';
  assert.ok(b.mix.finalTap && b.mix.kind==='physical' && b.mix.mode==='worklet' && b.mix.exhaust===exhaust);
  if (id === 'vit401g1') assert.equal(exhaust, 'vit401g1-stock');
  assert.ok(b.nonfinite===0 && b.audio.peak<32767 && !b.audio.quietQuanta);
  assert.equal(wav.readUInt32LE(40),b.audio.frames*4);
  assert.equal(wav.readUInt32LE(24),b.audio.rate);
  const samples = b.samples.map(s => [Math.round(s.t*1000),Math.round(s.rpm),s.gear,Math.round(s.kmh)]);
  assert.ok(samples.length > 10 && samples.every(s => s.every(Number.isFinite)));
  const shifts = b.shifts.filter(s=>s.from>0 && s.to>s.from);
  assert.ok(shifts.length && shifts.every(s=>Number.isFinite(s.t)));
  if (Object.hasOwn(auditionShiftRatio, id)) {
    assert.deepEqual(shifts.map(s=>s.from+' → '+s.to), ['1 → 2', '2 → 3', '3 → 4']);
    assert.ok(b.audio.duration >= 12 && b.audio.duration < 20, `${id} take outside the recorder limits`);
  }
  const cues = [
    {t:0,label:'Idle'},
    {t:b.events.find(e=>e.name==='neutral blip').t-.16,label:'Rev'},
    {t:b.events.find(e=>e.name==='launch').t-.25,label:'Launch'},
    ...shifts.map(s=>({t:s.t-.48,label:(id==='tomos_a35'?'Auto ':'')+s.from+' → '+s.to})),
    {t:b.events.find(e=>e.name==='roll-off').t-.25,label:'Roll-off'},
  ];
  const image = name => 'data:image/jpeg;base64,'+read(id+'-'+name+'.jpg').toString('base64');
  return {id,maker,model,spec,samples,cues,garage:image('garage'),exploded:image('exploded'),
    duration:b.audio.duration,rate:b.audio.rate,peaks:waveform(wav),wav:'data:audio/wav;base64,'+wav.toString('base64')};
});

function player(data) {
  const by = id => document.getElementById(id);
  const sound = by('sound'), seek=by('seek'), play=by('play');
  const buttons = Array.from(by('bikes').children);
  const icons = Array.from(by('views').children);
  let bike, exploded = false, frame = 0;
  const time = s => '0:'+Math.floor(s).toString().padStart(2,'0')+'.'+Math.floor(s*10)%10;
  function paint() {
    const t = sound.currentTime || 0;
    seek.value = t;
    by('position').textContent=time(t);
    const pct = Math.min(100,t/bike.duration*100);
    by('progress').style.clipPath='inset(0 '+(100-pct)+'% 0 0)';
    by('cursor').style.left=pct+'%';
    let index=0;
    while (index+1<bike.samples.length && bike.samples[index+1][0]<=t*1000) index++;
    const [,rpm,gear,speed] = bike.samples[index];
    by('rpm').textContent=rpm.toLocaleString('en-US');
    by('gear').textContent=gear===0?'N':(bike.id==='tomos_a35'?'D':'')+gear;
    by('speed').textContent=speed;
    seek.setAttribute('aria-valuetext',time(t)+' of '+time(bike.duration));
    const cues=by('cues').children;
    for(let i=0;i<cues.length;i++) {
      const on=t>=bike.cues[i].t && (!bike.cues[i+1] || t<bike.cues[i+1].t);
      cues[i].classList.toggle('now',on);
    }
  }
  function follow() {
    paint();
    frame = sound.paused ? 0 : requestAnimationFrame(follow);
  }
  function show() {
    by('photo').src=exploded?bike.exploded:bike.garage;
    by('photo').alt=bike.maker+' '+bike.model+(exploded?' separated into its assemblies':' on the garage turntable');
    icons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(exploded))));
  }
  async function listen() {
    by('error').textContent='';
    if(sound.ended) sound.currentTime=0;
    const source=sound.src;
    try { await sound.play(); } catch (e) {
      if (e.name!=='AbortError' && sound.src===source) by('error').textContent='Playback unavailable. Download the WAV to listen.';
    }
  }
  function select(index) {
    if(data[index]===bike) return;
    const keepPlaying=!sound.paused;
    sound.pause();
    bike=data[index];
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    by('maker').textContent=bike.maker;
    by('model').textContent=bike.model;
    by('spec').textContent=bike.spec;
    by('format').textContent=(bike.rate/1000)+' kHz · Stereo WAV';
    by('duration').textContent=time(bike.duration);
    by('save').href=bike.wav;
    by('save').download=bike.id+'-stock.wav';
    by('error').textContent='';
    by('cues').replaceChildren(...bike.cues.map(c=>{
      const btn=document.createElement('button');
      btn.type='button';
      btn.textContent=c.label;
      btn.title='Play from '+time(c.t);
      btn.onclick=()=>{ sound.currentTime=c.t; paint(); listen(); };
      return btn;
    }));
    const path=bike.peaks.map((h,i)=>'M'+(3*i+1)+' '+(50-h/2)+'v'+h).join(' ');
    for (const id of ['baseWave','liveWave']) by(id).setAttribute('d',path);
    seek.max=Math.round(bike.duration*100)/100;
    sound.src=bike.wav;
    show(); paint();
    if(keepPlaying) listen();
  }
  buttons.forEach((b,i)=>b.onclick=()=>select(i));
  icons.forEach((b,i)=>b.onclick=()=>{ exploded=!!i; show(); });
  play.onclick=()=>sound.paused?listen():sound.pause();
  seek.oninput=()=>{
    const time=Number(seek.value);
    sound.currentTime=time>=Number(seek.max)?bike.duration:time;
    paint();
  };
  sound.onseeked=paint;
  sound.onplay=()=>{
    play.setAttribute('aria-label','Pause');
    play.classList.add('playing');
    if(!frame) follow();
  };
  sound.onpause=()=>{
    play.setAttribute('aria-label','Play');
    play.classList.remove('playing');
    cancelAnimationFrame(frame);frame=0;paint();
  };
  sound.onended=paint;
  select(0);
}

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark"><link rel="icon" href="data:,">
<title>Thumper Garage · Engine sounds</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101114;color:#f7f5ef;font:15px/1.45 system-ui,sans-serif;--gold:#ffb744}
main{width:min(100%,1040px);margin:auto;padding:20px clamp(14px,3vw,32px) 25px}
header,nav,.row,.views,#cues,.time,.player,dl{display:flex;align-items:center}header,.row,.time{justify-content:space-between}
header{margin-bottom:20px}header b{font-size:13px;letter-spacing:2px;color:var(--gold)}header small,footer,.time,#spec,#format{color:#b4b5bc}
button,a,input{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
button,a{border:0;border-radius:9px;background:transparent;text-decoration:none}
button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #fff;outline-offset:3px}
nav{display:grid;grid-template-columns:repeat(${models.length},minmax(0,1fr));border-radius:13px;background:#1c1e22;padding:4px;gap:4px}
nav button{padding:10px 8px;font-size:clamp(13px,1.9vw,16px);font-weight:650;line-height:1.2}
nav button{min-width:0;align-self:stretch}
nav span{display:block;color:#a6a8b1;font-size:10px;text-transform:uppercase;letter-spacing:1.1px;margin-bottom:4px}
button:hover,a:hover{background:#32353b}button[aria-pressed=true]{color:#ffcb78;background:#3e3020;box-shadow:inset 0 0 0 1px #8e6027}
nav button[aria-pressed=true] span{color:#edb65f}
section{display:grid;grid-template-columns:1.5fr 1fr;gap:24px;align-items:center;margin:20px 0}
figure{margin:0;border-radius:16px;overflow:hidden;background:#050609}
img{display:block;width:100%;height:auto;aspect-ratio:1050/660;object-fit:contain}
.views{justify-content:center;gap:4px;padding:4px;background:#191b20}
.views button{font-size:13px;padding:8px 14px;min-height:38px;flex:1}
h1{font-size:clamp(26px,4.2vw,48px);letter-spacing:-.05em;line-height:1.08;margin:6px 0 10px}
#maker{font-weight:700;letter-spacing:2px;text-transform:uppercase;font-size:12px;color:var(--gold)}
#spec{margin:0;line-height:1.55}dl{margin:26px 0 0;gap:10px;justify-content:space-between;padding-top:20px;border-top:1px solid #33353b}
dt{font-size:11px;letter-spacing:1px;color:#a8abb4;text-transform:uppercase}dd{font:600 clamp(24px,3.8vw,36px)/1.2 ui-monospace,monospace;letter-spacing:-1px;margin:6px 0 0}#gear{color:var(--gold)}
.deck{background:#1b1d21;border:1px solid #32343a;border-radius:16px;padding:18px}.player{gap:20px}
#play{padding:0;display:grid;place-items:center;min-width:56px;width:56px;height:56px;border-radius:50%;background:var(--gold);color:#171618}
#play:hover{background:#ffcf80}#play svg{width:24px;height:24px;fill:currentColor}#play .pause,#play.playing .start{display:none}#play.playing .pause{display:block}
.wave{position:relative;min-width:0;flex:1;height:64px}.wave svg{display:block;width:100%;height:100%;stroke:#696f79;stroke-width:2;fill:none}.wave #progress{position:absolute;inset:0;stroke:var(--gold);clip-path:inset(0 100% 0 0)}
#cursor{position:absolute;width:2px;height:100%;top:0;left:0;background:#fff;pointer-events:none}
#seek{position:absolute;inset:0;margin:0;width:100%;height:100%;opacity:0;cursor:ew-resize}
.wave:focus-within{outline:2px solid var(--gold);outline-offset:4px}
.time{gap:7px;justify-content:center;font:13px ui-monospace,monospace;font-variant-numeric:tabular-nums}
#position{color:white}.row{gap:14px;flex-wrap:wrap;margin-top:12px;border-top:1px solid #33353b;padding-top:12px}
#cues{flex-wrap:wrap;gap:3px}#cues button{color:#dddfe3;font-size:13px;min-height:38px;padding:6px 10px}
#cues .now{color:var(--gold);background:#342c22}#save{font-weight:600;background:#30333b;font-size:13px;padding:10px 15px}
footer{margin-top:16px;font-size:12px;line-height:1.6}#error{color:#ffd27d}#error:empty{display:none}
@media(max-width:980px){nav button{padding:8px 2px;font-size:13px;min-height:48px}nav span{font-size:9px;letter-spacing:.35px}}
@media(max-width:720px){main{max-width:560px;padding-top:14px}header{margin-bottom:12px}header b{font-size:11px;letter-spacing:1.4px}header small{font-size:11px}nav{grid-template-columns:repeat(4,minmax(0,1fr))}section{grid-template-columns:1fr;gap:14px;margin:12px 0}
#maker{display:none}h1{font-size:28px;margin:0 0 4px}#spec{font-size:13px}dl{margin-top:10px;padding-top:10px}dd{font-size:25px}dt{font-size:10px}
.deck{padding:12px}.player{display:grid;grid-template-columns:46px minmax(0,1fr);gap:4px 12px}.wave{height:46px}
.time{grid-column:2;justify-content:space-between;font-size:11px}.time span:nth-child(2){display:none}
#play{min-width:46px;width:46px;height:46px}.row{gap:10px;margin-top:9px;padding-top:9px}#cues{display:grid;grid-template-columns:repeat(3,1fr);width:100%;gap:3px}
#cues button{padding:6px 3px;background:#24272c}#save{display:block;width:100%;text-align:center}
#cues button:nth-child(7){grid-column:1/-1}
}
@media(max-width:359px){nav b{font-size:12px}nav span{font-size:8px;letter-spacing:0}nav button{font-size:12px}}
@media(max-height:500px) and (min-width:721px){
  main{padding-block:8px}header{display:none}section{grid-template-columns:1fr 1.4fr;margin:8px 0;gap:16px}
  figure img{height:clamp(98px,34vh,184px)}.views button{min-height:32px;padding:4px 8px}
  h1{font-size:25px;margin:0 0 3px}#maker{display:none}#spec{font-size:12px}dl{margin-top:5px;padding-top:6px}dd{font-size:22px;margin-top:3px}
  .deck{padding:8px 12px}.wave{height:44px}#play{min-width:44px;width:44px;height:44px}.row{margin-top:6px;padding-top:6px}
  #cues button{padding:4px 8px}#save{padding:7px 10px}
}
</style></head>
<body><main>
<header><b>THUMPER GARAGE</b><small id="format"></small></header>
<nav id="bikes" aria-label="Choose a bike">${bikes.map(b=>'<button type="button" aria-label="'+b.maker+' '+b.model+'"><span>'+b.maker+'</span>'+(shortName[b.id]||b.model)+'</button>').join('')}</nav>
<section>
  <figure><img id="photo" width="1050" height="660" alt="">
    <div class="views" id="views" role="group" aria-label="Workshop view"><button>Assembled</button><button>Exploded</button></div>
  </figure>
  <div><div id="maker"></div><h1 id="model"></h1><p id="spec"></p>
    <dl><div><dt>Engine RPM</dt><dd id="rpm">0</dd></div><div><dt>Gear</dt><dd id="gear">N</dd></div><div><dt>km/h</dt><dd id="speed">0</dd></div></dl>
  </div>
</section>
<div class="deck">
  <div class="player">
    <button id="play" aria-label="Play"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="start" d="M6 3L21 12L6 21Z"/><path class="pause" d="M5 4H10V20H5ZM14 4H19V20H14Z"/></svg></button>
    <div class="wave">
      <svg viewBox="0 0 660 100" preserveAspectRatio="none" aria-hidden="true"><path id="baseWave"/></svg>
      <svg id="progress" viewBox="0 0 660 100" preserveAspectRatio="none" aria-hidden="true"><path id="liveWave"/></svg>
      <span id="cursor"></span><input id="seek" type="range" min="0" max="16" step=".01" value="0" aria-label="Playback position">
    </div>
    <div class="time"><span id="position">0:00.0</span><span>/</span><span id="duration"></span></div>
  </div>
  <div class="row"><div id="cues" role="group" aria-label="Play from an event"></div><a id="save">Save WAV ↓</a></div>
  <audio id="sound" preload="metadata"></audio><p id="error" role="alert"></p>
</div>
<footer>These clips come from the simulator’s stock engines on the rolling road. Select a shift to hear the run-up and the drop in revs. Speed, gear and engine speed follow the recorded simulation and may differ from the sound by a few frames. Playback and downloads work offline.</footer>
</main><script>(${player.toString()})(${JSON.stringify(bikes).replace(/</g,'\\u003c')});</script></body></html>`;
writeFileSync(resolve(dir,'listen.html'),html);
console.log('Saved',resolve(dir,'listen.html'),Math.round(html.length/1024)+' KiB');
