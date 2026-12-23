import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Card } from '../src/components/card.js';
import { COLORS, Deck } from '../src/components/deck.js';
import { Player } from '../src/components/player.js';

let deck;
let hand;

beforeEach(() => {
  deck = new Deck();
  hand = new Player().hand;
  // Exercise real transfers without waiting for the canvas animations.
  vi.spyOn(Card.prototype, 'moveTo').mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

test('includes three copies of 2, 5, and 8 in every color', () => {
  const cards = deck.drawPile.cards;
  expect(cards.filter(card => card.color !== 'all')).toHaveLength(144);
  expect(cards.filter(card => card.type === 'number')).toHaveLength(88);
  for (const color of COLORS) {
    const ranks = cards
      .filter(card => card.type === 'number' && card.color === color)
      .map(card => card.value);
    const counts = Array.from(
      { length: 10 },
      (_, rank) => ranks.filter(value => value === rank).length
    );
    expect(counts).toEqual([1, 2, 3, 2, 2, 3, 2, 2, 3, 2]);
  }
  expect(cards.filter(card => card.type === 'wild4')).toHaveLength(4);
  expect(cards.filter(card => card.type === 'wild')).toHaveLength(4);
  expect(new Set(cards.map(card => card.id)).size).toBe(cards.length);
  expect(deck.discardPile.cards).toHaveLength(0);
});

test('a complete deck contains 170 cards with the agreed Sequence and Echo counts', () => {
  const cards = deck.drawPile.cards;
  expect(cards).toHaveLength(170);
  expect(cards.filter(card => card.color === 'all')).toHaveLength(26);
  expect(
    cards.filter(card => card.type === 'bomb').map(card => card.color)
  ).toEqual(COLORS);
  expect(
    cards.filter(card => card.type === 'sequence').map(card => card.color)
  ).toEqual([...COLORS.flatMap(color => [color, color, color]), 'all', 'all']);
  expect(cards.filter(card => card.type === 'battle')).toHaveLength(4);
  expect(cards.filter(card => card.type === 'refresh')).toHaveLength(4);
  expect(cards.filter(card => card.type === 'draw7')).toHaveLength(2);
  expect(cards.filter(card => card.type === 'hotPotato')).toHaveLength(4);
  expect(
    cards.filter(card => card.type === 'shield').map(card => card.color)
  ).toEqual([...COLORS, 'all', 'all']);
  for (const type of ['echo', 'mimic', 'powerSurge']) {
    expect(
      cards.filter(card => card.type === type).map(card => card.color)
    ).toEqual(COLORS);
  }
});

test('draws from the top of the pile in order', async () => {
  const cards = deck.drawPile.cards;
  const original = [...cards];
  await deck.drawCards(hand, 2);

  expect(hand.cards).toEqual(original.slice(-2).reverse());
  expect(cards).toEqual(original.slice(0, -2));
});

test('discards land at the pile center with individual angles', async () => {
  const [first, second] = deck.drawPile.cards.slice(-2);
  vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.5);
  const { pos } = deck.discardPile;
  const firstLanding = { ...pos, theta: pos.theta - 10 };
  const secondLanding = { ...pos, theta: pos.theta + 5 };

  await deck.discardCard(deck.drawPile, first, 300);
  await deck.discardCard(deck.drawPile, second, 300);

  expect(first.moveTo).toHaveBeenCalledWith(firstLanding, 300, 'easeOutCubic');
  expect(second.moveTo).toHaveBeenCalledWith(
    secondLanding,
    300,
    'easeOutCubic'
  );
  expect(first.pos).toEqual(firstLanding);
  expect(second.pos).toEqual(secondLanding);
});

test('value-first sorting puts all Wild cards above all colored cards', () => {
  const player = hand.parent;
  hand.cards = [...deck.drawPile.cards];
  const wildCards = hand.cards
    .filter(card => card.color === 'all')
    .sort((a, b) => a.value - b.value);

  player.sortHandByValue(false);
  expect(hand.cards.slice(-wildCards.length)).toEqual(wildCards);
  const surgeIndex = hand.cards.findLastIndex(
    card => card.type === 'powerSurge'
  );
  expect(surgeIndex).toBeLessThan(hand.cards.indexOf(wildCards[0]));

  player.sortHandByValue(false, true);
  expect(hand.cards.slice(0, wildCards.length)).toEqual(
    [...wildCards].sort((a, b) => b.value - a.value)
  );
});

test('shuffling changes the order without losing or duplicating cards', () => {
  const cards = deck.drawPile.cards;
  const original = [...cards];
  vi.spyOn(Math, 'random').mockReturnValue(0);

  deck.shuffleCards(cards);

  expect(cards).not.toEqual(original);
  expect(new Set(cards)).toEqual(new Set(original));
  expect(cards).toHaveLength(original.length);
});

test('draws the remaining cards before refilling from discards', async () => {
  const original = [...deck.drawPile.cards];
  await deck.discardCards(deck.drawPile, original.length - 3);
  expect(deck.discardPile.cards).toHaveLength(original.length - 3);
  const top = deck.discardPile.cards.at(-1);
  for (const card of deck.discardPile.cards) card.faceUp = true;

  expect(await deck.drawCards(hand, 4)).toBe(4);

  expect(hand.cards.slice(0, 3)).toEqual(original.slice(0, 3).reverse());
  expect(hand.cards).toHaveLength(4);
  expect(deck.drawPile.cards).toHaveLength(original.length - 5);
  expect(deck.drawPile.cards.every(card => !card.faceUp)).toBe(true);
  expect(deck.discardPile.cards).toEqual([top]);
  expect(top.faceUp).toBe(true);
  expect(new Set([...hand.cards, ...deck.drawPile.cards, top])).toEqual(
    new Set(original)
  );
});

test('draws only available cards when both piles together fall short', async () => {
  const cards = deck.drawPile.cards.slice(0, 2);
  deck.drawPile.cards = [...cards];
  await deck.discardCards(deck.drawPile, 1);

  expect(await deck.drawCards(hand, 3)).toBe(1);

  expect(hand.cards).toEqual([cards[0]]);
  expect(deck.drawPile.cards).toHaveLength(0);
  expect(deck.discardPile.cards).toEqual([cards[1]]);
});
