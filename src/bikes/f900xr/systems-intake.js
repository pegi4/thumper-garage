import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, batch } from './layout.js';
import { Y, Z, axis, bolt, box, line, pipe, ring, radial } from './systems-mesh.js';

const nylon = plastic('#292a2b');
const rubber = M.rubber;
export const tankPumpFlange = V(.725,.713);
export const pumpPlug = V(.747,.694,.024);
const pumpFeed = V(.731,.693,-.021);
const throttleDir = V(.13,.99).normalize();

function airbox(part,L) {
  const boxForm = (sections,material) => P.loft(sections.map(([x,y,w,top,bottom]) =>
    ({ pos:[x,y,0],w,top,bottom,nTop:3.4,nBottom:2.6 })),
  { samples:12,ring:20,material,caps:'flat' });
  const stackMouths = L.cylZ.map(z => V(.947,.789,z));
  const boxBody = batch(boxForm([
    [.909,.834,.137,.037,.026],[.921,.830,.209,.061,.064],
    [.986,.836,.246,.061,.066],[1.046,.836,.227,.057,.063],
    [1.080,.832,.160,.037,.038],
  ],nylon),...stackMouths.map(p => axis(radial([
    [.024,-.063],[.030,-.063],[.030,-.003],[.034,.006],[.035,.010],
    [.032,.015],[.027,.011],[.024,.001],
  ],M.blackPlastic),p,throttleDir)));
  boxBody.userData.stackMouths = stackMouths;
  part('airbox','Twin-runner intake silencer','fuel',boxBody,[.11,.34,-.29],
    'Moulded common airbox with two bellmouths under the tank centre panel.','Polymer',.83);

  const filterAt = V(.991,.887);
  const filter = [box(.118,.006,.173,.006,M.rubber,filterAt.toArray()),
    box(.106,.007,.159,.004,plastic('#b5a680'),filterAt.clone().add(V(0,.002)).toArray())];
  for (let i=0;i<18;i++) filter.push(box(.105,.0015,.0018,.0006,nylon,
    filterAt.clone().add(V(0,.006,(i-8.5)*.0088)).toArray()));
  part('air_filter','Rectangular pleated air filter','fuel',batch(...filter),[.11,.47,-.25],
    'Panel filter in a rubber frame, accessible with the airbox lid removed.','Paper and rubber',.13);
  const lidBolts = [-1,1].flatMap(s => [V(.938,.906,s*.078),V(1.047,.906,s*.075)]);
  part('airbox_lid','Airbox lid and clips','fuel',batch(boxForm([
    [.920,.892,.112,.006,.004],[.938,.893,.193,.026,.004],
    [1.040,.893,.197,.025,.004],[1.064,.892,.135,.007,.003],
  ],M.blackPlastic),...lidBolts.map(p => bolt(p,Y,.005))),
  [.16,.51,.28],'Removable moulded filter lid with four fastener seats.','Polymer and steel',.24);

  const inlets = [];
  const snorkels = [-1,1].flatMap(s => {
    const start = V(1.001,.853,s*.107), end = V(1.107,.855,s*.173);
    inlets.push(end);
    const points = P.bentPath([start,V(1.032,.856,s*.131),V(1.078,.855,s*.167),end],
      .030,{maxSegLength:.014});
    const profile = P.roundedRectPoints(.035,.044,.008,4);
    return [P.sweep(profile,points,{ hollow:.0023,material:nylon,spline:false }),
      ring(start,V(.81,0,s*.59),.020,.024,.008,rubber)];
  });
  const ducts = batch(...snorkels);
  ducts.userData.inlets = inlets;
  part('intake_snorkels','Left and right intake snorkels','fuel',ducts,[.23,.29,.43],
    'Two moulded open intake ducts feed the common airbox from the fairing cavities.',
    'Polymer and elastomer',.17);
}

function throttles(part,L) {
  const throttleCenters = L.cylZ.map(z => V(.932,.699,z));
  const boots = [], barrels = [], injectors = [], injectorPlugs = [], injectorFeeds = [];
  for (const [i,p] of throttleCenters.entries()) {
    const port = L.intakePorts[i];
    const boot = P.bentPath([port,V(.917,.646,p.z),V(.923,.666,p.z),
      p.clone().addScaledVector(throttleDir,-.025)],.028,{ maxSegLength:.010 });
    boots.push(pipe(boot,.029,rubber,.005),
      ring(boot.at(-1),throttleDir,.029,.0305,.009,M.stainless),
      ring(boot[0],V(-1,.27).normalize(),.0268,.030,.007,M.stainless));
    barrels.push(axis(radial([[.024,-.028],[.0305,-.028],[.031,-.018],[.033,-.013],
      [.033,.014],[.030,.018],[.030,.030],[.024,.030]],
    M.castAlu),p,throttleDir));
    const spindle = p.clone().add(V(0,.002));
    barrels.push(ring(p.clone().addScaledVector(throttleDir,.025),throttleDir,.030,.0315,.009,M.stainless),
      pipe([spindle.clone().add(V(0,0,-.031)),spindle.clone().add(V(0,0,.031))],.0032,M.steel,0));
    const leaf = axis(radial([[0,-.00075],[.0236,-.00075],[.0236,.00075],[0,.00075]],M.brass),
      spindle,V(.67,.74).normalize());
    barrels.push(leaf);
    const injectorAt = p.clone().add(V(-.033,-.011));
    const injectorAxis = V(-.44,.90).normalize();
    const feed = injectorAt.clone().addScaledVector(injectorAxis,.041);
    injectorFeeds.push(feed);
    const plug = injectorAt.clone().add(V(-.020,.022,.010));
    injectorPlugs.push(plug);
    injectors.push(axis(radial([[0,0],[.005,0],[.006,.010],[.009,.014],[.009,.029],
      [.006,.034],[.006,.042],[0,.042]],nylon),injectorAt,injectorAxis),
    ring(feed,injectorAxis,.004,.008,.004,M.rubber),
    box(.017,.014,.014,.002,M.blackPlastic,plug.toArray()));
  }
  part('intake_manifolds','Twin intake manifolds and clamps','fuel',batch(...boots),[-.17,.23,.24],
    'Two insulated runners and 61 mm bands between throttle housing and cylinder head.',
    'Elastomer and steel',.18);
  const motorPlug = V(.937,.694,.119);
  const housing = batch(...barrels,box(.041,.032,.039,.006,M.castAlu,[.924,.698,0]),
    box(.057,.053,.026,.010,nylon,[.930,.697,.091]),
    box(.024,.022,.012,.003,M.blackPlastic,motorPlug.toArray()),
    ...[-1,1].map(s => bolt(V(.932,.699+s*.015,.104),Z,.005)));
  Object.assign(housing.userData,{ boreDiameter:.048,boreCount:2,centres:throttleCenters,connector:motorPlug });
  part('throttle_body','Twin 48 mm ride-by-wire throttle housing','fuel',housing,[-.10,.28,.40],
    'Two 48 mm bores, butterfly plates and a shared electronic throttle actuator.','Cast aluminium and nylon',.64);
  const railEnds = [injectorFeeds[0].clone().add(V(0,0,-.014)),injectorFeeds[1].clone().add(V(0,0,.014))];
  const rail = batch(...injectors,pipe(railEnds,.008,M.darkSteel,0),
    pipe([railEnds[1],V(.863,.719,.084),V(.836,.694,.081),V(.784,.680,.009),pumpFeed],.0042,M.rubber,0));
  rail.userData.connectors = injectorPlugs;
  part('fuel_injectors','Two injectors and fuel rail','fuel',rail,[-.16,.33,-.40],
    'Two electrically actuated injectors share a transverse rail and quick-connect fuel feed.',
    'Steel, polymer and elastomer',.23);
  return { injectorPlugs,motorPlug };
}

function fuelPump(part) {
  const assembly = batch(
    axis(radial([[0,-.014],[.041,-.014],[.044,-.010],[.044,-.004],[.036,0],[.032,.034],
      [.023,.039],[0,.039]],M.darkSteel,28),tankPumpFlange,Y),
    ring(tankPumpFlange,Y,.035,.043,.005,M.rubber),
    box(.020,.013,.017,.003,M.blackPlastic,pumpPlug.toArray()),
    ring(pumpFeed,Y,.003,.006,.010,M.darkSteel),
    axis(radial([[0,.035],[.015,.035],[.017,.043],[.017,.098],[.013,.105],[0,.105]],M.steel),
      tankPumpFlange,Y),
    line([V(.737,.816),V(.752,.813,.023),V(.775,.780,.049)],.0018,M.steel),
    box(.028,.021,.022,.005,nylon,[.779,.781,.051]),
    box(.034,.005,.044,.003,plastic('#baae8f'),[.714,.739,-.019]));
  assembly.userData.flange = tankPumpFlange;
  assembly.userData.normal = V(0,-1);
  assembly.userData.connector = pumpPlug;
  part('fuel_pump','Tank pump and level sender','fuel',assembly,[-.20,-.26,.33],
    'Bottom-flanged in-tank pump, pickup strainer, float arm and external connector.',
    'Steel and polymer',.62);
}

export function buildIntake({part,L}) {
  airbox(part,L);
  fuelPump(part);
  return throttles(part,L);
}
