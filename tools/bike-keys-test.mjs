import assert from 'node:assert/strict';
import { BIKES } from '../src/bikes/registry.js';
import { bikeKeyForIndex, bikeIndexForEvent, bikeShortcutLabel } from '../src/ui/bike-keys.js';

for (const count of [0, 1, 5, 9, 10, 11, BIKES.length]) {
  const keys = '1234567890'.slice(0, count);
  for (const [i, key] of [...'1234567890'].entries()) {
    const expected = i < keys.length ? i : -1;
    assert.equal(bikeKeyForIndex(i), key);
    assert.equal(bikeIndexForEvent({ key }, count), expected);
    assert.equal(bikeIndexForEvent({ code: 'Digit' + key }, count), expected);
    assert.equal(bikeIndexForEvent({ code: 'Numpad' + key }, count), expected);
  }
  for (const event of [{ key: '!' , code: 'Digit1' }, { key: 'End', code: 'Numpad1' },
    { key: '11' }, { key: 'a' }, { code: 'Digit11' }, {}]) {
    assert.equal(bikeIndexForEvent(event, count), -1);
  }
}
for (const i of [-1, 1.5, 10, 11]) assert.equal(bikeKeyForIndex(i), null);
assert.deepEqual([0, 1, 5, 9, 10, 11].map(bikeShortcutLabel), ['', '1', '1–5', '1–9', '1–9, 0', '1–9, 0']);
console.log('Bike keyboard shortcuts and labels passed for zero through eleven bikes.');
