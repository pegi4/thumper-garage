// Motorcycles that can be ridden in the forest. The rider looks over the handlebar from half a metre, so each needs a
// cockpit made for that view (RIDES in cockpit.js); the garage model's own bars without hands do not hold up there.
import { RIDES } from './cockpit.js';

export const FOREST_BIKES = Object.keys(RIDES);
