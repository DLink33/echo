import { expect, test, vi } from 'vitest';
import { Game } from '../src/components/game.js';
import { canOpenRound } from '../src/components/game-rules.js';
import { Match, handCardPoints } from '../src/components/match.js';

const number = (value, id = value) => ({
  type: 'number',
  color: 'red',
  value,
  id,
});
const card = (type, color, value = 24) => ({ type, color, value });

test('uses printed ranks and separate colored and wild action penalties', () => {
  expect(
    [
      number(0),
      number(9),
      card('echo', 'green'),
      card('mimic', 'red'),
      card('shield', 'blue'),
      card('shield', 'all'),
      card('sequence', 'yellow'),
      card('sequence', 'all'),
    ].map(value => handCardPoints(value))
  ).toEqual([0, 9, 8, 8, 8, 12, 8, 12]);
});

test('scores exact zero and negative balances together and credits a result once', () => {
  const match = new Match({ startingPoints: 9 });
  const result = {
    roundId: 1,
    winnerSeat: 3,
    hands: [[number(9)], [number(8), number(4)], [number(0), number(9)], []],
  };
  expect(match.settle(result)).toMatchObject({ award: 6, finished: true });
  expect(match.settle(result)).toBeNull();
  expect(
    match.participants.map(({ points, eliminated, tickets }) => [
      points,
      eliminated,
      tickets,
    ])
  ).toEqual([
    [0, true, 0],
    [-3, true, 0],
    [0, true, 0],
    [9, false, 6],
  ]);
});

test('Echo Bomb chooses the champion without scoring the final hands', () => {
  const match = new Match({ opponents: 1, startingPoints: 10 });
  match.settle({ roundId: 1, winnerSeat: 0, hands: [[], [number(9)]] });
  match.nextRound();
  expect(
    match.settle({ roundId: 1, winnerSeat: 0, hands: [[], []] })
  ).toBeNull();
  expect(
    match.settle({
      roundId: 2,
      winnerSeat: 1,
      reason: 'echo-bomb',
      hands: [[number(9)], []],
    })
  ).toMatchObject({ finished: true, award: 6, reason: 'echo-bomb' });
  expect(match.champion).toBe(1);
  expect(match.participants.map(player => player.points)).toEqual([10, 1]);
});

test('Quick Game awards one ticket even when the winner plays an Echo Bomb', () => {
  const match = new Match({ mode: 'quick', opponents: 1 });
  expect(
    match.settle({
      roundId: 1,
      winnerSeat: 0,
      reason: 'echo-bomb',
      hands: [[], [number(5)]],
    })
  ).toMatchObject({ finished: true, award: 1 });
  expect(match.participants.map(player => player.points)).toEqual([null, null]);
});

test('retains exact copies above seven, rotates past eliminated seats and deals only to survivors', async () => {
  const game = new Game(false, { headless: true, random: () => 0.25 });
  const match = new Match(
    { startingPoints: 40, carryover: 'all' },
    { random: () => 0.25 }
  );
  const retained = game.startingCards
    .filter(card => card.type === 'number' && card.value <= 2)
    .slice(0, 9);
  const ids = retained.map(card => card.id);
  match.settle({
    roundId: 1,
    winnerSeat: 0,
    hands: [[], Array(6).fill(number(9)), Array(6).fill(number(9)), retained],
  });
  expect(match.selectCarryover(1, [])).toBe(false);
  expect(match.selectCarryover(3, [ids[0], ids[0]])).toBe(false);
  expect(match.selectCarryover(3, ids)).toBe(true);
  match.nextRound();
  expect(match.dealer).toBe(0);
  game.resetDeck(match.roundSetup);
  const stock = game.echo.deck.drawPile.cards;
  const openerIndex = stock.findIndex(
    card => card.type === 'number' && !ids.includes(card.id)
  );
  stock.push(...stock.splice(openerIndex, 1));
  await game.deal();
  const { deck, players } = game.echo;
  expect(game.activePlayer).toBe(players[3]);
  expect(players.map(player => player.hand.cards.length)).toEqual([7, 0, 0, 9]);
  expect(players[3].hand.cards.map(card => card.id)).toEqual(ids);
  const all = [
    ...deck.drawPile.cards,
    ...deck.discardPile.cards,
    ...players.flatMap(player => player.hand.cards),
  ];
  expect(all).toHaveLength(178);
  expect(new Set(all.map(card => card.id)).size).toBe(178);
});

test('the round engine emits a settled result only once', () => {
  const game = new Game(false, { headless: true });
  const onRoundEnd = vi.fn();
  game.onRoundEnd = onRoundEnd;
  game.resetDeck(new Match().roundSetup);
  game.finishRound(game.echo.players[0]);
  game.finishRound(game.echo.players[1]);
  expect(onRoundEnd).toHaveBeenCalledExactlyOnceWith({
    roundId: 1,
    winnerSeat: 0,
    reason: 'empty-hand',
    hands: [[], [], [], []],
  });
});

test('extreme carryover leaves room to deal and reserves a legal opener', async () => {
  const game = new Game(false, {
    headless: true,
    numPlayers: 2,
    random: seededRandom(52),
  });
  const match = new Match(
    { opponents: 1, carryover: 'all', startingPoints: 5000 },
    { random: () => 0 }
  );
  const hand = game.startingCards.slice(0, -1);
  match.settle({ roundId: 1, winnerSeat: 0, hands: [[], hand] });
  expect(
    match.selectCarryover(
      1,
      hand.map(card => card.id)
    )
  ).toBe(true);
  match.nextRound(game.startingCards);
  game.resetDeck(match.roundSetup);
  await game.shuffleDeck();
  // An opening Skip can spend a Shield before deal() returns.
  let dealtSizes;
  game.onEvent = event => {
    if (event.type === 'deal')
      dealtSizes = event.players.map(player => player.hand.cards.length);
  };
  await game.deal();
  expect(dealtSizes).toEqual([7, 170]);
  expect(canOpenRound(game.echo.deck.discardPile.cards[0])).toBe(true);
});

function seededRandom(initial) {
  let seed = initial;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test('continuing a running match without presentation preserves its results', async () => {
  const { chooseCarryover } =
    await import('../src/components/opponent-strategy.js');
  async function run(skipAfter) {
    const random = seededRandom(932975);
    const game = new Game(false, { headless: true, random });
    const match = new Match({ carryover: 3 }, { random });
    for (const { seat } of match.participants)
      game.setPlayerDifficulty(seat, 'strategist');
    game.onRoundEnd = result => match.settle(result);
    let actions = 0;
    do {
      game.resetDeck(match.roundSetup);
      await game.shuffleDeck();
      await game.deal();
      while (match.phase === 'round') {
        actions++;
        if (actions === skipAfter) game.disablePresentation();
        expect(actions).toBeLessThan(1800);
        expect(await game.playOpponentTurn()).toBe(true);
      }
      for (const seat of match.activeSeats) {
        if (match.phase !== 'intermission') break;
        const ids = chooseCarryover(
          match.lastResult.hands[seat],
          match.carryoverLimit(seat),
          'strategist',
          match.standings(),
          seat,
          match.rules
        );
        expect(match.selectCarryover(seat, ids)).toBe(true);
      }
    } while (match.nextRound(game.startingCards));
    return match.history.map(
      ({ winnerSeat, standings, keptCounts, reason }) => ({
        winnerSeat,
        standings,
        keptCounts,
        reason,
      })
    );
  }
  const ordinary = await run(Infinity);
  expect(ordinary.length).toBeGreaterThan(1);
  expect(await run(20)).toEqual(ordinary);
});
