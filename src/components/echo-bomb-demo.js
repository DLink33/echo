import { COLORS, Deck } from './deck.js';

export const ECHO_BOMB_DEMO_HAND_SIZE = 7;

export function echoBombDemoDeck() {
  const stock = new Deck().drawPile.cards;
  function take(type, color, value) {
    const index = stock.findIndex(
      card =>
        card.type === type &&
        card.color === color &&
        (value === undefined || card.value === value)
    );
    if (index === -1)
      throw new Error(`Missing ${color} ${type} for the Echo Bomb demo.`);
    return stock.splice(index, 1)[0];
  }

  const player = [
    ...COLORS.map(color => take('bomb', color)),
    take('number', 'green', 2),
    take('wild4', 'all'),
    take('refresh', 'all'),
  ];
  const opponent = [
    take('bomb', 'blue'),
    take('shield', 'all'),
    ...[1, 2, 3, 4, 5].map(value => take('number', 'yellow', value)),
  ];
  const opening = take('number', 'blue', 9);
  // The dealer pops from the end. Deal both hands in batches, then reveal 9.
  return [...stock, opening, ...opponent.reverse(), ...player.reverse()];
}
