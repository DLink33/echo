import { clearCanvas, getCanvasCtx, drawBg } from '../display.js';
import { Echo } from './echo.js';
import { randInt } from '../utils.js';

const FPS = 60;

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
    for (const currentActor of this.actors) {
      currentActor.draw(this.showFaces);
    }
    ctx.restore();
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
    this.echo.players[0].sortHandByColor(false);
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
}
