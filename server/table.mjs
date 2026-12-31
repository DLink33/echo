import { randomUUID } from 'node:crypto';
import { Game } from '../src/components/game.js';
import { Match } from '../src/components/match.js';
import { COLORS } from '../src/components/deck.js';
import { recordMove } from '../src/components/move-history.js';
import { chooseCarryover } from '../src/components/opponent-strategy.js';
import {
  PERSONALITIES,
  resolvePersonality,
} from '../src/components/personalities.js';
import { RECOVERY_MS } from '../src/multiplayer/protocol.js';
import { RequestError } from './transport.mjs';

const FIXED_MS = 15_000;
const FORCED_DRAW_MS = 7000;
const REGULAR = ['turn', 'follow-up'];
const COMMITTED = ['shield', 'color', 'forced-draw', 'detonate'];

function mostHeldColor(player) {
  const counts = new Map(COLORS.map(color => [color, 0]));
  for (const card of player.hand.cards)
    if (counts.has(card.color))
      counts.set(card.color, counts.get(card.color) + 1);
  return COLORS.reduce((best, color) =>
    counts.get(color) > counts.get(best) ? color : best
  );
}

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
  constructor(
    room,
    { clock, random, publish, close, notify, snapshot, pacing = true }
  ) {
    this.room = room;
    this.clock = clock;
    this.publish = () => publish(room, true);
    this.publishDirectory = () => publish(room);
    this.snapshot = snapshot;
    this.closeRoom = close;
    this.notify = notify;
    this.pacing = pacing;
    this.version = ++room.matchVersion;
    this.sequence = 0;
    this.events = [];
    this.moves = [];
    this.eventId = 0;
    this.presentationId = 0;
    this.ready = new Set();
    this.readiness = new Map();
    this.stopped = false;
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
      onDecision: request => this.request(request),
      ...(pacing
        ? {
            onPresentation: (type, ms, signal, card) =>
              this.present(type, ms, signal, card),
            onEffect: (text, style) => {
              if (!this.fast) this.event({ type: 'banner', text, style });
            },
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
    this.outcome = null;
    this.completedResult = null;
    this.ready.clear();
    this.clearReadiness();
    this.game.resetDeck(this.match.roundSetup);
    this.tokens = this.roster.map(() => new Map());
    const controller = new AbortController();
    this.dealController = controller;
    this.run(async () => {
      if (this.pacing || this.match.round > 1)
        await this.game.shuffleDeck({
          signal: controller.signal,
          reshuffle: this.match.round > 1,
        });
      if (!controller.signal.aborted) await this.game.deal();
    });
  }

  event(event) {
    const { player, card, type } = event;
    const seat = this.game.echo.players.indexOf(player);
    recordMove(this.moves, event, this.match.round, this.roster[seat]?.name);
    if (type === 'pass' || type === 'roundWon') return;
    const publicEvent = { id: ++this.eventId, type };
    if (seat !== -1) publicEvent.row = this.roster[seat].row;
    if (['opening', 'play', 'shield', 'discard', 'echo-reveal'].includes(type))
      publicEvent.card = face(card);
    if (type === 'banner')
      Object.assign(publicEvent, { text: event.text, style: event.style });
    if (type === 'draw') publicEvent.count = event.drawn;
    if (type === 'refresh') {
      publicEvent.count = event.cards.length;
      for (const card of event.returned) this.tokens[seat].delete(card);
    }
    if (type === 'play')
      publicEvent.count = event.companions.length + Number(!event.fromDiscard);
    if (type === 'trap' || type === 'surge')
      publicEvent.outcome = event.outcome;
    if (type === 'surge') publicEvent.multiplier = event.multiplier;
    this.events.push(publicEvent);
    if (this.events.length > 16) this.events.shift();
  }

  async present(type, ms, signal, detail) {
    if (this.stopped || this.fast) return;
    this.presentation = type;
    this.animation = { id: ++this.presentationId, type, ms };
    const row = player =>
      this.roster[this.game.echo.players.indexOf(player)]?.row ?? null;
    if (type === 'fusion') {
      this.animation.cards = detail.cards.map(face);
      this.animation.discardIndex = detail.discardIndex;
    } else if (Array.isArray(detail)) this.animation.cards = detail.map(face);
    else if (type === 'banner') this.animation.effect = detail;
    else if (type === 'mimic') this.animation.rank = detail.rank;
    else if (type === 'shuffle' || type === 'refill')
      this.animation.count = detail.count;
    else if (type === 'echo-land') this.animation.flightMs = detail.flightMs;
    else if (type === 'refresh-discard' || type === 'shield')
      this.animation.row = row(detail);
    else if (type === 'echo-bomb-victory') {
      this.animation.cards = detail.cards.map(face);
      this.animation.effect = {
        text: detail.text,
        style: { motion: 'impact' },
      };
    } else if (type === 'battle-totals') {
      this.animation.totals = detail.totals.map(({ player, total }) => ({
        row: row(player),
        total,
      }));
      this.animation.loser = row(detail.loser);
    } else if (detail)
      this.event({ type, card: detail, player: this.game.activePlayer });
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
    this.animation = null;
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
      .then(() => {
        if (!this.stopped) return action();
      })
      .then(() => {
        if (this.stopped || this.room.phase !== 'playing') return;
        this.busy = false;
        this.roster.forEach((entry, seat) => {
          if (entry.departed) this.bury(this.game.echo.players[seat]);
        });
        this.advance();
      })
      .catch(() => {
        if (this.stopped) return;
        console.error('Unexpected ECHO engine failure');
        this.closeRoom(
          'The game could not continue. Create a new lobby to play again.'
        );
      });
  }

  advance() {
    if (this.stopped || this.room.phase !== 'playing') return;
    if (this.match.activeSeats.length === 1)
      return this.finish(this.match.activeSeats[0], 'forfeit');
    if (this.outcome && !this.roster[this.outcome.winnerSeat].departed) {
      const result = this.match.settle(this.outcome);
      if (result) {
        this.room.award(this.roster[result.winnerSeat].row, result.award);
        this.completedResult = result;
        if (this.fast) return this.completeRound(result);
        this.busy = true;
        const { signal } = this.game.roundController;
        const name = this.match.participants[result.winnerSeat].name;
        return this.game
          .announceRoundWinner(name, signal)
          .then(() => {
            if (this.stopped) return;
            this.busy = false;
            this.completeRound(result);
          })
          .catch(error => {
            if (!signal.aborted) {
              console.error('Unexpected ECHO presentation failure', error);
              this.closeRoom(
                'The game could not continue. Create a new lobby to play again.'
              );
            }
          });
      }
    }
    if (this.reviewSeat !== undefined) {
      const seat = this.reviewSeat;
      this.reviewSeat = undefined;
      const host = this.roster[0];
      if (!this.roster[seat].departed) {
        if (seat === 0 || host.departed || !host.session.socket)
          return this.removeIdle(seat);
        this.openDecision('review', 0, FIXED_MS, { target: seat });
        return;
      }
    }
    if (this.active === null) return;
    const entry = this.roster[this.active];
    if (entry.departed) {
      this.game.passTurn(this.game.activePlayer);
      return this.advance();
    }
    const bomb = this.game.isBombFinishPending;
    const kind = !entry.session
      ? 'cpu'
      : bomb
        ? 'bomb'
        : this.game.drawnCard || this.game.echoSequencePending
          ? 'follow-up'
          : 'turn';
    const base = this.room.settings.timer * 1000;
    const duration =
      kind === 'cpu'
        ? this.fast
          ? 0
          : this.room.settings.slowPlay
            ? 1600
            : 650
        : kind === 'bomb'
          ? FIXED_MS
          : !base
            ? null
            : kind === 'follow-up'
              ? Math.max(this.remainingTurn ?? base, FIXED_MS)
              : base;
    this.remainingTurn = null;
    this.openDecision(kind, this.active, duration);
  }

  completeRound(result) {
    if (result.finished) return this.finish(result.winnerSeat, result.reason);
    if (this.match.activeSeats.length === 1)
      return this.finish(this.match.activeSeats[0], 'forfeit');
    this.intermission(result);
  }

  intermission(result) {
    this.room.phase = 'intermission';
    this.ready.clear();
    this.reviewSeat = undefined;
    for (const seat of this.match.activeSeats) {
      const entry = this.roster[seat];
      if (!entry.session) {
        this.match.selectCarryover(
          seat,
          chooseCarryover(
            result.hands[seat],
            this.match.carryoverLimit(seat),
            entry.personality,
            result.standings,
            seat,
            this.match.rules
          )
        );
        this.ready.add(seat);
        continue;
      }
      const duration = this.room.settings.timer * 1000;
      const choice = {
        id: ++this.sequence,
        deadline: duration ? this.clock.now() + duration : null,
      };
      if (duration) {
        choice.timer = this.room.later(() => {
          if (this.readiness.get(seat) === choice) this.commitReady(seat, []);
        }, duration);
      }
      this.readiness.set(seat, choice);
    }
    this.checkReady();
  }

  clearReadiness() {
    for (const choice of this.readiness.values()) this.room.clear(choice.timer);
    this.readiness.clear();
  }

  commitReady(seat, ids) {
    if (!this.match.selectCarryover(seat, ids))
      throw new RequestError(
        'Select cards from your remaining hand within the carryover limit.'
      );
    this.room.clear(this.readiness.get(seat)?.timer);
    this.readiness.delete(seat);
    this.ready.add(seat);
    this.checkReady();
  }

  checkReady() {
    const active = this.match.activeSeats;
    if (active.length === 1) return this.finish(active[0], 'forfeit');
    if (active.every(seat => this.ready.has(seat))) {
      this.match.nextRound(this.game.startingCards);
      return this.start();
    }
    this.publish();
  }

  request({ signal, player, kind, cards, count, attack }) {
    const seat = this.game.echo.players.indexOf(player);
    const fallback = kind === 'color' ? mostHeldColor(player) : undefined;
    if (
      this.stopped ||
      signal.aborted ||
      this.roster[seat].departed ||
      this.match.activeSeats.length <= 1
    )
      return Promise.resolve(fallback);
    return new Promise(resolve => {
      const settle = value => {
        signal.removeEventListener('abort', abort);
        resolve(value);
      };
      const abort = () => settle(fallback);
      signal.addEventListener('abort', abort, { once: true });
      this.openDecision(
        kind,
        seat,
        kind === 'forced-draw' ? FORCED_DRAW_MS : FIXED_MS,
        { settle, fallback, cards, count, attack }
      );
    });
  }

  settlePrompt(value) {
    const decision = this.clearDecision();
    decision.settle(value);
    this.publish();
  }

  removeIdle(seat) {
    const entry = this.roster[seat];
    this.notify(
      entry.session,
      'You were removed after ' + entry.misses + ' missed turns.'
    );
    this.depart(entry.session);
    if (this.room.phase === 'playing' && !this.busy && !this.pending)
      this.advance();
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
    if (COMMITTED.includes(decision.kind))
      return this.settlePrompt(decision.fallback);
    this.clearDecision();
    const player = this.game.echo.players[decision.seat];
    if (decision.kind === 'review') return this.removeIdle(decision.target);
    if (decision.kind === 'cpu') {
      return this.run(async () => {
        if (
          !(await this.game.playOpponentTurn()) &&
          !(await this.game.drawCards(player))
        )
          this.game.passTurn(player);
      });
    }
    if (decision.kind === 'follow-up' || decision.kind === 'bomb')
      return this.run(() => this.game.drawCards(player));
    const entry = this.roster[decision.seat];
    entry.misses++;
    if (entry.misses >= this.room.settings.misses)
      this.reviewSeat = decision.seat;
    this.run(() => this.game.passTurn(player));
  }

  freeze(seat) {
    const decision = this.pending;
    if (decision?.seat === seat && decision.kind === 'review') {
      this.clearDecision();
      return this.removeIdle(decision.target);
    }
    if (
      decision?.seat !== seat ||
      !REGULAR.includes(decision.kind) ||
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
    if (this.stopped || seat < 0 || match !== this.version)
      throw new RequestError(
        'That match has changed. Check the current table.'
      );
    if (type === 'leave') return this.depart(session);
    if (type === 'end-game') {
      if (session !== this.room.host)
        throw new RequestError('Only the host can end the game.');
      if (this.completedResult?.finished)
        return this.completeRound(this.completedResult);
      return this.returnToLobby(null, 'ended');
    }
    if (type === 'ready' && this.room.phase === 'intermission') {
      const choice = this.readiness.get(seat);
      if (
        !choice ||
        choice.id !== decision ||
        (choice.deadline !== null && this.clock.now() >= choice.deadline)
      )
        throw new RequestError(
          'That readiness decision is no longer available.'
        );
      if (
        !Array.isArray(data.cards) ||
        data.cards.length > this.match.carryoverLimit(seat)
      )
        throw new RequestError('Select cards within the carryover limit.');
      const cards = this.match.lastResult.hands[seat];
      const selected = data.cards.map(id =>
        cards.find(card => this.token(seat, card) === id)
      );
      if (selected.some(card => !card))
        throw new RequestError('Select cards from your remaining hand.');
      return this.commitReady(
        seat,
        selected.map(card => card.id)
      );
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
    if (pending.kind === 'review') {
      if (!['keep-player', 'remove-player'].includes(type))
        throw new RequestError('Choose whether to keep or remove the player.');
      this.clearDecision();
      if (type === 'remove-player') return this.removeIdle(pending.target);
      this.roster[pending.target].misses = 0;
      return this.advance();
    }
    if (COMMITTED.includes(pending.kind)) {
      if (type !== 'respond')
        throw new RequestError('Respond to the current prompt first.');
      if (pending.kind === 'color') {
        if (!COLORS.includes(data.color))
          throw new RequestError('Choose a legal color.');
        return this.settlePrompt(data.color);
      }
      if (pending.kind === 'shield' && data.card !== undefined) {
        const chosen = pending.cards.find(
          card => this.token(seat, card) === data.card
        );
        if (!chosen) throw new RequestError('Choose a legal Shield.');
        return this.settlePrompt(chosen);
      }
      return this.settlePrompt(pending.fallback);
    }
    const player = this.game.echo.players[seat];
    let execute;
    if (type === 'draw' && this.game.canDraw(player)) {
      if (pending.kind === 'turn' && pending.deadline !== null)
        this.remainingTurn = pending.deadline - this.clock.now();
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
      if (
        data.rank === undefined
          ? plan.mimicRanks.length > 1
          : !plan.mimicRanks.includes(data.rank)
      )
        throw new RequestError('Choose a legal Mimic rank.');
      if (plan.echoSource?.type === 'sequence' && pending.deadline !== null)
        this.remainingTurn = pending.deadline - this.clock.now();
      execute = () =>
        this.game.playCard(player, card, data.color, companions, data.rank);
    } else if (type === 'echo-bomb' && this.game.canPlayEchoBomb(player)) {
      const fromDiscard = data.discard === true;
      if (
        !Array.isArray(data.cards) ||
        data.cards.length !== COLORS.length - Number(fromDiscard)
      )
        throw new RequestError('Select one Bomb of each color.');
      const bombs = data.cards.map(id => this.card(seat, id));
      if (fromDiscard) bombs.push(this.game.exposedEchoBomb);
      if (!this.game.isEchoBombSelection(player, bombs))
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
    this.snapshot(session);
    if (!this.roster.some(entry => entry.session && !entry.departed))
      return this.closeRoom();
    if (this.room.phase === 'intermission') {
      this.bury(player);
      this.room.clear(this.readiness.get(seat)?.timer);
      this.readiness.delete(seat);
      this.ready.delete(seat);
      this.match.kept[seat] = [];
      return this.checkReady();
    }
    const pending = this.pending;
    if (pending?.kind === 'review') {
      if (pending.target === seat || pending.seat === seat) {
        this.bury(player);
        this.clearDecision();
        if (pending.target !== seat) return this.removeIdle(pending.target);
        return this.advance();
      }
    } else if (
      pending &&
      COMMITTED.includes(pending.kind) &&
      (pending.seat === seat || this.match.activeSeats.length <= 1)
    ) {
      return this.settlePrompt(pending.fallback);
    }

    // During an effect, defer moving the hand until the engine has settled.
    if (!this.busy) {
      this.bury(player);
      if (this.pending?.seat === seat || this.match.activeSeats.length <= 1) {
        this.clearDecision();
        if (
          this.game.isBombFinishPending &&
          this.active === seat &&
          this.match.activeSeats.length > 1
        ) {
          const winner = this.game.echo.players.indexOf(this.game.pendingBomb);
          return this.finish(winner, 'empty-hand');
        }
        return this.advance();
      }
      if (pending?.kind === 'bomb' && !this.game.isBombFinishPending) {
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
    if (this.stopped) return;
    // A departure can decide the game without a normal round settlement.
    if (this.match.phase !== 'finished') {
      const award = this.match.awardWin(seat, {
        finished: true,
        roundWon: !this.match.elimination || reason !== 'forfeit',
      });
      this.room.award(this.roster[seat].row, award);
    }
    this.winner = seat;
    this.reason = reason;
    this.returnToLobby(seat, reason);
  }

  returnToLobby(seat, reason) {
    const name = this.match.participants[seat]?.name;
    if (!this.room.seats[0]?.session)
      return this.closeRoom(
        name + ' wins! The host left. This table is closed.'
      );
    this.stop();
    this.room.lastGame = {
      moves: this.moves,
      reason,
      winner: this.roster[seat]?.row ?? null,
      name,
      standings: this.match.standings().map(player => ({
        ...player,
        departed: this.roster[player.seat].departed,
      })),
    };
    this.room.table = null;
    this.room.phase = 'waiting';
    this.room.renew();
    this.publishDirectory();
  }

  stop() {
    this.stopped = true;
    this.dealController?.abort();
    this.clearDecision();
    this.clearReadiness();
    this.game.cancelRound();
  }

  view(session) {
    const seat = this.seatOf(session);
    const { players, deck } = this.game.echo;
    const { powerSurge } = this.game;
    const player = players[seat];
    const active = this.active;
    const pending = this.pending;
    const privatePending = pending?.seat === seat && pending.kind !== 'cpu';
    const top = deck.discardPile.cards.at(-1);
    const intermission = this.room.phase === 'intermission';
    const activeSeat = this.match.activeSeats.includes(seat);
    const choice = intermission ? this.readiness.get(seat) : null;
    const hand =
      this.room.phase === 'playing' && activeSeat
        ? player.hand.cards
        : choice
          ? this.match.lastResult.hands[seat]
          : [];
    if (seat >= 0) {
      const held = new Set(hand);
      for (const card of this.tokens[seat].keys())
        if (!held.has(card)) this.tokens[seat].delete(card);
    }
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
        ready: intermission && this.ready.has(index),
        penalty: intermission
          ? this.match.lastResult.rows[index].penalty
          : undefined,
      })),
      top: face(top),
      rank: this.game.mimicRank,
      topMimicRank: this.game.mimicFaces.get(top),
      color: this.game.activeColor,
      stock: deck.drawableCount,
      stockCards: deck.drawPile.cards.length,
      trap: this.game.trap,
      surge: powerSurge?.multiplier ?? null,
      surgeStatus: powerSurge && {
        turnsRemaining: powerSurge.turnsRemaining,
        owner: this.roster[players.indexOf(powerSurge.owner)].row,
      },
      armed: Boolean(this.game.pendingBomb),
      fusing: this.pending?.kind === 'detonate',
      events: this.events,
      moves: this.moves,
      presentation: this.presentation,
      animation: this.animation,
      reviewing: pending?.kind === 'review',
      resolving: this.busy,
      effect: this.game.turnEffect,
      hand: this.handView(seat, hand),
      pending: choice
        ? {
            id: choice.id,
            kind: 'ready',
            limit: this.match.carryoverLimit(seat),
          }
        : privatePending
          ? {
              id: pending.id,
              kind: pending.kind,
              drawn:
                turn &&
                this.game.drawnCard &&
                hand.includes(this.game.drawnCard)
                  ? this.token(seat, this.game.drawnCard)
                  : undefined,
              cards:
                pending.kind === 'shield'
                  ? pending.cards.map(card => this.token(seat, card))
                  : undefined,
              attack: pending.attack,
              count: pending.count,
              ...(pending.kind === 'review'
                ? {
                    name: this.roster[pending.target].name,
                    misses: this.roster[pending.target].misses,
                  }
                : {}),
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
              echoSequence: turn && this.game.echoSequencePending,
              echoBomb: turn && this.game.canPlayEchoBomb(player),
              draw: turn && this.game.canDraw(player),
            }
          : null,
      deadline: choice
        ? choice.deadline
        : pending?.kind === 'cpu' ||
            (pending?.kind === 'shield' && !privatePending)
          ? null
          : (pending?.deadline ?? null),
      roundWinner: intermission
        ? this.roster[this.match.lastResult.winnerSeat].row
        : undefined,
      pausedAt: pending?.paused?.since ?? null,
    };
  }
}
