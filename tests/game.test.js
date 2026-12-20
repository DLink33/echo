import { afterEach, expect, test, vi } from 'vitest';
import { Game } from '../src/components/game.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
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

test('starts the glow on play and passes the turn only after the card lands', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  vi.spyOn(Math, 'random').mockReturnValue(0.9999);
  const game = new Game(false, { numPlayers: 2, deckSize: 8, handSize: 2 });
  const {
    deck,
    players: [player, opponent],
  } = game.echo;
  const deal = game.deal({ dealMethod: 'round-robin', dealDuration: 20 });

  expect(player.hasTurn).toBe(false);
  expect(await player.playCard(player.hand.cards[0])).toBe(false);
  await vi.runAllTimersAsync();
  await deal;

  const [firstCopy, selected] = player.hand.cards;
  const [opponentCard] = opponent.hand.cards;
  expect(String(firstCopy)).toBe(String(selected));
  expect(await opponent.playCard(opponentCard)).toBe(false);
  expect(await player.playCard(opponentCard)).toBe(false);

  const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');
  const play = player.playCard(selected);
  expect(moveGlow).toHaveBeenCalledWith(opponent);
  expect(player.hasTurn).toBe(true);
  expect(await player.playCard(firstCopy)).toBe(false);
  expect(deck.discardPile.cards[0]).toBe(selected);
  expect(player.hand.cards).toEqual([firstCopy]);
  expect(opponent.hand.cards).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(299);
  expect(player.hasTurn).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(await play).toBe(true);
  expect(selected.pos).toEqual(deck.discardPile.pos);
  expect(opponent.hasTurn).toBe(true);

  await vi.advanceTimersByTimeAsync(649);
  expect(deck.discardPile.cards).toHaveLength(1);
  await vi.runAllTimersAsync();
  expect(deck.discardPile.cards.at(-1)).toBe(opponentCard);
  expect(opponentCard.faceUp).toBe(true);
  expect(player.hasTurn).toBe(true);
  expect(opponent.hasTurn).toBe(false);
});

test.each([1, 4])(
  'skips empty seats and ends play with %i players',
  async numPlayers => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(true, { numPlayers, deckSize: 2 });
    const [player] = game.echo.players;
    const deal = game.deal({ dealAll: true, dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;

    const play = player.playCard(player.hand.cards[0]);
    await vi.runAllTimersAsync();
    expect(await play).toBe(true);

    if (numPlayers === 1) {
      expect(player.hasTurn).toBe(true);
      const lastPlay = player.playCard(player.hand.cards[0]);
      await vi.runAllTimersAsync();
      expect(await lastPlay).toBe(true);
    }

    expect(game.activePlayer).toBeNull();
    expect(game.echo.deck.discardPile.cards).toHaveLength(2);
    expect(game.echo.players.every(seat => !seat.hasTurn)).toBe(true);
  }
);

test.each([0, 650])(
  'resets and redeals %i ms into the opponent turn',
  async opponentTime => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(true, { numPlayers: 2, deckSize: 4 });
    const {
      deck,
      players: [player, opponent],
    } = game.echo;
    const original = [...deck.drawPile.cards];
    const options = { dealAll: true, dealDuration: 20 };
    const deal = game.deal(options);
    await vi.runAllTimersAsync();
    await deal;

    const play = player.playCard(player.hand.cards[0]);
    await vi.advanceTimersByTimeAsync(300);
    expect(await play).toBe(true);
    expect(opponent.hasTurn).toBe(true);
    await vi.advanceTimersByTimeAsync(opponentTime);
    expect(deck.discardPile.cards).toHaveLength(opponentTime === 0 ? 1 : 2);

    game.resetDeck();
    expect(game.activePlayer).toBeNull();
    expect(deck.drawPile.cards).toEqual(original);
    expect(deck.discardPile.cards).toHaveLength(0);
    const newDeal = game.deal(options);
    await vi.runAllTimersAsync();
    await newDeal;

    expect(player.hasTurn).toBe(true);
    expect(player.hand.cards).toHaveLength(2);
    expect(opponent.hand.cards).toHaveLength(2);
    expect(deck.discardPile.cards).toHaveLength(0);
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
