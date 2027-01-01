import { Game } from '../components/game.js';
import { CardHelp } from '../components/card-help.js';
import { cardName } from '../components/card-name.js';
import { playCardSound } from '../components/card-sounds.js';
import { Card } from '../components/card.js';
import { EchoBombEffect } from '../components/echo-bomb-effect.js';
import { PERSONALITIES } from '../components/personalities.js';

// Keep server seat order as each viewer rotates to the bottom. The next
// seat is on the left, so the previous seat is on the right.
const bottom = 0,
  right = 1,
  top = 2,
  left = 3;
const boardSeatsByCount = {
  2: [bottom, top],
  3: [bottom, left, right],
  4: [bottom, left, top, right],
};

const bombPhases = {
  fusion: 'fusion',
  'echo-bomb-hover': 'hover',
  'echo-bomb-slam': 'slam',
  'echo-bomb-victory': 'shockwave',
};

export function seatName(seat) {
  return seat.cpu ? 'CPU · ' + PERSONALITIES[seat.cpu] : seat.name;
}

function sameFace(a, b) {
  return (
    a?.color === b?.color && a?.type === b?.type && a?.symbol === b?.symbol
  );
}

// Solo owns layout, painting, hit testing and selection. Only a server
// snapshot can change a hand, advance the turn or resolve a card effect.
export class CanvasGame extends Game {
  constructor(room, command) {
    const seats = room.table.seats;
    const local = seats.findIndex(seat => seat.row === room.you);
    const boardSeats = boardSeatsByCount[seats.length];
    super(false, { numPlayers: seats.length, boardSeats, startingCards: [] });
    this.command = command;
    this.autoPlayOpponents = false;
    this.roundController = new AbortController();
    this.rows = [...seats.slice(local), ...seats.slice(0, local)].map(
      seat => seat.row
    );
    this.local = this.echo.players[0];
  }

  playerAt(row) {
    return this.echo.players[this.rows.indexOf(row)];
  }

  run() {
    super.run(CardHelp);
    this.canvas.tabIndex = 0;
  }

  handleKeyDown(event) {
    if (
      event.target !== this.canvas ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.defaultPrevented
    )
      return super.handleKeyDown(event);
    const key = event.key.toLowerCase();
    const cards = this.local.hand.cards;
    const card = this.hoveredCard;
    if (key === 'h' && this.cardHelp.pointer) return;
    if (!['arrowleft', 'arrowright', ' ', 'enter', 'd', 'h'].includes(key))
      return super.handleKeyDown(event);
    event.preventDefault();
    if (key.startsWith('arrow') && cards.length) {
      const direction = key === 'arrowleft' ? -1 : 1;
      const index = card
        ? cards.indexOf(card) + direction
        : direction === 1
          ? 0
          : -1;
      const next = cards[(index + cards.length) % cards.length];
      this.touchHand?.reveal(next, cards);
      this.setHoveredCard(next);
      this.onTouchHint?.(cardName(next));
    } else if (!event.repeat) {
      if (key === 'h' && card) this.cardHelp.openPreview(card);
      else if (key === 'd' && this.forcedDraw)
        this.confirmForcedDraw(this.local);
      else if (key === 'enter' && this.pending?.kind === 'detonate')
        this.echoBombEffect.release();
      else if (!this.playInProgress && this.local.hasTurn) {
        if (key === 'd' && this.canDraw(this.local)) this.drawCards(this.local);
        else if (
          key === 'enter' &&
          (this.comboSelection || this.touchCard || !card)
        )
          this.handleBoardTarget(null, this.echo.deck.discardPile.pos, true);
        else if (card && (key === ' ' || key === 'enter'))
          this.handleBoardTarget(card, null, false);
      }
    }
  }

  stop() {
    this.canvas?.removeAttribute('tabindex');
    this.decision?.abort();
    super.stop();
  }

  // The server opens the decision when the required presentations are complete.
  get blocksBoardInput() {
    return false;
  }

  get drawableCount() {
    return this.table?.stock ?? super.drawableCount;
  }

  apply(table, connected) {
    const previous = this.table;
    const { deck, players } = this.echo;
    const priorDiscard = deck.discardPile.cards.at(-1);
    const discardLift = priorDiscard ? this.cardLiftFor(priorDiscard, 0) : 0;
    const pending = connected ? table.pending : null;
    const changed = pending?.id !== this.pending?.id;
    if (changed) {
      this.decision?.abort();
      this.decision = pending ? new AbortController() : null;
      this.dismissShieldResponse();
      this.forcedDraw = null;
      this.setHoveredCard(null);
      this.clearSelection();
      this.submitted = null;
    }
    this.table = table;
    this.pending = pending;
    this.echo.currentPlayer =
      table.active === null ? null : this.rows.indexOf(table.active);
    this.echo.direction = table.direction;
    this.wildColor = table.top?.color === 'all' ? table.color : null;
    this.mimicRank = table.rank;
    this.trap = table.trap;
    this.turnEffect = table.effect;
    this.powerSurge = table.surge && {
      multiplier: table.surge,
      turnsRemaining: table.surgeStatus?.turnsRemaining,
      owner: this.playerAt(table.surgeStatus?.owner),
    };
    this.playInProgress =
      Boolean(this.submitted) ||
      !['turn', 'follow-up', 'bomb'].includes(pending?.kind);
    // With side seats, increasing seat indices travel clockwise on the canvas.
    this.turnGlow.moveTo(
      this.activePlayer,
      undefined,
      this.rows.length === 2 ? table.direction : !table.direction
    );

    const animation = table.animation;
    const animate =
      previous &&
      connected &&
      this.connected &&
      animation &&
      animation.id !== this.lastAnimation &&
      (this.lastAnimation == null || animation.id === this.lastAnimation + 1);
    this.playEffects(table.events, previous && connected && this.connected);
    this.connected = connected;
    if (animation) this.lastAnimation = animation.id;
    const removed = new Map();
    for (const seat of table.seats) {
      const player = this.playerAt(seat.row);
      player.name = seatName(seat);
      player.eliminated = seat.eliminated;
      const fromHand = this.syncHand(
        player,
        seat.count,
        table.hand,
        animate ? animation : null
      );
      if (fromHand.length) removed.set(seat.row, fromHand);
    }
    this.drawnCard = this.local.hand.cards.find(
      card => card.id === pending?.drawn
    );
    this.echoSequencePending = Boolean(pending?.echoSequence);
    this.drawPlayOptions =
      pending?.kind === 'follow-up'
        ? new Set(
            this.local.hand.cards.filter(card =>
              pending.companionCandidates.includes(card.id)
            )
          )
        : null;
    if (changed && this.drawnCard)
      this.touchHand?.reveal(this.drawnCard, this.local.hand.cards);

    // Only the visible layers of the stock need actors. Every back is blank.
    const stock = deck.drawPile.cards;
    const shuffling = ['shuffle', 'refill'].includes(animation?.type);
    const depth =
      shuffling && (animate || this.shuffling)
        ? animation.count
        : Math.min(5, table.stockCards ?? table.stock);
    this.shuffling = shuffling && (animate || this.shuffling);
    stock.length = Math.min(stock.length, depth);
    while (stock.length < depth)
      stock.push(new Card({ pos: deck.drawPileCardPosition(stock.length) }));
    if (animate && animation.type === 'refill') {
      const pile = deck.discardPile;
      pile.cards = pile.cards.slice(-1);
      for (const card of stock) card.setPosition(pile.pos);
    }
    this.syncDiscard(animate ? animation : null, removed);
    const returning = animation?.type === 'refresh-discard';
    if (returning && animate) {
      this.returningCards = removed.get(animation.row) ?? [];
      deck
        .animateHandReturn(
          this.returningCards,
          animation.ms,
          this.roundController.signal
        )
        .catch(error => {
          if (error.name !== 'AbortError') console.error(error);
        });
    } else if (!returning) this.returningCards = null;
    this.actors = [
      ...stock,
      ...players.flatMap(player => player.hand.cards),
      ...(this.returningCards ?? []),
      ...deck.discardPile.cards,
      ...(this.echoRevealCard ? [this.echoRevealCard] : []),
    ];
    this.present(
      animate ? animation : null,
      removed,
      priorDiscard,
      discardLift
    );
    if (changed && pending) this.prompt(pending, this.decision.signal);
  }

  syncHand(player, count, hand, animation) {
    const old = player.hand.cards;
    const local = player === this.local;
    const byId = new Map(old.map(card => [card.id, card]));
    const cards = local
      ? hand.map(
          face =>
            byId.get(face.id) ??
            new Card({ ...face, faceUp: true, pos: player.pos })
        )
      : Array.from(
          { length: count },
          (_, i) => old[i] ?? new Card({ pos: player.pos })
        );
    const removed = old.filter(card => !cards.includes(card));
    const added = cards.filter(card => !old.includes(card));
    if (!removed.length && !added.length) return removed;

    player.hand.cards = cards;
    const drawing = animation?.type === 'draw';
    const dealing = animation?.type === 'dealing';
    const arrivals = drawing || dealing ? added : [];
    for (const card of arrivals) card.setPosition(this.echo.deck.drawPile.pos);
    if (drawing && added.length)
      this.drawCounts.set(player, {
        count: added.length,
        fadeStart: performance.now() + animation.ms,
      });
    player.adjustCardPositions(undefined, false, {
      arrivals,
      interval: arrivals.length ? animation.ms / arrivals.length : 0,
      animate: Boolean(animation),
      signal: this.roundController.signal,
    });
    return removed;
  }

  syncDiscard(animation, removed) {
    const { deck } = this.echo;
    const pile = deck.discardPile;
    const { top, topMimicRank, events } = this.table;
    const prior = pile.cards.at(-1);
    const event = events.at(-1);
    if (animation?.type === 'echo-reveal') {
      this.echoRevealCard = new Card({
        ...event.card,
        pos: pile.pos,
        faceUp: true,
      });
      this.revealEchoCard(
        this.echoRevealCard,
        this.roundController.signal
      ).catch(error => {
        if (error.name !== 'AbortError') console.error(error);
      });
      return;
    }
    if (this.table.animation?.type === 'echo-reveal') return;
    const replay = animation?.type === 'echo-land' ? this.echoRevealCard : null;
    this.echoRevealCard = null;
    const landed = ['discard', 'opening', 'shield', 'echo-land'].includes(
      animation?.type
    );
    if (!top) pile.cards = [];
    else if (landed || !sameFace(top, prior)) {
      const outgoing = removed.get(animation?.row ?? event?.row) ?? [];
      const source = outgoing.find(card => sameFace(card, top)) ?? outgoing[0];
      const target = deck.discardPosition();
      const card = new Card({ ...top, faceUp: true, pos: target });
      if (landed) {
        const start =
          replay?.transform.dest ??
          replay?.pos ??
          source?.pos ??
          deck.drawPile.pos;
        card.setPosition(start);
        card.moveTo(
          target,
          animation.flightMs ?? animation.ms,
          replay ? 'easeInOutSin' : 'easeOutCubic'
        );
      }
      pile.cards = [...pile.cards.slice(-4), card];
    }
    for (const card of this.mimicFaces.keys())
      if (!pile.cards.includes(card)) this.mimicFaces.delete(card);
    const card = pile.cards.at(-1);
    if (topMimicRank != null) this.mimicFaces.set(card, topMimicRank);
    if (animation?.type === 'mimic') {
      this.animateMimic(
        card,
        animation.rank,
        this.roundController.signal
      ).catch(error => {
        if (error.name !== 'AbortError') console.error(error);
      });
    }
  }

  playEffects(events, live) {
    for (const event of events) {
      if (!live || event.id <= this.lastEvent) continue;
      playCardSound(event.type);
      if (event.type === 'banner') this.showEffect(event.text, event.style);
    }
    this.lastEvent = events.at(-1)?.id ?? 0;
  }

  present(animation, removed, priorDiscard, discardLift) {
    const { table } = this;
    if (!table.animation) {
      this.battleReveal = null;
      if (!table.fusing) this.echoBombEffect = null;
    }
    if (table.fusing && this.echoBombEffect?.phase !== 'hover') {
      this.echoBombEffect ??= new EchoBombEffect(
        [],
        [],
        this.echo.deck.discardPile.pos
      );
      this.echoBombEffect.setPhase('hover');
    }
    if (!animation) return;
    this.battleReveal = null;
    const { type, cards, effect, ms, discardIndex } = animation;
    if (type === 'shuffle')
      this.washShuffle(this.roundController.signal, {
        startStacked: true,
      }).catch(error => {
        if (error.name !== 'AbortError') console.error(error);
      });
    if (type === 'refill')
      this.animateRefill(this.roundController.signal).catch(error => {
        if (error.name !== 'AbortError') console.error(error);
      });
    if (type === 'battle-totals') {
      this.battleReveal = {
        totals: animation.totals.map(({ row, total }) => ({
          player: this.playerAt(row),
          total,
        })),
        loser: this.playerAt(animation.loser),
      };
    }
    const phase = bombPhases[type];
    if (phase) {
      const outgoing = removed.get(table.active) ?? [];
      const pile = this.echo.deck.discardPile;
      const bombs = [...cards];
      const starts = cards.map((face, index) => {
        if (index === discardIndex) {
          if (!sameFace(priorDiscard, face)) return pile.pos;
          bombs[index] = priorDiscard;
          const start = priorDiscard.getPosition();
          return { ...start, y: start.y - discardLift };
        }
        const exact = outgoing.findIndex(card => sameFace(card, face));
        const [card] = outgoing.splice(Math.max(exact, 0), 1);
        return (card ?? this.activePlayer).getPosition();
      });
      this.echoBombEffect = new EchoBombEffect(bombs, starts, pile.pos);
      if (phase !== 'fusion') this.echoBombEffect.setPhase(phase);
    }
    if (effect) this.showEffect(effect.text, { duration: ms, ...effect.style });
  }

  async prompt(pending, signal) {
    const respond = data => {
      if (!signal.aborted) this.submit('respond', data);
    };
    if (pending.kind === 'shield') {
      const cards = pending.cards.map(id =>
        this.local.hand.cards.find(card => card.id === id)
      );
      const offer = { defender: this.local, cards, attack: pending.attack };
      const response = this.openShieldResponse(offer, signal);
      const card = await response.controls.choice;
      respond({ card: card?.id });
    } else if (pending.kind === 'forced-draw') {
      this.forcedDraw = {
        player: this.local,
        count: pending.count,
        confirm: () => respond(),
      };
    } else if (pending.kind === 'color') {
      const color = await this.pickWildColor(signal, {
        required: true,
        endGame: this.endGame,
      });
      if (color) respond({ color });
    } else if (pending.kind === 'detonate') {
      this.echoBombEffect.release = () => respond();
    }
  }

  submit(type, data) {
    if (!this.pending || this.submitted || !this.connected) return false;
    this.submitted = this.command(type, data, this.pending.id);
    if (!this.submitted) return false;
    this.playInProgress = true;
    return true;
  }

  reject(id) {
    if (!id || id !== this.submitted) return;
    this.pending = null;
    this.apply(this.table, this.connected);
  }

  get isBombFinishPending() {
    return this.pending?.kind === 'bomb';
  }

  canCounterBomb() {
    return this.table?.armed;
  }

  canPlayCard(player, card) {
    return (
      player === this.local &&
      !this.playInProgress &&
      Boolean(this.pending?.playable.includes(card?.id))
    );
  }

  canDraw(player) {
    if (this.forcedDraw) return this.forcedDraw.player === player;
    return (
      player === this.local &&
      !this.comboSelection &&
      !this.playInProgress &&
      this.pending?.draw
    );
  }

  async drawCards(player) {
    return this.canDraw(player) && this.submit('draw');
  }

  async playEchoBomb() {
    const bombs = this.comboSelection?.bombs;
    if (!this.isEchoBombSelection(this.local, bombs)) return false;
    const exposed = this.exposedEchoBomb;
    const cards = bombs.filter(card => card !== exposed).map(card => card.id);
    return this.submit('echo-bomb', {
      cards,
      discard: bombs.includes(exposed),
    });
  }

  async playCard(player, card, color, companions) {
    const plan = this.planPlay(player, card, companions);
    if (!plan || !this.decision) return false;
    const { signal } = this.decision;
    const data = {
      card: card.id,
      discard: plan.fromDiscard,
      companions: plan.companions.map(next => next.id),
    };
    if (plan.mimicRanks.length > 1) {
      const rank = await this.pickMimicRank(plan.mimicRanks, signal);
      if (signal.aborted || rank === null) return false;
      data.rank = rank;
    }
    if (plan.isWild && !plan.chooseAfterRefresh) {
      this.setHoveredCard(null);
      data.color = await this.pickWildColor(signal);
      if (signal.aborted || !data.color) return false;
    }
    return this.submit('play', data);
  }
}
