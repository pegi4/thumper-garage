import * as P from '../../core/primitives.js';
import { M, withFinish } from '../../core/materials.js';
import { V, batch } from './layout.js';
import { Y, Z, axis, bolt, pipe, radial, ring } from './systems-mesh.js';
import { endDir, f900xrExhaust as routes, f900xrSlots } from './workshop.js';

const satin = withFinish(M.stainless.clone(), 'brushed');
const warm = withFinish(M.stainless.clone(), 'heatLight');
warm.color.set('#95806d');
const capSteel = M.darkSteel.clone();
capSteel.color.set('#343538');
const soot = M.blackSteel.clone();
soot.color.set('#242122');

export const lambdaPlugs = [V(1.111,.371,-.114), V(1.120,.414,.106)];

function headers(part) {
  const { primary, collector } = routes;
  const pipes = [...primary.map(path => pipe(path,.021,warm)), pipe(collector,.026,warm)];
  const seals = [];
  for (const { pos, dir } of f900xrSlots.exhaust.ports) {
    const flange = P.plate(P.roundedHull([[.032,0,.008],[-.032,0,.008],[0,0,.024]]),.005,
      { material:warm, holes:[{ x:0,y:0,r:.0211 }] });
    const face = batch(flange,bolt(V(.032,0,.0025),Z,.007),bolt(V(-.032,0,.0025),Z,.007));
    pipes.push(P.placeOnAxis(face,pos,pos.clone().add(dir),{ axis:'z',up:Y }));
    seals.push(ring(pos,dir,.019,.023,.003,M.copper));
    pipes.push(ring(pos.clone().addScaledVector(dir,.013),dir,.020,.022,.0045,warm));
  }
  const header = batch(...pipes);
  header.userData.paths = [...primary,collector];
  part('header','Twin exhaust headers and collector','exhaust',header,[.36,-.18,.21],
    'Two stainless primaries merge beneath the forward-inclined cylinders into one EU5 manifold.',
    'Stainless steel',2.4);
  part('exhaust_gasket','Exhaust manifold seals','exhaust',batch(...seals),[.28,.045,-.28],
    'Two crush rings locate at the cylinder-head exhaust ports.','Copper and graphite',.04);

  const bungs = [V(1.118,.370,-.067),V(1.124,.414,.069)];
  const lambda = bungs.flatMap((p,i) => {
    const out = i ? Z : Z.clone().negate();
    return [axis(radial([[0,-.008],[.009,-.008],[.010,.000],[.010,.008],
      [.006,.010],[.006,.021],[.003,.026],[0,.027]],M.steel,16),p,out),
    bolt(p.clone().addScaledVector(out,.011),out,.014),
    pipe([p.clone().addScaledVector(out,.025),lambdaPlugs[i]],.0028,M.rubber,0)];
  });
  const sensors = batch(...lambda);
  sensors.userData.connectors = lambdaPlugs;
  part('oxygen_sensors','Two lambda probes','exhaust',sensors,[.19,-.12,-.36],
    'Threaded oxygen probes monitor the exhaust gas on the original manifold.',
    'Steel, ceramic and insulated copper',.16);
}

function formed(sections, material, caps = 'flat') {
  return P.loft(sections.map(([x,y,z,w,top,bottom]) =>
    ({ pos:[x,y,z],w,top,bottom,nTop:3.7,nBottom:3.25 })),
  { samples:20,ring:20,material,caps });
}

function collector(part) {
  const { catalyst, link } = routes;
  const preSilencer = formed([
    [.990,.199,.024,.052,.025,.025],[.968,.196,.018,.127,.032,.030],
    [.930,.193,.011,.183,.034,.033],[.794,.190,.019,.181,.031,.029],
    [.756,.190,.038,.108,.028,.026],[.737,.190,.051,.056,.0255,.0255],
  ],warm);
  const section = batch(preSilencer, ...[-1,1].map(s => lineSeam(s)));
  section.userData.path = catalyst;
  part('exhaust_catalyst','Underfloor catalyst and pre-silencer','exhaust',section,[.05,-.28,-.35],
    'Formed stainless chamber integral with the EU5 header assembly.','Stainless steel and ceramic',2.35);
  const cover = P.shell([V(.737,.185,.021),V(.769,.167,.016),V(.830,.162,.014),
    V(.925,.165,.010),V(.972,.177,.024),V(.995,.190,.028)],
  { material:satin,width:[.060,.127,.190,.189,.132,.066],up:[0,-1,0],
    crown:[.003,.013,.024,.024,.012,.003],thickness:.0016,lip:.002,across:10,samples:17 });
  const shieldScrews = [V(.806,.154,-.043),V(.806,.152,.065),V(.912,.161,-.072),
    V(.912,.165,.092),V(.978,.172,.024)];
  const shield = batch(cover,...shieldScrews.map(p => bolt(p,V(0,-1),.005)));
  shield.userData.screwSeats = shieldScrews;
  part('exhaust_heat_shield','Pressed manifold cover','exhaust',shield,[.1,-.38,.29],
    'Silver underbody cladding with five M5 cover fasteners.','Brushed stainless steel',.37);
  const connector = batch(pipe(link,.0255,warm));
  connector.userData.path = link;
  part('exhaust_link','Manifold-to-silencer neck','exhaust',connector,[-.17,-.16,-.30],
    'Short stainless neck feeding the right silencer.','Stainless steel',.19);
  const clampPos = link.at(-1).clone().addScaledVector(endDir(link),-.007);
  part('exhaust_clamp','53 mm exhaust clamp','exhaust',
    axis(P.exhaustClamp({ dia:.053,width:.013,material:satin }),clampPos,endDir(link),'z'),
    [0,-.24,.34],'Bolt clamp at the silencer slip joint.','Stainless steel',.065);
}

function lineSeam(s) {
  return pipe([V(.74,.190,.051+s*.029),V(.76,.190,.033+s*.065),
    V(.80,.190,.019+s*.091),V(.926,.193,.012+s*.091),V(.972,.197,.018+s*.057),
    V(.990,.199,.024+s*.026)],.0018,warm,0);
}

function silencer(part,L) {
  const caseBody = formed([
    [.544,.199,.139,.054,.027,.027],[.514,.205,.168,.117,.042,.044],
    [.470,.219,.190,.123,.051,.059],[.410,.239,.193,.118,.049,.051],
    [.305,.277,.207,.082,.048,.045],[.185,.334,.221,.067,.053,.041],
    [.106,.376,.207,.077,.055,.046],[.075,.394,.191,.077,.048,.045],
  ],satin);
  const caseAssembly = batch(caseBody,
    ring(L.mufflerIn,endDir(routes.link),.0245,.027,.019,satin));
  caseAssembly.userData.inlet = L.mufflerIn;
  caseAssembly.userData.outlet = L.outlet;
  part('muffler','Low right-side rear silencer','exhaust',caseAssembly,[-.26,-.12,.41],
    'Formed front chamber and swept stainless rear section carried beside the right footrest.',
    'Stainless steel',6.8);

  const outDir = V(-.97,.23).normalize();
  const faceUp = Y.clone().addScaledVector(outDir,-Y.dot(outDir)).normalize();
  const exitFace = L.outlet.clone().add(V(.003,0,.011));
  const outlets = [-1,1].map(s => exitFace.clone().addScaledVector(faceUp,s*.019).addScaledVector(outDir,.003));
  const endCap = formed([
    [.097,.379,.209,.080,.054,.048],[.069,.395,.204,.085,.052,.048],
    [.042,.410,.202,.075,.040,.050],
  ],capSteel,'none');
  const bezel = P.plate(P.filletPolygon([[-.024,-.034],[.030,-.040],[.042,-.021],
    [.039,.028],[.022,.043],[-.023,.041],[-.025,.016]],.006),.004,
  { material:capSteel, holes:[{ x:0,y:-.019,r:.0185 },{ x:0,y:.019,r:.0185 }] });
  // The fiche shows paired recessed tubes within the single faceted end cap.
  const twin = outlets.map(p => axis(radial([[.0167,-.031],[.019,-.031],[.019,-.003],
    [.0177,0],[.0167,-.003]],soot),p,outDir));
  const cap = batch(endCap,P.placeOnAxis(bezel,exitFace,exitFace.clone().add(outDir),{ axis:'z',up:Y }),...twin);
  cap.userData.outlets = outlets;
  cap.userData.outlet = L.outlet;
  part('silencer_end_cap','Faceted twin-port end cap','exhaust',cap,[-.38,.025,.28],
    'Dark end cladding around the original paired exhaust openings.','Coated stainless steel',.34);
  const footGuard = P.shell([V(.276,.292,.242),V(.321,.279,.248),V(.368,.258,.248),
    V(.425,.241,.247),V(.465,.230,.243)],
  { material:capSteel,width:[.026,.061,.061,.049,.018],up:[0,0,1],
    crown:[.003,.008,.010,.008,.003],thickness:.002,lip:.002,samples:12,across:8 });
  const guardScrew = V(.438,.239,.253);
  const guard = batch(footGuard,bolt(guardScrew,Z,.005));
  guard.userData.screwSeats = [guardScrew];
  part('silencer_protection','Silencer foot guard','exhaust',guard,[-.14,.08,.42],
    'Formed cover on the outside of the silencer next to the rider footrest.','Coated stainless steel',.18);
  const tabs = [V(.536,.289,.173),V(.564,.276,.150)];
  part('silencer_hanger','Manifold and silencer mounting stays','exhaust',batch(
    ...tabs.flatMap((p,i) => [P.rectTube([[p.x+.019,p.y-.055,p.z-.008],
      [p.x+.007,p.y-.014,p.z],p.toArray()],.019,.005,{ material:M.darkSteel,bendRadius:.010 }),
    ring(p,Z,.004,.011,.010,M.rubber),bolt(p.clone().add(V(0,0,.005)),Z,i ? .008 : .010)]),
  ),[-.20,.12,.43],'Two isolated mount seats tie the underfloor exhaust to the right carrier.',
  'Steel and elastomer',.29);
}

export function buildExhaust({ part,L }) {
  headers(part);
  collector(part);
  silencer(part,L);
}
