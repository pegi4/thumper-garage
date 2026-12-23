import { T,M,P,group,rad,sides,polar,rod,disc,box,bolt,plate,turn,put,tube } from '../tomos_apn6/kit.js';
import { badge } from './body.js';
import { withFinish } from '../../core/materials.js';

// Separate satin case paint, graphite casting and heat-resistant lacquer.
// The garage floor reflects almost black under the right side of the engine.
const satin=(color,metalness,roughness,finish)=>withFinish(
  new T.MeshStandardMaterial({color,metalness,roughness}),finish);
const casePaint=satin(0x34363b,.39,.39,'castDark');
const finPaint=satin(0x393a3c,.46,.48,'castDark');
// Raised lettering, rubbed a little brighter than the paint around it.
const letterPaint=satin(0x5f6166,.5,.36,'castDark');
const stovePaint=satin(0x363539,.35,.47,'sooty');

const angle=30, axis=[Math.cos(angle*rad),Math.sin(angle*rad)];
const L=90, R=21.5;

function crankTrain({part,node,model}) {
  const r=model.rig;
  Object.assign(model.engineParams,{stroke:.043,rodLength:L/1000,valveLiftIn:0,valveLiftEx:0});
  model.engineParams.cylinderAxis.set(...axis,0);
  r.crank=node('crank',r.engine);
  r.conrod=node('conrod',r.engine);
  r.piston=node('piston',r.engine,[axis[0]*(L+R),axis[1]*(L+R),0]);
  const crank=part('crankshaft','Crankshaft','engine',[0,-157,0],'Full-circle webs and pressed crankpin. 43 mm stroke.',r.crank,'Steel');
  for(const s of sides) {
    disc(crank,M.steel,0,0,s*15,34,16,36);
    disc(crank,M.steel,0,0,s*46,8.5,48);
  }
  disc(crank,M.steel,...polar(R,angle),8,42);
  const conrod=part('conrod','Connecting rod','engine',[0,-98,0],'90 mm between centres (estimated).',r.conrod,'Steel','223421');
  plate(conrod,M.steel,[[-8,4],[8,4],[5,L],[-5,L]],0,8,2,2);
  for(const [y,outer,inner] of [[0,14,8],[L,10,6]]) turn(conrod,M.steel,[[inner,-6],[outer,-6],[outer,6],[inner,6]],[0,y,0]);
  const piston=part('piston','Windowed piston','engine',[58,-70,0],'Twin skirt windows feed the transfers. Two compression rings.',r.piston,'Aluminium','38 × 43 mm');
  const skirt=group(piston,[0,0,0],angle);
  turn(skirt,M.castAlu,[[15,-6],[18.9,-6],[18.9,19],[18.8,21],[0,22],[0,16],[15,16]],undefined,'x');
  // Open the two 7 × 13 mm transfer windows on the intake side.
  for(const [start,end] of [[34,326],[-10,10]]) {
    put(skirt,P.lathe([[15,-19],[18.9,-19],[18.9,-6],[15,-6]],{axis:'x',segments:32,
      closed:true,phiStart:(start+180)*rad,phiLength:(end-start)*rad,capEnds:true,material:M.castAlu}));
  }
  turn(skirt,M.castAlu,[[15,-30],[18.9,-30],[18.9,-19],[15,-19]],undefined,'x');
  const rings=part('piston_rings','Piston rings','engine',[120,-49,0],'Two compression rings seal the piston against the bore.',r.piston);
  for(const x of [11,16]) turn(group(rings,[0,0,0],angle),M.darkSteel,[[18,x],[19,x],[19,x+1.6],[18,x+1.6]],undefined,'x');
  const pin=part('wrist_pin','Gudgeon pin','engine',[57,-70,85],'Hollow floating pin.',r.piston);
  turn(pin,M.steel,[[4,-18],[6,-18],[6,18],[4,18]]);
  const rotor=part('magneto_rotor','Magneto flywheel','electrical',[0,-145,-218],'Crank-driven flywheel and magneto drum.',r.crank);
  turn(rotor,M.steel,[[8,-68],[47,-68],[47,-42],[43,-42],[43,-63],[8,-63]]);
  for(let i=0;i<4;i++) box(group(rotor,[0,0,0],90*i),M.magnet,[0,39,-53],[24,5,16],1);
  const stator=part('stator','Lighting & ignition coils','electrical',[0,-148,-139],'Stationary coils inside the magneto.',r.engine,'Copper');
  for(const s of sides) box(stator,M.copperWinding,[0,s*25,-52],[45,16,17],6);
}

function transmission({model,part,node,ticks}) {
  const r=model.rig;
  const counter=node('countershaft',r.engine,[-61,0,0]);
  const output=node('mainshaft',r.engine,[-118,0,0]);
  const bearing=node('freewheel',r.engine,[-61,0,0]);
  const drum=r.clutchBasket=node('clutchBasket',r.engine);
  const high=node('secondClutch',r.engine);
  const main=part('mainshaft','Output shaft','drivetrain',[-211,-111,-125],
    'Carries the final reduction gear and the chain sprocket.',output);
  const shaft=part('countershaft','Countershaft','drivetrain',[-133,-111,150],
    'First speed runs on a one-way coupling so it can overrun in second.',counter);
  disc(main,M.steel,0,0,-12,7.5,113);
  disc(shaft,M.steel,0,0,6,6,79);
  function cog(id,title,count,sum,spacing,z,pivot,offset,phase) {
    const item=part(id,title,'drivetrain',offset,count+' teeth. Centre spacing and module estimated from case proportions.',pivot,'Steel');
    const {outline}=P.gearOutline(count,2*spacing/sum,{flankPts:2});
    const mesh=plate(item,M.steel,outline,z,9,0,0,[{x:0,y:0,r:count===11?5:count===72?7.5:8,n:24}]);
    mesh.rotation.z=phase*rad;
  }
  for(const [n,a,b,z,drive,driven] of [[1,17,66,34,drum,bearing],[2,24,53,23,high,counter]]) {
    cog('main_gear_'+n,'Speed '+n+' pinion',a,a+b,61,z,drive,[0,-83,205-n*79],180);
    cog('counter_gear_'+n,'Speed '+n+' driven gear',b,a+b,61,z,driven,[-116,-92,257-n*126],180/b);
  }
  cog('reduction_pinion','Reduction pinion gear',11,83,57,-12,counter,[-130,-100,-130],180);
  cog('reduction_gear','Output gear',72,83,57,-12,output,[-211,-111,-240],180/72);
  const bell=part('clutch_basket','Common clutch drum','drivetrain',[0,-150,233],
    'Both centrifugal clutches bear on the inside of this drum.',drum,'Steel','223423');
  turn(bell,M.steel,[[9,39],[46,39],[46,78],[42,78],[42,43],[9,43]]);
  for(const [n,pivot,z] of [[1,r.crank,68],[2,high,51]]) {
    const support=part('clutch_hub_'+n,'Clutch '+n+' carrier','drivetrain',[0,-150,515-n*95],
      n===1?'The crank drives the first set of shoes.':'Driven by the second-speed pinion.',pivot);
    disc(support,M.steel,0,0,z,24,14);
    const lift=node('shoes'+n,pivot);
    const shoes=part('clutch_shoes_'+n,'Clutch '+n+' friction shoes','drivetrain',[0,-150,559-n*95],
      'Three lined segments expand against the drum.',lift,'Friction lining',n===1?'227018':'227019');
    for(let i=0;i<3;i++) {
      const row=group(shoes,[0,0,z],120*i);
      for(const [inner,outer,m] of [[23,37,M.steel],[37,40,M.frictionPlate]]) {
        const arc=[];
        for(const [radius,sign] of [[inner,1],[outer,-1]]) for(let a=-56;a<=56;a+=8) arc.push(polar(radius,sign*a).slice(0,2));
        plate(row,m,arc,0,14,.4,0);
      }
    }
    ticks.push(s=>{
      const expansion=1+.05*(s.gear>=n?1-s.clutch:0);
      lift.scale.set(expansion,expansion,1);
    });
  }
  // Constant mesh. The 66T wheel follows the drum through the freewheel
  // when second speed is locked, and drives the countershaft in first.
  let previous=0;
  ticks.push(s=>{
    output.rotation.z=r.frontSprocket.rotation.z;
    counter.rotation.z=-output.rotation.z*72/11;
    high.rotation.z=-counter.rotation.z*53/24;
    drum.rotation.z+=(counter.rotation.z-previous)*-(s.gear===2?53/24:66/17);
    previous=counter.rotation.z;
    bearing.rotation.z=-drum.rotation.z*17/66;
  });
}

function cases({part,model}) {
  const r=model.rig;
  const outline=[[-178,-22],[-169,45],[-113,61],[-21,63],[38,48],[63,0],[22,-59],[-131,-64]];
  for(const s of sides) {
    const half=part('crankcase_'+(s<0?'left':'right'),(s<0?'Left':'Right')+' crankcase','engine',[0,-140,s*82],
      'Vertically split casting enclosing the crank and transmission.',r.engine,'Cast aluminium');
    const flange=P.filletPolygon(outline,27,5);
    plate(half,casePaint,flange,s*17,33,1,0,[P.offsetPolygon(flange,-5)]);
    const shafts=[0,-61,-118].map(x=>({x,y:0,r:10,n:20}));
    if(s<0) plate(half,casePaint,flange,-36,6,2,0,shafts);
    for(const {x,y} of shafts) turn(half,casePaint,[[10,-4],[17,-4],[17,4],[10,4]],[x,y,s*30],'z',18);
    const cover=part(s<0?'magneto_cover':'clutch_cover',s<0?'Ignition cover':'Clutch cover','engine',[-40,-118,s*540],
      s<0?'Circular flywheel shield on the chain side.':'Oil-tight housing for the centrifugal clutches.',r.engine,'Cast aluminium');
    if(s>0) {
      const lip=P.filletPolygon(outline,32,6);
      plate(cover,casePaint,lip,48,30,1,0,[P.offsetPolygon(lip,-5)]);
      plate(cover,casePaint,outline,64,15,6,32,[{x:0,y:0,r:47,n:36}]);
      bolt(cover,-122,-11,75,13,casePaint);
    }
    if(s<0) {
      // The left cover flares over the 26-tooth sprocket, leaving
      // the returning and lower chain runs clear behind it.
      plate(cover,casePaint,[[-168,-37],[-143,52],[-11,57],[25,28],[11,-42],[-92,-56]],
        -70,9,3,17,[{x:-118,y:0,r:17,n:24}]);
      bolt(cover,-83,32,-76,5,casePaint);
      bolt(cover,-68,-31,-76,5,casePaint);
    }
    const offset=s>0?10:0;
    turn(cover,casePaint,[[48,-37],[54,-38],[55,-62],[53,-72],[46,-76],[0,-76],[0,-72],[48,-69]].reverse(),
      [0,0,s*offset]).rotation.y=s>0?Math.PI:0;
    const label=group(cover,[0,0,s*(77+offset)],30);
    box(label,letterPaint,[0,-14,0],[92,1.8,3],0);
    badge(label,letterPaint,0,1,.6*s,s,.84);
    for(const a of [23,142,220,319]) bolt(cover,...polar(51,a,s*(70+offset)),4,casePaint);
  }
}

function cylinder({part,model,ticks}) {
  const bore=(id,title,offset,desc,spec,kind='engine')=>
    group(part(id,title,kind,offset,desc,model.rig.engine,'',spec),[0,0,0],angle);
  const barrel=bore('cylinder','Reed-valve cylinder',[202,-75,0],'Air-cooled 67 mm barrel with 38 mm bore.','227333');
  turn(barrel,M.castIron,[[19,45],[26,45],[26,67],[41,67],[41,134],[19,134]],undefined,'x');
  const head=bore('cylinder_head','Cylinder head',[319,-15,0],'Finned head clamped by four studs.','223466');
  // Fiche A and all three photos: the fins lie along the bore, stacked from the
  // bottom to the top, with one joint between barrel and head. Outline estimated.
  const fin=(owner,xz,y)=>{plate(owner,finPaint,xz,0,5,0,2).rotation.x=Math.PI/2;
    owner.children.at(-1).position.y=y};
  for(let i=0;i<12;i++) {
    const y=(i-5.5)*10.6,edge=Math.abs(y);
    // Leave the bore open, and the top face clear for the reed block.
    const core=Math.max(edge<33?Math.sqrt(33*33-y*y):0,y>30?27:0);
    const base=edge>50?88:edge>40?79:71;
    const side=s=>[[base,s*core],[base,s*37],[base+19,s*52],[132,s*52],[132,s*core]];
    if(core) for(const s of sides) fin(barrel,side(s),y);
    else fin(barrel,[[base,-37],[base,37],[base+19,52],[132,52],[132,-52],[base+19,-52]],y);
    const front=182+11*(1-(y/60)**2);
    if(edge<14) for(const s of sides) fin(head,[[136,s*17],[136,s*52],[front-16,s*52],[front,s*36],[front,s*17]],y);
    else fin(head,[[136,-52],[136,52],[front-16,52],[front,34],[front,-34],[front-16,-52]],y);
  }
  box(head,finPaint,[154,0,0],[34,112,88],0);
  // Solid jacket behind the barrel fins, open for the liner and the reed block.
  plate(barrel,finPaint,[[-44,-56],[44,-56],[44,44],[-44,44]],0,38,0,0,[{x:0,y:0,r:41,n:32}]).rotation.y=Math.PI/2;
  barrel.children.at(-1).position.x=113;
  // Plain pad across the upper fins on both sides.
  for(const s of sides) {
    box(barrel,finPaint,[107,27,s*46],[48,18,13],1);
    box(head,finPaint,[155,27,s*46],[37,18,13],1);
  }
  for(const y of sides) for(const z of sides) {
    rod(head,M.blackSteel,[49,y*32,z*32],[170,y*32,z*32],3.5,8);
    rod(head,M.blackSteel,[164,y*32,z*32],[173,y*32,z*32],7,6);
  }
  const plug=bore('spark_plug','Spark plug',[413,22,0],'Central plug between the head fins.','044511','electrical');
  put(plug,P.sparkPlug({thread:.014,hex:.021,reach:.012}),[166,0,0],-90).scale.setScalar(1000);
  const reed=bore('reed_valve','Reed block',[144,25,156],'Pressure-operated inlet reeds on the cylinder.','','fuel');
  box(reed,M.castAlu,[90,52,0],[44,11,45],3);
  const hinge=model.node('reed',model.rig.engine,[.055,.084,0]);
  const petal=part('reed_petal','Reed valve petal','fuel',[142,23,227],'Illustrative lift during crankcase induction.',hinge);
  box(petal,M.steel,[12,0,0],[27,.8,31],0);
  ticks.push(s=>{hinge.rotation.z=angle*rad+.18*Math.min(0,Math.sin(s.crankAngle))});
  const ht=bore('ht_lead','High tension lead',[220,-35,-172],'Plug boot and ignition lead.','','electrical');
  rod(ht,M.rubber,[193,0,0],[224,0,0],10);
  tube(ht,M.rubber,[[221,0,0],[228,-14,-6],[202,-36,-53],[132,-25,-63],[82,61,-63],[39,103,-51]],4);
}

function plumbing({part}) {
  const carb=part('carburettor','Slide carburettor','fuel',[-80,20,255],
    'Float chamber below the slide and cable adjuster.',undefined,'Die-cast alloy');
  turn(carb,M.castAlu,[[6,-34],[15,-34],[15,-22],[12,-22],[12,17],[16,18],[16,29],[6,29]],[511,365,45],'x',20);
  turn(carb,M.castAlu,[[0,-31],[17,-29],[19,-24],[19,-13],[15,-8],[13,13],[15,14],[15,21],[7,22],[6,28],[0,28]],[511,365,45],'y',20);
  disc(carb,M.brass,511,366,60,4,9,6);
  tube(carb,M.castAlu,[[538,365,45],[561,368,34],[576,365,11],[588,350,0]],11,14);
  const filter=part('air_filter','Intake silencer','fuel',[-112,32,311],'Intake chamber and flexible connection.');
  rod(filter,M.blackPlastic,[478,365,45],[436,365,45],17);
  box(filter,M.blackPlastic,[411,360,46],[86,69,50],13);
  const tap=part('petcock','Fuel tap & line','fuel',[19,90,269],'Gravity feed from the rear of the tank.');
  disc(tap,M.zincBolt,575,435,60,11,26);
  box(tap,M.zincBolt,[565,438,77],[37,6,6],2,-28);
  tube(tap,M.rubber,[[575,435,64],[601,410,73],[561,386,64],[511,367,62]],3.5);
  const pipe=part('exhaust_header','Exhaust elbow','exhaust',[165,-104,185],
    'Curved header crosses to the right of the frame.',undefined,'Steel','227571');
  tube(pipe,stovePaint,[[653,275,0],[672,232,4],[657,182,32],[592,165,85],[507,165,99],[424,165,99]],13,18);
  rod(pipe,stovePaint,[648,287,0],[657,266,0],19,20);
  const shell=part('silencer','Pressed silencer','exhaust',[-190,-122,267],
    'Tapered shell with a crimped perimeter seam.',undefined,'Steel','227571');
  const can=group(shell,[0,165,99]);
  turn(can,stovePaint,[[18,-152],[23,-146],[30,-125],[33,-102],[33,204],[30,269],[20,395],[19,424],
    [13,424],[15,390],[27,267],[30,203],[30,-99],[25,-130],[18,-147]],undefined,'x',40);
  for(const z of sides) tube(can,stovePaint,[[-145,0,23*z],[-106,0,33*z],[177,0,33*z],[262,0,30.5*z],[390,0,21*z]],2);
  for(const [x,r] of [[-144,26],[390,22],[414,20]]) {
    turn(can,stovePaint,[[r-3,x],[r,x+1],[r,x+5],[r-3,x+6]],undefined,'x');
  }
  const insert=part('silencer_baffle','Removable baffle','exhaust',[-564,-135,260],
    'Inner outlet tube with spacing rings and end seal.',undefined,'Steel','227565');
  turn(insert,M.darkSteel,[[8,-180],[10,-180],[10,245],[8,245]],[0,165,99],'x');
  for(const [x,r] of [[-151,18],[104,29],[231,28]]) turn(insert,M.darkSteel,[[10,x],[r,x],[r,x+3],[10,x+3]],[0,165,99],'x');
  const clamp=part('silencer_bracket','Silencer support','exhaust',[-102,-120,421],'Supports the silencer at the lower frame.');
  plate(clamp,M.blackSteel,[[233,189],[326,267],[356,260],[305,173]],79,5,1,7);
  bolt(clamp,340,251,84,8,M.blackSteel);
}

export function engine(K) {
  K.model.rig.engine=K.node('engine',K.model.root,[537,259,0]);
  crankTrain(K);
  transmission(K);
  cases(K);
  cylinder(K);
  plumbing(K);
}
