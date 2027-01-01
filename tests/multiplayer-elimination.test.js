import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/multiplayer/settings.js';
import {
  begin,
  arrange,
  play,
  act,
  playAutomatically,
} from './multiplayer-fixture.js';

const elimination = {
  ...DEFAULT_SETTINGS,
  startingPoints: 10,
  carryover: 1,
  timer: 30,
};
const red = 'number:red:1';
const blue = 'number:blue:2';
const yellow = 'number:yellow:3';
const green = 'number:green:4';

function ready(
  player,
  cards = [],
  decision = player.view.room.table.pending.id
) {
  const { room } = player.view;
  player.send('ready', { cards }, room.id, {
    match: room.table.match,
    decision,
  });
}

test('plays multiple Elimination rounds through rematch with private carryover and independent readiness', async () => {
  const game = await arrange(
    begin({
      guests: ['Lark', 'Nova'],
      cpus: ['random'],
      settings: elimination,
    }),
    {
      hands: [[red], [blue, yellow], [green], ['number:blue:1']],
      discard: ['number:red:6'],
    }
  );
  const { host, room, table, clock, humans } = game;
  const random = table.roster[3].personality;
  table.roster[1].misses = 1;
  play(game, 0);
  await clock.advance(0);
  expect(room.phase).toBe('intermission');
  const [, lark, nova] = humans;
  const larkChoice = lark.view.room.table.pending.id;
  const novaChoice = nova.view.room.table.pending.id;
  const choice = lark.view.room.table.hand[1].id;
  expect(lark.view.room.table.seats[1]).toMatchObject({
    points: 5,
    penalty: 5,
    ready: false,
  });
  expect(lark.view.room.table.hand).toHaveLength(2);
  expect(host.view.room.table.hand).toHaveLength(0);
  expect(() =>
    ready(
      lark,
      lark.view.room.table.hand.map(card => card.id)
    )
  ).toThrow(/limit/i);
  expect(() => ready(nova, [choice])).toThrow(/remaining hand/i);
  ready(lark, [choice], larkChoice);
  expect(lark.view.room.table.hand).toEqual([]);
  expect(nova.view.room.table.pending.id).toBe(novaChoice);
  expect(nova.view.room.table.seats[1].ready).toBe(true);
  expect(JSON.stringify(nova.view)).not.toContain(choice);
  ready(nova, [], novaChoice);
  expect(room.phase).toBe('intermission');
  const oldDealer = table.match.dealer;
  ready(host);
  await clock.advance(0);
  if (table.pending?.settle) {
    table.settlePrompt(table.pending.fallback);
    await clock.advance(0);
  }
  expect(table.match.round).toBe(2);
  expect(table.match.dealer).not.toBe(oldDealer);
  expect(table.roster[3].personality).toBe(random);
  expect(table.roster[1].misses).toBe(1);
  expect(table.match.lastResult.keptCounts[1]).toBe(1);
  expect(
    table.game.echo.players[1].hand.cards.some(
      card => card.color === 'yellow' && card.value === 3
    )
  ).toBe(true);

  await arrange(game, {
    hands: [[red], ['number:blue:9'], ['number:yellow:9'], ['number:green:9']],
    discard: ['number:red:6'],
  });
  play(game, 0);
  await clock.advance(0);
  expect(table.match.champion).toBe(0);
  for (const human of humans) {
    expect(human.view.room.phase).toBe('waiting');
    expect(human.view.room.seats[0].tickets).toBe(7);
    expect(human.view.room.lastGame.standings[0].tickets).toBe(7);
  }
  expect(room.phase).toBe('waiting');
  expect(host.view.room.seats[3].cpu).toBe('random');
  expect(lark.view.room.you).toBe(1);
  expect(nova.view.room.you).toBe(2);
  host.send('start');
  expect(room.table.version).toBe(table.version + 1);
  expect(host.view.room.seats[0].tickets).toBe(7);
  expect(host.view.room.lastGame).toBeNull();
  expect(room.table.roster[3].personality).not.toBe(random);
  expect(room.table.roster.every(entry => entry.misses === 0)).toBe(true);
  expect(
    room.table.match.participants.every(
      entry => entry.points === 10 && entry.tickets === 0
    )
  ).toBe(true);
});

test.each([
  { startingPoints: 20, finished: false },
  { startingPoints: 10, finished: true },
])(
  'scores a winning Full Sequence after every opponent draws (starting points: $startingPoints)',
  async ({ startingPoints, finished }) => {
    const run = Array.from({ length: 10 }, (_, rank) => 'number:red:' + rank);
    const game = await arrange(
      begin({
        guests: ['Lark', 'Nova'],
        settings: { ...elimination, startingPoints },
      }),
      {
        hands: [['sequence:red', ...run], [blue], [yellow]],
        discard: ['number:red:6'],
        stock: Array.from({ length: 8 }, (_, i) => 'number:green:' + (i + 1)),
      }
    );
    const { table, clock, room, humans } = game;
    play(game, 0, { companions: run.map((_, i) => i + 1) });
    for (const seat of [1, 2]) {
      await clock.advance(0);
      expect(room.phase).toBe('playing');
      expect(table.match.lastResult).toBeUndefined();
      expect(humans[seat].view.room.table.pending).toMatchObject({
        kind: 'forced-draw',
        count: 4,
      });
      act(game, 'respond', {}, seat);
    }
    await clock.advance(0);
    expect(table.match.lastResult).toMatchObject({
      winnerSeat: 0,
      finished,
      rows: [{ penalty: 0 }, { penalty: 12 }, { penalty: 29 }],
    });
    expect(room.phase).toBe(finished ? 'waiting' : 'intermission');
    if (!finished) expect(humans[1].view.room.table.hand).toHaveLength(5);
  }
);

test('a winning Full Sequence skips draw prompts when existing hands already decide the match', async () => {
  const run = Array.from({ length: 10 }, (_, rank) => 'number:red:' + rank);
  const game = await arrange(begin({ settings: elimination }), {
    hands: [
      ['sequence:red', ...run],
      ['number:blue:9', blue],
    ],
    discard: ['number:red:6'],
  });
  const { table, clock, room } = game;
  play(game, 0, { companions: run.map((_, i) => i + 1) });
  await clock.advance(0);
  expect(room.phase).toBe('waiting');
  expect(table.match.lastResult).toMatchObject({
    winnerSeat: 0,
    finished: true,
    rows: [{ penalty: 0 }, { penalty: 11, cardCount: 2 }],
  });
});

test('timed readiness keeps nothing on expiry and rechecks all survivors after a departure', async () => {
  const game = await arrange(
    begin({ guests: ['Lark', 'Nova'], settings: elimination }),
    {
      hands: [[red], [blue], [yellow]],
      discard: ['number:red:6'],
    }
  );
  play(game, 0);
  await game.clock.advance(0);
  const [, lark, nova] = game.humans;
  ready(lark, [lark.view.room.table.hand[0].id]);
  lark.send('leave', {}, game.room.id, { match: game.table.version });
  expect(game.table.match.kept[1]).toEqual([]);
  await game.clock.advance(29_999);
  expect(nova.view.room.phase).toBe('intermission');
  await game.clock.advance(1);
  expect(nova.view.room.phase).toBe('playing');
  expect(nova.view.room.table.round).toBe(2);
  expect(game.table.match.lastResult.keptCounts).toEqual([0, 0, 0]);
  expect(game.table.game.echo.players[1].hand.cards).toEqual([]);
});

test('an eliminated host can review a miss without seeing any private hand', async () => {
  const game = await arrange(
    begin({
      guests: ['Lark', 'Nova'],
      settings: { ...elimination, startingPoints: 5, misses: 1 },
    }),
    {
      hands: [['number:blue:9'], [red], [yellow]],
      discard: ['number:red:6'],
      seat: 1,
    }
  );
  const { host, table, humans, clock } = game;
  play(game, 0);
  await clock.advance(0);
  expect(host.view.room.table.hand).toEqual([]);
  expect(host.view.room.table.pending).toBeNull();
  for (const player of humans.slice(1)) ready(player);
  await clock.advance(0);
  await arrange(game, {
    hands: [[], [blue], [yellow]],
    discard: [red],
    seat: 1,
  });
  await clock.advance(30_000);
  expect(host.view.room.table.pending).toMatchObject({
    kind: 'review',
    name: 'Lark',
    misses: 1,
  });
  expect(host.view.room.table.hand).toEqual([]);
  expect(JSON.stringify(host.view.room.table)).not.toContain(
    humans[2].view.room.table.hand[0].id
  );
  act(game, 'remove-player');
  expect(table.winner).toBe(2);
  expect(game.room.phase).toBe('waiting');
});

test('the last active participant wins when a survivor leaves an unlimited intermission', async () => {
  const game = await arrange(
    begin({ settings: { ...elimination, timer: 0 } }),
    {
      hands: [[red], [yellow]],
      discard: ['number:red:6'],
    }
  );
  play(game, 0);
  await game.clock.advance(90_000);
  expect(game.room.phase).toBe('intermission');
  expect(game.host.view.room.table.deadline).toBeNull();
  game.humans[1].send('leave', {}, game.room.id, { match: game.table.version });
  expect(game.table.winner).toBe(0);
  expect(game.room.phase).toBe('waiting');
  expect(game.host.view.room.seats[0].tickets).toBe(6);
  expect(game.host.view.room.seats[1]).toBeNull();
});

test('a human spectator can remain for a fast CPU-only finish and return', async () => {
  const game = await arrange(
    begin({
      guests: [],
      cpus: ['ethical', 'strategist'],
      settings: { ...elimination, startingPoints: 7 },
    }),
    {
      hands: [['number:blue:9'], [red], [yellow]],
      discard: ['number:red:6'],
      seat: 1,
    }
  );
  await playAutomatically(game);
  expect(game.room.phase).toBe('waiting');
  expect(game.table.winner).not.toBe(0);
  expect(game.host.view.room.table).toBeUndefined();
  expect(game.host.view.room.seats[0].tickets).toBe(0);
  const winner = game.host.view.room.lastGame.winner;
  expect(game.host.view.room.seats[winner].tickets).toBeGreaterThanOrEqual(6);
  expect(game.host.view.room.phase).toBe('waiting');
});
