import {
  cardContainsPoint,
  clearCanvas,
  getCanvasCtx,
  drawBg,
  drawWildColorGlow,
  TurnGlow,
} from '../display.js';
import { COLORS } from './deck.js';
import { Echo } from './echo.js';
import { chooseWildColor } from './wild-color-picker.js';
import { interpolationFuncs, randInt } from '../utils.js';

const FPS = 60;
const HOVER_LIFT = 22;
const HOVER_DURATION = 140;
const PLAY_DURATION = 300;
const DRAW_DURATION = 165;
const DRAW_PENALTIES = { draw2: 2, wild4: 4 };
const OPPONENT_DELAY = 650;
const SHUFFLE_SPREAD_MS = 490;
const SHUFFLE_WASH_MS = 620;
const SHUFFLE_GATHER_MS = 470;
const SHUFFLE_WASH_RADIUS = 80;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function washPositions(count, center, rotation) {
  return Array.from({ length: count }, (_, index) => {
    const radius =
      SHUFFLE_WASH_RADIUS * Math.sqrt((index + Math.random()) / count);
    const angle = rotation + index * GOLDEN_ANGLE + (Math.random() - 0.5) * 0.8;
    return {
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
      theta: randInt(-170, 170),
    };
  });
}

function preferredWildColor(cards) {
  const colors = COLORS.map(color => ({
    color,
    count: cards.filter(card => card.color === color).length,
  }));
  colors.sort((a, b) => b.count - a.count);
  return colors[0].color;
}

function boardPoint(event) {
  const canvas = event.currentTarget;
  return {
    x: (event.offsetX * canvas.width) / canvas.clientWidth,
    y: (event.offsetY * canvas.height) / canvas.clientHeight,
  };
}

export class Game {
  constructor(
    test = false,
    { numPlayers = 4, handSize = 7, deckSize, showFaces } = {}
  ) {
    this.isRunning = false;
    this.isPaused = false;
    this.test = test;
    this.showFaces = showFaces;
    this.hoveredCard = null;
    this.autoPlayOpponents = true;
    this.onTurnChange = null;
    this.turnGlow = new TurnGlow();
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleMouseLeave = () => this.setHoveredCard(null);
    this.handleBoardClick = this.handleBoardClick.bind(this);
    this.echo = new Echo({ numPlayers, handSize, test });
    this.actors = [];
    this.echo.deck.onCardTransferred = card => this.bringActorToFront(card);
    this.echo.deck.animateRefill = signal => this.animateRefill(signal);
    this.prepareDeck(deckSize);
  }

  get activePlayer() {
    return this.echo.players[this.echo.currentPlayer] ?? null;
  }

  run() {
    if (this.isRunning) return;

    this.isRunning = true;
    this.canvas = document.getElementById('display');
    this.canvas.addEventListener('mousemove', this.handleMouseMove);
    this.canvas.addEventListener('mouseleave', this.handleMouseLeave);
    this.canvas.addEventListener('click', this.handleBoardClick);
    document.addEventListener('keydown', this.handleKeyDown);
    this.loop();
  }
  stop() {
    this.cancelRound();
    this.canvas?.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas?.removeEventListener('mouseleave', this.handleMouseLeave);
    this.canvas?.removeEventListener('click', this.handleBoardClick);
    document.removeEventListener('keydown', this.handleKeyDown);
    clearInterval(this.intervalId);
    this.isRunning = false;
  }
  handleMouseMove(event) {
    this.setHoveredCard(this.userCardAt(event, true));
  }
  handleBoardClick(event) {
    const player = this.echo.players[0];
    const card = this.userCardAt(event);
    if (card) {
      player.playCard(card).catch(console.error);
      return;
    }

    if (!this.canDraw(player)) return;

    const { drawPile } = this.echo.deck;
    const { x, y } = boardPoint(event);
    if (cardContainsPoint(drawPile.cards.at(-1) ?? drawPile, x, y)) {
      this.drawCards(player).catch(console.error);
    }
  }
  async handleKeyDown(event) {
    if (
      event.key.toLowerCase() !== 's' ||
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.target?.isContentEditable ||
      event.target?.closest?.('input, select, textarea, dialog')
    ) {
      return;
    }

    const deal = this.dealFinished;
    try {
      await deal;
    } catch {
      return;
    }

    if (this.isRunning && this.dealFinished === deal) {
      this.echo.players[0].toggleHandSort();
    }
  }
  update() {
    if (this.isPaused) {
      return;
    }
    for (const currentActor of this.actors) {
      currentActor.update();
    }
  }
  draw() {
    clearCanvas();
    const ctx = getCanvasCtx();
    ctx.save();
    drawBg();
    this.turnGlow.draw(ctx);

    const { deck, players } = this.echo;
    drawWildColorGlow(ctx, deck.discardPile.pos, this.wildColor);
    const userCards = players[0].hand.cards;
    const lift = this.getHoverLift();
    for (const currentActor of this.actors) {
      const faceUp =
        this.showFaces === false &&
        (userCards.includes(currentActor) ||
          deck.discardPile.cards.includes(currentActor))
          ? true
          : this.showFaces;
      currentActor.draw(faceUp, currentActor === this.hoveredCard ? lift : 0);
    }
    if (this.canDraw(players[0])) {
      const drawCount = this.drawCountFor(players[0]);
      const { x, y } = (deck.drawPile.cards.at(-1) ?? deck.drawPile).pos;
      ctx.fillStyle = 'white';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      const label = drawCount ? `Draw ${drawCount}` : 'Draw and pass';
      ctx.fillText(
        deck.drawableCount ? label : 'Pass turn',
        x,
        y + (deck.drawPile.cards.length ? 68 : 5)
      );
    }
    ctx.restore();
  }
  userCardAt(event, keepRestingSlot = false) {
    const player = this.echo.players[0];
    if (!player.hasTurn || this.playInProgress || this.pendingDraw) return null;

    const { x, y } = boardPoint(event);
    const { cards } = player.hand;
    const lift = this.getHoverLift();
    return (
      this.actors.findLast(actor => {
        if (!cards.includes(actor)) return false;

        // Keep the resting slot active as the card lifts away from the pointer.
        const offset = actor === this.hoveredCard ? lift : 0;
        return (
          cardContainsPoint(actor, x, y, offset) ||
          (keepRestingSlot && offset > 0 && cardContainsPoint(actor, x, y))
        );
      }) ?? null
    );
  }
  setHoveredCard(card) {
    if (this.hoveredCard === card) return;

    this.hoveredCard = card;
    this.hoverStartTime = performance.now();
  }
  getHoverLift() {
    if (!this.hoveredCard) return 0;

    const progress = Math.min(
      (performance.now() - this.hoverStartTime) / HOVER_DURATION,
      1
    );
    return HOVER_LIFT * interpolationFuncs.easeOutCubic(progress);
  }
  integrate() {
    this.draw();
    this.update();
  }
  loop() {
    this.intervalId = setInterval(() => {
      this.integrate();
    }, 1000 / FPS);
  }
  prepareDeck(deckSize) {
    this.echo.createPlayers(this.echo.numPlayers);
    for (const player of this.echo.players) {
      player.game = this;
      player.onHandLayout = cards => this.reorderCardActors(cards);
    }
    const cards = this.echo.deck.drawPile.cards;
    if (!this.test) {
      this.echo.deck.shuffleCards(cards);
    }
    if (deckSize !== undefined) {
      cards.splice(0, Math.max(0, cards.length - deckSize));
    }
    this.startingCards = [...cards];
    this.resetDeck();
  }

  resetDeck() {
    this.cancelRound();
    this.dealFinished = null;
    this.wildColor = null;
    this.pendingDraw = 0;
    this.hasDrawnThisTurn = false;

    const { deck, players } = this.echo;
    this.echo.direction = false;
    this.echo.winner = null;
    this.echo.gameOver = false;
    for (const player of players) {
      player.hand.cards.length = 0;
    }
    deck.resetDeck(this.startingCards);
    for (const card of this.startingCards) {
      card.transform.resetMove();
      card.setPosition(deck.drawPile.pos);
      card.setVelocity(deck.vel);
      card.faceUp = this.test;
    }
    this.actors = [...this.startingCards];
    deck.adjustCardPositions();
  }

  cancelRound() {
    clearTimeout(this.opponentTimer);
    this.roundController?.abort();
    this.roundController = null;
    this.shuffleController?.abort();
    this.shuffleController = null;
    this.shuffleFinished = null;
    this.echo.currentPlayer = null;
    this.turnGlow.moveTo(null);
    this.playInProgress = false;
    this.setHoveredCard(null);
  }

  shuffleDeck() {
    if (this.shuffleFinished) return this.shuffleFinished;
    const { deck } = this.echo;
    const { cards } = deck.drawPile;
    if (this.dealFinished || cards.length < 2) {
      return Promise.resolve(false);
    }

    const controller = new AbortController();
    this.shuffleController = controller;
    deck.shuffleCards(cards);
    this.reorderCardActors(cards);
    this.shuffleFinished = this.washShuffle(controller.signal, {
      startStacked: true,
    })
      .catch(error => {
        if (!controller.signal.aborted) throw error;
        return false;
      })
      .finally(() => {
        if (this.shuffleController === controller) {
          this.shuffleController = null;
          this.shuffleFinished = null;
        }
      });
    return this.shuffleFinished;
  }

  async animateRefill(signal) {
    const { deck } = this.echo;
    const { cards } = deck.drawPile;
    this.bringActorToFront(deck.discardPile.cards.at(-1));
    if (cards.length === 1) {
      await this.moveShuffleCards(
        cards,
        [deck.drawPileCardPosition(0)],
        PLAY_DURATION,
        'easeOutCubic',
        signal
      );
    } else {
      await this.washShuffle(signal);
    }
  }

  async washShuffle(signal, { startStacked = false } = {}) {
    const { deck } = this.echo;
    const { cards, pos } = deck.drawPile;
    const stack = cards.map((_, index) => deck.drawPileCardPosition(index));
    if (startStacked) this.setShuffleCardPositions(cards, stack);

    const rotation = Math.random() * Math.PI * 2;
    await this.moveShuffleCards(
      cards,
      washPositions(cards.length, pos, rotation),
      SHUFFLE_SPREAD_MS,
      'easeOutCubic',
      signal
    );
    await this.moveShuffleCards(
      cards,
      washPositions(cards.length, pos, rotation + Math.PI / 2).reverse(),
      SHUFFLE_WASH_MS,
      'easeInOutCubic',
      signal
    );
    await this.moveShuffleCards(
      cards,
      stack,
      SHUFFLE_GATHER_MS,
      'easeInOutCubic',
      signal
    );
    return !signal?.aborted;
  }

  async moveShuffleCards(cards, positions, duration, easing, signal) {
    signal?.throwIfAborted();
    await Promise.all(
      cards.map((card, index) =>
        card.moveTo(positions[index], duration, easing)
      )
    );
    signal?.throwIfAborted();
    this.setShuffleCardPositions(cards, positions);
  }

  setShuffleCardPositions(cards, positions) {
    for (const [index, card] of cards.entries()) {
      card.setPosition(positions[index]);
      card.transform.resetMove();
    }
  }

  deal(options = {}) {
    if (this.dealFinished) return this.dealFinished;
    if (this.shuffleFinished) return Promise.resolve(false);

    this.roundController = new AbortController();
    const { signal } = this.roundController;
    this.dealFinished = this.dealCards(options, signal).catch(error => {
      if (!signal.aborted) throw error;
    });
    return this.dealFinished;
  }

  async dealCards(
    {
      handSize = this.echo.handSize,
      dealAll = false,
      dealMethod,
      dealDuration,
    },
    signal
  ) {
    const { numPlayers, players, deck } = this.echo;
    let handSizes = players.map(() => handSize);
    if (dealAll) {
      const cardCount = deck.drawPile.cards.length;
      const cardsPerPlayer = Math.floor(cardCount / numPlayers);
      const extraCards = cardCount % numPlayers;
      handSizes = players.map(
        (_, index) => cardsPerPlayer + Number(index < extraCards)
      );
    }

    const method =
      dealMethod ?? (randInt(0, 1) === 0 ? 'round-robin' : 'batch');
    if (method === 'batch') {
      await this.echo.batchDeal(handSizes, dealDuration, signal);
    } else {
      await this.echo.roundRobinDeal(handSizes, dealDuration, signal);
    }
    signal.throwIfAborted();

    let firstSeat = players.findIndex(player => player.hand.cards.length > 0);
    const openingCard = this.selectOpeningCard();
    if (openingCard) {
      await deck.discardCard(deck.drawPile, openingCard, PLAY_DURATION, signal);
    }
    signal.throwIfAborted();

    if (firstSeat !== -1 && openingCard) {
      const firstPlayer = players[firstSeat];
      switch (openingCard.type) {
        case 'skip':
          firstSeat = this.echo.nextSeat(firstSeat);
          break;
        case 'reverse':
          // The dealer is the occupied seat just before the usual first player.
          this.echo.direction = !this.echo.direction;
          firstSeat = this.echo.nextSeat(firstSeat);
          break;
        case 'draw2':
          await deck.drawCards(
            firstPlayer.hand,
            DRAW_PENALTIES.draw2,
            DRAW_DURATION,
            signal
          );
          signal.throwIfAborted();
          firstSeat = this.echo.nextSeat(firstSeat);
          break;
        case 'wild': {
          const color =
            firstPlayer.isUser && this.isRunning
              ? await chooseWildColor(signal, { required: true })
              : preferredWildColor(firstPlayer.hand.cards);
          signal.throwIfAborted();
          this.wildColor = color;
          break;
        }
      }
    }

    this.advanceTurn(signal, firstSeat === -1 ? null : firstSeat);
  }
  selectOpeningCard() {
    const { deck } = this.echo;
    const { cards } = deck.drawPile;
    if (cards.at(-1)?.type !== 'wild4') return cards.at(-1);

    // A shortened debugger deck may have no eligible opener.
    if (cards.every(card => card.type === 'wild4')) return undefined;

    deck.shuffleCards(cards);
    const replacement = cards.findLastIndex(card => card.type !== 'wild4');
    const top = cards.length - 1;
    [cards[replacement], cards[top]] = [cards[top], cards[replacement]];
    this.reorderCardActors(cards);
    this.setShuffleCardPositions(
      cards,
      cards.map((_, index) => deck.drawPileCardPosition(index))
    );
    return cards[top];
  }
  canPlayCard(player, card) {
    if (
      !card ||
      !player ||
      this.activePlayer !== player ||
      this.playInProgress ||
      this.pendingDraw ||
      this.echo.gameOver ||
      !player.hand.cards.includes(card)
    ) {
      return false;
    }

    const topCard = this.echo.deck.discardPile.cards.at(-1);
    return (
      card.color === 'all' ||
      !topCard ||
      (topCard.color === 'all'
        ? !this.wildColor || card.color === this.wildColor
        : card.color === topCard.color || card.symbol === topCard.symbol)
    );
  }
  async playCard(player, card, color) {
    if (!this.canPlayCard(player, card)) return false;

    const { signal } = this.roundController;
    clearTimeout(this.opponentTimer);
    this.playInProgress = true;

    try {
      const isWild = card.color === 'all';
      if (isWild) {
        if (color === undefined) {
          if (player.isUser) {
            if (!this.isRunning) return false;
            this.setHoveredCard(null);
            color = await chooseWildColor(signal);
          } else {
            color = preferredWildColor(player.hand.cards);
          }
        }
        if (signal.aborted || !COLORS.includes(color)) return false;
      }

      if (card === this.hoveredCard) {
        const pos = card.getPosition();
        card.setPosition({ ...pos, y: pos.y - this.getHoverLift() });
      }
      this.setHoveredCard(null);
      this.wildColor = isWild ? color : null;

      const discard = this.echo.deck.discardCard(
        player.hand,
        card,
        PLAY_DURATION,
        signal
      );
      if (player.hand.cards.length > 0) {
        const { seat, direction } = this.turnAfterPlay(card);
        this.turnGlow.moveTo(this.echo.players[seat], undefined, direction);
      }

      if (!(await discard)) return false;
      signal.throwIfAborted();
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (!signal.aborted) this.playInProgress = false;
    }

    if (player.hand.cards.length === 0) {
      this.echo.winner = player;
      this.echo.gameOver = true;
      this.echo.currentPlayer = null;
      this.turnGlow.moveTo(null);
      this.onTurnChange?.();
    } else {
      const { seat, direction } = this.turnAfterPlay(card);
      this.echo.direction = direction;
      if (seat !== this.echo.currentPlayer) {
        this.pendingDraw = DRAW_PENALTIES[card.type] ?? 0;
      }
      this.advanceTurn(signal, seat);
    }
    return true;
  }
  turnAfterPlay(card) {
    const { currentPlayer, direction, players } = this.echo;
    const reverse = card.type === 'reverse';
    const nextDirection = reverse ? !direction : direction;
    const next = this.echo.nextSeat(currentPlayer, nextDirection);
    const skip =
      card.type === 'skip' ||
      (reverse &&
        players.filter(player => player.hand.cards.length > 0).length === 2);

    return {
      direction: nextDirection,
      seat: skip ? this.echo.nextSeat(next, nextDirection) : next,
    };
  }
  drawCountFor(player) {
    if (
      !player ||
      this.activePlayer !== player ||
      this.playInProgress ||
      this.hasDrawnThisTurn
    )
      return 0;
    if (this.pendingDraw) return this.pendingDraw;
    return player.hand.cards.some(card => this.canPlayCard(player, card))
      ? 0
      : 1;
  }
  canDraw(player) {
    return Boolean(
      player &&
      this.activePlayer === player &&
      !this.playInProgress &&
      !this.hasDrawnThisTurn &&
      (this.echo.deck.drawableCount || this.drawCountFor(player))
    );
  }
  async drawCards(player) {
    if (!this.canDraw(player)) return false;

    const requiredCount = this.drawCountFor(player);
    const { signal } = this.roundController;
    const mustSkip = !requiredCount || this.pendingDraw > 0;
    clearTimeout(this.opponentTimer);
    this.playInProgress = true;
    this.setHoveredCard(null);

    try {
      await this.echo.deck.drawCards(
        player.hand,
        requiredCount || 1,
        DRAW_DURATION,
        signal
      );
      signal.throwIfAborted();
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (!signal.aborted) this.playInProgress = false;
    }

    this.pendingDraw = 0;
    if (mustSkip || this.drawCountFor(player)) {
      this.advanceTurn(signal);
    } else {
      this.hasDrawnThisTurn = true;
      this.startTurn(signal);
    }
    return true;
  }
  advanceTurn(signal, nextSeat = this.echo.nextPlayer) {
    this.hasDrawnThisTurn = false;
    this.echo.currentPlayer = nextSeat;
    this.startTurn(signal);
  }
  startTurn(signal) {
    clearTimeout(this.opponentTimer);
    const player = this.activePlayer;
    this.turnGlow.moveTo(player, undefined, this.echo.direction);
    this.onTurnChange?.();

    if (!player || player.isUser || !this.autoPlayOpponents) return;
    this.opponentTimer = setTimeout(() => {
      if (!signal.aborted) this.playOpponentTurn().catch(console.error);
    }, OPPONENT_DELAY);
  }
  setOpponentAutoPlay(enabled) {
    this.autoPlayOpponents = enabled;
    if (this.activePlayer && !this.playInProgress) {
      this.startTurn(this.roundController.signal);
    }
  }
  async playOpponentTurn() {
    const player = this.activePlayer;
    if (!player || player.isUser || this.playInProgress) return false;

    const playable = player.hand.cards.filter(card =>
      this.canPlayCard(player, card)
    );
    const card = playable.find(card => card.color !== 'all') ?? playable[0];
    return card ? player.playCard(card) : this.drawCards(player);
  }
  bringActorToFront(card) {
    const index = this.actors.indexOf(card);
    if (index === -1) {
      return;
    }

    this.actors.splice(index, 1);
    this.actors.push(card);
  }
  reorderCardActors(cards) {
    if (cards.includes(this.hoveredCard)) {
      this.setHoveredCard(null);
    }

    const registeredActors = new Set(this.actors);
    const orderedHand = cards.filter(card => registeredActors.has(card));
    const handActors = new Set(orderedHand);
    let nextCard = 0;

    // Reuse the cards' draw slots so other actors keep their layers.
    for (const [index, actor] of this.actors.entries()) {
      if (handActors.has(actor)) {
        this.actors[index] = orderedHand[nextCard];
        nextCard += 1;
      }
    }
  }
}
