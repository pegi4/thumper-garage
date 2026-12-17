// Materials for aftermarket parts: exhaust finishes (polished / brushed stainless, titanium with heat-blue gradient,
// carbon-fibre 2×2 twill, anodised aluminium black / silver / gold, chrome), rim finishes and text badges.
// Canvas textures are created only when a DOM is available (Node tests get plain PBR materials).
import * as THREE from 'three';
import { withFinish } from '../materials.js';

const hasDOM = () => typeof document !== 'undefined' && typeof document.createElement === 'function';
const cache = new Map();
const memo = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
const std = (o, finish) => withFinish(new THREE.MeshStandardMaterial(o), finish);
const phys = (o, finish) => withFinish(new THREE.MeshPhysicalMaterial(o), finish);

/** Exhaust body finishes. `vertexColors` materials (titanium) expect a per-vertex heat-tint colour attribute. */
export function exhaustMaterial(name) {
  switch (name) {
    case 'titanium': return memo('ti', () => phys({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 0.3, clearcoat: 0.2, clearcoatRoughness: 0.3 }, 'brushed'));
    case 'carbon': return carbonMaterial();
    case 'alu-black': return memo('aluBlack', () => std({ color: 0x17181a, metalness: 0.7, roughness: 0.34 }, 'anodised'));
    case 'alu-gold': return memo('aluGold', () => std({ color: 0xcfa448, metalness: 1, roughness: 0.3 }, 'anodised'));
    case 'alu-brushed': return memo('aluBrushed', () => std({ color: 0xcfd2d6, metalness: 1, roughness: 0.34 }, 'brushed'));
    case 'chrome': return memo('chrome', () => std({ color: 0xffffff, metalness: 1, roughness: 0.05 }, 'chrome'));
    case 'stainless-polished': return memo('ssPol', () => std({ color: 0xd2d4d7, metalness: 1, roughness: 0.14 }, 'polished'));
    case 'stainless-brushed': return memo('ssBr', () => std({ color: 0xc4c6c9, metalness: 1, roughness: 0.3 }, 'brushed'));
    case 'stainless-tint': return memo('ssTint', () => std({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 0.22 }, 'heatLight'));
    case 'titanium-rivet': return memo('tiRivet', () => std({ color: 0xbdbab2, metalness: 1, roughness: 0.3 }, 'brushed'));
    case 'steel-black': return memo('stBlack', () => std({ color: 0x1b1c1e, metalness: 0.5, roughness: 0.55 }, 'sooty'));
    case 'alu-silver': default: return memo('aluSilver', () => std({ color: 0xc9ccd0, metalness: 1, roughness: 0.26 }, 'anodised'));
  }
}
export const capMaterial = (type) => (type === 'carbon' ? carbonMaterial() : type === 'cnc'
  ? memo('cnc', () => std({ color: 0xb9bcc0, metalness: 1, roughness: 0.22 }, 'brushed'))
  : memo('capSS', () => std({ color: 0xc6c8cb, metalness: 1, roughness: 0.2 }, 'polished')));
export const discMaterial = () => memo('discs', () => std({ color: 0xb4b6b9, metalness: 1, roughness: 0.32 }, 'brushed'));
export const screenMaterial = () => memo('screen', () => std({ color: 0x2b2c2e, metalness: 0.9, roughness: 0.5, side: THREE.DoubleSide }));
export const rubberMat = () => memo('rubber', () => std({ color: 0x111111, metalness: 0, roughness: 0.85 }, 'rubber'));
export const bracketMat = () => memo('bracket', () => std({ color: 0x1c1d1f, metalness: 0.6, roughness: 0.45 }, 'powder'));
export const plasticMat = (hex = 0x1a1a1a) => memo(`plastic:${hex}`, () => std({ color: hex, metalness: 0, roughness: 0.5 }, 'plasticMatte'));
export const aluMat = () => memo('alu', () => std({ color: 0xc7cacd, metalness: 1, roughness: 0.32 }, 'brushed'));

/** Header tint colours from the port (t=0) to the end (t=1): straw → gold → purple → blue → metal (stainless or Ti). */
export function heatTint(t, base = 'stainless') {
  const stops = base === 'titanium'
    ? [[0, 0xd9b45a], [0.12, 0xb0703c], [0.24, 0x6b3d88], [0.38, 0x2f4f9e], [0.55, 0x8aa3c4], [0.75, 0xbdbab2], [1, 0xc2bfb7]]
    : [[0, 0xc9a35a], [0.1, 0xa86a3a], [0.2, 0x6e4a82], [0.32, 0x4a5c9a], [0.5, 0xa9adb3], [1, 0xc8c9cb]];
  t = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
    return new THREE.Color(c0).lerp(new THREE.Color(c1), (t - t0) / (t1 - t0));
  }
  return new THREE.Color(stops[stops.length - 1][1]);
}

/** 2×2 twill carbon weave (canvas). One texture shared; per-mesh repeat is set on a cloned material. */
function carbonTexture() {
  if (!hasDOM()) return null;
  return memo('carbonTex', () => {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d');
    g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, N, N);
    const k = 8, s = N / k; // 8×8 tows, 2×2 twill
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
      const over = ((i + j) >> 1) % 2 === 0; // twill: shifts by one every row
      const grd = over ? g.createLinearGradient(i * s, 0, i * s + s, 0) : g.createLinearGradient(0, j * s, 0, j * s + s);
      grd.addColorStop(0, '#15171a'); grd.addColorStop(0.5, over ? '#3a3e44' : '#2a2d32'); grd.addColorStop(1, '#121417');
      g.fillStyle = grd; g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
      g.strokeStyle = 'rgba(255,255,255,0.05)';
      for (let q = 3; q < s - 2; q += 4) { g.beginPath(); if (over) { g.moveTo(i * s + q, j * s + 1); g.lineTo(i * s + q, j * s + s - 1); } else { g.moveTo(i * s + 1, j * s + q); g.lineTo(i * s + s - 1, j * s + q); } g.stroke(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
}
export function carbonMaterial(repeat = [6, 10]) {
  return memo(`carbon:${repeat}`, () => {
    const map = carbonTexture();
    if (map) { const m = map.clone(); m.needsUpdate = true; m.repeat.set(repeat[0], repeat[1]); return new THREE.MeshPhysicalMaterial({ map: m, color: 0xffffff, metalness: 0.2, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.04 }); }
    return new THREE.MeshPhysicalMaterial({ color: 0x1e2023, metalness: 0.2, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.04 });
  });
}

/** Brand text badge (neutral sans font, no trademark artwork). */
export function badgeMaterial(text, { light = false } = {}) {
  return memo(`badge:${text}:${light}`, () => {
    if (!hasDOM() || !text) return std({ color: light ? 0xd8d8d8 : 0x202020, metalness: 0.6, roughness: 0.4 });
    const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const r = 18;
    g.fillStyle = light ? '#d9dbde' : '#18191b';
    g.beginPath(); g.moveTo(r, 0); g.arcTo(W, 0, W, H, r); g.arcTo(W, H, 0, H, r); g.arcTo(0, H, 0, 0, r); g.arcTo(0, 0, W, 0, r); g.fill();
    g.strokeStyle = light ? '#9a9da2' : '#5a5d62'; g.lineWidth = 6; g.stroke();
    g.fillStyle = light ? '#141516' : '#eceef0';
    let fs = 76; g.font = `600 ${fs}px "Helvetica Neue", Arial, sans-serif`;
    while (g.measureText(text).width > W - 70 && fs > 24) { fs -= 4; g.font = `600 ${fs}px "Helvetica Neue", Arial, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 4);
    for (const x of [22, W - 22]) { g.fillStyle = '#8c8f94'; g.beginPath(); g.arc(x, H / 2, 7, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, metalness: 0.35, roughness: 0.35 });
  });
}

/**
 * Blank riveted ID plate (no text): brushed plate, bevelled engraved border, a fine engraved double
 * rule and two rivets — what a real can carries where a maker's plate would be, used for virtual
 * (non-real) reference exhausts so the 3D model shows no made-up branding.
 */
export function blankPlateMaterial({ light = false } = {}) {
  return memo(`plate:${light}`, () => {
    if (!hasDOM()) return std({ color: light ? 0xc9ccd0 : 0x2a2b2e, metalness: 0.75, roughness: 0.38 }, 'brushed');
    const W = 512, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    // brushed plate body
    g.fillStyle = light ? '#c4c7cb' : '#2b2c2f'; rr(0, 0, W, H, 18); g.fill();
    for (let i = 0; i < 260; i++) {
      const y = (i * 7919) % H, a = 0.03 + ((i * 31) % 7) * 0.008;
      g.fillStyle = light ? `rgba(255,255,255,${a})` : `rgba(255,255,255,${a * 0.55})`;
      g.fillRect(0, y, W, 1);
    }
    // engraved border: dark cut + light lower lip (reads as a groove under any light)
    g.lineWidth = 3;
    g.strokeStyle = light ? 'rgba(40,42,46,0.55)' : 'rgba(0,0,0,0.7)'; rr(12, 12, W - 24, H - 24, 10); g.stroke();
    g.strokeStyle = light ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.16)'; rr(13.5, 14, W - 24, H - 24, 10); g.stroke();
    // fine engraved double rule across the middle (no text)
    for (const y of [H / 2 - 6, H / 2 + 6]) {
      g.fillStyle = light ? 'rgba(40,42,46,0.45)' : 'rgba(0,0,0,0.6)'; g.fillRect(70, y - 1, W - 140, 2);
      g.fillStyle = light ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.12)'; g.fillRect(70, y + 1, W - 140, 1);
    }
    // rivets
    for (const x of [34, W - 34]) {
      const gr = g.createRadialGradient(x - 2, H / 2 - 2, 1, x, H / 2, 9);
      gr.addColorStop(0, '#e4e6e9'); gr.addColorStop(1, '#6d7075');
      g.fillStyle = gr; g.beginPath(); g.arc(x, H / 2, 8, 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, metalness: 0.7, roughness: 0.36 });
  });
}

/** Rim finish material (spoked-wheel rim). */
export function rimMaterial(f) {
  return memo(`rim:${f.id}`, () => std({ color: new THREE.Color(f.hex), metalness: f.metalness ?? 1, roughness: f.roughness ?? 0.3 }, 'rim'));
}
