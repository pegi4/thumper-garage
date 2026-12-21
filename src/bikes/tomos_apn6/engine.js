import { T,M,P,sides,group,rod,disc,box,bolt,plate,turn,tube,put,rad,polar } from './kit.js';

// All internal lengths in mm. Rod c-c and cylinder inclination are estimates.
// Engine group centred on crank. Cylinder assemblies use +X along the bore.
const angle=25, L=90, R=21.5, axis=[Math.cos(angle*rad),Math.sin(angle*rad)];
function internals({part,node,model,ticks}) {
  const r=model.rig;
  Object.assign(model.engineParams,{stroke:.043,rodLength:L/1000,valveLiftIn:0,valveLiftEx:0});
  model.engineParams.cylinderAxis.set(...axis,0);
  r.crank=node('crank',r.engine);
  r.conrod=node('conrod',r.engine);
  r.piston=node('piston',r.engine,[axis[0]*(L+R),axis[1]*(L+R),0]);
  const crank=part('crankshaft','Crankshaft','engine',[0,-157,0],'Full-circle webs and pressed crankpin. 43 mm stroke.',r.crank,'Steel','205.611');
  for(const s of sides) {
    disc(crank,M.steel,0,0,s*15,34,16,36);
    disc(crank,M.steel,0,0,s*46,8.5,48);
  }
  disc(crank,M.steel,...polar(R,angle),8,42);
  const conrod=part('conrod','Connecting rod','engine',[0,-98,0],'Estimated 90 mm between centres. Small end takes a 10 mm pin.',r.conrod,'Steel');
  plate(conrod,M.steel,[[-8,4],[8,4],[5,L],[-5,L]],0,8,2,2);
  for(const [y,outer,inner] of [[0,14,8],[L,10,5]]) turn(conrod,M.steel,[[inner,-6],[outer,-6],[outer,6],[inner,6]],[0,y,0]);
  const piston=part('piston','Piston','engine',[58,-70,0],'38 mm skirt, 55 mm overall. Two compression rings.',r.piston,'Aluminium','38 × 43 mm');
  turn(group(piston,[0,0,0],angle),M.castAlu,[[15,-33],[19,-33],[19,19],[18.8,21],[0,22],[0,16],[15,16]],undefined,'x');
  const rings=part('piston_rings','Piston rings','engine',[120,-49,0],'Two compression rings seal the piston against the bore.',r.piston);
  for(const x of [11,16]) turn(group(rings,[0,0,0],angle),M.darkSteel,[[18,x],[19.1,x],[19.1,x+1.6],[18,x+1.6]],undefined,'x');
  const pin=part('wrist_pin','Gudgeon pin','engine',[57,-70,85],'10 mm floating pin.',r.piston);
  disc(pin,M.steel,0,0,0,5,36);
  const rotor=part('magneto_rotor','Magneto flywheel','electrical',[0,-145,-218],'Crank-driven flywheel and magneto drum.',r.crank);
  turn(rotor,M.steel,[[8,-68],[47,-68],[47,-42],[43,-42],[43,-63],[8,-63]]);
  const stator=part('stator','Lighting & ignition coils','electrical',[0,-148,-139],'Stationary coils inside the magneto.',r.engine,'Copper','6 V · 17 W');
  for(const s of sides) box(stator,M.copperWinding,[0,s*26,-52],[49,18,17],6);
  const fan=part('cooling_fan','Centrifugal fan','cooling',[0,-152,-319],'Fan on the flywheel forces air through the cylinder jacket. Blade count estimated.',r.crank,'Aluminium','206.321');
  turn(fan,M.aluminum,[[8,-72],[51,-72],[51,-68],[8,-68]]);
  for(let i=0;i<30;i++) box(group(fan,[0,0,0],i*12),M.aluminum,[37,0,-80],[28,2.4,16],0,-24);
  bolt(fan,0,0,-73,10,M.aluminum);
  const clutch=part('clutch_basket','Four-spring wet clutch','drivetrain',[0,-143,227],'Alternating steel and friction plates on the right crank end.',r.crank);
  disc(clutch,M.steel,0,0,47,44,6);
  for(let i=0;i<6;i++) disc(clutch,i%3===1?M.frictionPlate:M.steel,0,0,51+i*2.7,40,2.4);
  const pressure=node('pressurePlate',r.crank);
  const plateSet=part('clutch_pressure_plate','Pressure plate & springs','drivetrain',[0,-151,315],'Spring preload clamps the clutch pack.',pressure);
  disc(plateSet,M.steel,0,0,68,35,5);
  for(let i=0;i<4;i++) {
    const [x,y]=polar(23,i*90);
    for(let j=0;j<4;j++) disc(plateSet,M.steel,x,y,71+j*2.6,6,1.8,12);
  }
  ticks.push(s=>{ pressure.position.z=s.clutch*.004; });
  gearbox({model,node,part,ticks});
}

// Estimated spur pairs. The simulator folds the primary reduction into the
// four ratios. This decomposition fits each to within 0.1% (see geometry test).
const teeth=[[15,51],[26,46],[31,39],[36,35]];
const primary=5.19;
const shaftX=[-75,-130];
function gearbox({model,node,part,ticks}) {
  const input=node('mainshaft',model.rig.engine,[shaftX[0],-9,0]);
  const output=node('countershaft',model.rig.engine,[shaftX[1],-9,0]);
  const main=part('mainshaft','Gearbox mainshaft','drivetrain',[-130,-100,185],
    'Carries the four drive pinions. Primary reduction estimated at 5.19 to one.',input,'Steel');
  const counter=part('countershaft','Gearbox countershaft','drivetrain',[-186,-100,-185],
    'The selected gear drives this shaft and the 12-tooth sprocket.',output,'Steel');
  disc(main,M.steel,0,0,0,9,108);
  disc(counter,M.steel,0,0,0,9,108);

  // The input pinions are fixed. Each mating gear can idle on the output
  // shaft until selected. Its angular speed is set by its own tooth count.
  const mates=teeth.map(([drive,driven],i)=>{
    const g=i+1;
    const module=2*(shaftX[0]-shaftX[1])/(drive+driven);
    const pivot=node('counterGear'+g,output);
    const z=(i-1.5)*15;
    for(const [id,title,count,parent,phase] of [
      ['main','Mainshaft',drive,input,180],
      ['counter','Countershaft',driven,pivot,180/driven],
    ]) {
      const item=part(id+'_gear_'+g,title+' gear '+g,'drivetrain',
        [id==='main'?-124:-162,-102,z*5],
        'Constant-mesh pair for gear '+g+'. Tooth count and module are estimates.',
        parent,'Case-hardened steel',count+' teeth (estimated)');
      // At rest an input tooth faces the matching gap on the output gear.
      const {outline}=P.gearOutline(count,module,{flankPts:2});
      const mesh=plate(item,M.steel,outline,z,11,0,0,[{x:0,y:0,r:9.1,n:20}]);
      mesh.rotation.z=phase*rad;
    }
    return {pivot,ratio:driven/drive};
  });

  // Integrate increments so changing ratios cannot rephase a spinning shaft.
  // Neutral follows the engine through the estimated primary when coupled.
  let previousCrank=0;
  ticks.push(s=>{
    const angle=s.rearWheelAngle*34/12;
    const selected=mates[s.gear-1];
    input.rotation.z+=selected ? -(angle-output.rotation.z)*selected.ratio
      : (s.crankAngle-previousCrank)*(1-s.clutch)/primary;
    previousCrank=s.crankAngle;
    output.rotation.z=angle;
    for(const mate of mates) {
      mate.pivot.rotation.z=-input.rotation.z/mate.ratio-angle;
    }
  });
}

function cases({model,part}) {
  const r=model.rig;
  const outline=[[-186,-28],[-164,55],[-23,63],[38,48],[63,0],[22,-59],[-131,-75]];
  for(const s of sides) {
    const half=part('crankcase_'+(s<0?'left':'right'),(s<0?'Left':'Right')+' crankcase','engine',[0,-140,s*82],
      'Vertically split casting enclosing the crank and four-speed transmission.',r.engine,'Cast aluminium','208.073');
    const flange=P.filletPolygon(outline,27,5);
    plate(half,M.castAlu,flange,s*17,33,1,0,[P.offsetPolygon(flange,-5)]);
    const shafts=[0,...shaftX].map((x,i)=>({x,y:i?-9:0,r:10,n:20}));
    plate(half,M.castAlu,flange,s*36,6,2,0,shafts);
    for(const {x,y} of shafts) {
      turn(half,M.castAlu,[[10,-5],[18,-5],[18,5],[10,5]],[x,y,s*35], 'z',18);
    }
  }
  const cover=part('clutch_cover','Clutch cover','engine',[-40,-118,411],'Domed clutch housing with oil filler and raised reinforcing webs.',r.engine,'Cast aluminium');
  const perimeter=P.filletPolygon(outline,32,6);
  plate(cover,M.castAlu,perimeter,53,28,2,0,[P.offsetPolygon(perimeter,-6)]);
  plate(cover,M.castAlu,outline,76,19,8,32,[{x:0,y:0,r:33,n:32}]);
  disc(cover,M.castAlu,0,0,85,35,6);
  plate(cover,M.castAlu,[[-136,-40],[-99,-9],[29,34],[49,6],[15,-24]],88,17,6,17);
  disc(cover,M.castAlu,0,0,94,22,12);
  turn(cover,M.aluminum,[[9,100],[18,100],[18,103],[9,103]]);
  bolt(cover,0,0,104,12,M.aluminum);
  disc(cover,M.aluminum,-111,20,85,16,8);
  box(cover,M.darkSteel,[-111,20,89],[22,2,1],0,-32);
  const screws=part('crankcase_bolts','Cover screws','hardware',[-52,-132,509],'Perimeter screws and washers.',r.engine);
  for(const [x,y] of [[-98,43],[-43,45],[-148,-15],[-93,-52],[0,-43],[38,4]]) {
    disc(screws,M.zincBolt,x,y,86,5,5,14);
    box(screws,M.darkSteel,[x,y,88.5],[7,1,1],0,35);
  }
  const shroud=part('magneto_cover','Louvred fan housing','cooling',[-93,-107,-453],
    'Slotted intake over the magneto fan and chain sprocket.',r.engine,'Aluminium','206.322');
  const intake=[{x:0,y:0,r:48,n:40}];
  plate(shroud,M.castAlu,[[-173,-55],[-150,53],[51,70],[73,-26],[35,-69]],-94,8,2,18,intake);
  for(let i=-4;i<=4;i++) box(shroud,M.castAlu,[0,i*9,-99],[2*Math.sqrt(49**2-(i*9)**2),3.7,5],1);
  // A hollow duct leaves the fan visible through the grille.
  turn(shroud,M.castAlu,[[53,-92],[58,-92],[58,-39],[53,-39]]);
  for(const y of [-49,44]) box(shroud,M.castAlu,[-112,y,-69],[86,6,53],2);
  for(const [x,y] of [[-121,-31],[-102,30],[22,-53],[50,32]]) bolt(shroud,x,y,-98,6);
}

function topEnd({model,part}) {
  function component(id,name,offset,desc,m,spec,kind='engine') {
    return group(part(id,name,kind,offset,desc,model.rig.engine,m,spec),[0,0,0],angle);
  }
  const barrel=component('cylinder','Cylinder barrel',[202,-75,0],'Finned cast-iron barrel with 38 mm bore. Port layout unverified.','Cast iron','208.868');
  turn(barrel,M.castIron,[[19,43],[34,43],[34,134],[19,134]],undefined,'x');
  const head=component('cylinder_head','Cylinder head',[319,-15,0],'Air-cooled aluminium head clamped by four studs.','Aluminium','207.747');
  for(let i=0;i<13;i++) {
    const obj=i<9?barrel:head;
    const fin=plate(obj,i<9?M.castIron:M.castAlu,[[-43,-44],[43,-44],[43,44],[-43,44]],0,3,.4,10,
      [{x:0,y:0,r:i<9?31:24,n:24}]);
    fin.rotation.y=Math.PI/2;
    fin.position.x=58+i*9;
  }
  rod(head,M.castAlu,[134,0,0],[166,0,0],29,28);
  for(const y of sides) for(const z of sides) {
    rod(head,M.steel,[49,y*32,z*32],[170,y*32,z*32],3.5,8);
    rod(head,M.steel,[164,y*32,z*32],[173,y*32,z*32],7,6);
  }
  const plug=component('spark_plug','Spark plug',[413,22,0],'Central plug, nominal points ignition 1.5 mm before top dead centre.','Steel and ceramic','Bosna F70','electrical');
  put(plug,P.sparkPlug({thread:.014,hex:.021,reach:.012}),[166,0,0],-90).scale.setScalar(1000);
  // Share the plated finish across the plug shell and terminal.
  plug.traverse(mesh=>{ if(mesh.material===M.steel) mesh.material=M.zincBolt; });
  const cowl=component('fan_cowl','Cylinder cooling jacket',[205,-63,-236],'Pressed shroud directs fan discharge across the head and fins.','Aluminium','207.754','cooling');
  // Open-ended sleeve and pierced nose.
  const profile=P.roundedRectPoints(116,112,17,5);
  for(const [size,reverse] of [[1,false],[.953,true]]) {
    const sections=[44,59,145,164,170].map((x,i)=>profile.map(p=>[x,p.y*size,p.x*size*(i===0?1.18:1)]));
    put(cowl,new T.Mesh(P.loftRingsGeometry(sections,{caps:false,flip:reverse}),M.castAlu));
  }
  const end=plate(cowl,M.castAlu,[[-58,-56],[58,-56],[58,56],[-58,56]],0,5,1.5,17,[{x:0,y:0,r:15,n:20}]);
  end.rotation.y=Math.PI/2;
  end.position.x=169;
  for(const s of sides) {
    box(cowl,M.castAlu,[61,0,s*59],[3,86,3],1);
    bolt(cowl,145,31,s*58,5,M.castAlu);
  }
}
export function engine(K) {
  K.model.rig.engine=K.node('engine',K.model.root,[578,323,0]);
  internals(K);
  cases(K);
  topEnd(K);
}

export function plumbing({part}) {
  const carb=part('carburettor','Bing slide carburettor','fuel',[-80,20,255],
    'Float chamber below the slide, brass tickler and throttle adjuster.',undefined,'Die-cast alloy','Bing 1/12/346 · 219.999');
  turn(carb,M.castAlu,[[6,-34],[15,-34],[15,-22],[12,-22],[12,17],[16,18],[16,29],[6,29]],[592,408,26],'x',20);
  turn(carb,M.castAlu,[[0,-31],[17,-29],[19,-24],[19,-13],[15,-8],[13,13],[15,14],[15,21],[7,22],[6,28],[0,28]],[592,408,26],'y',20);
  rod(carb,M.brass,[585,411,39],[585,428,39],3,8);
  disc(carb,M.brass,594,406,40,4,9,6);
  const intake=part('intake_manifolds','Intake elbow & bellows','fuel',[62,73,170],'Curved inlet stub and connection to the in-frame air cleaner.');
  tube(intake,M.castAlu,[[616,408,26],[630,408,26],[644,395,14],[662,370,0]],11,14);
  rod(intake,M.rubber,[562,408,26],[514,428,26],18);
  const fuel=part('petcock','Fuel tap & line','fuel',[19,90,269],'Gravity feed from the rear of the tank.');
  disc(fuel,M.zincBolt,578,559,71,11,26);
  rod(fuel,M.zincBolt,[602,594,63],[575,546,65],7,8);
  box(fuel,M.zincBolt,[566,565,86],[37,6,6],2,-28);
  tube(fuel,M.rubber,[[575,550,74],[605,526,79],[622,476,62],[615,431,48],[585,414,39]],3.5);
  const spark=part('ht_lead_plug_cap','Ignition coil, lead & cap','electrical',[109,47,-147],'External high-tension coil feeds the centre plug.');
  rod(spark,M.rubber,[632,477,-28],[706,507,-28],16);
  tube(spark,M.rubber,[[699,498,-28],[736,511,-41],[786,476,-30],[786,430,0],[766,411,0]],4);
  rod(spark,M.rubber,[752,404,0],[784,419,0],10,16);
  const pipe=part('exhaust_header','Chromed exhaust elbow','exhaust',[165,-104,185],
    'Header sweeps beneath the engine to the right of the frame.',undefined,'Chromed steel','217.749');
  tube(pipe,M.polishedAlu,[[693,329,0],[702,293,2],[695,256,26],[660,235,62],[570,231,105],[496,230,121],[407,229,121]],13,18);
  rod(pipe,M.polishedAlu,[692,332,0],[699,307,0],20,20);
  const can=part('silencer','Tapered silencer','exhaust',[-190,-122,267],
    'Low right-hand shell with a long inlet cone and cylindrical rear section.',undefined,'Blackened steel','209.712');
  const shell=group(can,[0,218,121],1.35);
  turn(shell,M.exhaustBlack,[[35,-131],[38,-129],[38,164],[23,358],[23,446],[14,447],[14,359],[34,160]],undefined,'x');
  for(const x of [-124,161,402]) {
    const radius=x>300?24:39;
    rod(shell,M.exhaustBlack,[x,0,0],[x+5,0,0],radius,28);
  }
  const insert=part('silencer_baffle','Baffle & end piece','exhaust',[-396,-100,269],
    'Removable insert. Internal shape is illustrative.',undefined,'Steel','213.280 / 211.697');
  turn(insert,M.aluminum,[[10,-170],[22,-170],[35,-132],[35,-118],[29,-118],[10,-160]],[-1,215,121],'x');
  rod(insert,M.darkSteel,[-167,215,121],[132,218,121],9.5,20);
  for(let i=0;i<18;i++) {
    const [y,z]=polar(22,i*20);
    rod(insert,M.aluminum,[-168,215+y,121+z],[-130,215+y*1.6,121+z*1.6],2.2,6);
  }
  const bracket=part('silencer_bracket','Silencer support','exhaust',[0,-42,333],'Hanger from the pivot to the inlet collar.');
  plate(bracket,M.steel,[[348,238],[367,302],[382,302],[396,237]],111,7,1,7);
  rod(bracket,M.steel,[375,296,82],[375,296,113],8);
  for(const x of [355,388]) bolt(bracket,x,240,136,6,M.steel);
}
