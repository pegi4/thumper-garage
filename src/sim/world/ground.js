// Ground shading: five photo layers (grass, dirt, gravel, rock, leaf litter; mud = wet dirt) blended by height,
// with the worn racing line and tyre ruts drawn from track coordinates.
//   splat (vertex): dirt, gravel, rock, wet  (wet > 0 = mud, wet < 0 = leaf litter); grass = the rest
//   uv    (vertex): x = lateral distance from the racing line, y = distance along the path (|x| > 50: no path)
// Layers with no weight are skipped, so a phone reads 2 textures per layer actually on screen (the old shader
// always read 16). High quality adds a second rotated detail read and slope maps.
import * as THREE from 'three';
import { sampleTrailMask } from './trail-mask.js';

const LAYERS = {
  //        tile (m), mean luminance of the texture (linear), bump strength
  tGrass: [2.2, 0.1218, 0.7], tDirt: [2.6, 0.1469, 0.9], tGravel: [2.0, 0.2976, 0.8], tRock: [3.2, 0.2753, 1.1], tLitter: [1.7, 0.0811, 0.7],
};

export function groundMaterial({ textures, slopes, haze, low, polygonOffset = 0, hole = null }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.55, fog: false });
  if (polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -polygonOffset; m.polygonOffsetUnits = -polygonOffset * 2; }
  const uniforms = {
    tGrass: { value: textures.grass }, tDirt: { value: textures.dirt }, tGravel: { value: textures.gravel }, tRock: { value: textures.rock }, tLitter: { value: textures.litter || textures.dirt },
  };
  const fine = !low && !!slopes;
  if (fine) { uniforms.tSlopeA = { value: slopes.a }; uniforms.tSlopeB = { value: slopes.b }; }
  if (hole) { uniforms.tHole = { value: hole.tex }; uniforms.uHoleBox = { value: new THREE.Vector4(hole.x0, hole.z0, 1 / hole.w, 1 / hole.h) }; }
  const layer = (name, w, slope) => {
    const [tile, mean, bump] = LAYERS[name];
    return `if (${w} > 0.004) {
      float ht; vec3 c = thgLayer(${name}, wp, dx, dy, ${(1 / tile).toFixed(4)}, ${(1 / mean).toFixed(3)}, ht, mask);
      l_${w} = vec4(c, ht);
      ${fine && slope ? `s_${w} = (textureGrad(${slope[0]}, wp * ${(1 / tile).toFixed(4)}, dx * ${(1 / tile).toFixed(4)}, dy * ${(1 / tile).toFixed(4)}).${slope[1]} - 0.5) * (1.0 - mask) * ${bump.toFixed(2)};` : ''}
    }`;
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    haze.apply(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat; varying vec3 vWPos; varying vec2 vTrk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat; vTrk = uv; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${hole ? '#define THG_HOLE\n uniform sampler2D tHole; uniform vec4 uHoleBox;\n' + sampleTrailMask : ''}
        uniform sampler2D tGrass, tDirt, tGravel, tRock, tLitter; ${fine ? 'uniform sampler2D tSlopeA, tSlopeB;' : ''}
        varying vec4 vSplat; varying vec3 vWPos; varying vec2 vTrk;
        vec3 thgLayer(sampler2D t, vec2 p, vec2 dx, vec2 dy, float k, float invMean, out float h, out float mask) {
          const mat2 R = mat2(0.788, -0.616, 0.616, 0.788);
          vec4 a = textureGrad(t, p * k, dx * k, dy * k);
          float kb = k * 0.119;
          // broad light and dark patches only: read from a coarse mip, or stones and cracks reappear at eight times their size
          vec4 b = textureGrad(t, (R * p) * kb + vec2(0.37, 0.71), (R * dx) * kb + vec2(0.055, 0.0), (R * dy) * kb + vec2(0.0, 0.055));
          mask = 0.0;
          ${low ? '' : `float kc = k * 0.83; mask = smoothstep(0.42, 0.58, b.a);
          vec4 c = textureGrad(t, (p * R) * kc + vec2(0.53, 0.19), (dx * R) * kc, (dy * R) * kc);
          a = mix(a, c, mask);`}
          float m = dot(b.rgb, vec3(0.30, 0.55, 0.15)) * invMean;
          h = a.a * 0.78 + b.a * 0.22;
          return a.rgb * mix(1.0, m, 0.62);
        }
        vec3 thgPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
          vec3 vSigmaX = dFdx(surf_pos), vSigmaY = dFdy(surf_pos);
          vec3 R1 = cross(vSigmaY, surf_norm), R2 = cross(surf_norm, vSigmaX);
          float fDet = dot(vSigmaX, R1) * faceDirection;
          vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
          return normalize(abs(fDet) * surf_norm - vGrad);
        }
        // hay meadows away from the trail: long narrow plots, some freshly mown in swaths, some standing and tufted
        vec3 thgMeadow(vec2 p, vec2 dx, vec2 dy) {
          float u = dot(p, vec2(0.829, 0.559)), v = dot(p, vec2(-0.559, 0.829));
          u += 7.0 * sin(v * 0.013) + 1.2 * sin(v * 0.071);
          float a = u / 41.0, i = floor(a), e = a - i, j = floor(v / 190.0 + fract(sin(i * 12.99) * 437.5));
          float h = fract(sin(i * 78.23 + j * 37.71) * 4375.5), px = max(length(dx) + length(dy), 1e-3) * 0.8;
          float cut = smoothstep(0.52, 0.60, h), edge = 1.0 - smoothstep(0.0, 0.016 + px / 41.0, min(e, 1.0 - e));
          float swath = sin(u * 1.75) * clamp(1.4 - px * 1.1, 0.0, 1.0);
          float tuft = (sin(p.x * 1.31 + 2.0 * sin(p.y * 0.47)) * sin(p.y * 1.13 + 2.0 * sin(p.x * 0.39)) + 0.6 * sin(p.x * 0.43 + p.y * 0.31 + 1.5 * sin(p.y * 0.17))) * clamp(1.5 - px * 0.6, 0.0, 1.0);
          vec3 c = mix(vec3(0.84, 0.91, 0.82) + 0.12 * h, vec3(1.20, 1.10, 0.90), cut);
          return c * (1.0 + mix(0.075 * tuft, 0.055 * swath, cut) - 0.13 * edge);
        }
        // tyre grooves on the racing line: x = depth (m, negative = cut), y = how much of the pixel is groove floor
        vec2 thgRuts(vec2 q) {
          float px = fwidth(q.x), aa = clamp(0.10 / max(px, 1e-4), 0.0, 1.0), h = 0.0, g = 0.0;
          vec4 off = vec4(0.02, 0.66, -0.74, 1.42), amp = vec4(1.0, 0.75, 0.7, 0.5);
          vec4 c = off + 0.16 * sin(q.y * vec4(0.09, 0.071, 0.083, 0.055) + vec4(0.0, 1.9, 4.1, 2.7)) + 0.03 * sin(q.y * vec4(0.61, 0.53, 0.47, 0.71) + vec4(1.3, 0.2, 2.2, 5.1));
          vec4 k = amp * smoothstep(vec4(-0.35), vec4(0.9), sin(q.y * vec4(0.083, 0.067, 0.074, 0.059) + vec4(1.0, 2.6, 0.4, 3.9)));
          vec4 d = (vec4(q.x) - c) / (0.070 + px * 0.5), r = (abs(vec4(q.x) - c) - 0.155) / (0.060 + px * 0.5);
          vec4 G = exp(-d * d) * k, B = exp(-r * r) * k;
          float s = q.y * 8.6, knob = (0.5 + 0.5 * sin(s * 6.2832)) * clamp(1.0 - fwidth(s) * 1.6, 0.0, 1.0);
          g = max(max(G.x, G.y), max(G.z, G.w));
          h = -g * (0.026 - 0.008 * knob) + max(max(B.x, B.y), max(B.z, B.w)) * 0.012;
          return vec2(h, g) * aa;
        }`)
      .replace('#include <map_fragment>', `
        vec2 wp = vWPos.xz, dx = dFdx(wp), dy = dFdy(wp);
        #ifdef THG_HOLE
        // the trail / creek / park ribbons draw the ground here: cut the coarse terrain away
        { vec2 hu = (wp - uHoleBox.xy) * uHoleBox.zw;
          if (hu.x > 0.0 && hu.y > 0.0 && hu.x < 1.0 && hu.y < 1.0 && trailMask(hu) > 0.5) discard; }
        #endif
        vec4 sp = clamp(vec4(vSplat.xyz, abs(vSplat.w)), 0.0, 1.0);
        float wD = sp.x, wV = sp.y, wR = sp.z, wM = max(vSplat.w, 0.0), wL = max(-vSplat.w, 0.0);
        float wG = max(0.0, 1.0 - sp.x - sp.y - sp.z - sp.w), wE = max(wD, wM);
        vec4 l_wG = vec4(0.0), l_wE = vec4(0.0), l_wV = vec4(0.0), l_wR = vec4(0.0), l_wL = vec4(0.0); float mask = 0.0;
        vec2 s_wG = vec2(0.0), s_wE = vec2(0.0), s_wV = vec2(0.0), s_wR = vec2(0.0), s_wL = vec2(0.0);
        ${layer('tGrass', 'wG', ['tSlopeB', 'rg'])}
        ${layer('tDirt', 'wE', ['tSlopeA', 'rg'])}
        ${layer('tGravel', 'wV', ['tSlopeA', 'ba'])}
        ${layer('tRock', 'wR', ['tSlopeB', 'ba'])}
        ${layer('tLitter', 'wL', null)}
        vec2 rut = vec2(0.0); float worn = 0.0;
        if (abs(vTrk.x) < 5.0) {
          rut = thgRuts(vTrk) * clamp(wE * 1.2 + wV * 0.35 + wL * 0.4, 0.0, 1.0);
          worn = smoothstep(1.9, 0.3, abs(vTrk.x)) * wE;
        }
        // packed line: fines ground smooth, stones swept aside; the loose edge keeps its rubble
        l_wE.rgb = mix(l_wE.rgb, vec3(0.225, 0.150, 0.090) * (0.66 + 0.62 * l_wE.a), worn * 0.6);
        l_wE.a = mix(l_wE.a, 0.45, worn * 0.6);
        float hG = l_wG.a * 0.75 + wG * 1.15, hD = l_wE.a * 0.75 + wD * 1.15, hV = l_wV.a * 0.75 + wV * 1.15, hR = l_wR.a * 0.75 + wR * 1.15, hL = l_wL.a * 0.75 + wL * 1.15, hM = l_wE.a * 0.3 + wM * 1.3;
        float mx = max(max(max(hG, hD), max(hV, hR)), max(hM, hL)) - 0.24;
        float bG = wG > 0.004 ? max(hG - mx, 0.0) : 0.0, bD = wD > 0.004 ? max(hD - mx, 0.0) : 0.0, bV = wV > 0.004 ? max(hV - mx, 0.0) : 0.0;
        float bR = wR > 0.004 ? max(hR - mx, 0.0) : 0.0, bM = wM > 0.004 ? max(hM - mx, 0.0) : 0.0, bL = wL > 0.004 ? max(hL - mx, 0.0) : 0.0;
        float bs = 1.0 / (bG + bD + bV + bR + bM + bL + 1e-4);
        bG *= bs; bD *= bs; bV *= bs; bR *= bs; bM *= bs; bL *= bs;
        // valley colours: warm loam, buff limestone grit, yellow-green meadow
        l_wE.rgb *= vec3(1.08, 0.98, 0.86); l_wV.rgb *= vec3(0.76, 0.71, 0.63); l_wR.rgb *= vec3(0.66, 0.63, 0.57); l_wG.rgb *= vec3(1.12, 1.0, 0.78);
        vec3 albedo = l_wG.rgb * bG + l_wE.rgb * bD + l_wV.rgb * bV + l_wR.rgb * bR + l_wL.rgb * bL + l_wE.rgb * vec3(0.46, 0.43, 0.40) * bM;
        if (bG > 0.05 && abs(vTrk.x) > 5.6) albedo *= mix(vec3(1.0), thgMeadow(wp, dx, dy), bG * smoothstep(5.6, 7.9, abs(vTrk.x)));
        albedo *= 1.0 - 0.26 * rut.y + 5.0 * max(rut.x, 0.0);
        float splatH = l_wG.a * bG * 0.030 + l_wE.a * (bD * 0.045 + bM * 0.016) + l_wV.a * bV * 0.050 + l_wR.a * bR * 0.085 + l_wL.a * bL * 0.035;
        float splatWet = bM;
        // cavities read darker than the sky term alone makes them
        albedo *= 0.80 + 0.40 * (l_wG.a * bG + l_wE.a * (bD + bM) + l_wV.a * bV + l_wR.a * bR + l_wL.a * bL);
        diffuseColor.rgb *= albedo;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.46, splatWet) - 0.10 * worn;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float dist = length(vViewPosition), fadeB = 1.0 - smoothstep(14.0, 55.0, dist);
          float bump = rut.x * 1.5 ${fine ? '' : '+ splatH * 0.75 * fadeB'};
          normal = thgPerturb(-vViewPosition, normal, vec2(dFdx(bump), dFdy(bump)), faceDirection);
          ${fine ? `vec2 sl = s_wG * bG + s_wE * (bD * (1.0 - 0.65 * worn) + 0.4 * bM) + s_wV * bV + s_wR * bR;
          normal = normalize(normal - (viewMatrix * vec4(sl.x, 0.0, sl.y, 0.0)).xyz * 2.1 * fadeB);` : ''}
        }`);
  };
  m.customProgramCacheKey = () => `thg-ground-v9${hole ? '-hole' : ''}${fine ? '-fine' : ''}${low ? '-low' : ''}`;
  return m;
}
