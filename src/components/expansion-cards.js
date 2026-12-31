export const EXPANSION_CARD_NAMES = {
  sequence: 'Sequence',
  bomb: 'Bomb',
  battle: 'Wild Battle',
  refresh: 'Hand Refresh',
  draw7: 'Draw to Seven',
  echo: 'Echo',
  mimic: 'Mimic',
  trap: 'Trap',
  powerSurge: 'Power Surge',
  shield: 'Shield',
};

export const NUMBER_RANKS = Array.from({ length: 10 }, (_, rank) => rank);
export const TRAP_PENALTY = 3;
export const BOMB_FUEL_LIMIT = 3;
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

function matchesSequenceColor(sequence, card) {
  return sequence.color === 'all' || card.color === sequence.color;
}

export function canAddCompanion(card, selected, next) {
  if (next === card || selected.includes(next)) return false;
  if (card.type === 'bomb') {
    return (
      selected.length < BOMB_FUEL_LIMIT &&
      (next.color === card.color || next.color === 'all')
    );
  }

  if (
    (next.type !== 'number' && next.type !== 'mimic') ||
    (!selected.length && !matchesSequenceColor(card, next))
  ) {
    return false;
  }
  return !sequenceAssignments([...selected, next]).next().done;
}

export function hasEnoughCompanions(card, selected, fromDiscard = false) {
  if (card.type === 'bomb') return selected.length >= 1;
  return (!fromDiscard && selected.length === 0) || selected.length >= 2;
}

export function bestCompanions(card, hand, { required } = {}) {
  if (card.type === 'bomb') {
    return hand
      .filter(next => canAddCompanion(card, [], next))
      .slice(0, BOMB_FUEL_LIMIT);
  }

  const numbers = new Map();
  const starts = new Map();
  const mimics = [];
  let startingMimic;
  const remember = (ranks, next) => {
    if (!required || ranks.get(next.value) !== required)
      ranks.set(next.value, next);
  };
  for (const next of hand) {
    const matchesStart = matchesSequenceColor(card, next);
    if (next.type === 'mimic') {
      mimics.push(next);
      if (matchesStart) startingMimic ??= next;
    } else if (next.type === 'number') {
      remember(numbers, next);
      if (matchesStart) remember(starts, next);
    }
  }

  let best = [];
  const startingRanks = startingMimic
    ? [...new Set([...starts.keys(), ...NUMBER_RANKS])]
    : [...starts.keys()];
  for (const step of [1, -1]) {
    for (const start of startingRanks) {
      const first = starts.get(start) ?? startingMimic;
      const availableMimics =
        first.type === 'mimic' ? mimics.filter(next => next !== first) : mimics;
      const run = [first];
      let mimicIndex = 0;
      for (let rank = start + step; rank >= 0 && rank <= 9; rank += step) {
        const next = numbers.get(rank) ?? availableMimics[mimicIndex++];
        if (!next) break;
        run.push(next);
      }
      if (required && !run.includes(required)) {
        if (required.type !== 'mimic' || run.length < 2) continue;
        // A Mimic can replace any rank after the color-matched lead.
        run[1] = required;
      }
      if (run.length > best.length) best = run;
    }
  }
  return hasEnoughCompanions(card, best) ? best : [];
}

export function numberTotal(hand) {
  return hand.reduce(
    (total, card) => total + (card.type === 'number' ? card.value : 0),
    0
  );
}
