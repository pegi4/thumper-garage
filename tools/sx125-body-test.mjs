import * as THREE from 'three';
import { makeLayout } from '../src/bikes/sx125/layout.js';
import { buildBody } from '../src/bikes/sx125/body.js';
for (const colorIndex of [0,1]) {
  const root=new THREE.Group(), steered=new THREE.Group(), parts=new Map(); root.add(steered);
  const ctx={b:{root},L:makeLayout(),colorIndex,steered,part(id,name,group,object,explode,desc,material,mass,parent=root){
    if(parts.has(id)) throw Error(`duplicate ${id}`); parts.set(id,{object,parent,explode}); parent.add(object);
  }};
  buildBody(ctx);
  for(const [id,p] of parts) {
    if(!p.explode.every(Number.isFinite)) throw Error(`bad explosion ${id}`);
    p.object.traverse(o=>{const a=o.geometry?.attributes?.position;if(a) for(const n of a.array) if(!Number.isFinite(n)) throw Error(`invalid ${id}`);});
  }
  for(const id of ['frontFender','headlight','headlightMask','indicator_front_left']) if(parts.get(id)?.parent!==steered) throw Error(`steering ${id}`);
  for(const id of ['seat','fuel_tank','tailLight','tailTidy','radiatorShroud_left','radiatorShroud_right']) if(!parts.has(id)) throw Error(`missing ${id}`);
  if(Math.abs(ctx.headlight.x-1.23)>.01 || Math.abs(ctx.tailLight.x+.186)>.01) throw Error('lamp points');
  root.updateMatrixWorld(true);
  function top(id,x,z=0){
    const ray=new THREE.Raycaster(new THREE.Vector3(x,1.3,z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(parts.get(id).object,true)[0];
    if(!hit) throw Error(`missing ${id} at ${x},${z}`);
    return hit.point.y;
  }
  const rider=top('seat',.62), pillion=top('seat',.14), tail=top('rearFender',-.2);
  if(Math.abs(rider-ctx.L.seatH)>.002) throw Error('rider contact height');
  if(pillion<rider+.05 || pillion>rider+.1 || tail<pillion || tail>1.02) throw Error('tail profile');
  for(const z of [-.04,0,.04]) for(let mm=580;mm<=760;mm+=10) {
    if(top('fuel_tank',mm/1000,z)>=top('seat',mm/1000,z)) throw Error(`tank protrudes at ${mm} mm, z=${z}`);
  }
  const capBase=new THREE.Box3().setFromObject(parts.get('fuelCap').object,true).min.y;
  for(const z of [-.025,0,.025]) {
    if(Math.abs(top('fuel_tank',.88,z)-capBase)>.0005) throw Error('filler neck gap');
  }
  // Check shroud vertices against both 54 mm fork barrels in steering space.
  let forkGap=Infinity;
  const point=new THREE.Vector3(), unrotate=new THREE.Matrix4().makeRotationZ(-ctx.L.rake);
  for(const side of ['left','right']){
    parts.get('radiatorShroud_'+side).object.traverse(mesh=>{
      if(!mesh.isMesh) return;
      const pos=mesh.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).sub(ctx.L.headTop).applyMatrix4(unrotate);
        for(let step=-17;step<=17;step++){
          const c=Math.cos(step*.04), s=Math.sin(step*.04);
          const x=c*point.x-s*point.z, z=s*point.x+c*point.z;
          forkGap=Math.min(forkGap,Math.hypot(x-.034,Math.abs(z)-.102)-.027);
        }
      }
    });
  }
  if(!(forkGap>.002)) throw Error('shroud to fork clearance '+forkGap);
  console.log(`finish ${colorIndex}: ${parts.size} finite parts, steering and lights OK`, {rider,pillion,tail,capBase,forkGap});
}
