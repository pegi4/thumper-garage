// Aerial perspective shared by every ride-world material: exponential haze whose colour warms toward the sun.
// It is applied in linear light before tone mapping, so the direct (phone) and the post-processed path agree.
import * as THREE from 'three';

export class Haze {
  constructor({ color, glow, density, sunDir }) {
    this.uniforms = {
      uHazeC: { value: color }, uHazeG: { value: glow }, uHazeS: { value: sunDir },
      uHazeK: { value: new THREE.Vector2(density, density * density * 0.9) },
    };
    this.pars = `
      uniform vec3 uHazeC, uHazeG, uHazeS; uniform vec2 uHazeK;
      vec3 thgHazeColor(vec3 dir) {
        float s = max(dot(dir, uHazeS), 0.0);
        return mix(uHazeC, uHazeG, s * s * s * 0.75);
      }
      vec3 thgHaze(vec3 col, float d, vec3 ray) {
        float f = 1.0 - exp(-d * uHazeK.x - d * d * uHazeK.y);
        return mix(col, thgHazeColor(ray / max(d, 1.0)), f);
      }`;
  }

  /** Put the haze into a built-in material's shader (replaces three's fog). Needs vViewPosition. */
  apply(shader) {
    Object.assign(shader.uniforms, this.uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${this.pars}`)
      .replace('#include <tonemapping_fragment>', `
        gl_FragColor.rgb = thgHaze(gl_FragColor.rgb, length(vViewPosition), (vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
        #include <tonemapping_fragment>`)
      .replace('#include <fog_fragment>', '');
    shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', '');
  }

  /** For materials without another onBeforeCompile hook. */
  material(mat) {
    mat.fog = false;
    mat.onBeforeCompile = (sh) => this.apply(sh);
    mat.customProgramCacheKey = () => 'thg-haze';
    return mat;
  }
}

/** Sky dome from the photo panorama. `lift` remaps elevation so the painted sun meets the light direction. */
export function skyMaterial({ map, haze, sunDir, sunAz, sunEl, mapSunEl, gain, photo }) {
  return new THREE.ShaderMaterial({
    name: 'ride-sky', side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      tSky: { value: map }, uSunDir: { value: sunDir },
      uP: { value: new THREE.Vector4(sunAz, Math.log(mapSunEl / (Math.PI / 2)) / Math.log(sunEl / (Math.PI / 2)), gain, photo ? 1 : 0) },
      ...haze.uniforms,
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = (modelMatrix * vec4(position, 0.0)).xyz;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vDir, 1.0);
        gl_Position.z = gl_Position.w * 0.99999;
      }`,
    fragmentShader: `
      uniform sampler2D tSky; uniform vec3 uSunDir; uniform vec4 uP;
      varying vec3 vDir;
      #include <common>
      ${haze.pars}
      void main() {
        vec3 d = normalize(vDir);
        float el = asin(clamp(d.y, 0.0, 1.0)) * ${(2 / Math.PI).toFixed(6)};
        el = pow(max(el, 1e-4), uP.y);
        vec2 uv = vec2(fract((atan(d.x, d.z) - uP.x) * ${(0.5 / Math.PI).toFixed(6)} + 0.5), (1.0 - el) * ${(1024 / 1056).toFixed(6)});
        vec3 s = min(textureLod(tSky, uv, 0.0).rgb, 0.955);
        vec3 q = s / (1.0 - s);
        q = max(mix(vec3(dot(q, vec3(0.3, 0.55, 0.15))), q, 1.4), 0.0); // the haze above the valley washed the blue out
        vec3 col = uP.w > 0.5 ? q * uP.z : mix(vec3(0.42, 0.55, 0.72), vec3(0.12, 0.26, 0.55), sqrt(el));
        float c = max(dot(d, uSunDir), 0.0);
        col += uHazeG * (0.35 * pow(c, 24.0) + 1.5 * pow(c, 420.0)) + vec3(18.0, 15.0, 11.0) * smoothstep(0.99985, 0.99995, c);
        col = mix(thgHazeColor(d), col, smoothstep(-0.01, 0.16, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
