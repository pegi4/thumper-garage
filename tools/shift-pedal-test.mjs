import assert from 'node:assert/strict';
import bmw from '../src/bikes/f900xr.js';
import husqvarna from '../src/bikes/vit401g2.js';
import { setDetail } from '../src/core/primitives.js';
import { f900xr } from '../src/data/f900xr.js';
import { vit401g2 } from '../src/data/vit401g2.js';
import { EngineSim } from '../src/sim/engine-sim.js';
import { BikePhysics, TestGround } from '../src/sim/physics.js';
import { RollingRoad } from '../src/ui/dyno.js';

setDetail(0.35);

for (const [bike, specs] of [[bmw, f900xr], [husqvarna, vit401g2]]) {
  const model = bike.build();
  const pedal = model.nodes.get('shiftPedal');
  const arm = model.nodes.get('shiftActuator');
  assert.ok(pedal && arm, specs.id);
  assert.equal(model.state.shiftPedal, 0);
  const restArm = arm.rotation.z;

  const checkStroke = ({ getPose, advance }, direction, half = false) => {
    const sample = () => {
      model.pose(getPose());
      assert.ok(Math.abs(model.state.shiftPedal) <= 1);
      assert.equal(Math.sign(pedal.rotation.z), Math.sign(model.state.shiftPedal));
      return pedal.rotation.z * direction;
    };
    assert.equal(Math.abs(sample()), 0, 'gear selection starts without a pedal jump');
    advance(0.02);
    const press = sample();
    assert.ok(press > 0 && press < (half ? 0.07 : 0.14));
    advance(0.025);
    const peak = sample();
    assert.ok(peak >= (half ? 0.06 : 0.12) && peak <= (half ? 0.07 : 0.14));
    assert.ok(press < peak);
    assert.ok(Math.abs(arm.rotation.z - restArm) > 0.01, 'the selector arm follows the pedal');
    advance(0.06);
    const release = sample();
    assert.ok(release > 0 && release < peak);
    advance(0.08);
    sample();
    assert.equal(pedal.rotation.z, 0, 'pedal returns to center');
    assert.equal(arm.rotation.z, restArm, 'selector arm returns to rest');
  };

  const dyno = new RollingRoad(specs, model.geometry);
  const dynoEngine = new EngineSim(specs);
  const dynoPose = {
    getPose: () => ({ gear: dyno.gear, shiftPedal: dyno.shiftPedal }),
    advance: dt => dyno.step(dt, dynoEngine),
  };
  assert.equal(dyno.shiftDown()?.to, 1);
  checkStroke(dynoPose, -1, true);
  assert.equal(dyno.shiftUp()?.to, 2);
  checkStroke(dynoPose, 1);
  assert.equal(dyno.shiftDown()?.to, 1);
  checkStroke(dynoPose, -1);
  assert.equal(dyno.neutral()?.to, 0);
  checkStroke(dynoPose, 1, true);
  assert.equal(dyno.shiftUp()?.to, 2);
  checkStroke(dynoPose, 1, true);
  dyno.v = dyno.kmhAt(dynoEngine.limiterRpm * 1.25, 1) / 3.6;
  assert.equal(dyno.shiftDown()?.type, 'denied');
  dynoPose.advance(0.02);
  assert.equal(dyno.shiftPedal, 0);
  assert.equal(dyno.select(3, { direct: true })?.to, 3);
  dynoPose.advance(0.04);
  assert.ok(dyno.shiftPedal > 0);
  dyno.reset();
  model.pose(dynoPose.getPose());
  assert.equal(dyno.gear, 0);
  assert.equal(pedal.rotation.z, 0);
  assert.equal(new RollingRoad(specs, model.geometry).shiftPedal, 0);

  const engine = new EngineSim(specs);
  const ride = new BikePhysics({ geometry: model.geometry, specs, engine, ground: new TestGround() });
  const ridePose = {
    getPose: () => ride.poseState(),
    advance: dt => ride.step(dt),
  };
  assert.equal(ride.shiftDown(), true);
  checkStroke(ridePose, -1, true);
  assert.equal(ride.shiftUp(), true);
  checkStroke(ridePose, 1);
  assert.equal(ride.shiftDown(), true);
  checkStroke(ridePose, -1);
  assert.equal(ride.setGear(0), true);
  checkStroke(ridePose, 1, true);
  assert.equal(ride.setGear(2), true);
  checkStroke(ridePose, 1, true);
  ride.rear.omega = engine.limiterRpm * Math.PI / (24 * ride.ratioFor(1));
  assert.equal(ride.shiftDown(), false);
  ridePose.advance(0.02);
  assert.equal(ride.poseState().shiftPedal, 0);
  assert.equal(ride.shiftUp(), true);
  ridePose.advance(0.02);
  assert.ok(ride.poseState().shiftPedal > 0);
  ride.respawn({ x: 0, z: 0 }, { speed: 5, gear: 2 });
  model.pose(ridePose.getPose());
  assert.equal(ride.gear, 2);
  assert.equal(pedal.rotation.z, 0);
  model.dispose();
}

console.log('Shift pedal and selector arm follow accepted garage and Ride shifts on both bikes.');
