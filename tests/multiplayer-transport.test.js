import { once } from 'node:events';
import WebSocket from 'ws';
import { afterEach, expect, test } from 'vitest';
import { createTransport } from '../server/transport.mjs';
import { createLobbyService } from '../server/lobbies.mjs';

let app;
afterEach(async () => {
  await app?.close();
});

async function start(heartbeatMs) {
  app = createTransport({ createService: createLobbyService, heartbeatMs });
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
  const command = (type, id, room) =>
    socket.send(
      JSON.stringify({
        v: 1,
        type,
        id,
        room,
        data: type === 'create' ? { name: 'Guest' } : undefined,
      })
    );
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
    open: 3,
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
  a.socket.send('x'.repeat(4097));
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
