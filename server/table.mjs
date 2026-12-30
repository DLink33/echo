import { randomUUID } from 'node:crypto';
import { Game } from '../src/components/game.js';
import { Match } from '../src/components/match.js';
import { COLORS } from '../src/components/deck.js';
import {
  PERSONALITIES,
  resolvePersonality,
} from '../src/components/personalities.js';
import { RECOVERY_MS } from '../src/multiplayer/protocol.js';
import { RequestError } from './transport.mjs';

const face = card =>
  card
    ? {
        type: card.type,
        color: card.color,
        symbol: card.symbol,
        value: card.value,
      }
    : null;

export class Table {
  constructor(room, { clock, random, publish, close, pacing = true }) {
    this.room = room;
    this.clock = clock;
    this.publish = () => publish(room);
    this.closeRoom = close;
    this.pacing = pacing;
    this.version = ++room.matchVersion;
    this.sequence = 0;
    this.events = [];
    this.eventId = 0;
    this.ready = new Set();
    this.returning = new Set();
    this.roster = room.seats.flatMap((entry, row) =>
      entry
        ? [
            {
              ...entry,
              row,
              name: entry.session?.name ?? 'CPU',
              personality: entry.session
                ? null
                : resolvePersonality(entry.cpu, random),
              misses: 0,
              departed: false,
            },
          ]
        : []
    );
    this.match = new Match(
      { ...room.settings, opponents: this.roster.length - 1 },
      { random }
    );
    this.game = new Game(false, {
      numPlayers: this.roster.length,
      humanSeats: this.roster.flatMap((entry, seat) =>
        entry.session ? [seat] : []
      ),
      headless: true,
      slowPlay: room.settings.slowPlay,
      random,
      onEvent: event => this.event(event),
      ...(pacing
        ? {
            onPresentation: (type, ms, signal, card) =>
              this.present(type, ms, signal, card),
          }
        : {}),
    });
    this.game.onRoundEnd = outcome => {
      this.outcome = outcome;
    };
    this.roster.forEach((entry, seat) => {
      if (!entry.session)
        this.game.setPlayerDifficulty(seat, entry.personality);
      const name = entry.session
        ? entry.name
        : 'CPU · ' + PERSONALITIES[entry.personality];
      this.game.echo.players[seat].name = name;
      this.match.participants[seat].name = name;
    });
  }

  start() {
    this.room.phase = 'playing';
    this.game.resetDeck(this.match.roundSetup);
    this.tokens = this.roster.map(() => new Map());
    this.run(() => this.game.deal({ dealMethod: 'round-robin' }));
  }

  event(event) {
    const { player, card, type } = event;
    const seat = this.game.echo.players.indexOf(player);
    const publicEvent = { id: ++this.eventId, type };
    if (seat !== -1) publicEvent.row = this.roster[seat].row;
    if (['opening', 'play', 'shield'].includes(type))
      publicEvent.card = face(card);
    if (type === 'draw') publicEvent.count = event.drawn;
    if (type === 'play')
      publicEvent.count = event.companions.length + Number(!event.fromDiscard);
    if (type === 'trap' || type === 'surge')
      publicEvent.outcome = event.outcome;
    if (type === 'surge') publicEvent.multiplier = event.multiplier;
    this.events.push(publicEvent);
    if (this.events.length > 16) this.events.shift();
  }

  async present(type, ms, signal, card) {
    if (this.fast) return;
    this.presentation = type;
    if (card)
      this.event({
        type: 'play',
        card,
        player: this.game.activePlayer,
        companions: [],
        fromDiscard: false,
      });
    this.publish();
    await new Promise(resolve => {
      const finish = () => {
        this.room.clear(timer);
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const timer = this.room.later(finish, ms);
      signal.addEventListener('abort', finish, { once: true });
    });
    this.presentation = null;
    signal.throwIfAborted();
  }

  get active() {
    return this.game.echo.currentPlayer;
  }
  get fast() {
    return (
      !this.pacing ||
      !this.roster.some(
        (entry, seat) =>
          entry.session &&
          !entry.departed &&
          this.match.activeSeats.includes(seat)
      )
    );
  }

  run(action) {
    this.busy = true;
    this.publish();
    Promise.resolve()
      .then(action)
      .then(() => {
        if (this.room.phase !== 'playing') return;
        this.busy = false;
        this.roster.forEach((entry, seat) => {
          if (entry.departed) this.bury(this.game.echo.players[seat]);
        });
        this.advance();
      })
      .catch(() => {
        if (this.room.phase === 'closed') return;
        console.error('Unexpected ECHO engine failure');
        this.closeRoom(
          'The game could not continue. Create a new lobby to play again.'
        );
      });
  }

  advance() {
    if (this.room.phase !== 'playing') return;
    if (this.match.activeSeats.length === 1)
      return this.finish(this.match.activeSeats[0], 'forfeit');
    if (this.outcome && !this.roster[this.outcome.winnerSeat].departed) {
      const result = this.match.settle(this.outcome);
      if (result) return this.finish(result.winnerSeat, result.reason);
    }
    if (this.active === null) return;
    const entry = this.roster[this.active];
    if (entry.departed) {
      this.game.passTurn(this.game.activePlayer);
      return this.advance();
    }
    const kind = entry.session
      ? this.game.drawnCard
        ? 'follow-up'
        : 'turn'
      : 'cpu';
    const base = this.room.settings.timer * 1000;
    this.openDecision(
      kind,
      this.active,
      kind === 'cpu'
        ? this.fast
          ? 0
          : this.room.settings.slowPlay
            ? 1600
            : 650
        : base || null
    );
  }

  openDecision(kind, seat, duration, extra = {}) {
    const decision = {
      id: ++this.sequence,
      kind,
      seat,
      deadline: duration === null ? null : this.clock.now() + duration,
      frozen: 0,
      ...extra,
    };
    this.pending = decision;
    this.arm(decision);
    if (this.roster[seat]?.session && !this.roster[seat].session.socket)
      this.freeze(seat);
    this.publish();
    return decision;
  }

  arm(decision) {
    if (decision.deadline === null) return;
    decision.timer = this.room.later(
      () => {
        if (this.pending === decision && !decision.paused)
          this.expire(decision);
      },
      Math.max(0, decision.deadline - this.clock.now())
    );
  }

  clearDecision() {
    const decision = this.pending;
    this.room.clear(decision?.timer);
    this.room.clear(decision?.wake);
    this.pending = null;
    return decision;
  }

  expire(decision) {
    this.clearDecision();
    const player = this.game.echo.players[decision.seat];
    if (decision.kind === 'cpu')
      return this.run(() => this.game.playOpponentTurn());
    if (decision.kind === 'follow-up')
      return this.run(() => this.game.drawCards(player));
    this.run(() => this.game.passTurn(player));
  }

  freeze(seat) {
    const decision = this.pending;
    if (
      decision?.seat !== seat ||
      decision.kind !== 'turn' ||
      decision.deadline === null ||
      decision.paused ||
      decision.frozen >= RECOVERY_MS
    )
      return;
    const now = this.clock.now();
    if (now >= decision.deadline) return;
    const entry = this.room.seats[this.roster[seat].row];
    const stop = Math.min(
      entry.reconnectBy ?? now,
      now + RECOVERY_MS - decision.frozen
    );
    if (stop <= now) return;
    this.room.clear(decision.timer);
    decision.paused = { since: now, stop };
    decision.wake = this.room.later(() => this.thaw(seat), stop - now);
  }

  thaw(seat) {
    const decision = this.pending;
    if (decision?.seat !== seat || !decision.paused) return;
    const elapsed =
      Math.min(this.clock.now(), decision.paused.stop) - decision.paused.since;
    decision.frozen += elapsed;
    decision.deadline += elapsed;
    decision.paused = null;
    this.room.clear(decision.wake);
    this.arm(decision);
    this.publish();
  }

  seatOf(session) {
    return this.roster.findIndex(
      entry => entry.session === session && !entry.departed
    );
  }

  token(seat, card) {
    const tokens = this.tokens[seat];
    if (!tokens.has(card)) tokens.set(card, randomUUID());
    return tokens.get(card);
  }

  card(seat, token) {
    return this.game.echo.players[seat].hand.cards.find(
      card => this.token(seat, card) === token
    );
  }

  handView(seat, hand) {
    return hand.map(card => ({ ...face(card), id: this.token(seat, card) }));
  }

  command(session, { type, match, decision, data = {} }) {
    const seat = this.seatOf(session);
    if (seat < 0 || match !== this.version)
      throw new RequestError(
        'That match has changed. Check the current table.'
      );
    if (type === 'leave') return this.depart(session);
    if (type === 'return' && this.room.phase === 'results') {
      this.returning.add(seat);
      return this.checkReturn();
    }
    const pending = this.pending;
    if (
      this.room.phase !== 'playing' ||
      !pending ||
      pending.seat !== seat ||
      pending.id !== decision ||
      pending.paused ||
      (pending.deadline !== null && this.clock.now() >= pending.deadline)
    )
      throw new RequestError('That decision is no longer available.');
    const player = this.game.echo.players[seat];
    let execute;
    if (type === 'draw' && this.game.canDraw(player)) {
      execute = () => this.game.drawCards(player);
    } else if (type === 'play') {
      if (!Array.isArray(data.companions) || data.companions.length > 10)
        throw new RequestError('Invalid card combination.');
      const companions = data.companions.map(id => this.card(seat, id));
      const card =
        data.discard === true
          ? this.game.echo.deck.discardPile.cards.at(-1)
          : this.card(seat, data.card);
      const plan = this.game.planPlay(player, card, companions);
      if (!plan || companions.some(card => !card))
        throw new RequestError('That play is not legal.');
      const needsColor = plan.isWild && !plan.chooseAfterRefresh;
      if (needsColor ? !COLORS.includes(data.color) : data.color !== undefined)
        throw new RequestError('Choose a legal color for this play.');
      if (data.rank !== undefined && !plan.mimicRanks.includes(data.rank))
        throw new RequestError('Choose a legal Mimic rank.');
      execute = () =>
        this.game.playCard(player, card, data.color, companions, data.rank);
    } else if (type === 'echo-bomb' && this.game.canPlayEchoBomb(player)) {
      if (!Array.isArray(data.cards) || data.cards.length !== COLORS.length)
        throw new RequestError('Select one Bomb of each color.');
      const bombs = data.cards.map(id => this.card(seat, id));
      if (
        bombs.some(card => !card || !this.game.isEligibleEchoBomb(card)) ||
        new Set(bombs.map(card => card.color)).size !== COLORS.length
      )
        throw new RequestError('Select one legal Bomb of each color.');
      execute = () => this.game.playEchoBomb(player, bombs);
    } else {
      throw new RequestError('That action is not available.');
    }
    this.clearDecision();
    this.run(execute);
  }

  depart(session) {
    const seat = this.seatOf(session);
    if (seat === -1) return;
    const entry = this.roster[seat];
    const player = this.game.echo.players[seat];
    entry.departed = true;
    player.departed = true;
    this.match.participants[seat].eliminated = true;
    this.room.clear(this.room.seats[entry.row].recovery);
    this.room.seats[entry.row] = null;
    session.room = null;
    if (!this.roster.some(entry => entry.session && !entry.departed))
      return this.closeRoom();
    if (this.room.phase === 'results') return this.checkReturn();

    // During an effect, defer moving the hand until the engine has settled.
    if (!this.busy) {
      this.bury(player);
      if (this.pending?.seat === seat || this.match.activeSeats.length <= 1) {
        this.clearDecision();
        return this.advance();
      }
    }
    this.publish();
  }

  bury(player) {
    this.game.buryHand(player);
  }

  finish(seat, reason) {
    this.clearDecision();
    this.game.cancelRound();
    this.room.phase = 'results';
    this.winner = seat;
    this.reason = reason;
    this.returnBy = this.clock.now() + RECOVERY_MS;
    this.returnTimer = this.room.later(() => this.returnToLobby(), RECOVERY_MS);
    this.publish();
  }

  checkReturn() {
    if (
      this.roster.every(
        (entry, seat) =>
          !entry.session || entry.departed || this.returning.has(seat)
      )
    )
      return this.returnToLobby();
    this.publish();
  }

  returnToLobby() {
    this.room.clear(this.returnTimer);
    if (!this.room.seats[0]?.session)
      return this.closeRoom('The host left. This table is closed.');
    this.room.table = null;
    this.room.phase = 'waiting';
    this.room.renew();
    this.publish();
  }

  stop() {
    this.game.cancelRound();
  }

  view(session) {
    const seat = this.seatOf(session);
    const { players, deck } = this.game.echo;
    const player = players[seat];
    const active = this.active;
    const pending = this.pending;
    const privatePending = pending?.seat === seat && pending.kind !== 'cpu';
    const top = deck.discardPile.cards.at(-1);
    const hand =
      this.room.phase === 'playing' && this.match.activeSeats.includes(seat)
        ? player.hand.cards
        : [];
    const turn =
      privatePending && ['turn', 'follow-up', 'bomb'].includes(pending.kind);
    return {
      match: this.version,
      round: this.match.round,
      active: this.roster[active]?.row ?? null,
      direction: this.game.echo.direction,
      seats: this.roster.map((entry, index) => ({
        row: entry.row,
        name: entry.name,
        cpu: entry.personality,
        host: entry.row === 0,
        count: players[index].hand.cards.length,
        departed: entry.departed,
        reconnectBy: this.room.seats[entry.row]?.reconnectBy ?? null,
        points: this.match.participants[index].points,
        eliminated: this.match.participants[index].eliminated,
      })),
      top: face(top),
      rank: this.game.mimicRank,
      color: this.game.activeColor,
      stock: deck.drawableCount,
      trap: this.game.trap,
      surge: this.game.powerSurge?.multiplier ?? null,
      armed: Boolean(this.game.pendingBomb),
      events: this.events,
      presentation: this.presentation,
      effect: this.game.turnEffect,
      hand: this.handView(seat, hand),
      pending: privatePending
        ? {
            id: pending.id,
            kind: pending.kind,
            playable: turn
              ? hand
                  .filter(card => this.game.canPlayCard(player, card))
                  .map(card => this.token(seat, card))
              : [],
            companionCandidates: turn
              ? hand
                  .filter(
                    card =>
                      !this.game.drawPlayOptions ||
                      this.game.drawPlayOptions.has(card)
                  )
                  .map(card => this.token(seat, card))
              : [],
            discardRun: turn && Boolean(this.game.discardRun(player)),
            echoBomb: turn && this.game.canPlayEchoBomb(player),
            draw: turn && this.game.canDraw(player),
          }
        : null,
      deadline: pending?.kind !== 'cpu' ? (pending?.deadline ?? null) : null,
      pausedAt: pending?.paused?.since ?? null,
      winner: this.roster[this.winner]?.row ?? null,
      reason: this.reason,
      returnBy: this.returnBy,
      returned: this.returning.has(seat),
    };
  }
}
