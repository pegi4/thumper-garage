import { BoxGeometry, DoubleSide, Group, Mesh } from 'three';
import * as P from '../../core/primitives.js';
import { M, plastic } from '../../core/materials.js';
import { V, batch } from './layout.js';
import { X, Y, Z, axis, bolt, box, detail, line, pipe, ring, radial } from './systems-mesh.js';

const radCenter = V(1.157,.658);
const tilt = 8*Math.PI/180;
const toRoot = p => V(...p).applyAxisAngle(Z,tilt).add(radCenter);
const curve = z => -.005 + .016*(z/.175)**2;
const outlets = {
  hot:[-.015,-.077,-.171], cold:[-.015,-.086,.171], cap:[-.005,.092,.164],
};
const pumpIn = V(1.035,.350,.135), pumpOut = V(1.018,.397,.131);
const headReturn = V(1.076,.501,.104);
const thermostatUp = V(1.062,.528,.143);
const thermostatOut = V(1.047,.557,.135);
const reserveNeck = V(.977,.707,-.123);
const route = (points,r) => P.bentPath(points,r,{ maxSegLength:.014 });
export const coolantRoutes = {
  cold:route([toRoot(outlets.cold),V(1.121,.536,.173),V(1.084,.492,.183),
    V(1.073,.411,.182),V(1.069,.363,.171),V(1.054,.351,.143),pumpIn],.026),
  pump:route([pumpOut,V(1.018,.422,.142),V(1.037,.466,.145),V(1.065,.488,.128),headReturn],.020),
  return:route([headReturn,V(1.092,.511,.117),thermostatUp],.011),
  hot:route([thermostatOut,V(1.056,.579,.112),V(1.076,.581,.027),V(1.073,.582,-.087),
    V(1.075,.573,-.143),toRoot(outlets.hot)],.022),
  bleed:route([toRoot(outlets.cap),V(1.076,.736,.153),V(1.038,.730,.118),
    V(.999,.713,.079),V(.989,.700,-.043),reserveNeck],.019),
};

function fitted(objects) {
  const carrier = new Group().add(...objects);
  carrier.position.copy(radCenter);
  carrier.rotation.z = tilt;
  return P.mergeByMaterial(carrier);
}

function radiator(part) {
  const zSpan = .157;
  const pointsAt = (y,x) => Array.from({ length:9 },(_,i) => {
    const z = zSpan*(i-4)/4;
    return V(curve(z)+x,y,z);
  });
  const matrix = (x,y,z) => P.mat4([x,y,z]);
  const rows = detail(27,18), cols = detail(32,18);
  const finBuild = new P.GeoBuilder();
  const fin = new BoxGeometry(.006,.137/rows,.0007);
  const slat = new BoxGeometry(.013,.0017,.0394);
  for (let i=0;i<rows;i++) {
    const y = -.053+i*.137/(rows-1);
    for (let j=0;j<8;j++) {
      const z = zSpan/4*(j-3.5);
      finBuild.add(slat,P.mat4([curve(z)+.012,y,z],[0,-.054*z/.175,0]));
    }
    for (let j=0;j<cols;j++) {
      const z = zSpan*(2*j/(cols-1)-1);
      const x = curve(z)+.016;
      finBuild.add(fin,matrix(x,y+.002,z));
    }
  }
  fin.dispose();
  slat.dispose();
  const black = M.blackSteel;
  const radiatorParts = [
    new Mesh(finBuild.build(),M.radiatorCore),
    P.rectTube(pointsAt(.0155,-.001),.137,.026,{material:black,up:[1,0,0]}),
    ...[-.057,.087].map(y => P.rectTube(pointsAt(y,.001),.007,.035,{ material:black,up:[1,0,0] })),
  ];
  for (const [i,s] of [-1,1].entries()) {
    const z = s*.162;
    const port = i ? outlets.cold : outlets.hot;
    const dir = V(-.93,0,s*.37).normalize();
    radiatorParts.push(box(.044,.210,.027,.009,black,[curve(z),0,z]),
      axis(radial([[.010,-.032],[.014,-.032],[.014,-.003],[.015,.001],[.014,.004],[.010,.004]],
        black),V(...port),dir),
      box(.017,.027,.017,.004,black,[-.009,.095,s*.115]),
      ring(V(-.009,.106,s*.115),X,.003,.008,.008,M.rubber),
      bolt(V(-.003,.106,s*.115),X,.006));
  }
  radiatorParts.push(P.rectTube([[-.109,.106,-.151],[-.038,.112,-.115],[-.015,.106,-.115],
    [-.015,.106,.115],[-.038,.112,.115],[-.109,.106,.151]],.013,.007,
  { material:black,bendRadius:.012 }));
  const rad = fitted(radiatorParts);
  rad.userData.coreDimensions = [.044,.210,.350];
  rad.userData.necks = { hot:toRoot(outlets.hot),cold:toRoot(outlets.cold) };
  part('radiator','Curved crossflow radiator','cooling',rad,[.36,.18,-.21],
    'Curved crossflow core, two side tanks and rubber-isolated mounting ears. The envelope is estimated.',
    'Aluminium',2.03);
  const fill = V(...outlets.cap);
  const fillDir = V(.11,.96,.20).normalize();
  part('radiator_cap','Radiator pressure cap','cooling',fitted([
    ring(fill,fillDir,.012,.014,.025,black),
    axis(radial([[0,.008],[.018,.008],[.019,.011],[.018,.019],[.015,.022],[0,.022]],M.blackPlastic),fill,fillDir),
    box(.012,.005,.041,.002,M.blackPlastic,fill.clone().addScaledVector(fillDir,.013).toArray()),
  ]),[.18,.27,.25],'Pressure and recovery neck at the right side of the radiator.','Steel and polymer',.075);
}

function fan(part) {
  const p = V(-.018,.047,-.109), r = .058;
  const plug = V(-.029,.023,-.157);
  const fanMaterial = M.blackPlastic.clone();
  fanMaterial.side = DoubleSide;
  const blades = new P.GeoBuilder();
  for (let i=0;i<7;i++) {
    const rows = [];
    for (let j=0;j<=4;j++) {
      const t = j/4, radius = .018+(r-.021)*t;
      rows.push(Array.from({ length:4 },(_,k) => {
        const f = k/3, a = i*2*Math.PI/7 + .44*t*t + f*(.65-.35*t);
        return p.clone().add(V(-.007+f*.004-t*.004,radius*Math.cos(a),radius*Math.sin(a)));
      }));
    }
    blades.grid(rows);
  }
  const shroud = ring(p,X,r,r+.006,.019,M.blackPlastic);
  const motor = axis(radial([[0,-.024],[.015,-.024],[.022,-.019],[.022,.002],[0,.002]],M.blackSteel),p,X);
  const stays = Array.from({ length:5 },(_,i) => {
    const a = i*2*Math.PI/5;
    const from = p.clone().add(V(-.017,.017*Math.cos(a),.017*Math.sin(a)));
    const to = p.clone().add(V(-.009,r*Math.cos(a),r*Math.sin(a)));
    return P.rectTube([from,to],.005,.004,{ material:M.blackPlastic });
  });
  const object = fitted([shroud,motor,new Mesh(blades.build(),fanMaterial),...stays,
    box(.014,.019,.012,.003,M.blackPlastic,plug.toArray()),line([p,plug],.0025,M.rubber)]);
  object.userData.connector = toRoot(plug.toArray());
  part('radiator_fan','Radiator puller fan','cooling',object,[-.10,.25,-.40],
    'One shrouded electric puller, with a five-spoke motor support and sealed connector.',
    'Polymer and steel',.53);
  return object.userData.connector;
}

export const coolantSensorPlug = V(1.045,.557,.158);

export function buildCooling({ part }) {
  radiator(part);
  const fanPlug = fan(part);
  const housing = batch(
    box(.045,.037,.037,.013,M.castAlu,[1.064,.548,.143]),
    ring(thermostatOut,V(-.55,.78),.009,.013,.012,M.castAlu),
    ring(thermostatUp,V(.35,-.85),.009,.013,.010,M.castAlu),
    bolt(V(1.077,.559,.161),Z,.006),bolt(V(1.073,.533,.159),Z,.006),
    box(.018,.014,.014,.002,M.blackPlastic,coolantSensorPlug.toArray()));
  part('thermostat','Thermostat and temperature sensor','cooling',housing,[.20,.12,.34],
    'Bypass thermostat with cast housing and screw-in coolant temperature sensor.',
    'Cast aluminium and polymer',.21);
  const hoses = [];
  for (const name of ['hot','cold','pump','return']) {
    const path = coolantRoutes[name], r = name === 'cold' ? .013 : .0115;
    hoses.push(pipe(path,r,M.rubber));
    for (const [end,next] of [[path[0],path[1]],[path.at(-1),path.at(-2)]]) {
      const dir = next.clone().sub(end).normalize();
      hoses.push(ring(end.clone().addScaledVector(dir,.006),dir,r-.0005,r+.001,.007,M.zincBolt));
    }
  }
  const cooling = batch(...hoses);
  cooling.userData.paths = coolantRoutes;
  part('coolant_hoses','Coolant hoses and bands','cooling',cooling,[.11,-.16,.41],
    'Moulded coolant hoses between the radiator, water pump and thermostat.',
    'Reinforced elastomer and steel',.45);
  const bottle = batch(
    box(.071,.077,.034,.013,plastic('#b4b1a2'),[.976,.666,-.123]),
    box(.045,.009,.040,.002,M.blackSteel,[.976,.626,-.122]),
    axis(radial([[0,-.010],[.012,-.010],[.012,.003],[.009,.006],[0,.006]],M.blackPlastic),reserveNeck,Y),
    pipe(coolantRoutes.bleed,.0035,M.rubber,0));
  part('coolant_reservoir','Coolant expansion tank','cooling',bottle,[-.08,.14,-.38],
    'Moulded recovery bottle and small-bore radiator overflow hose.','Polyethylene',.17);
  return fanPlug;
}
