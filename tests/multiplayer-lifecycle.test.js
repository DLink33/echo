import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/multiplayer/settings.js';
import { RECOVERY_MS } from '../src/multiplayer/protocol.js';
import {
  arrange,
  begin,
  play,
  playAutomatically,
} from './multiplayer-fixture.js';

const red = 'number:red:1';
const blue = 'number:blue:2';
const discard = ['number:red:6'];

function end({ host, room, table }, sender = host) {
  sender.send('end-game', {}, room.id, { match: table.version });
}

test('only the host can end the current match, including before the deal begins', async () => {
  const game = begin({ cpus: ['random'] });
  const { host, humans, room, table, clock } = game;
  expect(() => end(game, humans[1])).toThrow(/host/i);
  expect(room.table).toBe(table);
  end(game);
  for (const human of humans) {
    const lobby = human.view.room;
    expect(lobby.phase).toBe('waiting');
    expect(lobby.table).toBeUndefined();
    expect(lobby.lastGame).toMatchObject({ winner: null, reason: 'ended' });
    expect(lobby.seats[3]).toMatchObject({ cpu: 'random', tickets: 0 });
    expect(lobby.seats[0].tickets).toBe(0);
  }
  expect(() =>
    host.send('leave', { confirm: true }, room.id, { match: table.version })
  ).toThrow(/ended/i);
  host.send('start');
  const next = room.table;
  expect(() => end(game)).toThrow(/changed/i);
  await clock.advance(0);
  expect(room.table).toBe(next);
  expect(next.version).toBe(table.version + 1);
  expect(table.pending).toBeNull();
  expect(room.phase).toBe('playing');
});

test('ending during a presentation cancels the old timers without closing a rematch', async () => {
  const game = begin({ pacing: true });
  const { clock, room, host, table } = game;
  await clock.advance(0);
  expect(table.presentation).toBe('dealing');
  end(game);
  host.send('start');
  const current = room.table;
  await clock.advance(5000);
  expect(room.phase).toBe('playing');
  expect(room.table).toBe(current);
  expect(table.pending).toBeNull();
  expect(table.game.roundController).toBeNull();
  expect(host.view.room.seats[0].tickets).toBe(0);
});

test('ending during another player’s prompt preserves disconnected seats and their original grace period', async () => {
  const game = await arrange(begin(), {
    hands: [['draw2:red', blue], [blue]],
    discard,
  });
  play(game, 0);
  const { clock, table, humans, host } = game;
  await clock.advance(0);
  expect(table.pending.kind).toBe('forced-draw');
  humans[1].disconnect();
  await clock.advance(500);
  end(game);
  await clock.advance(RECOVERY_MS - 501);
  expect(host.view.room.seats[1].name).toBe('Lark');
  await clock.advance(1);
  expect(host.view.room.seats[1]).toBeNull();
  expect(host.view.room.phase).toBe('waiting');
  expect(host.view.room.seats[0].tickets).toBe(0);
});

test('ending an Elimination intermission keeps the completed round and cancels readiness', async () => {
  const game = await arrange(begin({ settings: DEFAULT_SETTINGS }), {
    hands: [[blue], [red]],
    discard,
    seat: 1,
  });
  play(game, 0);
  await game.clock.advance(0);
  expect(game.room.phase).toBe('intermission');
  expect(game.host.view.room.seats[1].tickets).toBe(1);
  end(game);
  await game.clock.advance(60_000);
  const lobby = game.host.view.room;
  expect(lobby.phase).toBe('waiting');
  expect(lobby.lastGame.winner).toBeNull();
  expect(lobby.seats[1].tickets).toBe(1);
  expect(game.table.readiness.size).toBe(0);
  expect(game.table.match.champion).toBeNull();
});

test('tickets follow players through rematches, renames and rejoining only their original lobby', async () => {
  const game = begin();
  const {
    host,
    humans: [, guest],
    room,
    clock,
  } = game;
  for (const total of [1, 2]) {
    await arrange(
      { ...game, table: room.table },
      { hands: [[blue], [red]], discard, seat: 1 }
    );
    play({ ...game, table: room.table }, 0);
    await clock.advance(0);
    expect(host.view.room.seats[1].tickets).toBe(total);
    expect(host.view.room.lastGame.standings[1].tickets).toBe(1);
    if (total === 1) {
      guest.disconnect();
      guest.connect();
      guest.send('name', { name: 'Wren' });
      host.send('start');
    }
  }
  guest.send('leave');
  const other = game.player('Wren');
  other.join(room.id);
  expect(other.view.room.seats[1].tickets).toBe(0);
  guest.send('join', { name: 'Finch' }, room.id);
  expect(host.view.room.seats[2].tickets).toBe(2);
  guest.send('leave');
  guest.create();
  expect(guest.view.room.seats[0].tickets).toBe(0);
  expect(guest.view.room.lastGame).toBeNull();
});

test('CPU tickets stay with the same CPU across edits and reset when it is replaced', async () => {
  const game = begin({ guests: [], cpus: ['ethical'] });
  const { host, room, table } = game;
  await arrange(game, { hands: [[blue], [red]], discard, seat: 1 });
  await playAutomatically(game);
  const { key, tickets } = host.view.room.seats[3];
  expect(tickets).toBe(1);
  expect(host.view.room.lastGame.winner).toBe(3);
  host.send('cpu', { seat: 3, key, cpu: 'random' });
  expect(host.view.room.seats[3].tickets).toBe(1);
  host.send('remove', { seat: 3, key });
  host.send('cpu', { seat: 3, cpu: 'ethical' });
  expect(host.view.room.seats[3].tickets).toBe(0);
  expect(table.match.champion).toBe(1);
  expect(room.phase).toBe('waiting');
});
