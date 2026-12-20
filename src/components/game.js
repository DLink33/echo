import {
  cardContainsPoint,
  clearCanvas,
  getCanvasCtx,
  drawBg,
  TurnGlow,
} from '../display.js';
import { Echo } from './echo.js';
import { getCanvasDimensions, interpolationFuncs, randInt } from '../utils.js';

const FPS = 60;
const HOVER_LIFT = 22;
const HOVER_DURATION = 140;
const PLAY_DURATION = 300;
const OPPONENT_DELAY = 650;
const SHUFFLE_SPREAD_MS = 490;
const SHUFFLE_WASH_MS = 620;
const SHUFFLE_GATHER_MS = 470;

function spreadPositions(count, width, height) {
  const inset = Math.min(64, width / 2, height / 2);
  const columns = Math.ceil(Math.sqrt((count * width) / height));
  const rows = Math.ceil(count / columns);
  const rowHeight = (height - 2 * inset) / rows;

  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const rowLength = Math.min(columns, count - row * columns);
    const columnWidth = (width - 2 * inset) / rowLength;
    return {
      x: inset + (column + 0.1 + Math.random() * 0.8) * columnWidth,
      y: inset + (row + 0.1 + Math.random() * 0.8) * rowHeight,
      theta: randInt(-170, 170),
    };
  });
}

export class Game {
  constructor(
    test = false,
    { numPlayers = 4, handSize = 3, deckSize, showFaces } = {}
  ) {
    this.isRunning = false;
    this.isPaused = false;
    this.test = test;
    this.showFaces = showFaces;
    this.hoveredCard = null;
    this.turnGlow = new TurnGlow();
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleMouseLeave = () => this.setHoveredCard(null);
    this.handleBoardClick = this.handleBoardClick.bind(this);
    this.echo = new Echo({ numPlayers, handSize, test });
    this.actors = [];
    this.echo.deck.onCardTransferred = card => this.bringActorToFront(card);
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
    const card = this.userCardAt(event);
    if (card) {
      this.echo.players[0].playCard(card).catch(console.error);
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
      event.target?.closest?.('input, select, textarea')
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
    ctx.restore();
  }
  userCardAt(event, keepRestingSlot = false) {
    const player = this.echo.players[0];
    if (!player.hasTurn || this.playInProgress) return null;

    const canvas = event.currentTarget;
    const x = (event.offsetX * canvas.width) / canvas.clientWidth;
    const y = (event.offsetY * canvas.height) / canvas.clientHeight;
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

    const { deck, players } = this.echo;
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
    if (this.dealFinished || this.echo.deck.drawPile.cards.length < 2) {
      return Promise.resolve(false);
    }

    const controller = new AbortController();
    this.shuffleController = controller;
    this.shuffleFinished = this.washShuffle(controller.signal)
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

  async washShuffle(signal) {
    const { deck } = this.echo;
    const { cards } = deck.drawPile;
    const { width, height } = getCanvasDimensions();

    await this.moveShuffleCards(
      cards,
      spreadPositions(cards.length, width, height),
      SHUFFLE_SPREAD_MS,
      'easeOutCubic',
      signal
    );
    signal.throwIfAborted();
    deck.shuffleCards(cards);
    this.reorderCardActors(cards);
    await this.moveShuffleCards(
      cards,
      spreadPositions(cards.length, width, height),
      SHUFFLE_WASH_MS,
      'easeInOutCubic',
      signal
    );
    signal.throwIfAborted();
    await this.moveShuffleCards(
      cards,
      cards.map((_, index) => deck.drawPileCardPosition(index)),
      SHUFFLE_GATHER_MS,
      'easeInOutCubic',
      signal
    );
    return !signal.aborted;
  }

  async moveShuffleCards(cards, positions, duration, easing, signal) {
    await Promise.all(
      cards.map((card, index) =>
        card.moveTo(positions[index], duration, easing)
      )
    );
    signal.throwIfAborted();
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
    this.advanceTurn(signal);
  }
  async playCard(player, card) {
    if (
      !player ||
      this.activePlayer !== player ||
      this.playInProgress ||
      !player.hand.cards.includes(card)
    ) {
      return false;
    }

    const { signal } = this.roundController;
    clearTimeout(this.opponentTimer);
    this.playInProgress = true;
    if (card === this.hoveredCard) {
      const pos = card.getPosition();
      card.setPosition({ ...pos, y: pos.y - this.getHoverLift() });
    }
    this.setHoveredCard(null);

    try {
      const discard = this.echo.deck.discardCard(
        player.hand,
        card,
        PLAY_DURATION,
        signal
      );
      // The card leaves the hand before its flight, so empty seats can be skipped now.
      const nextSeat = this.nextPlayerSeat();
      if (nextSeat !== null) this.turnGlow.moveTo(this.echo.players[nextSeat]);

      if (!(await discard)) return false;
      signal.throwIfAborted();
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    } finally {
      if (!signal.aborted) this.playInProgress = false;
    }

    this.advanceTurn(signal);
    return true;
  }
  nextPlayerSeat() {
    const { players, currentPlayer } = this.echo;
    const previous = currentPlayer ?? -1;

    for (let step = 1; step <= players.length; step++) {
      const seat = (previous + step) % players.length;
      if (players[seat].hand.cards.length > 0) return seat;
    }

    return null;
  }
  advanceTurn(signal) {
    this.echo.currentPlayer = this.nextPlayerSeat();
    const player = this.activePlayer;
    this.turnGlow.moveTo(player);
    if (player && !player.isUser) {
      this.opponentTimer = setTimeout(() => {
        if (!signal.aborted) {
          player.playCard(player.hand.cards[0]).catch(console.error);
        }
      }, OPPONENT_DELAY);
    }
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
