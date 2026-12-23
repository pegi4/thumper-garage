import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, powder } from '../../core/materials.js';
import { V, at, batch, lettering } from './layout.js';

// Station drawings in mm. Each closed section starts at the crown and
// proceeds down the rider's right side. Keep the end cap normals separate.
function loft(rings, material) {
  const pos=[], index=[], n=rings[0].length;
  for (const ring of rings) for (const xyz of ring) pos.push(...xyz.map(v=>v/1000));
  for (let i=1;i<rings.length;i++) for (let j=0;j<n;j++) {
    const a=(i-1)*n+j, b=(i-1)*n+(j+1)%n;
    index.push(a,b,a+n,b,b+n,a+n);
  }
  for (const [ring,reverse] of [[rings[0],true],[rings.at(-1),false]]) {
    const offset=pos.length/3;
    for (const xyz of ring) pos.push(...xyz.map(v=>v/1000));
    // Project on the two principal axes of the section.
    const spans=[0,1,2].map(k=>Math.max(...ring.map(p=>p[k]))-Math.min(...ring.map(p=>p[k])));
    const axis=spans.indexOf(Math.min(...spans));
    const contour=ring.map(p=>new THREE.Vector2(p[(axis+1)%3],p[(axis+2)%3]));
    const flip=THREE.ShapeUtils.isClockWise(contour)===reverse;
    for (const t of THREE.ShapeUtils.triangulateShape(contour,[]))
      index.push(...(flip?t.reverse():t).map(i=>offset+i));
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo,material);
}
function symmetric(x,half) {
  return [...half,...half.slice(1,-1).reverse().map(([y,z])=>[y,-z])].map(([y,z])=>[x,y,z]);
}
const box=(x,y,z,w,h,d,r,material)=>at(r<1?new THREE.Mesh(new THREE.BoxGeometry(w/1000,h/1000,d/1000),material):P.roundedBox(w/1000,h/1000,d/1000,r/1000,
  {material,segments:2}),x/1000,y/1000,z/1000);
const bead=(points,r,material)=>P.tube(points.map(p=>p.map(c=>c/1000)),r/1000,{material,radial:6,segments:points.length*2});
const plate=(outline,z,d,material,bevel=1)=>at(P.plate(outline.map(([x,y])=>[x/1000,y/1000]),
  d/1000,{material,bevel:bevel/1000}),0,0,z/1000);
const disc=(x,y,z,r,h,material)=>at(new THREE.Mesh(new THREE.CylinderGeometry(r/1000,r/1000,h/1000,r<10?10:32),
  material),x/1000,y/1000,z/1000);
function screw(x,y,z,r=5) {
  const head=disc(x,y,z,r,3,M.blackSteel);
  head.rotation.x=Math.PI/2;
  const recess=disc(x,y,z+Math.sign(z)*1.6,r*.47,.5,M.blackPlastic);
  recess.rotation.x=Math.PI/2;
  return batch(head,recess);
}

// Smooth flank behind the knee. Forward of it the badge stands proud of a
// scooped pocket. Contours read from the MY20 and MY22 side photos (estimates).
// The central tunnel clears airbox and pump.
function tankCover(paint) {
  // x, crown, crown width, shoulder, shoulder width, sill, sill width, tunnel
  const stations=[
    [570,862,68,790,142,675,128,774],[589,883,74,804,146,690,129,775],
    [621,917,83,835,153,705,130,778],[648,941,94,854,161,712,130,781],
    [668,948,100,864,170,716,130,795],[693,951,105,870,181,721,130,806],
    [725,953,108,875,187,728,130,815],[765,954,109,877,188,736,129,817],
    [827,955,106,877,188,749,127,816],[894,953,99,877,188,762,123,807],
    [924,948,88,876,187,770,118,811],[945,938,79,873,180,780,108,816],
    [958,922,65,869,158,794,96,819],[968,902,48,861,121,821,93,825],
    [973,881,34,853,87,838,76,848],[976,867,20,854,65,849,55,850]
  ];
  return loft(stations.map(([x,h,c,y,w,l,b,t])=>{
    const f=Math.min(1,(h-y)/65), a=Math.min(1,(y-l)/92);
    const roof=Math.max(t,Math.min(847,t+Math.max(0,x-915)));
    const width=Math.min(121,b-7);
    const land=[[h-13*f,c+(w-c)*.37],
      [y+31*f,w-13*f],[y+23*f,w-3*f],[y+17*f,w],[y-17*a,w],
      [y-23*a,w-7*a],[y-37*a,b+(w-b)*.40],[l+23*a,b+9*a]];
    const side=142+(x-570)*.12, foot=h-36;
    const flat=[...[.36,.66,.86,1].map(t=>[h-5-31*(1-Math.cos(t*Math.PI/2)),
      c+(side-c)*Math.sin(t*Math.PI/2)]),...[.28,.55,.8].map(t=>[foot-t*(foot-l-23),side-2*t]),
    [l+23*a,b+8*a]];
    const mix=THREE.MathUtils.smoothstep(x,628,742);
    return symmetric(x,[[h,0],[h-1,c*.62],[h-5*f,c],
      ...land.map(([p,q],i)=>[flat[i][0]*(1-mix)+p*mix,flat[i][1]*(1-mix)+q*mix]),
      [l+8*a,b+3*a],[l,b],[l-2*a,b-3*a],[l+2*a,b-6*a],
      [roof,width],[roof+1,0]]);
  }),paint);
}
// Grey ignition-lock cover between the tank nose and the steering head.
function lockCover(material) {
  const rows=[[916,951,46,935],[938,951,55,905],[956,947,59,872],[970,938,58,856],[980,922,52,853],[987,900,40,858]];
  return loft(rows.map(([x,h,w,l])=>symmetric(x,[[h,0],[h-2,w*.5],[h-7,w*.8],
    [h-(h-l)*.34,w*.97],[h-(h-l)*.66,w],[l,w*.92],[l,0]])),material);
}
function filler() {
  const parts=[disc(832,955,0,49,4,M.rubber),disc(832,958,0,46,5,M.castAlu),
    disc(832,961,0,35,3,M.blackSteel),disc(832,963,0,32,4,M.darkSteel),
    box(816,967,0,30,4,26,2,M.castAlu),box(833,966,0,3,2,13,.8,M.blackPlastic)];
  for (let i=0;i<6;i++) parts.push(disc(832+40*Math.cos(i*Math.PI/3),961,40*Math.sin(i*Math.PI/3),2.6,2,M.blackSteel));
  return batch(...parts);
}
function badge(s,old) {
  const back=powder(old?'#17191b':'#b0aea2'), ink=powder(old?'#d9d9d4':'#17191b');
  const outline=P.roundedHull([[.749,.877,.0245],[.896,.877,.0245]]);
  const pad=at(P.plate(outline,.005,{material:back,bevel:.0015}),0,0,.189*s);
  const items=[pad];
  // Reverse the writing direction on the port side, preserving glyph handedness.
  const stroke=(x,y,w,h)=>items.push(box(833+s*x,877+y,192*s,w,h,1.4,.45,ink));
  stroke(-58,5,6,16); stroke(-36,-1,48,6); stroke(-15,0,8,27);
  stroke(-1,0,8,27); stroke(37,0,8,27); stroke(18,10.5,40,6); stroke(18,-10.5,40,6);
  stroke(54,0,8,27);
  return batch(...items);
}

// MY20 bronze band below the saddle edge, laid on the panel skin.
function band(shell,s,material) {
  const edges=[[250,762,756],[300,761,753],[360,759,748],[429,756,742],[457,758,741],[474,764,744],
    [492,776,753],[511,793,769],[530,812,788],[550,832,808],[566,848,824]];
  const ray=new THREE.Raycaster(), pos=[], index=[];
  const along=t=>{const i=Math.min(edges.length-2,Math.floor(t)); return edges[i].map((v,k)=>v+(edges[i+1][k]-v)*(t-i));};
  for(let i=0;i<=40;i++) {
    const [x,top,low]=along(i/40*(edges.length-1));
    for(let j=0;j<4;j++) {
      const y=top+(low-top)*j/3;
      ray.set(V(x/1000,y/1000,s*.25),V(0,0,-s));
      const hit=ray.intersectObject(shell)[0];
      pos.push(x/1000,y/1000,hit.point.z+s*.0008);
      if(i&&j) { const n=i*4+j, q=[n-5,n-4,n,n-1]; if(s<0) q.reverse(); index.push(q[0],q[1],q[2],q[0],q[2],q[3]); }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  if(geo.attributes.normal.getZ(0)*s<0) { geo.setIndex(index.reverse()); geo.computeVertexNormals(); }
  return new THREE.Mesh(geo,material);
}

// Separate injection mouldings following the same shoulder as the tank.
// The return flange sits inboard of the skin, outside the rear rails.
function cheek(s,paint,trim,old,tank) {
  const rows=[
    [205,755,748,130],[210,765,736,135],[220,771,726,139],
    [235,774,716,141],[270,773,697,142],[337,769,653,142],
    [405,766,598,142],[429,766,582,142],[444,767,580,142],
    [457,769,586,142],[481,777,607,142],[511,804,632,142],
    [541,834,658,142],[554,848,666,142],[570,862,675,142]
  ];
  const rings=rows.map(([x,h,l,w])=>{
    const f=Math.min(1,(h-l)/62), a=Math.min(1,Math.max(0,(x-470)/100));
    const mix=Math.max(0,(x-485)/85);
    const join=tank.geometry.attributes.position;
    return [[h-9*f,121-35*a],[h-6*f,126-20*a],[h-5*a,w-8*f-8*a],
      [h-13*a-10*f,w-2*f-2*a],[h-24*a-14*f,w],
      [h-(h-l)*.40,w],[h-(h-l)*.61,w-.5*f],[l+23*f,w-2*f],
      [l+8*f,w-5*f],[l,w-9*f],[l-3*f,w-12*f],[l+4*f,w-15*f],
      [l+15*f,125],[h-18*f-67*a,122]].map(([y,z],i)=>{
        const ty=1000*join.getY(i+2), tz=1000*join.getZ(i+2);
        return [x,y*(1-mix)+(ty+(x-570)*.78)*mix,s*(z*(1-mix)+(tz+(x-570)*.11)*mix)];
      });
  });
  const shell=loft(s===1?rings:rings.reverse(),paint);
  // Share the lit contour across the pickable seam, leaving the caps flat.
  const tn=tank.geometry.attributes.normal, sn=shell.geometry.attributes.normal;
  for(let i=0;i<14;i++) {
    const j=s===1?i+2:32-i-2, k=s===1?(rows.length-1)*14+i:i;
    const normal=V().fromBufferAttribute(tn,j).add(V().fromBufferAttribute(sn,k)).normalize();
    tn.setXYZ(j,...normal.toArray());
    sn.setXYZ(k,...normal.toArray());
  }
  const stripe=[[274,704],[240,729],[235,737],[236,744],[243,750],[257,751],[419,746],
    [446,747],[463,751],[476,758],[488,768]];
  const socket=disc(442,614,s*140,14,7,M.blackPlastic);
  socket.rotation.x=Math.PI/2;
  const pieces=[shell,bead(stripe.map(([x,y])=>[x,y,s*142]),1.85,trim),
    socket,screw(442,614,144*s,8)];
  if (old) pieces.push(band(shell,s,trim));
  else {
    const gold=powder('#f4bf19');
    pieces.push(box(s===1?268:350,738,s*142,14,2,2,.6,gold),box(s===1?268:350,738,s*142,2,11,2,.6,gold));
    pieces.push(lettering('VITPILEN',.0076,.95,(x,y)=>[.313+s*x,.7342+y,s*.1427],V(0,0,s),M.blackPlastic));
  }
  return batch(...pieces);
}

function saddle() {
  const vinyl=powder('#1c1c1e',{roughness:.72});
  const rows=[[-91,843,862,61],[-84,841,882,89],[-67,840,898,111],[-35,837,904,123],
    [35,832,906,128],[159,820,904,127],[199,811,899,125],[226,804,882,123],
    [254,795,864,121],[328,784,845,117],[401,782,837,111],[446,782,835,106],
    [483,787,835,101],[502,800,844,98],[536,831,865,89],[563,854,887,79],
    [592,878,909,69],[617,907,928,51],[634,927,934,23]];
  const skin=loft(rows.map(([x,l,h,w])=>{
    const d=h-l;
    return symmetric(x,[[h,0],[h-d*.04,w*.55],[h-d*.12,w*.84],[h-d*.24,w*.96],
      [h-d*.44,w],[l+d*.17,w],[l+d*.04,w*.96],[l,w*.87],[l,0]]);
  }),vinyl);
  const pieces=[skin];
  for(const s of [-1,1]) {
    const seam=rows.map(([x,l,h,w])=>[x,h-(h-l)*.12,s*w*.84]);
    pieces.push(bead(seam,1.05,powder('#555454')));
    pieces.push(bead(rows.slice(1,-1).map(([x,l,h,w])=>[x,l+(h-l)*.13,s*w*.99]),1.7,M.blackPlastic));
  }
  return batch(...pieces);
}
function cowl(silver) {

  const rows=[[-127,814,829,49],[-112,792,837,80],[-87,785,839,104],
    [-36,782,842,116],[31,774,837,124],[106,750,829,129],[167,721,820,130],
    [223,688,808,128],[301,634,793,128],[401,569,791,133],[434,560,792,133],
    [455,592,796,133],[490,734,801,127],[523,772,816,126],[554,816,844,93]];
  const surface=loft(rows.map(([x,l,h,w])=>{
    const d=h-l, roof=h-Math.min(5,d*.11), inner=w-7;
    return symmetric(x,[[h,0],[h,w*.78],[h-3,w-7],[h-d*.22,w],[l+d*.28,w-3],
      [l+2,w-4],[l,w-6],[roof,inner],[roof,0]]);
  }),silver);
  const pieces=[surface,box(401,654,0,139,8,157,3,M.blackPlastic)];
  for(const s of [-1,1]) {
    // Cast grab plate set into the seat flank.
    pieces.push(plate([[-66,838],[-62,847],[-40,866],[14,863],[42,842],[42,836]],s*125,10,M.castAlu,2.5),
      box(-14,850,s*130.5,9,11,1.4,.4,M.blackSteel));
  }
  return batch(...pieces);
}

// Rolled edges and a crowned cross-section keep the shell close to the tyre.
function mudguard(radius,start,end,width,drop,material) {
  const rings=[];
  for(let i=0;i<=26;i++) {
    const t=i/26;
    const full=Math.min(1,10*t,10-10*t), w=width*(.72+.28*full);
    // A deep skirt flattens toward both ends, where the guard is narrower than the tyre.
    const fall=Math.min(drop,18+(drop-18)*full);
    const shoulder=drop>25?.62:1;
    const section=[[-1,1],[-.96,.68*shoulder+.32*(1-shoulder)],[-.76,.33*shoulder],[-.46,.11*shoulder],[0,0],
      [.46,.11*shoulder],[.76,.33*shoulder],[.96,.68*shoulder+.32*(1-shoulder)],[1,1]];
    const path=(inside)=>section.map(([z,d])=>{
      const inset=4*z*z*(Math.max(0,1-7*t)-Math.max(0,7*t-6));
      const a=(start+t*(end-start)+inset)*Math.PI/180;
      const r=radius+17-fall*d-(inside?4:0);
      return [r*Math.cos(a),r*Math.sin(a),z*(w-(inside?3:0))];
    });
    rings.push([...path(false),...path(true).reverse()]);
  }
  return loft(rings.reverse(),material);
}
function guards({L,part,b,toSteer,steered,armAngle},paint,dark,amber) {
  const front=[mudguard(L.rF*1000,63,163,66,31,paint)];
  for(const s of [-1,1]) {
    // Dog-leg around the disc before returning to the axle casting.
    const rows=[[280,-61,-52,62],[262,-96,-46,62],[240,-97,-26,62],
      [205,-42,0,62],[182,-18,6,74],[150,-10,10,78],[90,-3,13,78],
      [53,-6,12,78],[28,-11,11,78]];
    front.push(facet(loft(rows.map(([y,l,r,z])=>[[r,y,s*z-2],[r,y,s*z+2],
      [l,y,s*z+2],[l,y,s*z-2]]),M.blackPlastic)));
    front.push(bead([[0,37,s*76],[0,37,s*94]],6,dark),
      screw(0,37,83*s));
    const ref=batch(box(0,0,0,39,99,9,4,dark),box(0,0,6*s,30,87,5,2,amber));
    ref.position.copy(L.frontAxle).add(V(0,.348,s*(L.forkZ+.031)).applyAxisAngle(V(0,0,1),L.rake));
    ref.rotation.z=L.rake;
    part('fork_reflector_'+s,'Fork reflector','front',ref,[.1,0,s*.2],'Amber side reflector on fork leg.','Reflective polymer',.02,steered);
  }
  const fender=batch(...front);
  fender.position.copy(toSteer(L.frontAxle));
  fender.rotation.z=-L.rake;
  part('front_fender','Front mudguard','bodywork',fender,[.2,.15,0],'Crowned mudguard fixed to the lower fork legs.','Painted polymer',.4,b.rig.forkSlider);

  const len=L.pivot.distanceTo(L.rearAxle);
  function mount(...pieces) {
    const group=batch(...pieces);
    group.position.x=-len;
    group.rotation.z=-armAngle;
    return group;
  }
  const rear=[mudguard(L.rR*1000,11,59,81,18,dark)];
  for(const s of [-1,1]) {
    rear.push(plate([[167,278],[211,249],[325,73],[324,25],[289,25],[267,131]],s*79,4,dark),
      bead([[308,55,s*79],[308,46,s*128]],10,dark),screw(308,55,90*s));
  }
  part('rear_fender','Rear hugger','bodywork',mount(...rear),[-.2,.15,0],
    'Short splash guard carried by the swingarm.','Polymer',.45,b.rig.swingarm);
  // Flat cast hairpin on the left, traced from the MY22 left side photo.
  const m=points=>points.map(([x,y])=>[x/1000,y/1000]);
  const stay=[at(P.plate(P.filletPolygon(m([[32,84],[-190,198],[-283,226],[-298,172],[-262,128],[18,34],[46,48]]),.012),.011,
    {material:dark,bevel:.002,holes:[P.filletPolygon(m([[-4,72],[-188,166],[-243,182],[-256,166],[-238,149],[0,60]]),.005)]}),0,0,-.153),
  at(P.plate(P.filletPolygon(m([[100,72],[58,92],[20,62],[24,-14],[44,-28],[62,-14]]),.007),.007,
    {material:dark,bevel:.0015}),0,0,-.1525)];
  // The carrier overhang is estimated. Fit its rear rake to the
  // 2060 mm approval length with the standard tyres and mid-adjustment axle.
  const webs=[-1,1].map(s=>plate([[-269,224],[-303,244],[-395,98],[-367,95],
    [-313,158],[-266,195]],s*64,9,dark));
  const carrier=mount(mudguard(L.rR*1000,122,178,86,24,dark),...webs,
    ...stay,bead([[-276,190,-150],[-276,186,-78]],16,dark),
    bead([[-273,163,-82],[-337,118,-75],[-373,107,-64]],14,dark),
    box(36,27,-146,20,34,22,5,dark),
    screw(46,29,-158,7),screw(46,-14,-158,6),screw(-276,190,-161,7),
    atTilt(box(-359,172,0,13,176,191,6,dark),-.53),
    atTilt(box(-367,179,0,6,144,180,2,M.blackPlastic),-.53),
    box(-299,250,0,96,10,144,4,dark),box(-334,242,0,24,10,78,3,M.blackPlastic),
    atTilt(box(-402,107,0,12,16,96,4,powder('#970e15')),-.53));
  part('plate_bracket','Rear plate carrier','bodywork',carrier,[-.4,0,0],
    'Cast left-side hairpin stay, splash guard and registration plate holder at the rear tyre.','Steel and polymer',.7,b.rig.swingarm);
}
// Folded plate: every face keeps its own flat normal.
function facet(mesh) {
  mesh.geometry=mesh.geometry.toNonIndexed();
  mesh.geometry.setIndex([...Array(mesh.geometry.attributes.position.count).keys()]);
  mesh.geometry.computeVertexNormals();
  return mesh;
}
function atTilt(mesh,angle) { mesh.rotation.z=angle; return mesh; }

function sump(dark) {
  const pieces=[box(822,159,0,264,7,130,3,dark)];
  for(const s of [-1,1]) {
    pieces.push(plate(s<0?[[828,156],[930,156],[995,205],[985,254],[960,266],[820,184]]:[[668,156],[938,156],[995,205],[985,254],[965,263],
      [899,192],[735,193],[697,222]],s*82,7,dark),
      box(s<0?915:821,168,s*71,s<0?75:263,18,23,4,dark));
    for(const [x,y] of [[711,175],[783,175],[880,174],[943,201],[973,235]])
      if(s>0||x>885) pieces.push(screw(x,y,s*87));
  }
  return batch(...pieces);
}

export function buildBody(ctx) {
  const {part,colorIndex}=ctx, old=colorIndex===1;
  const paint=powder(old?'#a6a7a5':'#efefed'), dark=powder('#24272a');
  const trim=powder(old?'#ad8d7e':'#2357b0');
  const tail=old?powder('#3a3b3b',{roughness:.34}):new THREE.MeshStandardMaterial({color:0x8c8d8f,metalness:.42,roughness:.34});
  const flange=P.plate(P.roundedHull([[0,0,.048]]),.009,
    {holes:[{x:0,y:0,r:.023}],material:M.blackSteel,bevel:.001});
  flange.rotation.x=Math.PI/2;
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.047,.046,.078,32,1,true),M.blackSteel);
  const tank=tankCover(paint);
  const panels=[-1,1].map(s=>cheek(s,paint,trim,old,tank));
  part('tank','Fuel tank and sculpted cover','bodywork',batch(tank,lockCover(powder(old?'#8f908f':'#7d7b78',{roughness:.34})),at(flange,.780,.7485),at(neck,.780,.784)),
    [.12,.31,0],'Crowned tank cover with a scooped pocket below the badge and the grey ignition lock cover at its nose.','Painted polymer and steel',4.2);
  part('fuel_cap','Fuel filler cap','hardware',filler(),[0,.25,0],'Circular flush fuel filler.','Metal',.2);
  part('seat','Stepped saddle','bodywork',saddle(),[-.12,.28,0],'Dark upholstered rider and pillion saddle with raised rear pad.','Textured vinyl and foam',1.8);
  part('tail_cowl','Tail cowl','bodywork',cowl(tail),[-.35,.15,0],'Tapered rear body and side panel beneath the saddle.','Painted polymer',1.2);
  for(const s of [-1,1]) {
    part('side_panel_'+s,'Side shroud','bodywork',panels[s===1?1:0],[-.1,.12,s*.3],'Angular knee crease and fine colour accent beneath the saddle.','Painted polymer',.4);
    part('badge_'+s,'401 tank badge','bodywork',badge(s,old),[0,.1,s*.2],'Contrasting 401 model marking on the tank shoulder.','Polymer',.02);
  }
  part('belly_guard','Lower engine guard','bodywork',sump(dark),[0,-.2,0],'Low engine guard with raised side cheeks.','Polymer',.6);
  const red=powder('#9d1c20'), amber=powder('#d78322'), lens=powder('#b9bcb8');
  guards(ctx,old?dark:paint,dark,amber);
  part('tail_light','Rear lamp','electrical',batch(box(-95,786,0,49,26,146,11,dark),
    // Closes the mouth of the cowl above the lamp (estimate, no rear close-up photo).
    box(-99,813,0,20,32,118,3,dark),
    box(-119,786,0,12,17,132,5,red)),[-.2,.1,0],'Slim red rear lamp under the tail.','Lens and LEDs',.1);
  ctx.tailLight=V(-.126,.786,0);
  for(const s of [-1,1]) {
    const signal=batch(bead([[-61,784,s*53],[-73,759,s*80],[-83,752,s*140]],6,dark),
      box(-87,752,s*150,48,20,30,9,dark),box(-104,752,s*152,18,12,28,5,lens));
    part('rear_indicator_'+s,'Rear indicator','electrical',signal,[-.2,0,s*.2],'Compact rear turn indicator.','Lens and polymer',.05);
  }
}
