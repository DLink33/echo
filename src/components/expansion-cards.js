export const EXPANSION_CARD_NAMES = {
  sequence: 'Sequence',
  bomb: 'Bomb',
  battle: 'Wild Battle',
  refresh: 'Hand Refresh',
  draw7: 'Draw to Seven',
  echo: 'Echo',
  mimic: 'Mimic',
  hotPotato: 'Hot Potato',
  powerSurge: 'Power Surge',
  shield: 'Shield',
};

export const NUMBER_RANKS = Array.from({ length: 10 }, (_, rank) => rank);
export const HOT_POTATO_PENALTY = 3;
export const ECHO_SHIELD_NAME = 'Echo Shield';

export function bombDrawPenalty(fuelCount, perFuel = 2) {
  return perFuel * Math.max(1, fuelCount);
}

export function* sequenceAssignments(cards) {
  for (const step of [1, -1]) {
    for (const start of NUMBER_RANKS) {
      const ranks = cards.map((_, index) => start + index * step);
      if (
        cards.every(
          (card, index) =>
            NUMBER_RANKS.includes(ranks[index]) &&
            (card.type === 'mimic' || card.value === ranks[index])
        )
      )
        yield ranks;
    }
  }
}

export function canAddCompanion(card, selected, next) {
  if (next === card || selected.includes(next)) return false;
  if (card.type === 'bomb') {
    return (
      selected.length < 3 && (next.color === card.color || next.color === 'all')
    );
  }

  if (
    (next.type !== 'number' && next.type !== 'mimic') ||
    (card.color !== 'all' && next.color !== card.color)
  ) {
    return false;
  }
  return !sequenceAssignments([...selected, next]).next().done;
}

export function hasEnoughCompanions(card, selected) {
  if (card.type === 'bomb') return selected.length >= 1;
  return selected.length === 0 || selected.length >= 2;
}

export function bestCompanions(card, hand) {
  if (card.type === 'bomb') {
    return hand.filter(next => canAddCompanion(card, [], next)).slice(0, 3);
  }

  const numbers = new Map();
  const mimics = [];
  for (const next of hand) {
    if (!canAddCompanion(card, [], next)) continue;
    if (next.type === 'mimic') mimics.push(next);
    else numbers.set(next.value, next);
  }

  let best = [];
  for (const start of new Set([...numbers.keys(), ...NUMBER_RANKS])) {
    const run = [];
    let mimicIndex = 0;
    for (const rank of NUMBER_RANKS.slice(start)) {
      const next = numbers.get(rank) ?? mimics[mimicIndex++];
      if (!next) break;
      run.push(next);
    }
    if (run.length > best.length) best = run;
  }
  return hasEnoughCompanions(card, best) ? best : [];
}

export function numberTotal(hand) {
  return hand.reduce(
    (total, card) => total + (card.type === 'number' ? card.value : 0),
    0
  );
}
