// Fixed panels within each animated segment share one indexed, vertex-coloured
// mesh. Dimensions below are mm. Profiles run along local Y, front is +X.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function profile(rows, n = 12) {
  const pos = [], idx = [];
  for (const [y, rx, rz, x = 0] of rows) {
    const start = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n;
      pos.push(x + rx * Math.sin(a), y, rz * Math.cos(a));
      const j = start + i, k = start + (i + 1) % n;
      if (start) idx.push(j - n, k - n, j, j, k - n, k);
    }
  }
  const last = pos.length / 3 - n;
  for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, last, last + i, last + i + 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const oval = (x, y, z, n = 10) => new T.SphereGeometry(1, n, 6).scale(x, y, z);
const box = (x, y, z) => new T.BoxGeometry(x, y, z);
const band = (y, r, h) => new T.CylinderGeometry(r, r, h, 12).translate(0, y, 0);
const ink = '#16191f', rubber = '#303542', edge = '#59606b', white = '#e6e5db', trim = '#939ba2';

// Warp a panel while keeping its seam on the underlying garment.
function bend(g, fn) {
  const pos = g.attributes.position;
  for(let i=0; i<pos.count; i++) {
    const [x,y,z] = fn(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i,x,y,z);
  }
  g.computeVertexNormals();
  return g;
}

export function buildGear(rider) {
  const { group, colors: C, meshes } = rider;
  const red = C.jersey, accent = C.accent;
  const fabric = rider._mat(0xaaaaaa, 0.96, 0, { vertexColors: true });
  const shell = rider._mat(0xbdbdbd, 0.55, 0, { vertexColors: true });
  const pieces = [];
  function add(color, geo, x = 0, y = 0, z = 0) {
    const c = new T.Color(color);
    const rgb = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    geo.deleteAttribute('uv');
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3));
    pieces.push(geo.translate(x, y, z));
  }
  // Share the same surface normals on either side of a colour break, but
  // duplicate the seam vertices to prevent interpolation across panels.
  function panels(rows, n, warp, paint) {
    const source = bend(profile(rows,n),warp);
    const {position, normal} = source.attributes;
    const batches = new Map();
    const edgeCount = 6*n*(rows.length-1);
    for(let i=0; i<source.index.count; i+=3) {
      const row = i < edgeCount ? Math.floor(i/(6*n)) : (i%6 ? rows.length-2 : 0);
      const color = paint(row,Math.floor(i/6)%n);
      if(!batches.has(color)) batches.set(color,{keys:new Map(),pos:[],norm:[],idx:[]});
      const {keys,pos,norm,idx} = batches.get(color);
      for(let j=i; j<i+3; j++) {
        const k = source.index.getX(j);
        if(!keys.has(k)) {
          keys.set(k,keys.size);
          pos.push(position.getX(k),position.getY(k),position.getZ(k));
          norm.push(normal.getX(k),normal.getY(k),normal.getZ(k));
        }
        idx.push(keys.get(k));
      }
    }
    for(const [color,{pos,norm,idx}] of batches) {
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
      g.setIndex(idx);
      add(color,g);
    }
  }
  function finish(name, material = fabric, parent = group) {
    const geo = mergeGeometries(pieces).scale(0.001, 0.001, 0.001);
    pieces.length = 0;
    const mesh = new T.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  const torso = rider.torsoG = new T.Group();
  torso.name = 'rider_torso';
  group.add(torso);
  panels([[0,94,134],[105,108,140],[133,102,132],[146,111,138],[160,106,135],
    [265,119,155],[385,132,180],[450,117,185],[493,100,152],[536,67,81]], 20,(x,y,z)=>[x,y,z], (row,i)=>
      row>3 && row<8 && Math.min(Math.abs(i-9.5),Math.abs(i-19.5),i+.5)<3 ? ink : red);
  add(ink, profile([[24,105,145],[101,115,148],[114,111,143]]));
  add(rubber, profile([[56,112,148],[82,117,151]]));
  // Articulated back plate, shoulder webbing and rib protection
  for (const s of [-1, 1]) {
    add(ink, oval(133,68,31).rotateX(-s*0.23), 0,442,s*113);

    add(ink, oval(77,80,74), 0,452,s*173);
    add(ink, box(12,178,34).rotateX(s*0.24), -115,376,110*s);
  }
  for (let i=0; i<3; i++) {
    add(rubber, profile([[0,20,73],[10,34,100],[45,39,112],[54,25,95]]), -102-i*4,107+i*45);
  }
  for (const s of [-1, 1]) {
    add(ink, profile([[210,27,84],[252,44,121],[407,42,147],[465,21,109]], 16), 110*s);
    add(rubber, profile([[245,29,86],[267,34,107],[414,34,126],[439,20,104]], 16), 124*s);
    if (s>0) {
      for (let i=0; i<3; i++) add(edge, box(10,6,74), 156,275+i*14);
      for (const z of [-1,1]) {
        add(ink, box(10,104,16).rotateX(z*.28),151,364,z*63);
        add(accent, box(10,55,8).rotateX(z*.28),156,372,z*61);
      }
    }
  }
  add(ink, profile([[490,127,148],[515,140,151],[534,122,135]]));
  add(ink, band(554,62,110));
  finish('rider_jersey', fabric, torso);
  // Race bib follows the back curvature, with a bright rim and a fixed rider ID.
  const bib = new T.PlaneGeometry(179,130,10,1);
  const p = bib.attributes.position;
  for(let i=0; i<p.count; i++) p.setZ(i, 161 - 0.001 * p.getX(i)**2);
  bib.computeVertexNormals();
  const number = new T.Mesh(bib.scale(.001,.001,.001), rider._numberMat(C));
  number.position.y = .353; number.rotation.y = -Math.PI/2;
  number.name = 'rider_back_number'; torso.add(number); meshes.push(number);
  add(C.pants, profile([[-94,65,112],[-70,115,148],[-29,131,160],[43,119,150],[78,101,135]],16));
  add(ink, profile([[28,125,155],[53,122,151]],16));
  add(red, box(7,14,55),-122,40);
  rider.hips = finish('rider_hips');

  rider.arms = [-1,1].map(side => {
    // Shoulder to elbow, then elbow to wrist, both along +Y.
    const stripes = [ink,ink,ink,red,ink,accent,red,red,red,red,red,ink,rubber,rubber,rubber];
    panels([[-213,25,25],[-189,68,60],[-154,81,79],[-105,79,77],[-65,74,70],
      [-30,68,66],[-18,67,65],[19,60,55],[35,64,59],[49,59,57],[68,65,57],
      [86,59,57],[108,62,61],[151,67,66],[190,53,52],[212,23,22]],16,
      (x,y,z)=>[x,y+side*z*.22,z],row=>stripes[row]);
    const upper = finish('rider_upper_arm');
    add(rubber, profile([[-151,54,55],[-104,65,65],[-51,62,62],[-32,57,58]]));
    add(accent, profile([[-32,57,58],[-19,56,57]]));
    add(red, profile([[-19,56,57],[-9,54,54],[48,46,46],[55,49,47],[66,44,43],[85,41,40]]));
    add(ink, profile([[69,46,46],[88,45,46],[96,41,43],[138,39,40],[154,32,34]]));
    add(rubber, band(114,44,30));
    add(accent, band(100,45,4));
    add(red, band(130,44,7));
    const fore = finish('rider_forearm');
    // Origin at the bar axis. Palm through wrist, separate curled fingers,
    // metacarpal impact pads, thumb opposed to the index finger.
    add(ink, oval(55,28,48,14),-29,23);
    add(ink, oval(39,35,39),-63,20);
    add(red, oval(44,14,44,14),-29,42);
    add(ink, oval(27,8,36),-33,51);
    for (let i=0; i<2; i++) add(white, box(6,3,33).rotateY(-side*.36),-39+i*11,58);
    for (let i=0; i<4; i++) {
      const z = side*(i-1.5)*22;
      add(ink, new T.TorusGeometry(26,11.8,7,13,4.35).rotateZ(-2.01),0,0,z);
      add(rubber, oval(17,9,10),8,34,z);
      add(red, oval(6,11,9),31,11,z);
      add(edge, oval(13,4,8),8,41,z);
    }
    add(ink, oval(31,16,16).rotateZ(-.91),-24,-4,-side*39);
    add(rubber, oval(21,12,14),-5,-23,-side*39);
    const hand = finish('rider_glove');
    return {side, upper, fore, hand};
  });

  rider.legs = [-1,1].map(side => {
    const stripe = [C.pants,ink,red,red,accent,ink,red,ink,C.pants,C.pants,C.pants,C.pants];
    panels([[-260,48,61],[-207,106,97],[-160,108,95],[-120,107,93],[-24,102,84],
      [-11,102,84],[8,99,83],[71,86,79],[88,91,82],[107,81,73],[178,76,71],[240,61,62]],20,
      (x,y,z)=>[x,y+.32*x,z], (row,i)=>{
        const arc = Math.abs((i+.5)-(side>0?0:10));
        const outer = Math.min(arc,20-arc);
        return outer<2 ? stripe[row] : outer<3 && row>0 && row<8 ? ink : C.pants;
      });
    const thigh = finish('rider_thigh');
    add(ink, oval(87,86,83));
    add(rubber, oval(48,84,71),48);
    add(trim, new T.CylinderGeometry(23,23,11,12).rotateX(Math.PI/2),0,0,-side*82);
    const kneeCup = finish('rider_knee_cup',shell);
    // Shaft local +Y runs up the shin so +X faces forward on either side.
    add(ink, profile([[-220,58,53],[-80,65,59],[125,80,74],[241,66,68]]));
    add(white, profile([[-218,56,55],[-155,68,59],[13,76,65],[111,80,76],[141,78,77]]));
    add(ink, band(130,82,27));
    add(rubber, oval(24,152,59),59,-8);
    add(white, oval(21,135,54),68,4);
    for(let i=0; i<3; i++) {
      add(ink, band(-145+i*92,71+i*6,27).scale(1,1,.93));
      add(trim, box(49,16,13),5,-145+i*92,side*(66+6*i));
    }
    const shaft = finish('rider_boot_shaft',shell);
    add(white, profile([[-50,144,61,70],[-5,151,60,73],[22,130,57,62],[56,81,54,12],[84,59,48,0]],18));
    add(ink, profile([[-70,144,61,70],[-62,152,64,70],[-44,151,64,70]],18));
    add(rubber, profile([[-47,65,54,164],[-15,69,55,163],[13,56,51,158],[23,40,44,152]]));
    add(trim, box(12,9,65),216,-39);
    add(ink, oval(67,50,56),-15,-2);
    const foot = finish('rider_boot_foot',shell);
    return {side, thigh, kneeCup, shaft, foot};
  });

  const head = rider.head = new T.Group();
  head.name = 'rider_head'; group.add(head);
  // The lower shell sweeps from the occiput into the chin guard.
  add(ink, profile([[-138,147,94,58],[-122,169,112,46],[-105,176,124,39]],24));
  panels([[-123,171,114,46],[-105,179,125,32],[-91,183,132,28],[-65,174,138,19],
    [-58,171,139,17],[-25,157,140,-5],[39,157,141,-9],[84,143,130,-9],[119,116,110,-12],
    [141,72,72,-12],[151,31,34,-9]],32,(x,y,z)=>[x,y-.061*x*(y<-40?1:0),z],(row,i)=>{
      if(row===1 || row===2) return red;
      if(row===3) return ink;
      if(row<6) return white;
      const arc = Math.abs(i-23.5);
      if(arc < 2) return red;
      if(arc < 3 || (row===7 && arc < 6)) return ink;
      return white;
    });
  add(ink, profile([[-15,164,145,-8],[27,164,146,-8]],28));
  add(red, profile([[-8,167,147,-8],[20,167,148,-8]],28));
  // Moulded air intake, grille and lower lip
  add(ink, profile([[-123,13,35,206],[-102,16,56,205],[-72,18,42,188],[-58,14,28,178]]));
  for(let i=0; i<3; i++) add(edge,box(12,5,51-5*i).rotateZ(.45),216-i*5,-105+13*i);
  // A peaked blade with arched cross-section and a dark underside.
  for(const [color,h] of [[ink,0],[red,7]]) {
    add(color,bend(profile([[22,8,142],[68,9,148],[147,9,130],[212,7,111],[254,5,80],[266,3,44]],24).rotateZ(-Math.PI/2),
      (x,y,z)=>[x,y+88+h+x*.13-z*z*.00235,z]));
  }
  for(const s of [-1,1]) {
    add(ink, oval(32,15,12).rotateZ(.52),41,53,s*133);
    add(trim, oval(10,10,7),42,53,s*141);


    add(white, box(15,24,7).rotateZ(-.31),10,6,s*148);
    add(ink, oval(46,8,13).rotateZ(.24).rotateY(s*.25),78,-57,s*122);
  }
  add(ink,box(12,33,45),-174,5);
  for(const z of [-1,1]) add(edge,box(8,28,5),-180,5,z*13);
  // Wrap goggle foam, frame and mirror lens around the face. The lower
  // centre is cut high to clear the bridge of the nose.
  const goggle = (color,x,w,h) => {
    const plate = profile([[-w,11,h*.56],[-w+20,14,h],[0,14,h],[w-20,14,h],[w,11,h*.56]],12);
    add(color,bend(plate.rotateX(Math.PI/2),(a,b,z)=>
      [x+a-.0047*z*z,5+b+Math.max(0,1-Math.abs(z)/32)*Math.max(0,-b)*.48,z]));
  };
  goggle(ink,159,127,52);
  goggle(white,170,119,46);
  finish('helmet_shell',shell,head);
  goggle('#ea8e30',176,111,38);
  finish('goggle_lens',rider._mat(0xffffff,.16,.53,{vertexColors:true}),head);
  rider.firstPerson = false;
  // The chin camera sits behind the shoulders. Keep the forearms visible
  // all the way from the lower frame edge through the cuffs.
  rider.fpHide = [head, torso, rider.hips, ...rider.arms.map(a=>a.upper)];
}
