import { createLobbyService } from '../server/lobbies.mjs';
import { DEFAULT_SETTINGS } from '../src/multiplayer/settings.js';
import { chooseOpponentMove } from '../src/components/opponent-strategy.js';
import { seededRandom } from '../scripts/seeded-random.mjs';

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

const quick = { ...DEFAULT_SETTINGS, mode: 'quick' };
export const scope = table => ({
  match: table.match,
  decision: table.pending?.id,
});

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
            color:
              plan?.isWild && !plan.chooseAfterRefresh
                ? (color ?? 'red')
                : undefined,
            rank: plan.mimicRanks.includes(mimicRank)
              ? mimicRank
              : plan.mimicRanks[0],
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

export async function arrange(
  test,
  { hands, discard, stock = [], seat = 0, direction = false }
) {
  const { table, clock } = test;
  await clock.advance(0);
  for (let step = 0; table.busy && step < 10; step++) {
    if (table.pending?.settle) table.settlePrompt(table.pending.fallback);
    await clock.advance(0);
  }
  if (table.busy) throw new Error('Initial deal did not finish');
  table.clearDecision();
  const { game } = table;
  const { deck, players } = game.echo;
  const spare = [...game.startingCards];
  function take(code) {
    const [type, color, value] = code.split(':');
    const index = spare.findIndex(
      card =>
        card.type === type &&
        (!color || card.color === color) &&
        (!value || card.value === Number(value))
    );
    if (index < 0) throw new Error('Test card unavailable: ' + code);
    return spare.splice(index, 1)[0];
  }
  players.forEach((player, index) => {
    player.hand.cards = hands[index].map(take);
  });
  deck.discardPile.cards = discard.map(take);
  const next = stock.map(take).reverse();
  deck.drawPile.cards = [...spare, ...next];
  deck.buried.clear();
  game.armedBomb = null;
  game.wildColor = null;
  game.powerSurge = null;
  game.trap = 0;
  game.echo.direction = direction;
  game.advanceTurn(game.roundController.signal, seat);
  table.advance();
  return test;
}

export function act(test, type, data = {}, seat = test.table.pending.seat) {
  const { table } = test;
  table.command(table.roster[seat].session, {
    type,
    data,
    match: table.version,
    decision: table.pending?.id,
  });
}

export function play(test, index, { companions = [], ...data } = {}) {
  const { table } = test;
  const { seat } = table.pending;
  const { cards } = table.game.echo.players[seat].hand;
  act(test, 'play', {
    ...data,
    card: table.token(seat, cards[index]),
    companions: companions.map(index => table.token(seat, cards[index])),
  });
}
