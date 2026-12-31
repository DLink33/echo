import { once } from 'node:events';
import WebSocket from 'ws';
import { afterEach, expect, test } from 'vitest';
import { createTransport } from '../server/transport.mjs';
import { createLobbyService } from '../server/lobbies.mjs';
import { MAX_MESSAGE } from '../src/multiplayer/protocol.js';
import { DEFAULT_SETTINGS } from '../src/multiplayer/settings.js';
import { arrange, fakeClock } from './multiplayer-fixture.js';
import { seededRandom } from '../scripts/seeded-random.mjs';

let app;
afterEach(async () => {
  await app?.close();
});

async function start(heartbeatMs, clock) {
  app = createTransport({
    createService: options =>
      createLobbyService({
        ...options,
        pacing: false,
        random: seededRandom(7),
      }),
    heartbeatMs,
    clock,
  });
  await app.listen();
}

async function cookie() {
  const response = await fetch(app.origin + '/session', {
    method: 'POST',
    headers: { Origin: app.origin },
  });
  expect(response.status).toBe(204);
  const header = response.headers.get('set-cookie');
  expect(header).toContain('HttpOnly; SameSite=Strict');
  return header.split(';')[0];
}

function connect(token, options = {}) {
  const socket = new WebSocket(app.origin.replace('http', 'ws') + '/ws', {
    headers: { Origin: app.origin, Cookie: token },
    ...options,
  });
  const queue = [];
  socket.on('message', data => queue.push(JSON.parse(data)));
  const next = async (type, predicate = () => true) => {
    while (true) {
      const index = queue.findIndex(
        packet => packet.type === type && predicate(packet)
      );
      if (index >= 0) return queue.splice(index, 1)[0];
      await once(socket, 'message');
    }
  };
  const command = (
    type,
    id,
    room,
    data = type === 'create' ? { name: 'Guest' } : undefined,
    scope = {}
  ) => socket.send(JSON.stringify({ v: 1, type, id, room, data, ...scope }));
  return { socket, next, command };
}

test('isolates lobby snapshots and safely replaces the prior connection', async () => {
  await start();
  const token = await cookie();
  const a = connect(token);
  const b = connect(await cookie());
  await Promise.all([a.next('snapshot'), b.next('snapshot')]);

  a.command('create', 'first');
  const { room } = await a.next('snapshot', packet => packet.room);
  const listing = await b.next('snapshot', packet => packet.directory.length);
  expect(listing.room).toBeNull();
  expect(listing.directory[0]).toEqual({
    id: room.id,
    title: 'Guest’s table',
    mode: 'elimination',
    timer: 60,
    humans: 1,
    cpus: 0,
    capacity: 4,
    status: 'waiting',
  });
  b.command('leave', 'intrusion', room.id);
  expect((await b.next('error')).id).toBe('intrusion');
  a.command('create', 'first');
  await a.next('ack');
  expect(app.service.rooms.size).toBe(1);

  const replacement = connect(token);
  await a.next('replaced');
  const resumed = await replacement.next('snapshot');
  expect(resumed.room.id).toBe(room.id);
  expect(resumed.room.seats[0].reconnectBy).toBeNull();
  replacement.command('leave', 'exit', room.id);
  await replacement.next('snapshot', packet => !packet.room);
  expect(app.service.rooms.size).toBe(0);
});

test('rejects foreign origins, malformed messages and oversized payloads', async () => {
  await start();
  const token = await cookie();
  const foreign = connect(token, {
    headers: { Origin: 'http://example.invalid', Cookie: token },
  });
  const [error] = await once(foreign.socket, 'error');
  expect(error.message).toContain('403');

  const a = connect(token);
  await a.next('snapshot');
  a.socket.send('bad json');
  expect((await a.next('error')).message).toMatch(/invalid/i);
  const closed = once(a.socket, 'close');
  a.socket.send('x'.repeat(MAX_MESSAGE + 1));
  expect((await closed)[0]).toBe(1009);
});

test('terminates a silent connection after a missed heartbeat', async () => {
  await start(25);
  const a = connect(await cookie(), { autoPong: false });
  await a.next('snapshot');
  const session = [...app.sessions.values()][0];
  const serverClosed = once(session.socket, 'close');
  const [code] = await once(a.socket, 'close');
  expect(code).toBe(1006);
  await serverClosed;
  expect(session.socket).toBeNull();
});

test('wire snapshots contain only recipient cards and prompts through reconnection and rejection', async () => {
  const clock = fakeClock();
  await start(5000, clock);
  const a = connect(await cookie());
  const bToken = await cookie();
  const b = connect(bToken);
  const outsider = connect(await cookie());
  await Promise.all([
    a.next('snapshot'),
    b.next('snapshot'),
    outsider.next('snapshot'),
  ]);
  a.command('create', 'create', undefined, {
    name: 'Rook',
    settings: { ...DEFAULT_SETTINGS, mode: 'quick', timer: 0 },
  });
  const initial = await a.next('snapshot', packet => packet.room);
  const { id } = initial.room;
  b.command('join', 'join', id, { name: 'Lark' });
  await b.next('snapshot', packet => packet.room?.you === 1);
  a.command('start', 'start', id);
  await a.next('ack', packet => packet.id === 'start');
  const room = app.service.rooms.get(id);
  await arrange(
    { clock, table: room.table },
    {
      hands: [
        ['draw2:red', 'number:red:7'],
        ['shield:red', 'number:blue:6'],
      ],
      discard: ['number:red:0'],
    }
  );
  const view = await a.next(
    'snapshot',
    packet => packet.room?.table?.hand.length === 2
  );
  const rival = await b.next(
    'snapshot',
    packet => packet.room?.table?.hand.length === 2
  );
  const ownId = view.room.table.hand.find(card => card.type === 'draw2').id;
  const shield = rival.room.table.hand.find(card => card.type === 'shield');
  expect(JSON.stringify(view)).not.toContain(shield.id);
  expect(view.room.table.hand.map(card => card.symbol)).toEqual(['+2', '7']);
  expect(
    view.room.table.events.every(event => !event.cards && !event.player)
  ).toBe(true);
  expect(JSON.stringify(view)).not.toMatch(
    /"drawPile"|"startingCards"|"discardPile"/
  );
  b.command(
    'draw',
    'early',
    id,
    {},
    { match: room.table.version, decision: view.room.table.pending.id }
  );
  const rejected = await b.next('error', packet => packet.id === 'early');
  expect(rejected).toEqual({
    v: 1,
    type: 'error',
    id: 'early',
    message: 'That decision is no longer available.',
  });
  a.command(
    'play',
    'play',
    id,
    { card: ownId, companions: [] },
    { match: room.table.version, decision: view.room.table.pending.id }
  );
  await a.next('ack', packet => packet.id === 'play');
  await clock.advance(0);
  const privatePrompt = await b.next(
    'snapshot',
    packet => packet.room?.table?.pending?.kind === 'shield'
  );
  const publicState = await a.next('snapshot', packet =>
    packet.room?.table?.events.some(event => event.type === 'play')
  );
  expect(privatePrompt.room.table.pending.cards).toEqual([shield.id]);
  expect(publicState.room.table.pending).toBeNull();
  expect(publicState.room.table.deadline).toBeNull();
  expect(privatePrompt.room.table.deadline).toBe(15_000);
  expect(JSON.stringify(publicState)).not.toContain(shield.id);
  outsider.command('sync', 'sync');
  const directory = await outsider.next(
    'snapshot',
    packet => packet.directory[0]?.status === 'in-match'
  );
  expect(directory.room).toBeNull();

  const resume = connect(bToken);
  const fresh = await resume.next('snapshot');
  expect(fresh.room.table.pending).toEqual(privatePrompt.room.table.pending);
  expect(fresh.room.table.hand).toEqual(rival.room.table.hand);
  expect(JSON.stringify(fresh)).not.toContain(ownId);
  a.command(
    'play',
    'play',
    id,
    {},
    { match: room.table.version, decision: view.room.table.pending.id }
  );
  await a.next('ack', packet => packet.id === 'play');
  expect(room.table.pending.id).toBe(privatePrompt.room.table.pending.id);
});

test('expires abandoned sessions and connection rate buckets', async () => {
  const clock = fakeClock();
  await start(60 * 60_000, clock);
  await cookie();
  expect(app.sessions.size).toBe(1);
  await clock.advance(60 * 60_000);
  expect(app.sessions.size).toBe(0);
});

test('accepts one of two real socket joins racing for the last seat', async () => {
  await start();
  const clients = await Promise.all(
    Array.from({ length: 5 }, async () => connect(await cookie()))
  );
  await Promise.all(clients.map(client => client.next('snapshot')));
  const [host, left, right, a, b] = clients;
  host.command('create', 'create');
  const { room } = await host.next('snapshot', packet => packet.room);
  left.command('join', 'join-left', room.id, { name: 'Lark' });
  right.command('join', 'join-right', room.id, { name: 'Nova' });
  await Promise.all([left.next('ack'), right.next('ack')]);
  a.command('join', 'last-a', room.id, { name: 'Finch' });
  b.command('join', 'last-b', room.id, { name: 'Crane' });
  const results = await Promise.all(
    clients
      .slice(3)
      .map((client, index) =>
        Promise.race([
          client.next('ack', reply => reply.id === ['last-a', 'last-b'][index]),
          client.next(
            'error',
            reply => reply.id === ['last-a', 'last-b'][index]
          ),
        ])
      )
  );
  expect(results.map(result => result.type).sort()).toEqual(['ack', 'error']);
  expect(results.find(result => result.type === 'error').message).toMatch(
    /full/i
  );
  const state = await host.next('snapshot', packet =>
    packet.room?.seats.every(Boolean)
  );
  expect(state.directory[0]).toMatchObject({ status: 'full', humans: 4 });
});
