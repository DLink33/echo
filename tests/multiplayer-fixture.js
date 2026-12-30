import { createLobbyService } from '../server/lobbies.mjs';

export function fakeClock() {
  let now = 0;
  let sequence = 0;
  const timers = new Map();
  return {
    now: () => now,
    set(fn, delay) {
      timers.set(++sequence, { fn, at: now + Math.max(0, delay) });
      return sequence;
    },
    clear: timer => timers.delete(timer),
    async advance(ms) {
      const end = now + ms;
      while (true) {
        await new Promise(resolve => setImmediate(resolve));
        const timer = [...timers.entries()].sort(
          (a, b) => a[1].at - b[1].at
        )[0];
        if (!timer || timer[1].at > end) break;
        timers.delete(timer[0]);
        now = timer[1].at;
        timer[1].fn();
      }
      now = end;
    },
  };
}

export function fixture(options = {}) {
  const clock = fakeClock();
  const sessions = new Map();
  const service = createLobbyService({
    ...options,
    clock,
    sessions,
    send(client, packet) {
      client?.messages.push(structuredClone(packet));
    },
  });
  function player(name) {
    const messages = [];
    const session = { socket: { messages } };
    sessions.set(name, session);
    service.connect(session);
    return {
      session,
      messages,
      get view() {
        return messages.findLast(item => item.type === 'snapshot');
      },
      send(type, data = {}, room = session.room?.id, scope = {}) {
        service.command(session, { type, data, room, ...scope });
      },
      create(settings) {
        this.send('create', { name, settings });
      },
      join(room) {
        this.send('join', { name }, room);
      },
      disconnect() {
        session.socket = null;
        service.disconnect(session);
      },
      connect() {
        session.socket = { messages };
        service.connect(session);
      },
    };
  }
  return { clock, service, player };
}
