// Offline integration checks. Run in a throwaway project with a fake key,
// an in-process fetch stub and locally generated single-frequency WAVs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const source=fileURLToPath(new URL('.',import.meta.url));
test('identification keeps both orders, accounts for failures and retries only missing answers', t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thumper-identify-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const output=path.join(dir,'build/ai-listen');
  const cfg=path.join(dir,'.config/thumper-garage');
  for(const p of [output,cfg,path.join(dir,'tools')]) fs.mkdirSync(p,{recursive:true});
  for(const f of ['ai-listen.mjs','ai-identify-report.mjs']) fs.copyFileSync(path.join(source,f),path.join(dir,'tools',f));
  fs.writeFileSync(path.join(cfg,'openrouter.key'),'mock');
  fs.writeFileSync(path.join(cfg,'ai-budget.json'),'{"capUSD":1}');
  for(const [name,hz] of [['render',120],['real',300]]) {
    const proc=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency='+hz+':duration=2','-ar','16000',name+'.wav'],{cwd:dir});
    assert.equal(proc.status,0);
  }
  fs.writeFileSync(path.join(dir,'pairs.json'),JSON.stringify([{id:'fixture',render:{file:'render.wav',dur:2},real:{file:'real.wav',licence:'CC0',dur:2}}]));
  fs.writeFileSync(path.join(dir,'mock.mjs'),`
    import assert from 'node:assert/strict';
    let index=0;
    globalThis.fetch=async (url,options)=>{
      if(url.endsWith('/models'))return Response.json({data:[{id:'test/audio',pricing:{prompt:'0.000001',completion:'0.000001'},architecture:{input_modalities:['audio']}}]});
      const req=JSON.parse(options.body);
      assert.equal(req.provider.data_collection,'deny');
      const audio=Buffer.from(req.messages[0].content[1].input_audio.data,'base64');
      assert.equal(audio.length,44+2*5*16000);
      assert.equal(options.headers.Authorization,'Bearer mock');
      const recording=process.env.MOCK_ANSWERS[index++];
      const content=recording==='-'?'':JSON.stringify({recording,cue:'guess'});
      return Response.json({model:req.model,usage:{cost:.00012345},choices:[{finish_reason:content?'stop':'length',message:{content}}]});
    };
  `);
  const exec=(args,answers='',expect=0)=>{
    const proc=spawnSync(process.execPath,['--import','./mock.mjs',...args],{cwd:dir,env:{PATH:process.env.PATH,HOME:dir,MOCK_ANSWERS:answers},encoding:'utf8',timeout:15000});
    assert.equal(proc.status,expect,proc.stdout+proc.stderr);
    return proc.stdout;
  };
  const task=['tools/ai-listen.mjs','--identify','--model','test/audio','--pairs','pairs.json','--repeats','1','--run'];
  const read=f=>JSON.parse(fs.readFileSync(path.join(output,f)));
  exec([...task,'initial'],'B-');
  assert.equal(read('initial/report.json').calls.errors.length,1);
  exec([...task,'retry','--retry-from','initial'],'A');
  assert.equal(read('retry/report.json').calls.sent,1);
  const merge=['tools/ai-identify-report.mjs',output];
  exec([...merge,output+'/initial',output+'/retry']);
  const report=read('identification.json');
  assert.equal(report.rows[0].correct,2);
  assert.equal(report.rows[0].both,1);
  assert.equal(report.rows[0].failed,1);
  assert.ok(Math.abs(report.cost-.00037035)<1e-10);
  exec([...task,'biased'],'AA');
  exec([...merge,output+'/biased']);
  assert.equal(read('identification.json').rows[0].sameSlot,1);
  assert.equal(read('identification.json').rows[0].correct,1);
  exec([...merge,output+'/biased',output+'/retry'],'',1);
  exec([...task,'blocked','--budget','.001','--partial'],'');
  assert.equal(read('blocked/report.json').calls.sent,0);
  exec([...task,'retry','--retry-from','retry'],'',2);
  exec([...task,'invalid','--detect'],'',2);
});
