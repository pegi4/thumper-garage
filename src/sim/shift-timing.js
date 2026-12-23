// ─────────────────────────────────────────────────────────────────────────────
// How long a gear change takes on each bike. Shared by the ride (bike/drivetrain.js) and the garage rolling road
// (ui/dyno.js). The engine sound follows from it: the throttle shuts and the clutch opens, the revs fall on their own,
// the clutch bites and drags the crank onto the next ratio, the throttle comes back and the driveline takes the load.
//
//   up / down: seconds with the drive open and the throttle shut
//   bite:      seconds the clutch slips from no grip to full grip
//   gas:       seconds for the throttle to return after the drive closes
//   cut:       an upshift also cuts the ignition (shift assistant): silence at once, not when the intake has emptied
//   grip:      clutch capacity while the revs meet, × normal. The assistant leaves the clutch in: the gear dogs pull the
//              crank onto the next ratio almost at once
//
// tomos_apn6 [MEASURED, then shortened]: a rider's-view recording of an APN 6 shows two upshifts of 0.68–0.72 s from
//   throttle shut to full pull, the revs gliding down all the way. Hand shift, clutch lever and gear in one twist grip.
//   A hurried rider is taken here: 0.24 + 0.16 s.
// All others are estimates [EST] from the type of gearbox and use: big trail singles, a close-ratio supermoto, small
// street bikes, and the F 900 XR's shift assistant, which cuts the ignition without the clutch.
// ─────────────────────────────────────────────────────────────────────────────
// Big singles keep the ride's rule that the revs sit on the new ratio within 100 ms of the press (feel-test A-G2).
const BIG_SINGLE = { up: 0.065, down: 0.08, bite: 0.02, gas: 0.045 };
const TABLE = {
  tomos_apn6: { up: 0.24, down: 0.26, bite: 0.16, gas: 0.14 },
  sm610: { up: 0.055, down: 0.08, bite: 0.045, gas: 0.03 },
  sx125: { up: 0.07, down: 0.085, bite: 0.07, gas: 0.05 },
  vit401g1: { up: 0.075, down: 0.09, bite: 0.07, gas: 0.05 },
  vit401g2: { up: 0.075, down: 0.09, bite: 0.07, gas: 0.05 },
  fz6: { up: 0.08, down: 0.095, bite: 0.07, gas: 0.06 },
  f900xr: { up: 0.05, down: 0.07, bite: 0.05, gas: 0.03, cut: true, grip: 2.2 },
};
export const shiftTiming = (id) => TABLE[id] || BIG_SINGLE;

/** 0 → 1 while a timer runs from `total` down to 0 (smooth at both ends); 1 when it is over. */
export const easeIn = (left, total) => {
  if (!(left > 0) || !(total > 0)) return 1;
  const x = Math.max(0, 1 - left / total);
  return x * x * (3 - 2 * x);
};
