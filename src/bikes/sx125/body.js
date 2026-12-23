import * as THREE from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { mk } from '../xr650r/util.js';
import { panelShell } from '../xr650r/surf.js';

import { graphics } from './body-art.js';
import { at, V } from './layout.js';

// Original geometry and artwork, in bike coordinates (x forward).
export function buildBody(ctx) {
  const { b, part, colorIndex = 0 } = ctx;
  const rally = colorIndex === 1;
  const body = plastic(rally ? '#f5f5f3' : '#17191b', { gloss:true });
  const red = plastic('#e51c2a', { gloss:true });
  const black = plastic('#151619', { roughness:.5 });
  const seatMat = new THREE.MeshStandardMaterial({color:0x151619, roughness:.85});
  const add = (id,name,obj,exp,desc,group='bodywork',parent=b.root) => part(id,name,group,obj,exp,desc,'Moulded polymer',.3,parent);
  const loft = (sections,material) => P.loft(sections,{material,samples:48,ring:40,capLength:[.012,.012]});
  const tank = loft([
    {pos:[.57,.82,0],w:.14,top:.03,bottom:.035}, {pos:[.645,.823,0],w:.165,top:.04,bottom:.04},
    {pos:[.72,.844,0],w:.176,top:.046,bottom:.057}, {pos:[.787,.878,0],w:.20,top:.05,bottom:.073},
    {pos:[.87,.91,0],w:.25,top:.065,bottom:.09}, {pos:[1.00,.92,0],w:.16,top:.045,bottom:.06}
  ],black);
  const cap=P.lathe([[0,0],[.03,0],[.032,.006],[.030,.0115],[.023,.0125],[.0215,.0095],[0,.0095]],{material:M.blackPlastic,segments:32});
  // Finger bar and lock flap, simplified from the factory cockpit photo.
  cap.add(at(P.roundedBox(.012,.006,.041,.003,{material:black}),0,.0105),at(P.roundedBox(.015,.004,.013,.002,{material:M.darkSteel}),-.011,.0105));
  cap.position.set(.88,.982,0); add('fuelCap','Fuel cap',cap,[0,.7,0],'Tank filler cap.','fuel');
  // Raised filler seat with an annular lip and central seal.
  const seal=at(P.lathe([[0,0],[.023,0],[.023,.008],[0,.008]],{material:M.rubber}),.88,.974);
  const neck=P.lathe([[.021,.963],[.037,.963],[.034,.977],[.029,.982],[.021,.982],[.021,.963]],{material:black});
  neck.position.x=.88;
  tank.add(neck,seal);
  add('fuel_tank','Fuel tank',tank,[0,.6,0],'Narrow tank under the shrouds.','fuel');
  const seat=loft([
    {pos:[.045,.944,0],w:.125,top:.015,bottom:.019},
    {pos:[.142,.935,0],w:.193,top:.018,bottom:.034},
    {pos:[.36,.898,0],w:.21,top:.024,bottom:.052},
    {pos:[.575,.853,0],w:.19,top:.028,bottom:.045},
    {pos:[.655,.859,0],w:.171,top:.023,bottom:.041},
    {pos:[.74,.899,0],w:.15,top:.025,bottom:.037},
    {pos:[.777,.932,0],w:.124,top:.009,bottom:.026}
  ],seatMat);
  // Red side bands under a black centre panel, as in the factory cockpit photo.
  const pad=[
    {pos:[.047,.952,0],w:.124,top:.009,bottom:.009},
    {pos:[.142,.946,0],w:.194,top:.012,bottom:.013},
    {pos:[.36,.912,0],w:.212,top:.014,bottom:.023},
    {pos:[.575,.870,0],w:.195,top:.013,bottom:.043},
    {pos:[.655,.874,0],w:.176,top:.014,bottom:.042},
    {pos:[.74,.909,0],w:.157,top:.019,bottom:.031},
    {pos:[.778,.934,0],w:.132,top:.012,bottom:.017}
  ];
  const cover=loft(pad.map(s=>({...s,top:s.top-.002})),new THREE.MeshStandardMaterial({color:0xe51b26,roughness:.82}));
  const centre=loft(pad.map(s=>({...s,w:s.w*.66,bottom:.004,nTop:5})),seatMat);
  seat.add(cover,centre);
  add('seat','Seat',seat,[-.1,.55,0],'Dished two-tone saddle with 880 mm rider height.');
  const rear=P.shell([[.19,.924,0],[.065,.947,0],[-.06,.966,0],[-.16,.983,0],[-.232,.994,0]],{width:[.17,.196,.165,.112,.026],thickness:.004,crown:[.014,.013,.011,.008,.003],lip:[.018,.018,.018,.014,.004],material:body,samples:36,across:12});
  rear.add(at(P.roundedBox(.090,.040,.070,.009,{material:black}),-.150,.950));
  add('rearFender','Rear fender',rear,[-.35,.3,0],'Pointed rear mudguard.');
  // The factory photos show the black mudguard satin, not mirror glossy.
  const guardSkin=rally?body:plastic('#17191b',{roughness:.46});
  const front=P.shell([[1.084,.789,0],[1.176,.834,0],[1.278,.878,0],[1.40,.876,0],[1.487,.861,0],[1.626,.785,0]],{width:[.08,.12,.161,.142,.108,.022],thickness:.003,crown:[.017,.017,.016,.013,.010,.003],lip:[.014,.014,.014,.012,.009,.002],material:guardSkin,samples:40,across:14});
  const satin=plastic('#2c2d2f',{roughness:.5});
  for(const s of [-1,1]) {
    const side=s<0?'left':'right', art=graphics(s,rally);
    const panel=(name,outline,z,material=body,center=null)=>mk(panelShell(outline,z,{
      thickness:.0026,roll:.0036,flange:.008,side:s,samples:72,rings:7,center
    }),material,name);
    const mount=(obj,x,y,z,inner)=>{
      obj.add(P.tube([[x,y,s*inner],[x,y,s*(z-.001)]],.009,{material:black}));
      const bolt=at(P.bolt({d:.006,len:.014,head:'flange',material:M.blackSteel}),x,y,s*(z+.001));
      if(s<0)bolt.rotation.y=Math.PI;
      obj.add(bolt);
    };
    const z=(x,y)=>.146+.028*(x-.77)-.22*Math.abs(y-.95+.33*(x-.8))+.09*Math.max(0,x-1.05);
    const blade=panel('upperBlade',[[.764,.955],[.93,.956],[.977,.938],[1.137,.855],[1.155,.806],[1.092,.792],[.838,.874]],z);
    art.blade(blade);
    mount(blade,.837,.913,z(.837,.913),.105);
    const lowerZ=(x,y)=>.148+.018*(x-.7)-.26*Math.abs(y-.769+.145*(x-.96))+.085*Math.max(0,x-1.04);
    const scoop=panel('lowerScoop',[[.686,.768],[.773,.804],[.886,.789],[.973,.847],[1.122,.793],[1.195,.686],[1.048,.713],[.937,.68]],lowerZ,body,[.972,.755]);
    art.scoop(scoop);
    mount(scoop,.775,.762,lowerZ(.775,.762),.117);
    const knee=panel('tankTrim',[[.507,.811],[.665,.828],[.776,.945],[.858,.996],[.930,.998],[.966,.940],[.978,.888],[.826,.842],[.626,.77]],(x,y)=>.123+.015*(x-.55)-.10*Math.abs(y-.84)-.38*Math.max(0,y-.93),satin,[.68,.815]);
    // Top half of the tank cover. It closes the space between the knee panels and the filler, as in
    // the cockpit photo, with a round opening for the flush cap. Heights follow the knee panel edge.
    const crest=[[.776,.945],[.858,.996],[.930,.998],[.958,.955]], stations=[.786,.802,.820];
    for(let i=0;i<=14;i++)stations.push(.88-.045*Math.cos(Math.PI*i/14));
    stations.push(.934,.946,.956);
    const lid=stations.map(x=>{
      const i=crest.findIndex(p=>p[0]>=x), [a,c]=[crest[i-1],crest[i]];
      const y=a[1]+(c[1]-a[1])*(x-a[0])/(c[0]-a[0])-.0015;
      const edge=.123+.015*(x-.55)-.10*Math.abs(y-.84)-.38*Math.max(0,y-.93)-.0015;
      const hole=Math.sqrt(Math.max(0,.045**2-(x-.88)**2));
      const row=[0,.12,.3,.5,.7,.86,1].map(t=>{
        const q=hole+(edge-hole)*t;
        return V(x,y+.004*(1-(q/edge)**2),s*q);
      });
      row.unshift(V(x,row[0].y-(hole>.001?.018:0),s*hole));
      return row;
    });
    const lidMesh=new THREE.Mesh(new P.GeoBuilder().grid(lid,{flip:s>0}).build(),satin);
    lidMesh.name='tankCoverTop';
    blade.add(scoop,knee,lidMesh);
    add(`radiatorShroud_${side}`,`Radiator shroud (${side})`,blade,[.12,.3,s*.35],'Split radiator scoop and knee pad with SX graphics.');
    const tz=(x,y)=>.122+.075*x-.22*Math.max(0,y-.9);
    const tail=panel('tailPanel',[[-.206,.982],[.044,.951],[.350,.648],[.296,.622],[.176,.690],[.076,.776],[.006,.872],[-.075,.914],[-.168,.944]],tz,body,[.005,.925]);
    art.tail(tail);
    mount(tail,.106,.874,tz(.106,.874),.084);
    add(`tailPanel_${side}`,`Tail panel (${side})`,tail,[-.2,.25,s*.35],'Swept tail side panel.');
    const iz=(x,y)=>.129-.07*Math.abs(y-.879+.14*x);
    const insert=panel('sidePanel',[[.027,.937],[.209,.913],[.53,.816],[.742,.857],[.692,.8],[.541,.678],[.434,.655],[.352,.652],[.262,.692]],iz,black,[.425,.705]);
    mount(insert,.334,.819,iz(.334,.819),.085);
    mount(insert,.553,.78,iz(.553,.78),.083);
    const ridge=panel('intakeLip',[[.112,.89],[.368,.838],[.592,.806],[.697,.838],[.54,.73],[.325,.769]],(x,y)=>iz(x,y)+.006,satin,[.535,.76]);
    insert.add(ridge);
    add(`sidePanel_${side}`,`Side panel (${side})`,insert,[-.1,.2,s*.3],'Black airbox cover.');
    const wing=panel('fenderRib',[[1.21,.85],[1.257,.879],[1.44,.862],[1.500,.845],[1.299,.814],[1.215,.805]],(x,y)=>.071-.30*Math.max(0,x-1.39)-.11*Math.abs(y-.842));
    art.mud(wing);
    front.add(wing,P.tube([[1.176,.826,s*.039],[1.176,.849,s*.039]],.01,{material:black}));
  }
  // Factory engine guard 865990: a black channel around the lower frame tubes. Photo estimate.
  const guard=P.shell([[.628,.259,0],[.730,.259,0],[.822,.264,0],[.893,.297,0],[.934,.352,0],[.946,.402,0]],{
    width:[.212,.214,.216,.216,.212,.206],center:[.74,.46,0],thickness:.0035,crown:.004,
    lip:[.014,.022,.062,.090,.070,.034],lipWidth:.15,material:black,samples:36,across:22});
  for(const s of [-1,1])for(const x of [.665,.790]) {
    const screw=P.bolt({d:.006,len:.012,head:'flange',material:M.blackSteel});
    screw.position.set(x,.2525,s*.062); screw.rotation.x=Math.PI/2; guard.add(screw);
  }
  add('engine_guard','Engine guard',guard,[.12,-.24,0],'Black under-engine guard on the lower frame tubes. Outline is a photo estimate.');
  add('frontFender','Front fender',front,[.35,.2,0],'High pointed supermoto front mudguard.','bodywork',ctx.steered);
  // Mask, plate and lamp contours are estimates from the 2021 side and 2025 front photos.
  const maskOut=[[-.050,1.150],[0,1.155],[.050,1.150],[.094,1.088],[.138,1.008],[.112,.965],[.088,.898],[.050,.884],[0,.881],[-.050,.884],[-.088,.898],[-.112,.965],[-.138,1.008],[-.094,1.088]];
  const maskX=(u,v)=>1.193-.615*(v-1.025)-.31*Math.abs(u);
  const face=(outline,lift,center,flange=.004)=>{
    const geo=panelShell(outline,(u,v)=>maskX(u,v)+lift,{thickness:.003,roll:.003,flange,samples:56,rings:7,center});
    geo.rotateY(Math.PI/2);
    return geo;
  };
  const mask=mk(face(maskOut,0,[0,1.02],.018),black,'headlightMask');
  mask.add(mk(face([[-.044,1.146],[0,1.151],[.044,1.146],[.080,1.086],[.106,1.018],[.050,1.008],[0,1.004],[-.050,1.008],[-.106,1.018],[-.080,1.086]],.0045,[0,1.07]),
    plastic('#f1f1ee',{gloss:true}),'numberPlate'));
  for(const s of [-1,1]) {
    const band=[[.049,1.146],[.092,1.087],[.133,1.012],[.110,1.013],[.084,1.082],[.047,1.138]].map(([u,v])=>[u*s,v]);
    mask.add(mk(face(band,.0052,[.088*s,1.077]),red,'plateEdge'),
      P.tube([[1.128,1.093,s*.070],[1.1255,1.090,s*.070]],.010,{material:black}),
      P.tube([[1.184,.995,s*.090],[1.181,.997,s*.090]],.010,{material:black}));
  }
  add('headlightMask','Headlight mask',mask,[.4,.2,0],'Angular steering-mounted lamp mask with number-plate field.','bodywork',ctx.steered);
  const hl=P.headlight({shape:'rect',w:.158,h:.104,depth:.074,shellMaterial:M.blackPlastic,bezelMaterial:black}); hl.position.set(1.239,.950,0); hl.rotation.z=.55;
  // Taper the lamp to the shield outline seen from the front.
  hl.traverse(o=>{
    if(!o.isMesh)return;
    const p=o.geometry.attributes.position;
    for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)*Math.min(1,1+5.2*Math.min(0,p.getY(i)-.004)));
    p.needsUpdate=true;
    o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox();
  });
  add('headlight','Headlight',hl,[.45,.15,0],'Road headlamp and clear lens.','electrical',ctx.steered); ctx.headlight=new THREE.Vector3(1.239,.950,0);
  const tl=P.tailLight({w:.084,h:.040,d:.054}); tl.position.set(-.186,.938,0); add('tailLight','Tail light',tl,[-.4,.2,0],'Rear brake and tail lamp.','electrical'); ctx.tailLight=new THREE.Vector3(-.186,.938,0);
  const bracket=P.shell([[-.105,.924,0],[-.195,.899,0],[-.272,.835,0],[-.327,.745,0],[-.360,.676,0]],{width:[.055,.062,.080,.115,.140],thickness:.005,crown:.004,lip:.010,material:black,samples:24,across:10});
  add('tailTidy','Number plate holder',bracket,[-.5,.1,0],'Downturned plate bracket.','electrical');
  const signalLens=new THREE.MeshStandardMaterial({color:0xb4b6b8,roughness:.14});
  const bulbAmber=new THREE.MeshStandardMaterial({color:0xe8841e,roughness:.3});
  for(const s of [-1,1]) for(const front of [true,false]) {
    const g=P.turnSignal({facing:front?'front':'rear',stalk:front ? .080 : .105,dia:.033});
    g.position.set(front?1.176:-.240,front?.972:.868,s*(front ? .092 : .030));
    if(s<0)g.rotation.x=Math.PI;
    // Slim black body behind a clear lens with an amber bulb. Shape and tint are photo estimates.
    g.getObjectByName('head').scale.set(1.1,.72,1);
    g.getObjectByName('lens').material=signalLens;
    g.getObjectByName('head').add(at(P.lathe([[0,.003],[.004,.0015],[.0055,-.002],[.0055,-.006]],{axis:'x',material:bulbAmber,segments:12}),.0195,0));
    add(`indicator_${front?'front':'rear'}_${s<0?'left':'right'}`,'Indicator',g,[0,.15,s*.3],'Clear-lens indicator with amber bulb on a flexible stalk.','electrical',front?ctx.steered:b.root);
  }
}
