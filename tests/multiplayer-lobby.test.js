import { expect, test } from 'vitest';
import { checkName, DEFAULT_SETTINGS } from '../src/multiplayer/settings.js';
import {
  IDLE_MS,
  IDLE_WARNING_MS,
  RECOVERY_MS,
  REMOVAL_MS,
} from '../src/multiplayer/protocol.js';
import { fixture } from './multiplayer-fixture.js';

test('validates names on the browser and server with the same normalization', () => {
  expect(checkName('  Rook   9  ')).toEqual({ name: 'Rook 9' });
  for (const input of [
    'ＣＰＵ',
    'é',
    '---',
    'CPU-2',
    'strategist',
    'sh1t',
    'f-u-c-k',
    'way too long indeed',
  ])
    expect(checkName(input).error).toBeTruthy();
  for (const input of ['Scunthorpe', 'Peniston', 'Cass', 'Dickens', 'Nova'])
    expect(checkName(input).name).toBe(input);
});

test('keeps sparse rows stable and counts CPU seats toward capacity', () => {
  const { player } = fixture();
  const host = player('Rook');
  const guest = player('Nova');
  const third = player('Finch');
  const fourth = player('Crane');
  const late = player('Wren');
  host.create();
  const { id } = host.view.room;
  host.send('cpu', { seat: 3, cpu: 'strategist' });
  host.send('cpu', { seat: 2, cpu: 'random' });
  host.send('cpu', {
    seat: 3,
    cpu: 'ethical',
    key: host.view.room.seats[3].key,
  });
  guest.join(id);
  expect(guest.view.room.you).toBe(1);
  expect(() => guest.send('cpu', { seat: 3, cpu: 'dumb' })).toThrow(
    /only the host/i
  );
  expect(() => third.join(id)).toThrow(/full/i);
  expect(late.view.directory[0]).toMatchObject({
    status: 'full',
    humans: 2,
    cpus: 2,
    capacity: 4,
  });
  host.send('remove', { seat: 2, key: host.view.room.seats[2].key });
  expect(() => third.send('join', { name: 'nOvA' }, id)).toThrow(
    /already used/i
  );
  third.join(id);
  expect(third.view.room.you).toBe(2);
  expect(() => fourth.join(id)).toThrow(/full/i);
  expect(host.view.room.seats[3].cpu).toBe('ethical');
  third.send('leave');
  expect(late.view.directory[0].status).toBe('waiting');
  late.join(id);
  expect(late.view.room.you).toBe(2);
});

test('updates settings atomically, allows duplicate titles and expires removal cooldown', async () => {
  const { clock, player } = fixture();
  const a = player('Rook');
  const b = player('Lark');
  const c = player('Other');
  a.create();
  c.send('create', { name: 'Rook' });
  expect(c.view.directory.map(room => room.title)).toEqual([
    'Rook’s table',
    'Rook’s table',
  ]);
  const { id } = a.view.room;
  b.join(id);
  expect(() => b.send('settings', { settings: DEFAULT_SETTINGS })).toThrow(
    /only the host/i
  );
  expect(() =>
    a.send('settings', { settings: { ...DEFAULT_SETTINGS, misses: 0 } })
  ).toThrow(/settings/i);
  a.send('settings', {
    settings: { ...DEFAULT_SETTINGS, mode: 'quick', timer: 0 },
  });
  expect(b.view.room.settings).toMatchObject({ mode: 'quick', timer: 0 });
  a.send('remove', { seat: 1, key: a.view.room.seats[1].key });
  expect(b.view.room).toBeNull();
  expect(() => b.join(id)).toThrow(/10 seconds/i);
  await clock.advance(REMOVAL_MS);
  b.join(id);
  expect(() => a.send('leave')).toThrow(/confirm/i);
  a.send('leave', { confirm: true });
  expect(b.view.room).toBeNull();
});

test('recovers the host and warns or expires independently of passive syncs', async () => {
  const { clock, player } = fixture();
  const host = player('Rook');
  const b = player('Lark');
  host.create();
  b.join(host.view.room.id);
  host.disconnect();
  expect(b.view.room.seats[0].reconnectBy).toBe(RECOVERY_MS);
  await clock.advance(RECOVERY_MS - 1);
  host.connect();
  await clock.advance(1);
  expect(b.view.room.seats[0].reconnectBy).toBeNull();
  await clock.advance(IDLE_MS - RECOVERY_MS - IDLE_WARNING_MS);
  expect(b.view.now).toBe(IDLE_MS - IDLE_WARNING_MS);
  host.send('renew');
  expect(b.view.room.expires).toBe(clock.now() + IDLE_MS);
  await clock.advance(IDLE_MS - 1);
  host.send('sync');
  await clock.advance(1);
  expect(b.view.room).toBeNull();
  host.create();
  b.join(host.view.room.id);
  host.disconnect();
  await clock.advance(RECOVERY_MS);
  expect(b.view.room).toBeNull();
});

test('the directory updates during a match as players leave and reopens when the host ends it', () => {
  const { player } = fixture({ pacing: false });
  const host = player('Rook');
  const first = player('Lark');
  const second = player('Sparrow');
  const visitor = player('Jay');
  host.create();
  const { id } = host.view.room;
  first.join(id);
  second.join(id);
  host.send('start');
  expect(visitor.view.directory[0]).toMatchObject({
    status: 'in-match',
    humans: 3,
  });
  expect(() => visitor.join(id)).toThrow(/in a match/i);

  const match = host.view.room.table.match;
  second.send('leave', {}, id, { match });
  expect(visitor.view.directory[0]).toMatchObject({
    status: 'in-match',
    humans: 2,
  });
  expect(visitor.view.room).toBeNull();

  host.send('end-game', {}, id, { match });
  expect(visitor.view.directory[0]).toMatchObject({
    status: 'waiting',
    humans: 2,
  });
  visitor.join(id);
  expect(visitor.view.room.id).toBe(id);
});
