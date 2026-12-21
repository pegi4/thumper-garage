// Local adapter. Produce pending briefs, collect replies and rerun the same
// phases. Dispatch stays with the coordinator. No provider calls from Node.
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewBike} from './bike-review.mjs';
import {bikeById} from '../../src/bikes/registry.js';

export const meta = {name:'review-bike',description:'Cross-check one Thumper Garage motorcycle, then independently verify reported issues.'};
export const claudeSource = () => 'export const meta = '+JSON.stringify(meta,null,2)+'\n\n'+reviewBike.toString()+'\n\nreturn await reviewBike(args, {phase, pipeline, agent})\n';
function validate(value,schema,key) {
  function invalid() { throw new Error('Invalid review value at '+key); }
  if(schema.type==='string') {
    if(typeof value!=='string' || (schema.enum && !schema.enum.includes(value)) ||
      value.trim().length<schema.minLength || value.length>schema.maxLength) invalid();
  } else if (schema.type==='array') {
    if(!Array.isArray(value) || value.length>schema.maxItems) invalid();
    value.forEach((v,i)=>validate(v,schema.items,key+'['+i+']'));
  } else {
    if(!value||typeof value!=='object'||Array.isArray(value)||
      Object.keys(value).some(k=>!Object.hasOwn(schema.properties,k))) invalid();
    for(const k of schema.required) validate(value[k],schema.properties[k],key+'.'+k);
  }
}

// Include uncommitted changes. A shared Git HEAD alone cannot distinguish
// two different models built in the same checkout during a parallel run.
export function sourceRevision(root = fileURLToPath(new URL('../../src/',import.meta.url))) {
  const hash = createHash('sha256');
  function visit(path) {
    const entries = readdirSync(resolve(root,path), {withFileTypes:true});
    for (const item of entries.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const file = path+item.name;
      if (item.isDirectory()) visit(file+'/');
      else if (item.isFile()) {
        const digest = createHash('sha256').update(readFileSync(resolve(root,file))).digest('hex');
        hash.update(JSON.stringify([file,digest]));
      }
    }
  }
  visit('');
  return hash.digest('hex');
}

export async function collect(bike, directory, revision = sourceRevision()) {
  if (!bikeById(bike)) throw new Error('Supply one registered bike ID');
  const pending=[], invalid=[];
  mkdirSync(directory,{recursive:true});
  const write=(file,data)=>{
    const target=resolve(directory,file), tmp=target+'.'+process.pid+'.tmp';
    writeFileSync(tmp,JSON.stringify(data,null,2)+'\n');
    renameSync(tmp,target);
  };
  let phase;
  const report=await reviewBike(bike,{
    phase:title=>{phase=title;},
    pipeline:(tasks,fn)=>Promise.all(tasks.map(fn)),
    agent:async(prompt,{label,schema})=>{
      const id=createHash('sha256').update(JSON.stringify([prompt,schema,revision])).digest('hex').slice(0,12);
      const request=label+'.request.json', response=label+'-'+id+'.response.json';
      write(request,{phase,prompt,schema,response,revision});
      const path=resolve(directory,response);
      if (!existsSync(path)) {pending.push(request);return null;}
      try {
        const answer=JSON.parse(readFileSync(path,'utf8'));
        validate(answer,schema,response);
        return answer;
      } catch {
        // Never keep a stale success report when a reply was truncated.
        invalid.push(response);
        pending.push(request);
        return null;
      }
    },
  });
  const result={...report,revision,pending,invalid};
  write('report.json',result);
  return result;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [bike,run]=process.argv.slice(2);
  if(bike==='--claude') process.stdout.write(claudeSource());
  else {
    const valid=s=>typeof s==='string' && /^[a-z][a-z0-9_-]{1,50}$/.test(s);
    if(!valid(bike)||!valid(run)) throw new Error('Usage: node tools/workflows/run-bike-review.mjs BIKE RUN_NAME');
    const dir=resolve('build','bike-review',bike,run);
    const result=await collect(bike,dir);
    console.log(JSON.stringify({dir,status:result.status,pending:result.pending,invalid:result.invalid,missing:result.missing,confirmed:result.confirmed.length},null,2));
    if(result.status!=='checked') process.exitCode=result.pending.length?2:1;
  }
}
