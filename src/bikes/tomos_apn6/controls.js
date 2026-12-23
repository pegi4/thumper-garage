import { T,P,M,sides,rad,v,polar,put,group,rod,disc,box,plate,bolt,tube,turn,rings,onAxis,steerDir } from './kit.js';

function lamp({part,steering,red}) {
  const support=part('headlight_brackets','Lamp brackets','front',[228,186,0],'Pressed lamp ears welded to the fork shrouds.',steering);
  for(const s of sides) {
    // Each ear folds inwards from the shroud to the lamp bowl.
    const ear=[[[900,758],[885,790],[889,804]],[[925,765],[918,800],[920,812]],[[952,778],[948,806],[950,815]],[[966,789],[966,797],[966,805]]];
    rings(support,red,ear.map((edge,i)=>{
      const z=s*[77,74,67,64][i], lo=edge[0], hi=edge[2];
      return [[lo[0],lo[1],z+s*2.2],[hi[0],hi[1],z+s*2.2],[hi[0],hi[1],z-s*2.2],[lo[0],lo[1],z-s*2.2]].flatMap(p=>[p,p]);
    }));
    disc(support,red,957,797,s*65,13,5,24);
    bolt(support,957,797,s*68,7.5);
  }
  const lamp=part('headlight','Round headlamp','electrical',[429,186,0],'Round lamp in a black bowl with a plated bezel.',steering,'Glass and steel','6 V · 15 W');
  const head=group(lamp,[984,809,0],5);
  // Fluted lens uses a single opaque material to avoid a transmission pass on phones.
  const glass=new T.MeshStandardMaterial({color:0xdfe1dd,roughness:.18,metalness:.5,emissive:0x242524});
  turn(head,M.blackPlastic,[[0,-66],[14,-66],[30,-62],[45,-54],[54,-36],[58,-16],[59,-4],[0,-4]],undefined,'x',44);
  turn(head,M.polishedAlu,[[52,-9],[60,-9],[63,-6],[63.5,-2],[63,6],[60,12],[56,14],[54,12]],undefined,'x',52);
  turn(head,glass,[[0,-6],[55,-6],[55,11],[47,15],[28,20],[0,22]],undefined,'x',44);
  for(let i=-9;i<=9;i++) {
    const z=i*5.2,h=Math.sqrt(50*50-z*z), bulge=y=>21.6-(y*y+z*z)*.0034;
    tube(head,glass,[[bulge(h),-h,z],[bulge(h/2),-h/2,z],[bulge(0),0,z],[bulge(h/2),h/2,z],[bulge(h),h,z]],.9,4);
  }
  const horn=part('horn','Electric horn','electrical',[389,32,0],'Small diaphragm horn on a bracket below the headlamp.',steering);
  const h=group(horn,[983,690,0],-14);
  turn(h,M.blackSteel,[[0,-30],[14,-30],[16,-14],[31,-12],[33,-8],[33,2],[0,2]],undefined,'x',28);
  // The leaflet shows a black rim with a ring of bright rivets.
  turn(h,M.blackSteel,[[27,0],[34,0],[34,3],[31,4.5],[27,4]],undefined,'x',32);
  for(let i=0;i<8;i++) { const [y,z]=polar(30.5,i*45+22); rod(h,M.zincBolt,[3,y,z],[5.6,y,z],2.1,8); }
  turn(h,M.blackSteel,[[0,0],[27,0],[27,3],[14,5],[8,9],[0,10]],undefined,'x',28);
  box(h,M.blackSteel,[-8,33,0],[16,30,22],2);
  bolt(h,-8,36,12,4);
  box(h,M.blackPlastic,[-24,-15,14],[13,12,10],1);
}

function cockpit(K) {
  const {steering,node,part,ticks}=K,rig=K.model.rig;
  const bars=part('handlebar','High-rise handlebar','controls',[102,328,0],'One-piece swept chrome bar in two split aluminium clamps.',steering,'Chromed steel','214.810');
  // Rise, sweep and grip ends match both leaflet photographs.
  const half=s=>[[862,825,s*36],[859,823,s*60],[763,1012,s*132],[727,993,s*184],[649,953,s*296]];
  put(bars,P.bentTube([...half(-1).reverse(),...half(1)],11,{bendRadius:[40,44,44,40,40,44,44,40],material:M.polishedAlu,radial:16}));
  const gripDir=s=>v(-86,-43,s*124).normalize(), along=(s,z)=>{
    const d=gripDir(s),t=(s*z-s*184)/d.z;
    return [727+d.x*t,993+d.y*t,s*z];
  };
  for(const s of sides) {
    // Riser casting and cap. The bolts run along the steering axis.
    const riser=group(bars,onAxis(804,0,s*32));
    riser.rotation.z=27*rad;
    box(riser,M.castAlu,[15,4,0],[44,23,31],3);
    box(riser,M.castAlu,[16,27.5,0],[46,22,29],5);
    for(const x of [0,32]) {
      rod(riser,M.zincBolt,[x,36,0],[x,43,0],5.6,12);
      rod(riser,M.darkSteel,[x,42.6,0],[x,43.4,0],2.8,6);
    }
    const right=s>0,side=right?'right':'left';
    const mount=node('grip_'+side+'Pivot',steering,along(s,212));
    mount.quaternion.setFromUnitVectors(v(0,0,s),gripDir(s));
    const axle=node('grip_'+side+'Axis',mount);
    if(right) rig.throttleGrip=axle;
    const grip=part('grip_'+side,right?'Twist grip':'Left grip','controls',[26,271,260*s],
      right?'Cable-operated twist throttle.':'Moulded rubber grip with raised pads.',axle);
    disc(grip,M.rubber,0,0,s*57,14.4,114,28);
    disc(grip,M.rubber,0,0,s*2.5,22,4.4,30);
    disc(grip,M.rubber,0,0,s*115,16,6,28);
    // Rows of long pads, offset like the PC6 drawing.
    for(let i=0;i<10;i++) for(let j=0;j<4;j++) {
      const pad=group(grip,[0,0,0],i*36);
      box(pad,M.rubber,[14.9,0,s*(21+j*24+(i%2?10:0))],[2.6,5.6,15],.7);
    }
    const housing=part(right?'throttle_housing':'switchgear_left',right?'Throttle housing':'Light & horn switch','controls',[75,229,s*154],
      right?'Cast throttle body with the front brake lever perch.':'Light selector, horn and stop buttons above the clutch perch.',steering);
    const frame=group(housing,along(s,194));
    frame.quaternion.copy(mount.quaternion);
    // Perch casting is conical and carries a forward lug for the lever pivot.
    const cast=M.castAlu;
    turn(frame,cast,right?[[11,-24],[15,-24],[20,-6],[22,2],[22,15],[11,15]]:[[11,-14],[15.5,-14],[17,-8],[17,10],[15,14],[11,14]],undefined,'z',26);
    if(!right) for(const p of frame.children) p.rotation.y=Math.PI;
    box(frame,cast,[22,-9,-s*6],[30,12,17],3,-18);
    box(frame,cast,[40,-16,-s*10],[16,15,20],3,-18);
    rod(frame,M.zincBolt,[39,-25,-s*6],[41,-5,-s*6],4,10);
    rod(frame,cast,[36,-15,-s*18],[37,-15,-s*34],4.6,12);
    if(right) {
      // Twist-grip cable leaves through a short bent guide tube.
      tube(frame,M.zincBolt,[[4,-19,-2],[2,-34,-2],[10,-45,-8],[26,-54,-18]],3.4,8);
    } else {
      box(frame,M.blackPlastic,[2,22,3],[34,19,45],3,4);
      box(frame,M.blackPlastic,[2,33,3],[37,5,47],2,4);
      for(let i=-1;i<2;i++) box(frame,M.blackPlastic,[2,36.8,3+i*13],[10,4,7],1,4);
      box(frame,M.blackPlastic,[2,10,3],[22,14,20],2);
      rod(frame,M.zincBolt,[11,4,14],[11,24,14],2.6,8);
    }
    // Cable seats: the lever barrel and, on the right, the bent guide tube.
    frame.updateMatrix();
    const seat=(from,to,inset)=>{
      const [a,b]=[from,to].map(p=>v(...p).applyMatrix4(frame.matrix)),dir=b.clone().sub(a).normalize();
      return {at:b.addScaledVector(dir,-inset),dir};
    };
    K.cableEnds[right?'brake':'clutch']=seat([36,-15,-s*18],[37,-15,-s*34],1);
    if(right) K.cableEnds.throttle=seat([10,-45,-8],[26,-54,-18],1.5);
    // Lever blade swings about the forward lug towards the grip.
    const pivotAt=v(40,-16,-s*8).applyQuaternion(mount.quaternion).add(v(...along(s,194)));
    const pivot=node(side+'Lever',steering,pivotAt.toArray());
    const lever=part(right?'front_brake_lever':'clutch_lever',right?'Hand brake lever':'Clutch lever','controls',[215,300,s*216],
      right?'Pulls a cable to the front drum.':'Disengages the wet clutch.',pivot);
    const local=(z,x,y)=>v(x,y,s*z).applyQuaternion(mount.quaternion).toArray();
    // Broad pressed blade that tapers to a plain rounded tip.
    const blade=[[-8,0,0,10,14],[6,2,0,11,17],[22,3,-2,10,18],[42,0,-6,9,18],[62,-7,-11,8,16.5],[80,-16,-15,7,13.5],[92,-23,-18,6,9.5],[97,-26,-19,4,5]];
    rings(lever,M.aluminum,blade.map(([z,x,y,w,h])=>P.superellipsePoints(w,h,2.6,14).map(p=>local(z,x+p.x,y+p.y))));
    const swing=v(-.35,-.94,0).applyQuaternion(mount.quaternion).normalize();
    ticks.push(state=>{
      pivot.quaternion.setFromAxisAngle(swing,s*(right?state.frontBrake:state.clutch)*.2);
      if(right) axle.rotation.z=state.throttle*.98;
    });
  }
  // Switch harness is strapped to the left riser of the bar.
  tube(bars,M.wire,[[724,1002,-186],[750,1015,-160],[777,1006,-134],[795,974,-119],[833,902,-92],[868,848,-68],[912,806,-46],[935,790,-28]],5,8);
  for(const s of sides) {
    const t=.42,c=[mix(859,765,t),mix(823,1012,t),s*mix(60,132,t)];
    const a=v(-96,189,s*72).normalize();
    rod(bars,M.zincBolt,v(...c).addScaledVector(a,-2).toArray(),v(...c).addScaledVector(a,2).toArray(),12.4,18);
  }
}
const mix=(a,b,t)=>a+(b-a)*t;

// Bake a rest cable only once. Deform its vertices on input changes, tracking
// the moving endpoint exactly and easing to zero at the fixed guide.
function cable(K,id,name,points,parent,transform,weight,ends=[],core) {
  const holder=K.part(id,name,'controls',[142,105,126],name+' with flexible outer sheath.',parent);
  tube(holder,M.wire,points,2.6,7);
  for(const [a,b] of ends) rod(holder,M.wire,a,b,4,10);
  // Bare inner wire between the outer cable stop and the arm.
  if(core) rod(holder,M.wire,...core,1.1,6);
  // Compiled parts own the merged metre-space geometry.
  let rest,blend,previous,previousBrake;
  const point=v();
  K.ticks.push(state=>{
    const change=transform(state);
    if(change===previous && (parent!==K.steering || previousBrake===state.frontBrake)) return;
    previousBrake=state.frontBrake;
    previous=change;
    const geom=K.model.partById.get(id).object.children[0].geometry;
    const pos=geom.attributes.position;
    if(!rest) {
      rest=pos.array.slice().map(n=>n*1000);
      blend=new Float32Array(pos.count);
      for(let i=0;i<blend.length;i++) blend[i]=weight(point.fromArray(rest,i*3));
    }
    for(let i=0;i<pos.count;i++) {
      point.fromArray(rest,i*3);
      if(parent===K.steering) {
        // The lower end follows the brake arm around its cam.
        const cam=-state.frontBrake*.18,[ax,ay]=K.frontBrake.reach;
        const tip=T.MathUtils.smoothstep(point.x,1130,1232)*(1-T.MathUtils.smoothstep(point.y,250,300));
        point.x+=axis.x*blend[i]*change*1000+(ax*(Math.cos(cam)-1)-ay*Math.sin(cam))*tip;
        point.y+=axis.y*blend[i]*change*1000+(ax*Math.sin(cam)+ay*(Math.cos(cam)-1))*tip;
      } else {
        const pivot=K.model.rig.steer.position;
        point.multiplyScalar(.001).sub(pivot).applyAxisAngle(axis,change*blend[i]).add(pivot).multiplyScalar(1000);
      }
      pos.setXYZ(i,point.x*.001,point.y*.001,point.z*.001);
    }
    pos.needsUpdate=true;
    geom.computeBoundingSphere();
  });
}
const axis=v(...steerDir);
function cables(K) {
  const reach=p=>T.MathUtils.smoothstep(p.y,604,792);
  // Every sheath starts square in its fitting. Lengths run out along it.
  const out=(end,d)=>end.at.clone().addScaledVector(end.dir,d).toArray();
  const {throttle,clutch,brake,clutchCase}=K.cableEnds, stop=K.frontBrake.anchor;
  const eye=[K.frontBrake.home[0]+K.frontBrake.reach[0]-4,K.frontBrake.home[1]+K.frontBrake.reach[1],55];
  const ferrule=(end,length)=>[out(end,0),out(end,length)];
  cable(K,'throttle_cables','Throttle cable',[out(throttle,0),out(throttle,14),[788,925,166],[816,904,142],[850,880,108],[912,846,74],[931,806,64],[935,781,50],[928,748,43],[914,705,49],[894,664,51],[866,634,43],[842,612,28],[790,585,22],[690,522,18],[630,481,23],[602,466,28],[588,460,30],[580,455,30],[577.6,447,30]],K.model.root,s=>s.steer,reach,
    [[[578.8,455.5,30],[577.6,447,30]]]);
  cable(K,'clutch_cable','Clutch cable',[out(clutch,0),out(clutch,16),[806,985,-150],[838,958,-124],[874,914,-98],[912,850,-76],[931,806,-64],[935,781,-50],[928,748,-43],[914,705,-49],[894,664,-51],[866,634,-43],[842,612,-28],[790,582,-14],[690,512,24],[622,470,58],[602,460,91],[575,449,95],[553,432,97],out(clutchCase,22),out(clutchCase,0)],K.model.root,s=>s.steer,reach,
    [ferrule(clutchCase,14)]);
  cable(K,'front_brake_cable','Front brake cable',[out(brake,0),out(brake,16),[806,985,150],[838,958,126],[876,912,98],[916,862,64],[926,808,50],[923,770,36],[929,730,32],[925,690,48],[919,640,72],[920,588,86],[934,540,92],[948,440,90],[976,352,86],[1036,290,78],[1096,258,62],[1126,250,52],stop[0]],K.steering,s=>s.frontTravel,p=>1-T.MathUtils.smoothstep(p.y,301,710),
    [[[1126,250,52],stop[0]]],[stop[1],eye]);
}

function footControls({model,node,part,ticks,red,rearBrake,arm}) {
  const pegs=part('footpegs','Rider footrests','controls',[-45,-156,141],'Ribbed rubber sleeves on a steel crossbar.');
  // The bar dips under the exhaust before it reaches the right sleeve.
  rod(pegs,red,[424,212,-196],[424,212,78],9.5,16);
  put(pegs,P.bentTube([[424,212,74],[424,212,88],[424,198,101],[424,198,131],[424,212,143],[424,212,196]],8,{bendRadius:8,material:red,radial:12}));
  for(const s of sides) {
    const inner=s>0?142:112,ribs=s>0?7:11;
    disc(pegs,M.rubber,424,212,s*(inner+200)/2,16,200-inner,26);
    for(let i=0;i<ribs;i++) disc(pegs,M.rubber,424,212,s*(inner+6+7*i),17.2,3.4,22);
    disc(pegs,M.rubber,424,212,s*200,20.5,7,28);
    const x=s>0?10:0,z=s>0?62:-106;
    plate(pegs,red,[[450+x,226],[436+x,234],[414+x,228],[402+x,190],[416+x,180],[434+x,196]],z,4,1,5);
    bolt(pegs,417+x,190,z+s*2,6);
  }
  const kick=model.rig.kickLever=node('kickLever',model.root,[427,334,-98]);
  const lever=part('kickstart_lever','Kickstarter','controls',[-64,58,-391],'Kick lever on the left end of the kick shaft. The rubber foot folds forward.',kick);
  disc(lever,M.steel,0,0,34,8,54);
  box(lever,M.castAlu,[8,-1,0],[34,27,19],3,-10);
  plate(lever,M.castAlu,[[8,-16],[30,-14],[33,8],[24,26],[15,26],[7,8]],-4,14,3,5);
  rod(lever,M.zincBolt,[-3,-15,0],[-3,15,0],5,6);
  bolt(lever,-2,0,-11,6);
  tube(lever,M.stainless,[[20,8,-5],[14,50,-7],[7,98,-8],[4,120,-9],[10,131,-10],[26,135,-11],[72,143,-12]],6.4,12);
  rod(lever,M.rubber,[24,134.6,-11],[66,142,-12],9.4,18);
  for(let i=0;i<6;i++) rod(lever,M.rubber,[27+i*6.6,135+i*1.15,-11],[29.6+i*6.6,135.5+i*1.15,-11],10.6,16);
  const selector=node('selector',model.root,[487,262,-98]);
  const shift=part('shift_lever','Gear lever','controls',[0,-88,-296],'Forged foot shift clamped to the left end of the selector shaft.',selector);
  disc(shift,M.stainless,0,0,30,6.5,56);
  box(shift,M.stainless,[2,0,0],[23,19,15],3,-8);
  rod(shift,M.zincBolt,[-6,-13,0],[-6,12,0],3.6,8);
  rings(shift,M.stainless,[[8,-1,-1,13],[30,-6,-4,14],[62,-12,-9,12.5],[92,-15,-12,11],[108,-14.5,-13,12]].map(([x,y,z,h])=>P.roundedRectPoints(6,h,1.6,2).map(p=>[x-p.y*.18,y+p.y,z+p.x])));
  rod(shift,M.stainless,[109,-14.5,-8],[109,-14.5,-60],5,12);
  // Oval TOMOS pad with a flat top and ribs.
  put(shift,P.plate(P.superellipsePoints(33,23,2.6,28),46,{material:M.rubber,bevel:2.5}),[109,-14.5,-38]);
  for(let i=0;i<7;i++) box(shift,M.rubber,[109,-3.2,-20-i*6],[21,2,2.6],0);
  const pedal=node('pedal',model.root,[392,232,56]);
  const rear=part('rear_brake_pedal','Rear brake pedal','controls',[46,-78,317],'Right pedal passes under the exhaust pipe and pulls the rear brake cable.',pedal);
  disc(rear,M.zincBolt,0,0,2,12,20,20);
  tube(rear,M.zincBolt,[[0,0,4],[8,-28,20],[30,-54,38],[56,-46,55]],6.5,10);
  plate(rear,M.zincBolt,[[46,-46],[146,-44],[154,-37],[152,-24],[138,-25],[50,-27]],58,5,1.4,[4,8,8,6,6,4]);
  tube(rear,M.zincBolt,[[140,-34,58],[148,-30,74],[142,-6,84],[136,6,88]],6,10);
  rod(rear,M.zincBolt,[136,6,84],[136,6,122],5,12);
  put(rear,P.plate(P.superellipsePoints(34,25,2.6,28),40,{material:M.rubber,bevel:2.5}),[136,7,101]);
  for(let i=0;i<6;i++) box(rear,M.rubber,[136,19.8,86+i*6],[22,2,2.6],0);
  plate(rear,M.zincBolt,[[-8,0],[8,0],[5,32],[-5,32]],-4,4,.8,3);
  bolt(rear,0,26,-1,4);
  // Track the two rotating eyes. Use bike space even while the ride scene leans.
  const linkage=node('brakeLink',model.root);
  const eye=[0,26], span=Math.hypot(rearBrake.home[0]+rearBrake.reach[0]-392-eye[0],rearBrake.home[1]+rearBrake.reach[1]-232-eye[1]);
  // Authored along +X between the eyes, then scaled to their current distance.
  const linkPart=part('rear_brake_link','Rear brake cable','brakes',[-115,-115,201],'Sheathed cable arches over the swingarm from the hub anchor to the pedal.',linkage);
  const k=span/466;
  tube(linkPart,M.wire,[[32,35,4],[56,61,2],[91,83,-2],[151,106,-6],[211,109,-7],[267,95,-6],[319,71,-1],[354,38,6],[384,8,9],[412,-3,9],[433,-2,5]].map(([x,y,z])=>[x*k,y,z]),3.6,8);
  rod(linkPart,M.zincBolt,[0,0,0],[36*k,36,4],1.6,6);
  rod(linkPart,M.zincBolt,[430*k,-2,6],[466*k,0,0],1.6,6);
  for(const x of [0,466*k]) disc(linkPart,M.zincBolt,x,0,0,4.4,9,12);
  rod(linkPart,M.zincBolt,[24*k,24,4],[48*k,48,3],4.6,6);
  const support=part('stand_bracket','Centre stand & footrest mount','frame',[-32,-84,-164],
    'Pressed brackets carry the centre stand pivot and footrest crossbar.');
  disc(support,red,336,216,0,9.5,112);
  for(const s of sides) {
    plate(support,red,[[322,272],[372,274],[374,240],[442,232],[446,214],[420,202],[372,212],[344,203],[326,206]],s*34,5,1,[5,5,10,8,8,10,20,8,8]);
    bolt(support,336,216,s*54,8);
    bolt(support,364,258,s*37,6);
  }
  disc(support,M.steel,452,232,0,6,96);
  const stand=node('stand',model.root,[336,216,0]);
  const legs=part('center_stand','Centre stand','frame',[-203,-166,-70],'Twin-leg parking stand. The tubes flare at the feet and share a pressed bridge.',stand);
  for(const s of sides) {
    tube(legs,red,[[0,0,s*42],[-60,-10,s*48],[-140,-26,s*64],[-254,-46,s*75]],8.5,12);
    rod(legs,red,[-248,-45,s*74.4],[-258,-46.8,s*76],10,16,12);
    disc(legs,red,0,0,s*42,14,18,20);
  }
  disc(legs,red,-38,-10,0,7,94);
  plate(legs,red,[[-8,4],[-44,-4],[-47,-15],[-10,-12]],0,84,1,3);
  tube(legs,red,[[-150,-28,-66],[-160,-22,-86],[-158,-18,-110]],6,10);
  const endpoint=v(),xAxis=v(1),zAxis=v(0,0,1), brakeReach=v(rearBrake.reach[0]/1000,rearBrake.reach[1]/1000,0);
  ticks.push(s=>{
    kick.rotation.z=s.kick*1.94;
    pedal.rotation.z=-s.rearBrake*.17;
    stand.rotation.z=s.sidestand*2.05;
    linkage.position.copy(brakeReach).applyQuaternion(rearBrake.cam.quaternion)
      .add(rearBrake.cam.position).add(rearBrake.cam.parent.position)
      .add(arm.position)
      .applyQuaternion(model.rig.swingarm.quaternion).add(model.rig.swingarm.position);
    endpoint.set(eye[0]/1000,eye[1]/1000,-.002).applyAxisAngle(zAxis,pedal.rotation.z).add(pedal.position).sub(linkage.position);
    linkage.scale.x=endpoint.length()/span*1000;
    linkage.quaternion.setFromUnitVectors(xAxis,endpoint.normalize());
  });
}
export function controls(K) {
  lamp(K);
  cockpit(K);
  cables(K);
  footControls(K);
}
