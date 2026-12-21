// Optional cosmetic builds. Dimensions and finishes are visual estimates.
import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic, decal } from '../../core/materials.js';
import { at, batch } from './layout.js';

export function splitFinish(mesh, front, track) {
  // One material so a workshop override replaces both colours and reset
  // restores them together. Duplicate boundary vertices for a sharp split.
  const source = mesh.geometry;
  const geo = mesh.geometry = source.index ? source.toNonIndexed() : source;
  if (source !== geo) source.dispose();
  const pos = geo.attributes.position;
  const rgb = new Float32Array(pos.count * 3);
  const red = new THREE.Color('#ec2430'), silver = new THREE.Color('#d7d9de');
  for (let i = 0; i < pos.count; i += 3) {
    let d = 0;
    for (let j = i; j < i + 3; j++) {
      const x = pos.getX(j), y = pos.getY(j);
      d += track ? -y : front ? -x - y : y - x;
    }
    const color = d > 0 ? red : silver;
    for (let j = i; j < i + 3; j++) color.toArray(rgb, 3 * j);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  mesh.material.color.set(0xffffff);
  mesh.material.vertexColors = true;
}

export function axleSliders(front, node, part) {
  const z = front ? .137 : .15;
  const pieces = [];
  for (const sign of [-1, 1]) {
    const puck = P.lathe([[.007,0],[.021,0],[.026,.006],[.026,.022],[.021,.028],
      [.011,.028],[.011,.021],[.007,.021],[.007,0]],{material:plastic('#de172a'),segments:24});
    puck.rotation.x = sign * Math.PI / 2;
    pieces.push(at(puck,0,0,z*sign), P.tube([[0,0,z*sign],[0,0,(z+.023)*sign]],.008,{material:M.blackSteel}));
  }
  const sliders = batch(...pieces);
  sliders.position.copy(node.position);
  part((front?'front':'rear')+'_sliders',(front?'Front':'Rear')+' axle sliders',front?'front':'rear',
    sliders,[0,-.2,.36],'Red protective pucks on the ends of the axle.','Polymer and steel',.12,node.parent);
}

export function angularMirror() {
  const outline = P.filletPolygon([[-.074,-.005],[-.046,-.032],[.038,-.036],
    [.07,-.009],[.055,.024],[-.032,.04]],.009,3);
  const body = P.plate(outline,.021,{material:M.blackPlastic,bevel:.003});
  const glass = P.plate(outline,.002,{material:M.chrome,bevel:.0005});
  glass.scale.set(.91,.85,1);
  glass.position.z = -.011;
  const head = new THREE.Group().add(body,glass);
  head.rotation.y = Math.PI/2 - .23;
  return new THREE.Group().add(
    P.bentTube([[0,0,0],[0,.048,0],[-.02,.108,.103]],.007,{material:M.blackSteel,bendRadius:.012}),
    at(head,-.029,.117,.13));
}

export function numberBoard(ctx) {
  const outline = P.filletPolygon([[-.091,-.122],[.091,-.122],[.127,.075],
    [.098,.122],[-.098,.122],[-.127,.075]],.014,4);
  const face = P.plate(outline,.006,{material:plastic(ctx.C.accent),bevel:.001});
  face.scale.set(.96,.96,1);
  face.position.z = .004;
  const board = new THREE.Group().add(P.plate(outline,.006,{material:plastic(ctx.C.secondary)}),face);
  for (const sign of [-1,1]) {
    board.add(at(P.roundedBox(.023,.026,.008,.002,{material:M.rubber}),sign*.089,.064,-.006));
  }
  if (typeof document !== 'undefined') {
    const ink = decal((c,w,h)=>{
      c.fillStyle = '#ee2031';
      c.font = 'italic 900 126px sans-serif';
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      c.fillText('610',w/2,h/2,w*.93);
    },{width:256,height:160,key:'sm610:numberBoard'});
    board.add(at(new THREE.Mesh(new THREE.PlaneGeometry(.193,.12),ink),0,0,.008));
  }
  board.rotation.order = 'ZYX';
  board.rotation.set(0,Math.PI/2,.47);
  ctx.part('numberBoard','Front number board','bodywork',at(board,1.203,1.04),[.47,.22,0],
    'White-edged track board carrying the model designation.','Polypropylene',.27,ctx.steered);
}

export function pistonGraphic() {
  if (typeof document === 'undefined') return null;
  return decal((c,w,h)=>{
    c.translate(w/2,h/2);
    const ink='#151619', paper='#fafafa';
    const disk=(x,y,r,color)=>{
      c.fillStyle=color;
      c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
    };
    for (const sign of [-1,1]) {
      c.save();
      c.rotate(sign*.83);
      c.fillStyle=ink;
      c.fillRect(-7,-41,14,92);
      c.fillRect(-18,-66,36,32);
      c.fillStyle=paper;
      c.fillRect(-14,-62,28,5);
      c.fillRect(-14,-53,28,15);
      c.fillRect(-3,-40,6,92);
      disk(0,51,13,ink);
      disk(0,51,9,paper);
      disk(0,51,5,ink);
      c.restore();
    }
    disk(0,-6,36,ink);
    disk(0,-6,31,paper);
    c.fillStyle=ink; c.fillRect(-20,11,40,22);
    c.fillStyle=paper; c.fillRect(-16,10,32,19);
    for(const sign of [-1,1]) {
      disk(sign*14,2,9,ink);
      c.fillRect(sign*6-2,22,4,8);
    }
    disk(0,15,4,ink);
  },{width:144,height:144,key:'sm610:crossedPistons'});
}

// Ring coordinates are (half width, height, forward offset) in the lamp plane.
// Two hard creases frame a recessed pair of vertically stacked optics.
export function roadMask() {
  const rim = [[0,.143,-.035],[.099,.123,-.054],[.131,.092,-.069],
    [.122,-.019,-.064],[.085,-.081,-.034],[.034,-.122,.013],[0,-.125,.023]];
  const brow = [[0,.071,.034],[.069,.063,.029],[.092,.047,.016],
    [.082,-.022,.014],[.064,-.064,.017],[.031,-.084,.022],[0,-.089,.028]];
  const opening = [[0,.046,0],[.054,.046,0],[.064,.038,0],
    [.061,-.018,0],[.055,-.047,0],[.026,-.048,0],[0,-.048,0]];
  const positions=[];
  for(const sign of [-1,1]) {
    const rings=[rim.map(([z,y,x])=>[.92*z,.95*y,x-.054]),rim,brow,opening];
    const point=([z,y,x])=>[x,y,sign*z];
    for(let i=1;i<rings.length;i++) for(let j=1;j<rim.length;j++) {
      const a=rings[i-1], b=rings[i];
      for(const v of [a[j-1],a[j],b[j],b[j],b[j-1],a[j-1]]) positions.push(...point(v));
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.computeVertexNormals();
  const cowl=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    color:0x212932,roughness:.36,side:THREE.DoubleSide,
  }));
  cowl.name='facetedMask';
  const unit=new THREE.Group();
  unit.add(at(P.roundedBox(.053,.102,.136,.011,{material:M.blackPlastic}),-.026,0));
  const lens=new THREE.MeshStandardMaterial({color:0xd9e6ef,emissive:0x626e74,roughness:.16});
  for(const sign of [-1,1]) {
    const w=sign>0 ? .114 : .103;
    unit.add(at(P.roundedBox(.01,.038,w,.004,{material:lens,name:'lampLens'}),.003,sign*.023));
  }
  for(const item of [cowl,unit]) {
    item.position.set(1.236,1.045,0);
    item.rotation.z=.47;
  }
  return {cowl,unit};
}
