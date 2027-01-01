import { EXPANSION_CARD_NAMES, TRAP_PENALTY } from './expansion-cards.js';

export const STANDARD_RULES = Object.freeze({
  draw2: 2,
  wild4: 4,
  battlePenalty: 4,
  fullSequencePenalty: 4,
  bombPerFuel: 2,
  echoBombFromDiscard: true,
  drawTarget: 7,
  trapPenalty: TRAP_PENALTY,
  trapCountdown: 5,
  surgeExtraTurns: 2,
  maxSurge: null,
  maxDraw: null,
});

export function nextSurgeMultiplier(current = 1, rules = STANDARD_RULES) {
  return Math.min(current * 2, rules.maxSurge ?? Infinity);
}

export function canOpenRound(card) {
  return (
    card.type !== 'wild4' && !Object.hasOwn(EXPANSION_CARD_NAMES, card.type)
  );
}
