// Hand-tuned opening waves from the design; later waves grow by one enemy each.
const OPENING_WAVES = [
  { soldiers: 3, dogs: 0 },
  { soldiers: 3, dogs: 1 },
  { soldiers: 1, dogs: 2 },
  { soldiers: 3, dogs: 2 },
  { soldiers: 3, dogs: 3 },
  { soldiers: 0, dogs: 2 },
];

export function waveComposition(wave) {
  if (!Number.isInteger(wave) || wave < 1) throw new RangeError(`wave must be an integer >= 1, got ${wave}`);
  if (wave <= OPENING_WAVES.length) return { ...OPENING_WAVES[wave - 1] };
  return { soldiers: Math.ceil(wave / 2), dogs: Math.floor(wave / 2) };
}
