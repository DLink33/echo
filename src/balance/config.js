import { Card } from '../components/card.js';
import { COLORS, Deck } from '../components/deck.js';
import { COMPUTER_LEVELS } from '../components/opponent-strategy.js';
import { STANDARD_RULES } from '../components/game-rules.js';

const labels = {
  reverse: 'Reverse',
  skip: 'Skip',
  draw2: 'Draw Two',
  bomb: 'Bomb',
  sequence: 'Color Sequence',
  echo: 'Echo (colored)',
  mimic: 'Mimic',
  powerSurge: 'Power Surge',
  shield: 'Shield',
  wild: 'Standard Echo',
  wild4: 'Echo Draw Four',
  'echo-sequence': 'Echo Sequence',
  battle: 'Echo Battle',
  refresh: 'Hand Refresh',
  draw7: 'Draw to Seven',
  trap: 'Trap',
  'echo-shield': 'Echo Shield',
};

export function cardGroup(card) {
  if (card.type === 'number') return String(card.value);
  if (card.color === 'all' && ['sequence', 'shield'].includes(card.type))
    return 'echo-' + card.type;
  return card.type;
}

const groups = new Map();
for (const card of new Deck({ headless: true }).drawPile.cards) {
  const colored = card.color !== 'all';
  if (colored && card.color !== COLORS[0]) continue;
  const key = cardGroup(card);
  if (!groups.has(key)) {
    groups.set(key, {
      key,
      colored,
      name: labels[key] ?? key,
      copies: 0,
      template: {
        type: card.type,
        color: card.color,
        value: card.value,
        symbol: card.symbol,
      },
    });
  }
  groups.get(key).copies++;
}
export const deckGroups = [...groups.values()];
const defaultCounts = Object.fromEntries(
  deckGroups.map(group => [group.key, group.copies])
);

export const ruleFields = [
  { key: 'draw2', label: 'Draw Two penalty', min: 1, max: 30 },
  { key: 'wild4', label: 'Echo Draw Four penalty', min: 1, max: 30 },
  { key: 'battlePenalty', label: 'Battle penalty', min: 1, max: 30 },
  { key: 'bombPerFuel', label: 'Bomb draw per fuel card', min: 1, max: 30 },
  { key: 'drawTarget', label: 'Draw to Seven target', min: 1, max: 30 },
  { key: 'trapPenalty', label: 'Trap extra draw', min: 1, max: 30 },
  { key: 'trapCountdown', label: 'Trap countdown', min: 1, max: 30 },
  {
    key: 'surgeExtraTurns',
    label: 'Surge turns, starting at owner’s next turn',
    min: 1,
    max: 30,
  },
  {
    key: 'maxSurge',
    label: 'Maximum Surge multiplier',
    choices: [2, 4, 8, 16, 32],
  },
  {
    key: 'maxDraw',
    label: 'Maximum cards per draw event',
    min: 1,
    max: 200,
    optional: true,
  },
];

export function defaultConfig() {
  return {
    seed: 'echo-study-1',
    deals: 1000,
    players: 4,
    handSize: 7,
    maxTurns: 500,
    profiles: ['medium', 'medium', 'medium', 'medium'],
    rotateSeats: false,
    counts: { ...defaultCounts },
    rules: { ...STANDARD_RULES },
    opening: [],
  };
}

export function countCards(counts) {
  return deckGroups.reduce(
    (sum, { key, colored }) =>
      sum + (counts[key] ?? 0) * (colored ? COLORS.length : 1),
    0
  );
}

function integer(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return value;
}

export function validateConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Expected a Balance Lab configuration.');
  const config = { ...defaultConfig(), ...input };
  const {
    seed,
    players,
    handSize,
    counts,
    rules,
    profiles,
    rotateSeats,
    opening: savedOpening,
  } = config;
  if (typeof seed !== 'string' || !seed.trim() || seed.length > 100)
    throw new Error('Use a seed of 1 to 100 characters.');
  integer(config.deals, 1, 50000, 'Deals');
  integer(players, 2, 4, 'Players');
  integer(handSize, 1, 30, 'Starting hand');
  integer(config.maxTurns, 1, 3000, 'Turn limit');
  if (
    !Array.isArray(profiles) ||
    profiles.length < players ||
    profiles.some(profile => !COMPUTER_LEVELS.includes(profile))
  )
    throw new Error('Choose a computer difficulty for each seat.');
  if (typeof rotateSeats !== 'boolean')
    throw new Error('Invalid seat rotation setting.');
  if (
    !counts ||
    typeof counts !== 'object' ||
    !rules ||
    typeof rules !== 'object'
  )
    throw new Error('Expected deck counts and game rules.');
  config.counts = Object.fromEntries(
    deckGroups.map(({ key, name, copies }) => [
      key,
      integer(
        counts[key] ??
          (key === 'trap' ? counts.hotPotato : undefined) ??
          copies,
        0,
        30,
        name
      ),
    ])
  );
  config.rules = { ...STANDARD_RULES };
  const savedTrapRules = {
    trapPenalty: rules.hotPotatoPenalty,
    trapCountdown: rules.hotPotatoCountdown,
  };
  for (const field of ruleFields) {
    const { key, min, max, label, choices, optional } = field;
    const value = Object.hasOwn(rules, key)
      ? rules[key]
      : (savedTrapRules[key] ?? STANDARD_RULES[key]);
    if (choices && value !== null && !choices.includes(value))
      throw new Error(`${label} must be one of ${choices.join(', ')}.`);
    config.rules[key] =
      choices || (optional && value === null)
        ? value
        : integer(value, min, max, label);
  }
  if (countCards(config.counts) <= players * handSize)
    throw new Error(
      'The deck needs enough cards for the deal and at least one opening discard.'
    );
  if (
    !deckGroups.some(
      ({ template, key }) =>
        ['number', 'skip', 'reverse', 'draw2', 'wild'].includes(
          template.type
        ) && config.counts[key]
    )
  )
    throw new Error('Include at least one card that can open a round.');
  if (!Array.isArray(savedOpening) || savedOpening.length > handSize)
    throw new Error('Fixed opening cards must fit in Seat 1’s starting hand.');
  const opening = savedOpening.map(spec =>
    spec === 'hotPotato' ? 'trap' : spec
  );
  const exactCounts = new Map();
  for (const spec of opening) {
    const [key, color, extra] = typeof spec === 'string' ? spec.split(':') : [];
    const group = groups.get(key);
    if (
      !group ||
      extra !== undefined ||
      (color !== undefined && (!group.colored || !COLORS.includes(color)))
    )
      throw new Error(
        `Unknown opening card “${spec}”. Use a card key or key:color.`
      );
    if (color) {
      const count = (exactCounts.get(spec) ?? 0) + 1;
      if (count > config.counts[key])
        throw new Error(`There are too few copies of “${spec}”.`);
      exactCounts.set(spec, count);
    }
  }
  // Match exact colors before consuming flexible slots.
  for (const group of deckGroups) {
    const specs = opening.filter(spec => spec.split(':')[0] === group.key);
    if (
      specs.length >
      config.counts[group.key] * (group.colored ? COLORS.length : 1)
    )
      throw new Error(`There are too few copies of ${group.name}.`);
  }
  config.profiles = profiles.slice(0, players);
  config.opening = opening;
  return config;
}

export function deckTemplates(counts) {
  return deckGroups.flatMap(({ key, colored, template }) =>
    (colored ? COLORS : ['all']).flatMap(color =>
      Array.from({ length: counts[key] }, (_, copy) => ({
        ...template,
        color,
        key,
        identity: `${key}:${color}:${copy}`,
      }))
    )
  );
}

export function makeCards(templates) {
  return templates.map(
    (template, index) => new Card({ ...template, id: index + 1 })
  );
}
