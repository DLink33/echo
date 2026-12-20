import {
  cardContainsPoint,
  clearCanvas,
  getCanvasCtx,
  drawBg,
} from '../display.js';
import { Echo } from './echo.js';
import { interpolationFuncs, randInt } from '../utils.js';

const FPS = 60;
const HOVER_LIFT = 22;
const HOVER_DURATION = 140;

export class Game {
  constructor(
    test = false,
    {
      numPlayers = 4,
      handSize = 3,
      deckSize,
      dealAll = false,
      dealMethod,
      dealDuration,
      showFaces,
    } = {}
  ) {
    this.isRunning = false;
    this.isPaused = false;
    this.test = test;
    this.showFaces = showFaces;
    this.hoveredCard = null;
    this.echo = new Echo({ numPlayers, handSize, test });
    this.actors = [];
    this.echo.deck.onCardTransferred = card => this.bringActorToFront(card);
    this.dealFinished = this.initGame({
      deckSize,
      dealAll,
      dealMethod,
      dealDuration,
    });
    if (this.test) {
      this.flipAllCards();
    }
  }

  run() {
    if (this.isRunning) return;

    this.isRunning = true;
    this.loop();
  }
  stop() {
    clearInterval(this.intervalId);
    this.isRunning = false;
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
    const userCards = this.echo.players[0].hand.cards;
    const lift = this.getHoverLift();
    for (const currentActor of this.actors) {
      const faceUp =
        this.showFaces === false && userCards.includes(currentActor)
          ? true
          : this.showFaces;
      currentActor.draw(faceUp, currentActor === this.hoveredCard ? lift : 0);
    }
    ctx.restore();
  }
  hoverUserCardAt(x, y) {
    const { cards } = this.echo.players[0].hand;
    const lift = this.getHoverLift();
    const card = this.actors.findLast(actor => {
      if (!cards.includes(actor) || actor.transform.dest) return false;

      // Keep the resting slot active as the card lifts away from the pointer.
      return (
        cardContainsPoint(actor, x, y) ||
        (actor === this.hoveredCard && cardContainsPoint(actor, x, y, lift))
      );
    });
    this.setHoveredCard(card ?? null);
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
  async initGame({ deckSize, dealAll, dealMethod, dealDuration }) {
    this.echo.createPlayers(this.echo.numPlayers);
    for (const player of this.echo.players) {
      player.onHandLayout = cards => this.reorderHandActors(cards);
    }
    const cards = this.echo.deck.drawPile.cards;
    if (!this.test) {
      this.echo.deck.shuffleCards(cards);
    }
    if (deckSize !== undefined) {
      cards.splice(0, Math.max(0, cards.length - deckSize));
    }
    this.echo.deck.adjustCardPositions();
    this.initActors();

    let handSizes;
    if (dealAll) {
      const cardsPerPlayer = Math.floor(cards.length / this.echo.numPlayers);
      const extraCards = cards.length % this.echo.numPlayers;
      handSizes = this.echo.players.map(
        (_, index) => cardsPerPlayer + Number(index < extraCards)
      );
    }

    const method =
      dealMethod ?? (randInt(0, 1) === 0 ? 'round-robin' : 'batch');
    if (method === 'batch') {
      await this.echo.batchDeal(handSizes, dealDuration);
    } else {
      await this.echo.roundRobinDeal(handSizes, dealDuration);
    }
    // Move top card from draw pile to discard pile
    // Determine who goes first
  }
  initActors() {
    for (const card of this.echo.deck.drawPile.cards) {
      this.actors.push(card);
    }
  }
  flipAllCards() {
    for (const card of this.echo.deck.drawPile.cards) {
      card.flip();
    }
    for (const card of this.echo.deck.discardPile.cards) {
      card.flip();
    }
    for (const player of this.echo.players) {
      for (const card of player.hand.cards) {
        card.flip();
      }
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
  reorderHandActors(cards) {
    if (cards.includes(this.hoveredCard)) {
      this.setHoveredCard(null);
    }

    const registeredActors = new Set(this.actors);
    const orderedHand = cards.filter(card => registeredActors.has(card));
    const handActors = new Set(orderedHand);
    let nextCard = 0;

    // Reuse the hand's draw slots so other actors keep their layers.
    for (const [index, actor] of this.actors.entries()) {
      if (handActors.has(actor)) {
        this.actors[index] = orderedHand[nextCard];
        nextCard += 1;
      }
    }
  }
}
