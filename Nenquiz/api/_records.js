// Two synthetic lab records that differ in one required field (source).
const base = { description: 'the defeat of the Spanish Armada', year: 1588, fame_tier: 2 };
export const LAB_RECORDS = [
  { id: 'lab-armada-complete', ...base, source: 'https://en.wikipedia.org/wiki/Spanish_Armada' },
  { id: 'lab-armada-no-source', ...base },
];
