export const PERSONALITIES = {
  ethical: 'Ethical',
  dumb: 'Dumb',
  strategist: 'Strategist',
  demolition: 'Demolition Expert',
  bully: 'Bully',
  collector: 'Collector',
};

export const personalityIds = Object.keys(PERSONALITIES);

const legacy = new Map([
  ['easy', 'ethical'],
  ['medium', 'ethical'],
  ['hard', 'strategist'],
  ['bomb-hunter', 'demolition'],
]);

export function personalityId(value) {
  if (personalityIds.includes(value)) return value;
  return legacy.get(value);
}

export function resolvePersonality(choice, random = Math.random) {
  if (choice === 'random')
    return personalityIds[Math.floor(random() * personalityIds.length)];
  return personalityId(choice) ?? 'ethical';
}
