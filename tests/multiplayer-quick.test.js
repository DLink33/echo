import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/multiplayer/settings.js';
import { chooseOpponentMove } from '../src/components/opponent-strategy.js';
import { seededRandom } from '../scripts/seeded-random.mjs';
import { fixture } from './multiplayer-fixture.js';

const quick = { ...DEFAULT_SETTINGS, mode: 'quick' };
const scope = table => ({ match: table.match, decision: table.pending?.id });

export function begin({
  cpus = [],
  guests = ['Lark'],
  settings = quick,
  seed = 43,
  pacing = false,
} = {}) {
  const test = fixture({ pacing, random: seededRandom(seed) });
  const host = test.player('Rook');
  host.create(settings);
  const room = host.session.room;
  const humans = [host, ...guests.map(test.player)];
  for (const [index, cpu] of cpus.entries())
    host.send('cpu', { seat: 3 - index, cpu });
  for (const guest of humans.slice(1)) guest.join(room.id);
  host.send('start');
  return { ...test, room, host, humans, table: room.table };
}

export async function playAutomatically({ clock, room, table }, max = 800) {
  for (let step = 0; step < max && room.phase === 'playing'; step++) {
    await clock.advance(0);
    if (room.phase !== 'playing') break;
    const { pending, game } = table;
    if (!pending || pending.kind === 'cpu') continue;
    const seat = pending.seat;
    const player = game.echo.players[seat];
    const entry = table.roster[seat];
    const token = card => table.token(seat, card);
    let command;
    if (pending.kind === 'shield') command = { type: 'respond', data: {} };
    else if (pending.kind === 'forced-draw' || pending.kind === 'detonate')
      command = { type: 'respond', data: {} };
    else if (pending.kind === 'color')
      command = { type: 'respond', data: { color: pending.fallback } };
    else {
      const {
        card,
        color,
        companions = [],
        mimicRank,
      } = chooseOpponentMove(game, player, 'ethical');
      const plan = game.planPlay(player, card, companions);
      if (plan) {
        const discard = !player.hand.cards.includes(card);
        command = {
          type: 'play',
          data: {
            card: discard ? undefined : token(card),
            discard,
            companions: companions.map(token),
            color: plan?.isWild && !plan.chooseAfterRefresh ? (color ?? 'red') : undefined,
            rank: plan?.mimicRanks.includes(mimicRank) ? mimicRank : undefined,
          },
        };
      } else command = { type: 'draw' };
    }
    table.command(entry.session, {
      match: table.version,
      decision: pending.id,
      ...command,
    });
  }
  await clock.advance(0);
}

test.each([
  { guests: ['Lark'], cpus: [] },
  { guests: [], cpus: ['ethical'] },
  { guests: ['Lark', 'Nova'], cpus: ['strategist'] },
])('plays a Quick Game to results with $guests and $cpus', async roster => {
  const game = begin(roster);
  const { host, room, clock, humans } = game;
  await clock.advance(0);
  expect(humans.every(player => player.view.room.table.hand.length > 0)).toBe(
    true
  );
  expect(host.view.directory).toEqual([]);
  const ids = humans.flatMap(player =>
    player.view.room.table.hand.map(card => card.id)
  );
  expect(new Set(ids).size).toBe(ids.length);
  expect(
    host.view.room.table.seats.every(seat => !Object.hasOwn(seat, 'hand'))
  ).toBe(true);
  await playAutomatically(game);
  expect(room.phase).toBe('results');
  expect(host.view.room.table.winner).not.toBeNull();
  expect(host.view.room.table.hand).toEqual([]);
  for (const player of humans)
    player.send('return', {}, room.id, scope(player.view.room.table));
  expect(host.view.room.phase).toBe('waiting');
});

test('rejects out-of-turn actions and restores a private snapshot on reconnect', async () => {
  const game = begin({ guests: ['Lark', 'Nova'], cpus: ['random'] });
  const { clock, host, humans, room, table } = game;
  await clock.advance(0);
  const turn = humans.find(player => player.view.room.table.pending);
  const spectator = humans.find(player => player !== turn);
  const view = turn.view.room.table;
  expect(() => spectator.send('draw', {}, room.id, scope(view))).toThrow(
    /decision/i
  );
  const anotherCard = spectator.view.room.table.hand[0];
  expect(() =>
    turn.send(
      'play',
      { card: anotherCard.id, companions: [] },
      room.id,
      scope(view)
    )
  ).toThrow(/not legal/i);
  turn.disconnect();
  await clock.advance(2222);
  turn.connect();
  expect(turn.view.room.table.hand).toEqual(view.hand);
  expect(turn.view.room.table.pending.id).toBe(view.pending.id);
  expect(turn.view.room.table.deadline).toBe(view.deadline + 2222);
  spectator.send('leave', {}, room.id, scope(spectator.view.room.table));
  expect(spectator.view.room).toBeNull();
  expect(host.session.room?.id === room.id || host === spectator).toBe(true);
  expect(table.game.echo.deck.buried.size).toBeGreaterThan(0);
});
