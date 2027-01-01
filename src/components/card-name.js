import { ECHO_SHIELD_NAME, EXPANSION_CARD_NAMES } from './expansion-cards.js';

const STANDARD_NAMES = {
  reverse: 'Reverse',
  skip: 'Skip',
  draw2: 'Draw Two',
  wild: 'Standard Echo',
  wild4: 'Echo Draw Four',
  battle: 'Echo Battle',
};

export function cardName({ type, color, symbol }, genericColor = false) {
  if (type === 'shield' && color === 'all') return ECHO_SHIELD_NAME;
  if (type === 'sequence' && color === 'all') return 'Echo Sequence';
  if (genericColor && type === 'sequence') return 'Color Sequence';
  if (genericColor && type === 'number') return 'Number cards (0–9)';
  const name = STANDARD_NAMES[type] ?? EXPANSION_CARD_NAMES[type] ?? symbol;
  if (genericColor || color === 'all') return name;
  return color[0].toUpperCase() + color.slice(1) + ' ' + name;
}
