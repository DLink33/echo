import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Game } from '../src/components/game.js';

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('spreads before shuffling and deals from the same reassembled order', async () => {
  const game = new Game(true, { numPlayers: 1 });
  const {
    deck,
    players: [player],
  } = game.echo;
  const original = [...deck.drawPile.cards];
  const shuffle = game.shuffleDeck();

  expect(game.shuffleDeck()).toBe(shuffle);
  expect(await game.deal()).toBe(false);
  expect(player.hand.cards).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(489);
  expect(deck.drawPile.cards).toEqual(original);
  await vi.advanceTimersByTimeAsync(1);

  const shuffled = [...deck.drawPile.cards];
  expect(shuffled.map(String)).not.toEqual(original.map(String));
  expect(new Set(shuffled)).toEqual(new Set(original));
  expect(game.actors).toEqual(shuffled);
  expect(new Set(shuffled.map(card => card.pos.x)).size).toBeGreaterThan(2);
  expect(new Set(shuffled.map(card => card.pos.y)).size).toBeGreaterThan(2);

  await vi.runAllTimersAsync();
  expect(await shuffle).toBe(true);
  expect(deck.drawPile.cards).toEqual(shuffled);
  for (const [index, card] of shuffled.entries()) {
    expect(card.pos).toEqual(deck.drawPileCardPosition(index));
    expect(card.transform.dest).toBeNull();
  }

  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;
  expect(new Set(player.hand.cards)).toEqual(new Set(shuffled.slice(-3)));
  expect(await game.shuffleDeck()).toBe(false);
});

test('reset cancels a shuffle and restores the original order for the next deal', async () => {
  const game = new Game(true, { numPlayers: 1 });
  const {
    deck,
    players: [player],
  } = game.echo;
  const original = [...deck.drawPile.cards];
  const shuffle = game.shuffleDeck();
  await vi.advanceTimersByTimeAsync(600);
  expect(deck.drawPile.cards.map(String)).not.toEqual(original.map(String));

  game.resetDeck();
  expect(deck.drawPile.cards).toEqual(original);
  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;

  expect(await shuffle).toBe(false);
  expect(new Set(player.hand.cards)).toEqual(new Set(original.slice(-3)));
  expect(deck.drawPile.cards).toEqual(original.slice(0, -3));
});
