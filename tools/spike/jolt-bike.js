// SPIKE (not wired into the app): Jolt's built-in MotorcycleController (jolt-physics, MIT) on the same
// terrain, set up like the official JoltPhysics.js vehicle_motorcycle example, for comparison.
// Jolt's vehicle frame is forward +Z; the body is rotated +90° about Y so it rides along +X.
import initJolt from 'jolt-physics/wasm-compat';
import { SIZE, TREES } from './terrain.js';

let _init = null;
export const loadJolt = () => (_init ??= initJolt());

const L_STATIC = 0, L_MOVING = 1;

export class JoltBike {
  constructor(Jolt, terrain, { hz = 120, trees = TREES } = {}) {
    this.name = 'jolt';
    this.J = Jolt; this.terrain = terrain; this.dt = 1 / hz;
    const settings = new Jolt.JoltSettings();
    settings.mMaxWorkerThreads = 0;
    const objFilter = new Jolt.ObjectLayerPairFilterTable(2);
    objFilter.EnableCollision(L_STATIC, L_MOVING);
    objFilter.EnableCollision(L_MOVING, L_MOVING);
    const bp = new Jolt.BroadPhaseLayerInterfaceTable(2, 2);
    bp.MapObjectToBroadPhaseLayer(L_STATIC, new Jolt.BroadPhaseLayer(0));
    bp.MapObjectToBroadPhaseLayer(L_MOVING, new Jolt.BroadPhaseLayer(1));
    settings.mObjectLayerPairFilter = objFilter;
    settings.mBroadPhaseLayerInterface = bp;
    settings.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(bp, 2, objFilter, 2);
    this.jolt = new Jolt.JoltInterface(settings);
    Jolt.destroy(settings);
    this.ps = this.jolt.GetPhysicsSystem();
    this.bi = this.ps.GetBodyInterface();

    // heightfield: sample index = iz·N + ix, world = offset + scale·(ix, h, iz)
    const N = 512, cell = SIZE / (N - 1);
    const hs = new Jolt.HeightFieldShapeSettings();
    hs.mOffset.Set(-SIZE / 2, 0, -SIZE / 2);
    hs.mScale.Set(cell, 1, cell);
    hs.mSampleCount = N;
    hs.mBlockSize = 4;
    hs.mHeightSamples.resize(N * N);
    const view = new Float32Array(Jolt.HEAPF32.buffer, Jolt.getPointer(hs.mHeightSamples.data()), N * N);
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) view[iz * N + ix] = terrain.h(-SIZE / 2 + ix * cell, -SIZE / 2 + iz * cell);
    const hfShape = hs.Create().Get();
    const ground = this.bi.CreateBody(new Jolt.BodyCreationSettings(hfShape, new Jolt.RVec3(0, 0, 0), new Jolt.Quat(0, 0, 0, 1), Jolt.EMotionType_Static, L_STATIC));
    ground.SetFriction(0.8);
    this.bi.AddBody(ground.GetID(), Jolt.EActivation_DontActivate);
    for (const [x, z, r] of trees) {
      const s = new Jolt.CylinderShape(3, r, 0.05);
      const b = this.bi.CreateBody(new Jolt.BodyCreationSettings(s, new Jolt.RVec3(x, terrain.h(x, z) + 3, z), new Jolt.Quat(0, 0, 0, 1), Jolt.EMotionType_Static, L_STATIC));
      b.SetRestitution(0.3); b.SetFriction(0.1);
      this.bi.AddBody(b.GetID(), Jolt.EActivation_DontActivate);
    }

    // motorcycle (values from the official example)
    const hl = 0.4, hw = 0.2, hh = 0.3;
    const shape = new Jolt.OffsetCenterOfMassShapeSettings(new Jolt.Vec3(0, -hh, 0), new Jolt.BoxShapeSettings(new Jolt.Vec3(hw, hh, hl))).Create().Get();
    const bcs = new Jolt.BodyCreationSettings(shape, new Jolt.RVec3(0, 5, 0), Jolt.Quat.prototype.sRotation(new Jolt.Vec3(0, 1, 0), Math.PI / 2), Jolt.EMotionType_Dynamic, L_MOVING);
    bcs.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    bcs.mMassPropertiesOverride.mMass = 240;
    this.body = this.bi.CreateBody(bcs);
    this.bi.AddBody(this.body.GetID(), Jolt.EActivation_Activate);
    const vehicle = new Jolt.VehicleConstraintSettings();
    vehicle.mMaxPitchRollAngle = (60 * Math.PI) / 180;
    vehicle.mWheels.clear();
    const caster = (30 * Math.PI) / 180;
    const mk = (z, front) => {
      const w = new Jolt.WheelSettingsWV();
      w.mPosition = new Jolt.Vec3(0, -0.9 * hh, z);
      w.mMaxSteerAngle = front ? (30 * Math.PI) / 180 : 0;
      if (front) {
        w.mSuspensionDirection = new Jolt.Vec3(0, -1, Math.tan(caster)).Normalized();
        w.mSteeringAxis = new Jolt.Vec3(0, 1, -Math.tan(caster)).Normalized();
      }
      w.mRadius = 0.31; w.mWidth = 0.05;
      w.mSuspensionMinLength = 0.3; w.mSuspensionMaxLength = 0.5;
      w.mSuspensionSpring.mFrequency = front ? 1.5 : 2.0;
      w.mMaxBrakeTorque = front ? 500 : 250;
      vehicle.mWheels.push_back(w);
    };
    mk(0.75, true); mk(-0.75, false);
    const cs = new Jolt.MotorcycleControllerSettings();
    cs.mEngine.mMaxTorque = 150; cs.mEngine.mMinRPM = 1000; cs.mEngine.mMaxRPM = 10000;
    cs.mTransmission.mShiftDownRPM = 2000; cs.mTransmission.mShiftUpRPM = 8000; cs.mTransmission.mClutchStrength = 2;
    vehicle.mController = cs;
    cs.mDifferentials.clear();
    const diff = new Jolt.VehicleDifferentialSettings();
    diff.mLeftWheel = -1; diff.mRightWheel = 1; diff.mDifferentialRatio = (1.93 * 40) / 16;
    cs.mDifferentials.push_back(diff);
    this.constraint = new Jolt.VehicleConstraint(this.body, vehicle);
    this.constraint.SetVehicleCollisionTester(new Jolt.VehicleCollisionTesterCastCylinder(L_MOVING, 1));
    this.ps.AddConstraint(this.constraint);
    this.ps.AddStepListener(new Jolt.VehicleConstraintStepListener(this.constraint));
    this.controller = Jolt.castObject(this.constraint.GetController(), Jolt.MotorcycleController);
    this.time = 0;
  }

  reset({ x = 0, z = 0, heading = 0, speed = 0 } = {}) {
    const J = this.J;
    const id = this.body.GetID();
    this.bi.SetPositionAndRotation(id, new J.RVec3(x, this.terrain.h(x, z) + 0.75, z), J.Quat.prototype.sRotation(new J.Vec3(0, 1, 0), Math.PI / 2 + heading), J.EActivation_Activate);
    this.bi.SetLinearAndAngularVelocity(id, new J.Vec3(Math.cos(heading) * speed, 0, -Math.sin(heading) * speed), new J.Vec3(0, 0, 0));
  }

  step(inp) {
    // Jolt: forward 0..1, right -1..1, brake 0..1
    this.controller.SetDriverInput(inp.throttle, inp.steer, inp.brake, 0);
    this.bi.ActivateBody(this.body.GetID());
    this.jolt.Step(this.dt, 1);
    this.time += this.dt;
  }

  state() {
    const p = this.body.GetPosition(), v = this.body.GetLinearVelocity(), w = this.body.GetAngularVelocity();
    const r = this.body.GetRotation();
    // vehicle forward (+Z local) and right (+X local → for Jolt vehicle the side axis) in world
    const qx = r.GetX(), qy = r.GetY(), qz = r.GetZ(), qw = r.GetW();
    const rot = (vx, vy, vz) => { // q·v·q*
      const ix = qw * vx + qy * vz - qz * vy, iy = qw * vy + qz * vx - qx * vz, iz = qw * vz + qx * vy - qy * vx, iw = -qx * vx - qy * vy - qz * vz;
      return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
    };
    const f = rot(0, 0, 1), side = rot(1, 0, 0);
    const fh = Math.hypot(f[0], f[2]) || 1;
    return {
      x: p.GetX(), y: p.GetY(), z: p.GetZ(), vx: v.GetX(), vy: v.GetY(), vz: v.GetZ(),
      speed: Math.hypot(v.GetX(), v.GetZ()), fwdSpeed: (v.GetX() * f[0] + v.GetZ() * f[2]) / fh,
      yaw: Math.atan2(-f[2], f[0]), yawRate: w.GetY(), lean: Math.asin(Math.max(-1, Math.min(1, side[1]))), grounded: 2,
      quat: [qx, qy, qz, qw],
    };
  }

  dispose() { /* page-lifetime spike */ }
}
