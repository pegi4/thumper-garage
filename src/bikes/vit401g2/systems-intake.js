import * as P from '../../core/primitives.js';
import { M,plastic } from '../../core/materials.js';
import { batch,V } from './layout.js';
import { Y,Z,band,bolt,box,cable,low,sweep,turned } from './systems-mesh.js';

const nylon=plastic('#313235'), paper=plastic('#d2ac70');
const feed=V(.72,.715), nipple=V(.72,.691,.027);
const nozzle=V(.758,.633,.015), top=V(.742,.673,.044);
const body=V(.724,.636), motor=V(.727,.618,-.054);
const duct=[V(.660,.631,-.047),V(.680,.664,-.087),V(.794,.677,-.090),
  V(.904,.69,-.082),V(.981,.698,-.067)];
export function buildIntake({part,L}) {
  // 24A6150610. Side-access paper cartridge, forward duct and a
  // separate connecting hose to the single 46 mm Dell'Orto body.
  const path=P.bentPath(duct,.028);
  const section=P.circlePoints(1,low()?12:20).map(p=>[p.x*.017,p.y*.011]);
  const ribs=[];
  for(const x of [.712,.759,.806,.853,.9]) {
    const y=.677+(x-.794)*.12;
    ribs.push(sweep([V(x,y,-.085),V(x+.004,y,-.085)],section,nylon,{scale:1.09,hollow:.0035}));
  }
  part('airbox','Air cleaner and forward intake duct','fuel',batch(
    box(V(.658,.632,-.033),.050,.128,.100,nylon,.018),
    box(V(.658,.632,.016),.050,.125,.01,M.rubber),
    sweep(path,section,M.blackPlastic,{hollow:.002,scale:t=>1+.17*t}),...ribs,
    box(V(.659,.701,-.025),.029,.015,.021)),
  [-.15,.31,-.23],'Moulded plenum, forward intake duct and pressure sensor. Shape estimated.',
  'Polymer',.87);
  const pleats=[];
  for(let i=0;i<19;i++) {
    const fold=box(V(.640+i*.002,.632,.026),.0015,.094,.018,paper,.001);
    fold.rotation.y=.19;
    pleats.push(fold);
  }
  part('air_filter','Pleated filter element','fuel',batch(...pleats,
    ...[-1,1].map(s=>box(V(.658,.632+s*.049,.026),.043,.007,.021,M.rubber))),
  [-.18,.16,.26],'Side-loaded filter cartridge.','Paper and elastomer',.082);
  part('airbox_lid','Air cleaner side cover','fuel',batch(
    box(V(.658,.632,.040),.05,.125,.009,nylon,.004),
    ...[-1,1].flatMap(s=>[-1,0,1].map(t=>bolt(V(.658+t*.018,.632+s*.055,.045))))),
  [-.24,.19,.39],'Six screws compress the perimeter seal.','Polymer',.18);
  const n=L.intakePort.clone().sub(body).normalize();
  const along=t=>body.clone().addScaledVector(n,t);
  part('intake_manifold','Intake socket and connecting sleeve','fuel',batch(
    band(along(.042),n,.028,.039,M.rubber,.023),
    band(along(-.036),n,.029,.03,M.rubber,.023),
    ...[-.03,.026,.055].map(d=>band(along(d),n,.03,.006,M.steel,.027))),
  [-.04,.21,-.37],'Clamped elastomer boots connect air cleaner, throttle and intake port.',
  'Rubber and steel',.13);
  const butterfly=band(body,n,.0229,.0015,M.brass);
  butterfly.rotateZ(.20);
  part('throttle_body','46 mm electronic throttle body','fuel',batch(
    turned(body,n,[[.023,-.023],[.027,-.023],[.028,-.016],[.031,-.013],[.031,.015],
      [.027,.017],[.027,.023],[.023,.023]],M.castAlu,32),butterfly,
    band(body,Z,.003,.077),band(motor,Z,.018,.037,M.blackSteel),
    box(V(.724,.637,-.037),.05,.069,.021,nylon,.009),band(V(.724,.636,.034),Z,.014,.016,nylon)),
  [.04,.28,-.26],'Dell’Orto ride-by-wire throttle with servo motor and position sensor.',
  'Aluminium and polymer',.49);
  const axis=top.clone().sub(nozzle).normalize();
  part('fuel_injector','Port fuel injector','fuel',batch(
    turned(nozzle,axis,[[0,0],[.005,0],[.005,.014],[.009,.019],[.009,.044],[.007,.046],[.007,.054],[0,.054]],M.steel),
    band(nozzle.clone().lerp(top,.62),axis,.01,.024,nylon),box(V(.756,.661,.043),.025,.017,.016)),
  [.19,.33,.23],'Single injector directed into the intake port.','Steel and polymer',.075);
  const bolts=[];
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    bolts.push(bolt(V(.72+.044*Math.cos(a),.71,.044*Math.sin(a)),V(0,-1)));
  }
  part('fuel_pump','Tank pump and level sender','fuel',batch(
    band(feed,Y,.05,.01,M.castAlu),...bolts,band(V(.72,.77),Y,.019,.106),
    box(V(.72,.831),.057,.011,.04,nylon),band(V(.72,.703,.027),Y,.007,.026),
    cable([V(.7,.772),V(.685,.793),V(.670,.809)],.0017,M.steel),
    box(V(.670,.809),.025,.021,.046,M.blackPlastic,.008),
    box(V(.705,.705,-.022),.023,.019,.019)),
  [-.07,.42,.3],'Bottom flange, electric pump, strainer and float arm.','Metal and polymer',.47);
  part('fuel_hose','Pressurised fuel line','fuel',batch(
    cable([nipple,V(.7,.685,.057),V(.709,.668,.075),top],.005,M.rubber),
    band(nipple,Y,.009,.014,nylon)),[.24,.25,.32],'Quick-release connection on the pump flange.',
  'Reinforced hose',.064);
  const can=V(.551,.576,-.066);
  part('evap_canister','Fuel vapour canister','fuel',batch(
    box(can,.056,.084,.052,nylon,.015),
    box(V(.551,.588,-.066),.06,.012,.056,M.rubber),
    cable([V(.55,.617,-.069),V(.547,.653,-.098),V(.589,.709,-.1),V(.639,.728,-.08)]),
    cable([V(.56,.611,-.065),V(.62,.578,-.093),V(.705,.588,-.089),V(.76,.625,-.022)])),
  [-.3,.07,-.32],'Collects tank vapour for purging into the intake. Routing estimated.',
  'Polymer and activated carbon',.31);
  return [motor,V(.756,.661,.043),V(.705,.705,-.022),V(.659,.701,-.025)];
}
