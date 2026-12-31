import { expect, test } from 'vitest';
import { begin, playAutomatically, scope } from './multiplayer-fixture.js';

test.each([
  { guests: ['Lark'], cpus: [] },
  { guests: [], cpus: ['ethical'] },
  { guests: ['Lark', 'Nova'], cpus: ['strategist'] },
])(
  'automatically returns to the lobby after a Quick Game with $guests and $cpus',
  async roster => {
    const game = begin(roster);
    const { host, room, clock, humans } = game;
    await clock.advance(0);
    expect(humans.every(player => player.view.room.table.hand.length > 0)).toBe(
      true
    );
    expect(host.view.directory[0].status).toBe('in-match');
    const ids = humans.flatMap(player =>
      player.view.room.table.hand.map(card => card.id)
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(
      host.view.room.table.seats.every(seat => !Object.hasOwn(seat, 'hand'))
    ).toBe(true);
    await playAutomatically(game);
    expect(room.phase).toBe('waiting');
    for (const player of humans) {
      const lobby = player.view.room;
      expect(lobby.id).toBe(room.id);
      expect(lobby.table).toBeUndefined();
      expect(lobby.lastGame.winner).not.toBeNull();
      expect(lobby.seats[lobby.lastGame.winner].tickets).toBe(1);
      expect(
        lobby.seats.reduce((sum, seat) => sum + (seat?.tickets ?? 0), 0)
      ).toBe(1);
    }
  }
);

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
