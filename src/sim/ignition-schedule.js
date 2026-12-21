/** Convert firing TDCs indexed by cylinder into sorted radians for an uneven schedule. */
export function unevenFiringPhases(phases, firingOrder, cycleDegrees) {
  if (firingOrder.length < 2) return null;
  const sorted = firingOrder.map((cylinder) => phases[cylinder - 1]);
  if (sorted.some((phase) => !Number.isFinite(phase) || phase < 0 || phase >= cycleDegrees)) return null;
  if (sorted.every((phase, i) => phase === i * cycleDegrees / sorted.length)) return null;
  return sorted.map((phase) => phase * (Math.PI / 180));
}

/** Ordinal of the last firing opportunity at or before an accumulated crank angle. */
export function ignitionOrdinal(angle, cycleAngle, phases) {
  let cycle = Math.floor(angle / cycleAngle);
  let start = cycle * cycleAngle;
  // Division can round across a cycle boundary. Compare absolute angles so
  // subtracting the cycle start does not move a firing point by one ULP.
  if (angle < start) start = --cycle * cycleAngle;
  else if (angle >= (cycle + 1) * cycleAngle) start = ++cycle * cycleAngle;
  for (let i = phases.length - 1; i >= 0; i--) {
    if (angle >= start + phases[i]) return cycle * phases.length + i;
  }
  return cycle * phases.length - 1;
}
