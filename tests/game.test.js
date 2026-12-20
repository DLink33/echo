import { afterEach, expect, test, vi } from 'vitest';
import { Game } from '../src/components/game.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each(['batch', 'round-robin'])(
  'draws arrivals in front and layers the sorted hand by slot after a %s deal',
  async dealMethod => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });

    const game = new Game(true, {
      numPlayers: 1,
      handSize: 10,
    });
    const { cards } = game.echo.players[0].hand;
    const deal = game.deal({ dealMethod, dealDuration: 80 });

    await vi.advanceTimersByTimeAsync(80);
    expect(cards).toHaveLength(2);
    expect(String(game.actors.at(-1))).toBe('green 2');

    await vi.runAllTimersAsync();
    await deal;

    const paintedHand = game.actors.filter(card => cards.includes(card));
    expect(cards).toHaveLength(10);
    expect(String(cards.at(-1))).toBe('green 3');
    expect(paintedHand.map(String)).toEqual(cards.map(String));
  }
);

test('sorts matching values by color and keeps that sort after drawing cards', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });

  const game = new Game(true, {
    numPlayers: 1,
    handSize: 9,
  });
  const [player] = game.echo.players;
  const { cards } = player.hand;
  const deal = game.deal({ dealMethod: 'batch', dealDuration: 80 });
  await vi.runAllTimersAsync();
  await deal;

  player.toggleHandSort();
  expect(cards.slice(0, 3).map(String)).toEqual([
    'blue 1',
    'yellow 1',
    'green 1',
  ]);

  const draw = game.echo.deck.drawCards(player.hand, 3, 80);
  await vi.runAllTimersAsync();
  await draw;

  const colors = ['red', 'blue', 'yellow', 'green'];
  const values = [1, 2, 3];
  const numberFirst = values.flatMap(value =>
    colors.map(color => `${color} ${value}`)
  );
  expect(cards.map(String)).toEqual(numberFirst);
  expect(game.actors.map(String)).toEqual(numberFirst);

  player.toggleHandSort();
  expect(cards.map(String)).toEqual(
    colors.flatMap(color => values.map(value => `${color} ${value}`))
  );
});

test.each(['batch', 'round-robin'])(
  'waits to deal and restores the original deck when resetting a %s deal',
  async dealMethod => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });

    const game = new Game(false, { numPlayers: 2, deckSize: 10 });
    const { players, deck } = game.echo;
    const originalPile = [...deck.drawPile.cards];
    const handSizes = () => players.map(player => player.hand.cards.length);
    await vi.runAllTimersAsync();
    expect(game.dealFinished).toBeNull();
    expect(handSizes()).toEqual([0, 0]);
    expect(deck.drawPile.cards).toEqual(originalPile);

    const options = { dealAll: true, dealMethod, dealDuration: 80 };
    const interruptedDeal = game.deal(options);
    expect(game.deal(options)).toBe(interruptedDeal);
    await vi.advanceTimersByTimeAsync(80);
    expect(deck.drawPile.cards).toHaveLength(8);

    game.resetDeck();
    expect(handSizes()).toEqual([0, 0]);
    expect(deck.drawPile.cards).toEqual(originalPile);
    expect(game.actors).toEqual(originalPile);
    expect(originalPile.every(card => !card.faceUp)).toBe(true);

    const nextDeal = game.deal(options);
    await vi.runAllTimersAsync();
    await Promise.all([interruptedDeal, nextDeal]);
    expect(handSizes()).toEqual([5, 5]);
    expect(deck.drawPile.cards).toHaveLength(0);

    game.resetDeck();
    expect(handSizes()).toEqual([0, 0]);
    expect(deck.drawPile.cards).toEqual(originalPile);
  }
);
