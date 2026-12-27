import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Card } from '../src/components/card.js';
import { Game } from '../src/components/game.js';
import * as display from '../src/display.js';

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

test('only the top card jitters while the shuffled deck is ready to deal', async () => {
  const game = new Game(false, { numPlayers: 2 });
  const { cards } = game.echo.deck.drawPile;
  const top = cards.at(-1);
  const next = cards.at(-2);
  const tilts = new Map();
  vi.spyOn(Card.prototype, 'draw').mockImplementation(function (_, __, tilt) {
    tilts.set(this, tilt);
  });
  vi.spyOn(display, 'getCanvasCtx').mockReturnValue({
    save() {},
    restore() {},
  });
  vi.spyOn(display, 'clearCanvas').mockImplementation(() => {});
  vi.spyOn(display, 'drawBg').mockImplementation(() => {});
  game.draw(19);
  expect(tilts.get(top)).toBe(0);

  game.readyToDeal = true;
  game.draw(19);
  const firstTilt = tilts.get(top);
  expect(firstTilt).not.toBe(0);
  expect(tilts.get(next)).toBe(0);
  game.draw(80);
  expect(tilts.get(top)).not.toBe(firstTilt);

  const deal = game.deal();
  expect(game.readyToDeal).toBe(false);
  game.resetDeck();
  await vi.runAllTimersAsync();
  await deal;
});

test('wash-shuffles within 80 pixels of the pile and keeps the same draw order throughout', async () => {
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
  const shuffled = [...deck.drawPile.cards];
  expect(shuffled.map(String)).not.toEqual(original.map(String));
  expect(new Set(shuffled)).toEqual(new Set(original));
  expect(game.actors).toEqual(shuffled);
  const stack = shuffled.map(card => card.getPosition());
  const spread = shuffled.map(card => card.transform.dest);
  const staysNearPile = positions =>
    positions.every(
      pos =>
        Math.hypot(pos.x - deck.drawPile.pos.x, pos.y - deck.drawPile.pos.y) <
        80
    );
  expect(staysNearPile(spread)).toBe(true);

  await vi.advanceTimersByTimeAsync(490);
  const washed = shuffled.map(card => card.transform.dest);
  expect(staysNearPile(washed)).toBe(true);
  expect(washed).not.toEqual(spread);
  expect(deck.drawPile.cards).toEqual(shuffled);
  expect(game.actors).toEqual(shuffled);
  expect(shuffled.map(card => card.pos)).toEqual(spread);
  await vi.advanceTimersByTimeAsync(620);
  expect(game.actors).toEqual(shuffled);
  expect(shuffled.map(card => card.pos)).toEqual(washed);
  expect(shuffled.map(card => card.transform.dest)).toEqual(stack);

  await vi.runAllTimersAsync();
  expect(await shuffle).toBe(true);
  expect(deck.drawPile.cards).toEqual(shuffled);
  expect(shuffled.map(card => card.pos)).toEqual(stack);
  for (const [index, card] of shuffled.entries()) {
    expect(card.pos).toEqual(deck.drawPileCardPosition(index));
    expect(card.transform.dest).toBeNull();
  }

  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;
  expect(new Set(player.hand.cards)).toEqual(new Set(shuffled.slice(-7)));
  expect(deck.discardPile.cards).toEqual([shuffled.at(-8)]);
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
  expect(new Set(player.hand.cards)).toEqual(new Set(original.slice(-7)));
  expect(deck.discardPile.cards).toEqual([original.at(-8)]);
  expect(deck.drawPile.cards).toEqual(original.slice(0, -8));
});

async function dealWithRecyclableDiscards() {
  const game = new Game(true, { numPlayers: 1, handSize: 3, deckSize: 4 });
  const [player] = game.echo.players;
  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;
  for (const symbol of ['3', '2']) {
    const play = player.playCard(
      player.hand.cards.find(card => card.symbol === symbol)
    );
    await vi.runAllTimersAsync();
    expect(await play).toBe(true);
  }
  return game;
}

test('recycled discards wash into a new draw pile before the draw continues', async () => {
  const game = await dealWithRecyclableDiscards();
  const {
    deck,
    players: [player],
  } = game.echo;
  const [older, newer, top] = deck.discardPile.cards;
  const originalTopPosition = top.getPosition();
  const newerPosition = newer.getPosition();
  expect(deck.drawPile.cards).toHaveLength(0);

  const draw = game.drawCards(player);
  expect(deck.discardPile.cards).toEqual([top]);
  expect(game.actors.at(-1)).toBe(top);
  expect(deck.drawPile.cards).toEqual([newer, older]);
  expect(deck.drawPile.cards.every(card => !card.faceUp)).toBe(true);
  expect(newer.transform.startPos).toEqual(newerPosition);
  const spread = newer.transform.dest;
  expect(spread).not.toEqual(originalTopPosition);

  await vi.advanceTimersByTimeAsync(490);
  expect(newer.transform.dest).not.toEqual(spread);
  await vi.advanceTimersByTimeAsync(620);
  expect(newer.transform.dest).toEqual(deck.drawPileCardPosition(0));
  await vi.advanceTimersByTimeAsync(469);
  expect(player.hand.cards).toHaveLength(1);
  expect(game.canDraw(player)).toBe(false);
  expect(top.pos).toEqual(originalTopPosition);
  expect(top.faceUp).toBe(true);

  await vi.runAllTimersAsync();
  expect(await draw).toBe(true);
  expect(player.hand.cards).toContain(older);
  expect(deck.drawPile.cards).toEqual([newer]);
  expect(deck.discardPile.cards).toEqual([top]);
});

test('resetting during a refill prevents the old draw from reaching the new deal', async () => {
  const game = await dealWithRecyclableDiscards();
  const {
    deck,
    players: [player],
  } = game.echo;
  const original = [...game.startingCards];
  const draw = game.drawCards(player);
  await vi.advanceTimersByTimeAsync(600);

  game.resetDeck();
  expect(deck.drawPile.cards).toEqual(original);
  const nextDeal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  expect(await draw).toBe(false);
  await nextDeal;
  expect(new Set(player.hand.cards)).toEqual(new Set(original.slice(-3)));
  expect(deck.discardPile.cards).toEqual([original[0]]);
  expect(deck.drawPile.cards).toHaveLength(0);
});
