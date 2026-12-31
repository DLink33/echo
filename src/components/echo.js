import { Deck } from './deck.js';
import { Player } from './player.js';
import { getCanvasDimensions } from '../utils.js';
import { TestDeck } from './testDeck.js';

let DECK_SPACING = 50;
let CARD_WIDTH = 71;
let USER_EDGE_BUFFER = 22;
let EDGE_BUFFER = 30;
//let CARD_HEIGHT = 100;
export class Echo {
  constructor(params = {}) {
    const {
      numPlayers = 2,
      handSize = 7,
      rounds = 1,
      trackScore = false,
      test = false,
      headless = false,
      random,
    } = params || {};
    const { width, height } = headless
      ? { width: 0, height: 0 }
      : getCanvasDimensions();
    const DeckType = !import.meta.env?.PROD && test ? TestDeck : Deck;
    const drawPosition = {
      x: Math.ceil((width - CARD_WIDTH - DECK_SPACING) / 2),
      y: height / 2,
      theta: 0,
    };
    this.deck = new DeckType({ pos: drawPosition, headless, random });
    this.deck.discardPile.pos = { ...drawPosition, x: width - drawPosition.x };
    this.players = [];
    this.numPlayers = numPlayers;
    this.handSize = handSize;
    this.rounds = rounds;
    this.trackScore = trackScore;
    this.headless = headless;
    this.currentPlayer = null;
    this.direction = false; // Increasing seats follow the existing Quick Game opening order.
    this.winner = null;
    this.gameOver = false;
  }
  get nextPlayer() {
    return this.nextSeat();
  }
  nextSeat(from = this.currentPlayer, direction = this.direction) {
    const { players, gameOver } = this;
    if (from === null || gameOver) return null;

    const step = direction ? -1 : 1;
    for (let offset = 1; offset <= players.length; offset++) {
      const seat = (from + step * offset + players.length) % players.length;
      if (!players[seat].departed && players[seat].hand.cards.length > 0)
        return seat;
    }

    return null;
  }
  createPlayers(
    numPlayers,
    boardSeats = { 2: [0, 2], 3: [0, 1, 3] }[numPlayers]
  ) {
    // Calculate the position of each player's hand
    const calcPlayerPos = playerNum => {
      let canvasWidth = getCanvasDimensions().width;
      let canvasHeight = getCanvasDimensions().height;
      //let cardWidth = 71;
      let cardHeight = 100;
      let x;
      let y;
      let theta;
      switch (playerNum) {
        case 0:
          x = canvasWidth / 2;
          y = canvasHeight - cardHeight / 2 - USER_EDGE_BUFFER;
          theta = 0;
          break;
        case 1:
          x = canvasWidth - cardHeight / 2 + EDGE_BUFFER;
          y = canvasHeight / 2 - 22;
          theta = -90;
          break;
        case 2:
          x = canvasWidth / 2;
          y = cardHeight / 2 - EDGE_BUFFER;
          theta = 180;
          break;
        case 3:
          x = cardHeight / 2 - EDGE_BUFFER;
          y = canvasHeight / 2 - 22;
          theta = 90;
          break;
        default:
          x = 250;
          y = 375;
          theta = 45;
          break;
      }
      return { x, y, theta };
    };
    // Create all necessary players
    for (let i = 0; i < this.numPlayers; i++) {
      let currentPlayer = new Player({
        name: `Player ${i + 1}`,
        pos: this.headless ? undefined : calcPlayerPos(boardSeats?.[i] ?? i),
        headless: this.headless,
      });
      this.players.push(currentPlayer);
    }
    // Set the adjacent players for each player (i.e. which players are directly to the left and
    // right of the current player
    for (let i = 0; i < this.numPlayers; i++) {
      this.players[i].Player2Left =
        this.players[(i - 1 + numPlayers) % this.numPlayers];
      this.players[i].Player2Right = this.players[(i + 1) % this.numPlayers];
    }
    // Set the first player as the user
    this.players[0].isUser = !this.headless;
  }
  async batchDeal(
    handSizes = this.players.map(() => this.handSize),
    duration = 150,
    signal
  ) {
    for (const [index, player] of this.players.entries()) {
      const cardCount = handSizes[index];
      if (cardCount > 0) {
        await this.deck.drawCards(player.hand, cardCount, duration, signal);
      }
    }
  }
  async roundRobinDeal(
    handSizes = this.players.map(() => this.handSize),
    duration = 165,
    signal,
    order = this.players.map((_, seat) => seat)
  ) {
    const rounds = Math.max(...handSizes);
    for (let round = 0; round < rounds; round++) {
      for (const seat of order) {
        if (round < handSizes[seat]) {
          await this.deck.drawCards(
            this.players[seat].hand,
            1,
            duration,
            signal
          );
        }
      }
    }
  }
}
