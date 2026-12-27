import { expect, test } from 'vitest';
import { Game } from '../src/components/game.js';
import {
  countCards,
  deckTemplates,
  defaultConfig,
  makeCards,
  validateConfig,
} from '../src/balance/config.js';
import {
  dealOrder,
  replayBalanceRound,
  simulateBalance,
} from '../src/balance/simulator.js';

test('deck recipes preserve the relative shuffle order of shared cards', () => {
  const current = defaultConfig();
  expect(countCards(current.counts)).toBe(178);
  const standard = deckTemplates(current.counts);
  const variant = deckTemplates({
    ...current.counts,
    'echo-sequence': 6,
    5: 1,
  });
  const baseline = dealOrder(standard, 'test-seed', 4).map(
    card => card.identity
  );
  const comparison = dealOrder(variant, 'test-seed', 4).map(
    card => card.identity
  );
  const shared = new Set(comparison.filter(id => baseline.includes(id)));
  expect(comparison.filter(id => shared.has(id))).toEqual(
    baseline.filter(id => shared.has(id))
  );
});

test('fixed opening cards reserve exact colors before wildcard requests', () => {
  const config = defaultConfig();
  config.counts.mimic = 1;
  config.opening = ['mimic', 'mimic:red', 'echo-sequence'];
  const template = deckTemplates(validateConfig(config).counts);
  const order = dealOrder(template, 'test-seed', 4, config.opening).reverse();

  expect(order[0].key).toBe('mimic');
  expect(order[0].color).not.toBe('red');
  expect(order[4]).toMatchObject({ key: 'mimic', color: 'red' });
  expect(order[8].key).toBe('echo-sequence');
  expect(new Set(order.map(card => card.identity)).size).toBe(order.length);
  expect(() =>
    validateConfig({ ...config, opening: ['mimic:red', 'mimic:red'] })
  ).toThrow(/too few/);
});

test('saved Hot Potato settings load as Trap settings', () => {
  const saved = defaultConfig();
  delete saved.counts.trap;
  delete saved.rules.trapPenalty;
  delete saved.rules.trapCountdown;
  saved.counts.hotPotato = 2;
  saved.rules.hotPotatoPenalty = 6;
  saved.rules.hotPotatoCountdown = 3;
  saved.opening = ['hotPotato'];

  const config = validateConfig(saved);
  expect(config.counts.trap).toBe(2);
  expect(config.rules).toMatchObject({ trapPenalty: 6, trapCountdown: 3 });
  expect(config.opening).toEqual(['trap']);
});

test('the headless engine limits a draw together with any Trap extras', async () => {
  const num = (color, value) => ({
    type: 'number',
    color,
    value,
    symbol: String(value),
  });
  const cards = makeCards([
    { type: 'draw2', color: 'red', value: 12, symbol: '+2' },
    num('blue', 0),
    num('blue', 9),
    num('yellow', 0),
    num('red', 1),
    ...Array.from({ length: 8 }, (_, rank) => num('green', rank)),
  ]).reverse();
  const events = [];
  const game = new Game(false, {
    numPlayers: 2,
    handSize: 2,
    headless: true,
    startingCards: cards,
    rules: { maxDraw: 4, trapPenalty: 3 },
    onEvent: event => events.push(event),
  });
  await game.deal({ dealMethod: 'round-robin' });
  game.trap = 1;
  const [attacker, defender] = game.echo.players;

  expect(await game.playCard(attacker, attacker.hand.cards[0])).toBe(true);
  expect(await game.drawCards(defender)).toBe(true);
  expect(defender.hand.cards).toHaveLength(6);
  expect(
    events
      .filter(({ type }) => type === 'draw')
      .map(({ reason, drawn, combined }) => [reason, drawn, combined])
  ).toEqual([
    ['draw2', 2, 0],
    ['trap', 2, 2],
  ]);
});

test('a tiny fixture report records seat rotation and replays an identical round', async () => {
  const config = defaultConfig();
  const counts = Object.fromEntries(
    Object.keys(config.counts).map(key => [key, Number(key === '0')])
  );
  const report = await simulateBalance({
    ...config,
    counts,
    deals: 1,
    players: 2,
    handSize: 1,
    maxTurns: 2,
    profiles: ['easy', 'hard'],
    rotateSeats: true,
  });

  expect(
    report.rounds.map(({ profiles, winner }) => [profiles, winner])
  ).toEqual([
    [['easy', 'hard'], 1],
    [['hard', 'easy'], 1],
  ]);
  expect(report.summary.won).toBe(2);
  expect(report.totals.cards['0']).toMatchObject({
    entries: 4,
    leads: 2,
    finish: 2,
  });
  const { events, ...replayed } = await replayBalanceRound(report.config, 1, 1);
  expect(replayed).toEqual(report.rounds[1]);
  expect(events.at(-1).message).toBe('Player 1 wins.');
});

test('Balance Lab reports Echo Bomb wins separately from regular Bomb counters', async () => {
  const config = defaultConfig();
  const counts = Object.fromEntries(
    Object.keys(config.counts).map(key => [key, 0])
  );
  const report = await simulateBalance({
    ...config,
    counts: { ...counts, 0: 2, bomb: 1 },
    opening: ['bomb:red', 'bomb:blue', 'bomb:green', 'bomb:yellow'],
    deals: 1,
    players: 2,
    handSize: 4,
    maxTurns: 1,
  });
  expect(report.summary).toMatchObject({ won: 1, echoBomb: 1, bomb: 0 });
  expect(report.rounds[0]).toMatchObject({ winner: 1, echoBomb: true });
  expect(report.totals.cards.bomb).toMatchObject({
    echoBomb: 4,
    leads: 0,
    fuel: 0,
  });
});
