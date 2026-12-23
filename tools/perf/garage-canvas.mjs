// Keep the normal decal meshes in the scene without running a browser or
// including paint costs in geometry timings.
const context = new Proxy({}, {
  get(_target, key) {
    if (key === 'measureText') return () => ({ width: 10 });
    if (/create(Linear|Radial)Gradient|createPattern/.test(String(key))) return () => ({ addColorStop() {} });
    return () => {};
  },
});
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, style: {}, data: new Uint8Array(), getContext: () => context }),
};
globalThis.Path2D = class {
  moveTo() {}
  lineTo() {}
  bezierCurveTo() {}
  quadraticCurveTo() {}
  closePath() {}
  arc() {}
  rect() {}
  ellipse() {}
  addPath() {}
};
