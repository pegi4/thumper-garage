export function mopedExhaustVisual(option) {
  if (option.kind === 'stock') return { kind: 'stock' };
  if (option.id.endsWith('-nobaffle')) return { kind: 'insert', label: 'Insert removed in 3D' };
  if (option.id.endsWith('-straight')) return { kind: 'straight', label: 'Open header in 3D' };
  if (option.type === 'expansion') return { kind: 'chamber', label: 'Illustrative chamber fitted to the model’s header. Dimensions estimated.' };
  return { kind: 'audio', label: 'Sound only · stock exterior' };
}
