// A redraw of the custom shop panel must wait for the click of the press that caused it: a mouse blurs the field before
// pointerup, a finger after it. The same in a real browser: tools/shop-touch-test.mjs.
//   node tools/shop-press-test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import './shop-panel-dom.mjs';
const { pressTracker } = await import('../src/ui/configurator.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const setup = () => {
  const el = new EventTarget(), win = new EventTarget(), log = [], press = pressTracker(el, win), draw = () => log.push('redraw');
  const fire = (type) => { (type === 'pointerdown' ? el : win).dispatchEvent(new Event(type)); };
  return { log, press, draw, fire, blur: () => press.after(draw), click: () => { log.push('click'); fire('click'); } };
};

test('a finger: the field blurs after pointerup, the click still finds its button', async () => {
  const p = setup(); p.fire('pointerdown'); p.fire('pointerup'); await wait(30); p.blur(); await wait(30); p.click(); p.blur(); await wait(20);
  assert.deepEqual(p.log, ['click', 'redraw']);
});
test('a mouse: the field blurs before pointerup, also when the button is held for a while', async () => {
  const p = setup(); p.fire('pointerdown'); p.blur(); await wait(600); p.fire('pointerup'); p.click(); await wait(20);
  assert.deepEqual(p.log, ['click', 'redraw']);
});
test('a scroll or a drag without a click does not hold the panel back', async () => {
  const p = setup(); p.fire('pointerdown'); p.blur(); p.fire('pointercancel'); await wait(20); assert.deepEqual(p.log, ['redraw']);
  p.fire('pointerdown'); p.fire('pointerup'); p.blur(); await wait(500); assert.deepEqual(p.log, ['redraw', 'redraw']);
});
test('without a press the panel is redrawn at once', () => { const p = setup(); p.blur(); assert.deepEqual(p.log, ['redraw']); });
