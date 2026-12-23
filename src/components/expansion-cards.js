export const EXPANSION_CARD_NAMES = {
  sequence: 'Sequence',
  bomb: 'Bomb',
  battle: 'Wild Battle',
  refresh: 'Hand Refresh',
  draw7: 'Draw to Seven',
};

export function canAddCompanion(card, selected, next) {
  if (next === card || selected.includes(next)) return false;
  if (card.type === 'bomb') {
    return (
      selected.length < 3 && (next.color === card.color || next.color === 'all')
    );
  }

  if (
    next.type !== 'number' ||
    (card.color !== 'all' && next.color !== card.color)
  ) {
    return false;
  }
  if (!selected.length) return true;

  const step = next.value - selected.at(-1).value;
  return selected.length === 1
    ? Math.abs(step) === 1
    : step === selected[1].value - selected[0].value;
}

export function hasEnoughCompanions(card, selected) {
  if (card.type === 'bomb') return selected.length >= 1;
  return (
    selected.length >= 2 || (card.color !== 'all' && selected.length === 0)
  );
}

export function bestCompanions(card, hand) {
  if (card.type === 'bomb') {
    return hand.filter(next => canAddCompanion(card, [], next)).slice(0, 3);
  }

  const numbers = new Map();
  for (const next of hand) {
    if (canAddCompanion(card, [], next)) numbers.set(next.value, next);
  }

  let best = [];
  for (const value of numbers.keys()) {
    if (numbers.has(value - 1)) continue;
    const run = [];
    for (let rank = value; numbers.has(rank); rank++)
      run.push(numbers.get(rank));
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
