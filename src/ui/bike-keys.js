// The tenth bike uses 0. Additional bikes stay accessible through the picker.
const keys = '1234567890';

export function bikeKeyForIndex(index) {
  return Number.isInteger(index) ? keys[index] ?? null : null;
}

export function bikeIndexForEvent(event, count) {
  // Honour the typed character first: Shift+1 and a numpad arrow are not digits.
  const key = event.key || /^(?:Digit|Numpad)([0-9])$/.exec(event.code)?.[1];
  const index = key?.length === 1 ? keys.indexOf(key) : -1;
  return index < count ? index : -1;
}

export function bikeShortcutLabel(count) {
  if (count < 1) return '';
  if (count === 1) return '1';
  return count < keys.length ? `1–${keys[count - 1]}` : '1–9, 0';
}
