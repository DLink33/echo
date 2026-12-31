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

test('includes two copies of every number in each color', () => {
  const cards = deck.drawPile.cards;
  expect(cards.filter(card => card.color !== 'all')).toHaveLength(152);
  expect(cards.filter(card => card.type === 'number')).toHaveLength(80);
  for (const color of COLORS) {
    const ranks = cards
      .filter(card => card.type === 'number' && card.color === color)
      .map(card => card.value);
    const counts = Array.from(
      { length: 10 },
      (_, rank) => ranks.filter(value => value === rank).length
    );
    expect(counts).toEqual(Array(10).fill(2));
  }
  expect(new Set(cards.map(card => card.id)).size).toBe(cards.length);
  expect(deck.discardPile.cards).toHaveLength(0);
});

test('a complete deck contains 178 cards and two of each colored action per color', () => {
  const cards = deck.drawPile.cards;
  expect(cards).toHaveLength(178);
  const coloredTypes = [
    'reverse',
    'skip',
    'draw2',
    'bomb',
    'sequence',
    'echo',
    'mimic',
    'powerSurge',
    'shield',
  ];
  for (const color of COLORS) {
    const actions = cards.filter(
      card => card.color === color && card.type !== 'number'
    );
    expect(actions).toHaveLength(18);
    for (const type of coloredTypes) {
      expect(actions.filter(card => card.type === type)).toHaveLength(2);
    }
  }
  const wilds = cards.filter(card => card.color === 'all');
  expect(wilds).toHaveLength(26);
  const wildCounts = {
    wild: 2,
    wild4: 4,
    sequence: 4,
    battle: 4,
    refresh: 4,
    draw7: 2,
    trap: 4,
    shield: 2,
  };
  for (const [type, count] of Object.entries(wildCounts)) {
    expect(wilds.filter(card => card.type === type)).toHaveLength(count);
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

test('Hand Refresh can refill the draw pile without recycling the top discard', async () => {
  const [first, second, olderDiscard, fresh] = deck.drawPile.cards;
  const refresh = deck.drawPile.cards.find(card => card.type === 'refresh');
  hand.cards.push(first, second);
  deck.drawPile.cards = [fresh];
  deck.discardPile.cards = [olderDiscard, refresh];
  deck.random = () => 0.99;
  const observeRefill = vi.fn();
  deck.onRefill = observeRefill;
  first.faceUp = second.faceUp = true;

  expect(
    await deck.refreshHand(hand, 165, undefined, undefined, () => {
      expect(deck.discardPile.cards).toEqual([
        first,
        second,
        olderDiscard,
        refresh,
      ]);
      expect(deck.publicDiscards).toEqual([olderDiscard, refresh]);
      expect([first, second].every(card => !card.faceUp)).toBe(true);
    })
  ).toBe(2);

  expect(hand.cards).toEqual([fresh, olderDiscard]);
  expect(observeRefill).toHaveBeenCalledExactlyOnceWith([olderDiscard], 3);
  expect(deck.discardPile.cards).toEqual([refresh]);
  expect(deck.drawPile.cards).toEqual([first, second]);
  expect(deck.drawPile.cards.every(card => !card.faceUp)).toBe(true);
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
