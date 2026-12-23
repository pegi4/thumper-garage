// How much work the graphics chip gets on the forest road. The Picture setting of the garage chooses (stageFor).
import { GRAPHICS } from '../core/frame-pace.js';

// best: more pixels, plants and samples, near the load at which a desktop card goes to full clock and doubles its power (measured: RTX 2080 SUPER, 75-133 W; with 3.7 megapixels, msaa 4 and near 46 it was about 200 W) · light: the same mood for about half the graphics work · cool: light, at the garage's laptop frame rate
// phone: no reflection pass (the wet road keeps its streak of sky) and no contact shading, near trees and pictures cut down
export const SETTINGS = {
  best: { ...GRAPHICS.best, megapixels: 1.8, msaa: 2, msaaBike: 4, ao: 12, blur: 20, mirror: 0.5, near: 34, far: 170, thin: 0.4, aniso: 8, vol: 30 },
  light: { fps: 60, megapixels: 1.6, msaa: 2, msaaBike: 4, ao: 6, blur: 9, mirror: 0.34, near: 22, far: 150, thin: 0.62, aniso: 4, vol: 16, bikeShadow: 0 },
  phone: { fps: 60, megapixels: 0.75, msaa: 2, msaaBike: 2, ao: 0, blur: 6, mirror: 0, near: 14, far: 105, reach: 0.62, thin: 0.72, aniso: 2, vol: 10, bikeShadow: 0, half: true, shadow: 1024 },
};
SETTINGS.cool = { ...SETTINGS.light, fps: GRAPHICS.cool.fps, megapixels: 1 };
SETTINGS.phoneCool = { ...SETTINGS.phone, fps: GRAPHICS.cool.fps, megapixels: 0.5 };

/** The Picture setting ('cool' | 'balanced' | 'best') → name in SETTINGS. A phone always gets its own. */
export const stageFor = (picture, phone) => (phone ? (picture === 'cool' ? 'phoneCool' : 'phone') : picture === 'best' ? 'best' : picture === 'cool' ? 'cool' : 'light');
const scene = (name) => ({ cool: 'light', phoneCool: 'phone' })[name] || name;
/** Two names that need the same scene differ only in pixels and frame rate. */
export const sameScene = (a, b) => scene(a) === scene(b);
