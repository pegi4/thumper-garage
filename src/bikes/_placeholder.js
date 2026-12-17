// Crude placeholder bike that demonstrates the BikeModel contract (rig nodes,
// parts, explode vectors, engine params, geometry). Real bikes replace their stub
// files (src/bikes/<id>.js) with detailed builds using src/core/primitives.js.
import * as THREE from 'three';
import { BikeModel } from '../core/bike-model.js';
import { M, paint, plastic } from '../core/materials.js';

export function buildPlaceholder({ id = 'placeholder', name = 'Placeholder bike', color = 0xcc1111, specs = null } = {}) {
  const b = new BikeModel({ id, name });
  const g = b.geometry;
  const wb = (specs?.chassis?.wheelbase_mm ?? 1450) / 1000;
  const rF = 0.345, rR = 0.33;
  g.wheelbase = wb; g.frontWheelRadius = rF; g.rearWheelRadius = rR;
  g.frontAxle.set(wb, rF, 0); g.rearAxle.set(0, rR, 0);
  g.swingarmPivot.set(0.56, 0.46, 0);
  g.rakeDeg = specs?.chassis?.rake_deg ?? 27;

  const wheel = (r, w) => {
    const grp = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(r - 0.05, 0.05, 16, 48), M.tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.1, 0.012, 8, 48), M.aluminum);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, w, 20).rotateX(Math.PI / 2), M.castAlu);
    grp.add(tire, rim, hub);
    return grp;
  };

  // steering: axis passes through the front axle offset by fork offset; tilt back by rake
  const rake = THREE.MathUtils.degToRad(g.rakeDeg);
  const headBottom = new THREE.Vector3(wb - 0.28, 0.98, 0);
  b.rig.steer = b.node('steer', b.root, headBottom.toArray());
  b.rig.steer.rotation.z = rake; // +Y now leans back (toward -X)
  b.rig.forkSlider = b.node('forkSlider', b.rig.steer);
  // front axle in steer-local space
  const axleLocal = b.rig.steer.worldToLocal(g.frontAxle.clone());
  b.rig.frontWheel = b.node('frontWheel', b.rig.forkSlider, axleLocal.toArray());
  b.addPart({ id: 'front_wheel', name: 'Front wheel', group: 'wheels', parent: b.rig.frontWheel, object: wheel(rF, 0.12), explode: [0.5, 0, 0] });
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.8, 16), M.forkTube);
  fork.position.set(axleLocal.x, axleLocal.y + 0.4, 0.1);
  b.addPart({ id: 'fork', name: 'Fork legs', group: 'front', parent: b.rig.forkSlider, object: fork, explode: [0.3, 0.2, 0] });

  b.rig.swingarm = b.node('swingarm', b.root, g.swingarmPivot.toArray());
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.04), powderBox());
  arm.position.set(-0.28, -0.065, 0);
  b.addPart({ id: 'swingarm', name: 'Swingarm', group: 'rear', parent: b.rig.swingarm, object: arm, explode: [-0.3, -0.1, 0] });
  b.rig.rearWheel = b.node('rearWheel', b.rig.swingarm, [g.rearAxle.x - g.swingarmPivot.x, g.rearAxle.y - g.swingarmPivot.y, 0]);
  b.addPart({ id: 'rear_wheel', name: 'Rear wheel', group: 'wheels', parent: b.rig.rearWheel, object: wheel(rR, 0.14), explode: [-0.5, 0, 0] });

  b.rig.engine = b.node('engine', b.root, [0.72, 0.42, 0]);
  const cases = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.26), M.castAlu);
  b.addPart({ id: 'crankcase', name: 'Crankcase', group: 'engine', parent: b.rig.engine, object: cases, explode: [0, -0.3, 0] });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 24), M.castAlu);
  cyl.position.set(0.04, 0.22, 0); cyl.rotation.z = -0.2;
  b.addPart({ id: 'cylinder', name: 'Cylinder', group: 'engine', parent: b.rig.engine, object: cyl, explode: [0, 0.5, 0], explodeDelay: 0.2 });

  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16).scale(1.3, 0.6, 0.8), paint(color));
  tank.position.set(0.95, 1.0, 0);
  b.addPart({ id: 'fuel_tank', name: 'Fuel tank', group: 'bodywork', object: tank, explode: [0, 0.4, 0] });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.22), M.seatVinyl);
  seat.position.set(0.45, 0.93, 0);
  b.addPart({ id: 'seat', name: 'Seat', group: 'bodywork', object: seat, explode: [-0.1, 0.5, 0] });
  const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 12), M.blackSteel);
  frame.position.set(0.8, 0.75, 0); frame.rotation.z = 1.0;
  b.addPart({ id: 'frame', name: 'Frame', group: 'frame', object: frame });
  const fender = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.12), plastic(0xffffff));
  fender.position.set(0.05, 0.86, 0); fender.rotation.z = 0.2;
  b.addPart({ id: 'rear_fender', name: 'Rear fender', group: 'bodywork', object: fender, explode: [-0.4, 0.3, 0] });

  return b.finalize();

  function powderBox() { return M.blackSteel; }
}

export default { id: 'placeholder', build: ({ specs } = {}) => buildPlaceholder({ specs }) };
