import { randomUUID } from 'node:crypto';
import {
  RECOVERY_MS,
  IDLE_MS,
  IDLE_WARNING_MS,
  REMOVAL_MS,
} from '../src/multiplayer/protocol.js';
import { RequestError } from './transport.mjs';
import { Table } from './table.mjs';
import {
  checkName,
  CPUs,
  DEFAULT_SETTINGS,
  validSettings,
} from '../src/multiplayer/settings.js';

function acceptedName(input, room, session) {
  const { name, error } = checkName(input ?? session.name);
  if (error) throw new RequestError(error);
  if (
    room?.seats.some(
      entry =>
        entry?.session &&
        entry.session !== session &&
        entry.session.name.toLowerCase() === name.toLowerCase()
    )
  )
    throw new RequestError('That display name is already used in this lobby.');
  return name;
}

export function createLobbyService({
  clock,
  sessions,
  send,
  random = Math.random,
  pacing = true,
}) {
  const rooms = new Map();
  let directoryRevision = 0;

  function listing(room) {
    const humans = room.seats.filter(seat => seat?.session).length;
    const cpus = room.seats.filter(seat => seat && !seat.session).length;
    return {
      id: room.id,
      title: room.title,
      mode: room.settings.mode,
      timer: room.settings.timer,
      humans,
      cpus,
      open: 4 - humans - cpus,
    };
  }

  function directory() {
    return [...rooms.values()]
      .filter(
        room =>
          room.phase === 'waiting' && room.seats.some(seat => !seat?.session)
      )
      .map(listing);
  }

  function snapshot(session, list = directory()) {
    send(session.socket, {
      type: 'snapshot',
      now: clock.now(),
      directoryRevision,
      directory: list,
      name: session.name,
      room: session.room?.view(session) ?? null,
    });
  }

  function publish(room, scoped = false) {
    if (room) room.revision++;
    if (scoped) {
      const list = directory();
      for (const entry of room.seats)
        if (entry?.session) snapshot(entry.session, list);
      return;
    }
    directoryRevision++;
    const list = directory();
    for (const session of sessions.values()) snapshot(session, list);
  }

  function closeRoom(room, message) {
    room.phase = 'closed';
    room.table?.stop();
    room.clearTimers();
    rooms.delete(room.id);
    for (const entry of room.seats) {
      if (!entry?.session) continue;
      entry.session.room = null;
      if (message) send(entry.session.socket, { type: 'notice', message });
    }
    publish();
  }

  class Room {
    constructor(session, settings) {
      this.id = randomUUID();
      this.phase = 'waiting';
      this.revision = 0;
      this.matchVersion = 0;
      this.host = session;
      this.settings = settings;
      this.seats = [{ session, key: randomUUID() }, null, null, null];
      this.timers = new Set();
      this.cooldown = new WeakMap();
      // Human totals follow the session across seats and name changes.
      // A CPU belongs to its lobby entry until that entry is removed.
      this.tickets = new WeakMap();
      this.lastGame = null;
      this.cpuOrder = 0;
      session.room = this;
    }

    get title() {
      return this.host.name + '’s table';
    }

    seatOf(session) {
      return this.seats.findIndex(seat => seat?.session === session);
    }

    award(row, amount) {
      const entry = this.seats[row];
      const player = entry.session ?? entry;
      this.tickets.set(player, (this.tickets.get(player) ?? 0) + amount);
    }

    later(fn, delay) {
      const timer = clock.set(() => {
        this.timers.delete(timer);
        if (this.phase !== 'closed') fn();
      }, delay);
      this.timers.add(timer);
      return timer;
    }

    clear(timer) {
      clock.clear(timer);
      this.timers.delete(timer);
    }

    clearTimers() {
      for (const timer of this.timers) clock.clear(timer);
      this.timers.clear();
    }

    renew() {
      this.clear(this.warning);
      this.clear(this.expiration);
      this.expires = clock.now() + IDLE_MS;
      this.warning = this.later(() => publish(this), IDLE_MS - IDLE_WARNING_MS);
      this.expiration = this.later(
        () =>
          closeRoom(this, 'The lobby expired after 15 minutes of inactivity.'),
        IDLE_MS
      );
    }

    view(session) {
      return {
        id: this.id,
        title: this.title,
        phase: this.phase,
        revision: this.revision,
        you: this.seatOf(session),
        settings: this.settings,
        expires: this.expires,
        table: this.table?.view(session),
        lastGame: this.lastGame,
        seats: this.seats.map((entry, seat) => {
          if (!entry) return null;
          const tickets = this.tickets.get(entry.session ?? entry) ?? 0;
          if (!entry.session)
            return { cpu: entry.cpu, key: entry.key, tickets };
          return {
            name: entry.session.name,
            key: entry.key,
            tickets,
            host: seat === 0,
            reconnectBy: entry.reconnectBy ?? null,
          };
        }),
      };
    }

    remove(session) {
      if (this.table) return this.table.depart(session);
      if (this.host === session)
        return closeRoom(this, 'The host closed the lobby.');
      const seat = this.seatOf(session);
      if (seat === -1) return;
      this.clear(this.seats[seat].recovery);
      this.seats[seat] = null;
      session.room = null;
      this.renew();
      publish(this);
    }
  }

  return {
    rooms,
    snapshot,
    connect(session) {
      const room = session.room;
      if (!room) return snapshot(session);
      const entry = room.seats[room.seatOf(session)];
      room.clear(entry.recovery);
      entry.recovery = null;
      entry.reconnectBy = null;
      if (room.table) room.table.thaw(room.table.seatOf(session));
      publish(room);
    },
    disconnect(session) {
      const room = session.room;
      if (!room || room.phase === 'closed') return;
      const entry = room.seats[room.seatOf(session)];
      entry.reconnectBy = clock.now() + RECOVERY_MS;
      entry.recovery = room.later(() => room.remove(session), RECOVERY_MS);
      if (room.table) room.table.freeze(room.table.seatOf(session));
      publish(room);
    },
    command(session, command) {
      const { type, room: id, data = {} } = command;
      const room = session.room;
      if (type === 'sync') return;
      if (type === 'create') {
        if (room || id)
          throw new RequestError('Leave your current lobby first.');
        if (rooms.size >= 128)
          throw new RequestError('This server has too many open lobbies.');
        const settings =
          data.settings === undefined
            ? { ...DEFAULT_SETTINGS }
            : validSettings(data.settings);
        if (!settings) throw new RequestError('Check the lobby settings.');
        session.name = acceptedName(data.name, null, session);
        const created = new Room(session, settings);
        rooms.set(created.id, created);
        created.renew();
        return publish(created);
      }
      if (type === 'join') {
        if (room) throw new RequestError('Leave your current lobby first.');
        const target = rooms.get(id);
        if (!target || target.phase !== 'waiting')
          throw new RequestError('That lobby is no longer open.');
        if (target.cooldown.get(session) > clock.now())
          throw new RequestError(
            'Wait 10 seconds after removal before rejoining this lobby.'
          );
        let seat = target.seats.indexOf(null);
        if (seat === -1) {
          seat = target.seats.reduce(
            (latest, entry, index) =>
              !entry.session &&
              (latest < 0 || entry.added > target.seats[latest].added)
                ? index
                : latest,
            -1
          );
        }
        if (seat === -1) throw new RequestError('That lobby is full.');
        session.name = acceptedName(data.name, target, session);
        target.seats[seat] = { session, key: randomUUID() };
        session.room = target;
        target.renew();
        return publish(target);
      }
      if (type === 'name' && !room && !id) {
        session.name = acceptedName(data.name, null, session);
        return snapshot(session);
      }
      if (!room || room.id !== id)
        throw new RequestError('That lobby is no longer available.');
      if (room.table) return room.table.command(session, command);
      if (command.match !== undefined)
        throw new RequestError('That match has ended.');
      if (room.phase !== 'waiting')
        throw new RequestError('The game has already started.');
      if (type === 'leave') {
        if (
          room.host === session &&
          room.seats.filter(entry => entry?.session).length > 1 &&
          data.confirm !== true
        )
          throw new RequestError('Confirm that you want to close the lobby.');
        return room.remove(session);
      }
      if (type === 'name') {
        const name = acceptedName(data.name, room, session);
        if (name === session.name) return snapshot(session);
        session.name = name;
      } else {
        if (room.host !== session)
          throw new RequestError('Only the host can do that.');
        const { seat, cpu } = data;
        const target = room.seats[seat];
        if (type === 'start') {
          if (room.seats.filter(Boolean).length < 2)
            throw new RequestError('At least two seats are required.');
          room.clear(room.warning);
          room.clear(room.expiration);
          room.lastGame = null;
          room.table = new Table(room, {
            clock,
            random,
            pacing,
            publish,
            close: message => closeRoom(room, message),
            snapshot,
            notify: (session, message) =>
              send(session.socket, { type: 'notice', message }),
          });
          room.table.start();
          return publish(room);
        } else if (type === 'settings') {
          const settings = validSettings(data.settings);
          if (!settings) throw new RequestError('Check the lobby settings.');
          if (JSON.stringify(room.settings) === JSON.stringify(settings))
            return snapshot(session);
          room.settings = settings;
        } else if (type === 'cpu') {
          if (
            !Number.isInteger(seat) ||
            seat < 1 ||
            seat > 3 ||
            target?.session ||
            !Object.hasOwn(CPUs, cpu)
          )
            throw new RequestError(
              'Choose an open or CPU seat and a valid personality.'
            );
          if (target?.cpu === cpu) return snapshot(session);
          if (target && data.key !== target.key)
            throw new RequestError(
              'That CPU seat changed. Check the lobby and try again.'
            );
          if (target) target.cpu = cpu;
          else
            room.seats[seat] = {
              cpu,
              key: randomUUID(),
              added: ++room.cpuOrder,
            };
        } else if (type === 'remove') {
          if (!Number.isInteger(seat) || seat < 1 || seat > 3 || !target)
            throw new RequestError('That seat is empty.');
          if (data.key !== target.key)
            throw new RequestError(
              'The seat changed. Check the lobby and try again.'
            );
          if (target.session) {
            room.cooldown.set(target.session, clock.now() + REMOVAL_MS);
            send(target.session.socket, {
              type: 'notice',
              message: 'The host removed you from the lobby.',
            });
            return room.remove(target.session);
          }
          room.seats[seat] = null;
        } else if (type !== 'renew') {
          throw new RequestError('Unknown lobby action.');
        }
      }
      room.renew();
      publish(room);
    },
    close() {
      for (const room of [...rooms.values()]) closeRoom(room);
    },
    random,
  };
}
