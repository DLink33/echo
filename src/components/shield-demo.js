import { Deck } from './deck.js';

export const SHIELD_DEMO_HAND_SIZE = 3;

export function shieldDemoDeck() {
  const stock = new Deck().drawPile.cards;
  // Batch deal to the player, then the opponent. Opening Reverse starts the
  // opponent's turn so they can play Skip into the player's red Shield.
  const drawOrder = [
    ['shield', 'red'],
    ['number', 'blue', 5],
    ['number', 'green', 2],
    ['skip', 'red'],
    ['number', 'red', 7],
    ['number', 'yellow', 2],
    ['reverse', 'red'],
    ['number', 'green', 8],
  ];
  return drawOrder
    .map(([type, color, value]) => {
      const card = stock.find(
        card =>
          card.type === type &&
          card.color === color &&
          (value === undefined || card.value === value)
      );
      if (!card)
        throw new Error(`Missing ${color} ${type} for the Shield demo.`);
      return card;
    })
    .reverse();
}
