// Share links: the exact camera angle travels as direction + zoom relative to the fitted bike, so a view
// shared from a wide desktop is framed properly on a phone.
import * as THREE from 'three';
import { t } from './i18n.js';
import { h } from './dom.js';

const deg = THREE.MathUtils.radToDeg, rad = THREE.MathUtils.degToRad;

function fitDistance(viewer, model, dir) {
  return viewer.fitPoints(viewer.bikePoints(null, model.root), { dir, apply: false })?.dist || 3;
}

/** "az,el,zoom,x,y,z" — null while the camera still sits on a named preset (the link's view= covers it). */
export function eyeParam(viewer, model) {
  if (viewer._preset) return null;
  const target = viewer.controls.target, d = viewer.camera.position.clone().sub(target), dist = d.length();
  const fit = fitDistance(viewer, model, d);
  return [deg(Math.atan2(d.z, d.x)).toFixed(0), deg(Math.asin(d.y / dist)).toFixed(0), (dist / fit).toFixed(2),
    target.x.toFixed(2), target.y.toFixed(2), target.z.toFixed(2)].join(',');
}

export function applyEye(viewer, model, text) {
  const v = String(text).split(',').map(Number);
  if (v.length !== 6 || !v.every(Number.isFinite)) return false;
  const [az, el, zoom] = v;
  const e = rad(Math.min(89, Math.max(-20, el))), a = rad(az);
  const dir = new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
  const clamp = (x) => Math.min(3, Math.max(-3, x));
  const target = new THREE.Vector3(clamp(v[3]), clamp(v[4]), clamp(v[5]));
  viewer.flyTo(target.clone().addScaledVector(dir, fitDistance(viewer, model, dir) * Math.min(4, Math.max(0.08, zoom))), target, { instant: true });
  viewer._preset = null;
  return true;
}

export async function shareLink({ url, title, text, toasts }) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ url, title, text }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toasts.show(t('Link copied. It opens this bike, colour, exhaust and view.'), { kind: 'good', timeout: 3500 }); }
  catch {
    toasts.show(h('input.link-field', { value: url, readonly: true, 'aria-label': t('Link'), onfocus: (e) => e.target.select() }), { title: t('Copy this link'), timeout: 0 });
  }
}
