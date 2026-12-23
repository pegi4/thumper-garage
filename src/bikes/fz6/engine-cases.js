import { Mesh, MeshStandardMaterial } from 'three';
import { M, withFinish } from '../../core/materials.js';
import * as P from '../../core/primitives.js';
import { V, at, batch } from './layout.js';
import { pi, around, turn, line, box, plate } from './engine-parts.js';

// The 2005 paint scheme has silver cases. Use a slightly darker finish for
// the core casting and leave the machined joint faces bright.
const alloy=withFinish(new MeshStandardMaterial({color:0x9ea1a0,metalness:.64,roughness:.48}),'cast');
const enamel=withFinish(new MeshStandardMaterial({color:0xcacccd,metalness:.59,roughness:.39}),'cast');
const bolt=P.boltHeadGeometry(.006,'flange');
function screw(x,y,z,side=1) {
  const head=at(new Mesh(bolt,M.zincBolt),x,y,z);
  if(side<0) head.rotation.x=pi;
  return head;
}
function slab(points,d,z,r=.008,m=alloy) {
  return at(plate(P.filletPolygon(points,r,4),d,m,[],.003),0,0,z);
}
function lid(r,depth,count,side=1) {
  const outline=P.circlePoints(r,48);
  const lip=plate(outline,.004,alloy,[],.001);
  const body=P.lathe([[0,0],[r-.009,0],[r-.01,depth-.014],[r-.012,depth-.009],
    [r-.018,depth-.004],[r-.026,depth-.001],[r-.032,depth],[0,depth]],
    {axis:'z',material:enamel,segments:48});
  const bosses=around(count,a=>{
    const x=(r-.007)*Math.cos(a+.18),y=(r-.007)*Math.sin(a+.18);
    return at(batch(turn(.007,0,.011,enamel,0,'z',12),screw(0,0,.011)),x,y);
  });
  const result=batch(lip,body,...bosses,turn(r*.56,depth-.002,depth+.0007,enamel,r*.53,'z',48));
  if(side<0) result.rotation.y=pi;
  return result;
}

// Raised lettering on the two large round covers, made from short casting ribs.
function lettering(x,y,z,side) {
  const strokes={
    Y:[[0,1,.5,.5],[1,1,.5,.5],[.5,.5,.5,0]],
    A:[[0,0,.5,1],[.5,1,1,0],[.22,.4,.78,.4]],
    M:[[0,0,0,1],[0,1,.5,.42],[.5,.42,1,1],[1,1,1,0]],
    H:[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]],
  };
  return batch(...[...'YAMAHA'].flatMap((key,i)=>strokes[key].map(([a,b,c,d])=>{
    const dx=(c-a)*.008,dy=(d-b)*.011;
    const bar=box(Math.hypot(dx,dy)+.0009,.0019,.0014,
      x+side*((i-2.5)*.011+(a+c-1)*.004),y+(b+d-1)*.0055,z,alloy);
    bar.rotation.z=Math.atan2(dy,side*dx);
    return bar;
  })));
}

export function castings({b,L,part},bank,engine) {
  function shell(id,name,obj,vector,desc,kg,parent=engine,group='engine') {
    part(id,name,group,obj,vector,desc,'Cast aluminium',kg,parent);
  }
  const upper=slab([[.599,.35],[.599,.392],[.608,.423],[.608,.45],[.623,.502],[.684,.525],[.786,.496],
    [.884,.45],[.945,.389],[.963,.351]],.207,.006,.02);
  const lower=slab([[.599,.351],[.963,.351],[.958,.277],[.924,.232],
    [.691,.232],[.652,.265],[.607,.297]],.207,.006,.016);
  // The rear pair seats below the return run of the chain. The right
  // forward boss extends through the thicker timing side of the bank.
  const mount=p=>at(p===L.rearMount ? turn(.018,-.1405,.1405,alloy,.006)
    : turn(.018,-.158,.170,alloy,.006),p.x,p.y);
  const shoulder=slab([[.627,.387],[.681,.302],[.729,.252],[.896,.252],[.953,.279],
    [.963,.354],[.931,.446],[.878,.46],[.746,.49],[.681,.466]],.054,.133,.022);
  const chest=slab([[.783,.309],[.794,.402],[.908,.454],[.965,.381],[.95,.275],[.816,.239]],.066,-.129,.026);
  shell('case_upper','Upper crankcase and mounts',batch(upper,shoulder,chest,mount(L.frontMount),
    at(turn(.078,-.093,.110,alloy),.674,.44),
    at(turn(.064,-.096,.11,alloy),.753,.39),
    at(turn(.055,.15,.182,alloy),.88,.35),
    at(turn(.056,-.164,.164,alloy),.88,.35),
    ...[-1,1].map(s=>line([.875,.386,s*.141],[.911,.467,s*.141],.014,alloy))),
    [0,.08,-.24],'The upper casting carries the bank and main bearing saddles, with the forward pair of mounting bosses.',5.3);
  shell('case_lower','Lower crankcase',batch(lower,mount(L.rearMount),
    at(turn(.031,-.094,.10,alloy),.676,.335),
    at(plate(P.roundedHull([[.753,.39,.036],[.832,.257,.036]]),.049,alloy,[],.003),0,0,.125),
    at(turn(.032,-.122,.141,alloy),.832,.257),
    box(.306,.006,.224,.801,.351,.006,M.darkSteel),
    box(.260,.012,.212,.812,.233,.006,alloy),
    ...around(6,(_,i)=>at(turn(.01,.226,.319,alloy,0,'y',12),.696+i*.041,0,-.093))),
    [0,-.22,.14],'Rear mounting bosses, lower split and oil return galleries above the sump.',3.1);
  shell('sump','Wet sump and drain plug',batch(
    slab([[.689,.229],[.932,.229],[.917,.199],[.829,.19],[.793,.168],[.705,.168]],.166,0,.01),
    box(.252,.006,.208,.811,.226,0),
    ...around(6,(_,i)=>box(.093,.01,.004,.750,.168,(i-2.5)*.026)),
    at(turn(.011,.156,.17,M.zincBolt,0,'y',6),.746,0,.023)),
    [0,-.38,0],'Deep rear oil reservoir clears the forward exhaust collectors.',1.11);
  const bores=L.cylZ.map(z=>({x:0,y:-z,r:.03275,n:36}));
  const block=(w,h,d,y,material)=>{
    const o=at(plate(P.roundedRectPoints(w,d,.018,5),h,material,bores),0,y);
    o.rotation.x=-pi/2;
    return o;
  };
  shell('cylinder_block','Four plated cylinders',batch(
    block(.105,.078,.304,.091,alloy),block(.12,.006,.31,.127,M.castAlu),
    block(.117,.006,.31,.056,M.castAlu),
    ...[-1,1].flatMap(s=>around(5,(_,i)=>at(turn(.008,.054,.126,alloy,0,'y',12),s*.051,0,(i-2)*.068)))),
    [.14,.18,-.21],'The upper crankcase incorporates four directly plated 65.5 mm bores. Shown separately to expose the pistons.',3.1,bank);
  const ports=[];
  for(const z of L.cylZ) {
    for(const s of [-1,1]) {
      const o=at(turn(.023,.055,s>0?.068:.080,M.castAlu,.017,'y'),0,s>0?.217:.232,z);
      o.rotation.z=-s*pi/2;
      ports.push(o);
    }
  }
  shell('cylinder_head','Liquid-cooled 16-valve head',batch(
    slab([[-.055,.130],[.055,.130],[.063,.161],[.063,.238],[-.069,.238],[-.065,.164]],.302,0,.009,alloy),
    box(.116,.002,.304,0,.131,0,M.darkSteel),
    ...ports,
    ...[-1,1].flatMap(s=>[.15,.169,.188].map(y=>box(.139,.004,.308,-.003,y,0))),
    at(turn(.016,-.166,-.147,alloy,.006),-.094,.219),
    line([-.094,.219,-.149],[-.053,.194,-.140],.015,alloy),
    at(turn(.014,.146,.168,alloy,.009),-.035,.214),
    // Vertical bolt columns and the cast web on both ends of the head.
    ...[-1,1].flatMap(s=>[...[-.050,.050].map(x=>line([x,.134,s*.149],[x,.236,s*.149],.0085,enamel)),
      line([-.050,.176,s*.150],[.050,.176,s*.150],.005,enamel)])),
    [.08,.32,-.24],'Cross-flow ports and two overhead cams. A left-side lug provides the fifth frame mount.',5.56,bank);
  shell('valve_cover','Twin-cam head cover',batch(
    box(.155,.006,.32,0,.238,.003,M.darkSteel),
    slab([[-.078,.239],[.078,.239],[.077,.270],[.042,.28],[.014,.266],[-.015,.266],[-.045,.28],[-.076,.27]],.32,.003,.009,enamel),
    ...L.cylZ.map(z=>at(turn(.014,.264,.272,M.blackPlastic,.008,'y',16),0,0,z)),
    ...[-1,1].flatMap(s=>[-.073,0,.073].map(z=>at(turn(.006,.273,.279,M.zincBolt,0,'y',6),s*.046,0,z)))),
    [.18,.47,.12],'Gasketed silver cam cover with four central plug wells.',1.24,bank);
  shell('ignition_cover','Timing chest and crank-end cover',batch(
    at(plate(P.roundedHull([[0,0,.027],[.038,.24,.040],[-.038,.24,.040],[-.088,.151,.018]]),.035,enamel,[],.002),0,0,.15),
    ...[-1,1].flatMap(s=>[.075,.152,.227].map(y=>screw(s*(.024+y*.21),y,.167))),
    // Faceted timing cover with the round slotted crank cap.
    slab([[-.046,-.028],[-.026,-.053],[.030,-.053],[.056,-.026],[.053,.078],[.034,.112],[.012,.108],[-.012,.072],[-.044,.040]],.026,.189,.010,enamel),
    ...[[-.030,-.036],[.036,-.041],[.043,.072],[-.034,.034]].map(([x,y])=>screw(x,y,.202)),
    turn(.031,.198,.205,alloy,.0285,'z',40),turn(.0285,.198,.204,enamel,0,'z',40),
    turn(.016,.205,.208,alloy),turn(.008,.208,.209,M.steel,0,'z',6)),
    [.21,.04,.37],'Right crank inspection cap and tapered silent-chain tunnel.',.91,bank);
  shell('alternator_cover','Generator cover',batch(at(lid(.084,.057,9,-1),.880,.350,-.161),
    lettering(.880,.350,-.218,-1)),[.15,0,-.42],'Left crank-end cover encloses the generator and supports the stator.',1.03);
  shell('clutch_cover','Clutch cover and release arm',batch(at(lid(.102,.085,10),.753,.390,.159),
    lettering(.729,.420,.244,1),
    // Raised diagonal blade across the clutch cover.
    slab([[.712,.336],[.719,.331],[.796,.437],[.780,.447]],.006,.2445,.002,alloy),
    at(turn(.018,.450,.48,alloy,0,'y'),.714,0,.191),at(turn(.016,.477,.485,M.blackPlastic,0,'y',12),.714,0,.191),
    line([.753,.412,.230],[.753,.485,.230],.008,alloy),
    line([.753,.485,.230],[.767,.486,.198],.006,M.darkSteel)),
    [-.14,.02,.58],'Right-hand clutch housing, oil filler and cable release.',1.41,engine,'drivetrain');
  const rotor=at(P.flywheelRotor({od:.12,depth:.045}),0,0,-.164);
  rotor.rotation.y=pi;
  part('alternator_rotor','Alternator rotor','electrical',batch(rotor),[.11,-.04,-.31],
    'Crank-driven magnet bell spins around fixed copper windings.','Steel and magnets',1.47,b.rig.crank);
  part('stator','Generator stator','electrical',at(batch(P.stator({od:.091,id:.043,poles:18})),.880,.350,-.19),[.11,-.04,-.38],
    'Three-phase stator bolted to the generator cover.','Copper and laminated steel',.82,engine);
  const starter=at(batch(P.starterMotor({dia:.056,length:.132})),.817,.497,-.063);
  starter.rotation.y=pi;
  part('starter_motor','Electric starter','electrical',starter,[-.14,.14,-.27],
    'Electric motor above the gearbox engages the starter reduction on the left.','Steel and copper',1.36,engine);
  shell('water_pump','Water pump and inlet',batch(at(lid(.038,.036,5),.832,.257,.139),
    // Two forward spigots on the right, plus the closed shaft end and hose joint on the left.
    line([.836,.270,.170],[.876,.270,.172],.0125,enamel),line([.836,.238,.160],[.876,.238,.162],.0100,enamel),
    at(turn(.026,-.157,-.120,alloy),.832,.257),at(turn(.014,-.165,-.150,alloy,.009),.832,.257)),
    [.03,-.21,.31],'A common shaft connects the coolant impeller with the oil pump.',.49,engine,'cooling');
  // Ribbed plate over the countershaft sprocket, from the 2004 left-side photo (estimate).
  part('sprocket_cover','Drive sprocket cover','drivetrain',batch(
    slab([[.638,.394],[.668,.366],[.757,.363],[.779,.386],[.779,.456],[.768,.492],[.716,.520],[.668,.506],[.638,.472]],
      .008,-.143,.010,enamel),
    slab([[.650,.400],[.671,.380],[.768,.392],[.768,.425],[.650,.440]],.005,-.1485,.006,enamel),
    slab([[.650,.452],[.768,.436],[.768,.460],[.748,.485],[.706,.506],[.672,.494]],.005,-.1485,.006,enamel),
    ...[[.716,.508],[.768,.476],[.771,.380]].map(([x,y])=>batch(at(turn(.006,-.139,-.100,alloy,0,'z',12),x,y),screw(x,y,-.147,-1)))),
    [-.05,.05,-.44],'Cast plate over the front of the final drive.','Cast aluminium',.29);
  const filter=batch(turn(.031,0,.067,M.blackSteel),turn(.032,.009,.014,M.darkSteel),
    turn(.029,.063,.071,M.blackSteel,0,'z',14),
    ...around(5,(_,i)=>turn(.036,-.006*i-.007,-.006*i-.003,alloy)));
  filter.rotation.y=pi/2;
  part('oil_filter','Oil filter and cooler','cooling',at(filter,.962,.293,-.052),[.22,-.14,-.12],
    'Spin-on full-flow cartridge and water-cooled heat exchanger.','Steel and aluminium',.67,engine);
}
