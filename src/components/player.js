import { Actor } from './actor.js';
import { arraySort } from '../utils.js';

export const CARD_WIDTH = 71;

export function userHandSpacing(count) {
  return Math.floor(432 / (count + 1));
}

const COLOR_ORDER = ['red', 'blue', 'yellow', 'green', 'all'];

function compareColors(a, b) {
  return COLOR_ORDER.indexOf(a.color) - COLOR_ORDER.indexOf(b.color);
}

export class Player extends Actor {
  constructor(params = {}) {
    const {
      pos = { x: 0, y: 0, theta: 0 },
      vel = { vx: 0, vy: 0, omega: 0 },
      name = '',
      points = 0,
      player2Left = undefined,
      player2Right = undefined,
      isUser = false,
      headless = false,
    } = params || {};
    super({ pos, vel });
    this.isUser = isUser;
    this.headless = headless;
    this.name = name;
    this.points = points;
    this.hand = { cards: [], pos: pos, parent: this };
    this.sortByValue = false;
    this.onHandLayout = null;
    this.adjacentPlayers = [player2Left, player2Right];
  }
  get hasTurn() {
    return this.game?.activePlayer === this;
  }
  async playCard(card, color, companions) {
    return this.game?.playCard(this, card, color, companions) ?? false;
  }
  calculateCardPositions() {
    let handPos = this.hand.parent.getPosition();
    let numCards = this.hand.cards.length;
    let cards = this.hand.cards;
    let cardPositions = [];
    let spacing;
    let handWidth;
    let currCardPos;
    const touch = this.isUser && this.game?.touchHand;
    if (touch) {
      touch.layout(numCards);
      if (touch.limit)
        return cards.map((_, index) => ({ ...handPos, x: touch.x(index) }));
    }
    if (handPos.theta === 0) {
      spacing = userHandSpacing(numCards);
      handWidth = (numCards - 1) * spacing + CARD_WIDTH;
      for (let i = 0; i < numCards; i++) {
        currCardPos = { ...handPos };
        currCardPos.x =
          handPos.x - Math.floor(0.5 * (handWidth - CARD_WIDTH)) + spacing * i;
        cardPositions.push(currCardPos);
      }
    } else if (handPos.theta === 180) {
      spacing = Math.floor(200 / (numCards + 1));
      if (spacing > 22) {
        spacing = 15;
      }
      handWidth = (numCards - 1) * spacing + CARD_WIDTH;
      for (let i = 0; i < numCards; i++) {
        currCardPos = { ...handPos };
        currCardPos.x =
          handPos.x - Math.floor(0.5 * (handWidth - CARD_WIDTH)) + spacing * i;
        cardPositions.push(currCardPos);
      }
    } else {
      spacing = Math.floor(200 / (numCards + 1));
      if (spacing > 22) {
        spacing = 15;
      }
      handWidth = (numCards - 1) * spacing + CARD_WIDTH;
      for (let i = 0; i < numCards; i++) {
        currCardPos = { ...handPos };
        currCardPos.y =
          handPos.y - Math.floor(0.5 * (handWidth - CARD_WIDTH)) + spacing * i;
        cardPositions.push(currCardPos);
      }
    }
    return cardPositions;
  }
  async adjustCardPositions(
    sort = this.isUser,
    waitForLayout = false,
    { arrivals = [], interval = 0, animate = true, signal } = {}
  ) {
    if (this.headless || signal?.aborted) return;
    if (sort) {
      if (this.sortByValue) this.sortHandByValue(false);
      else this.sortHandByColor(false);
    }

    const positions = this.calculateCardPositions();
    const arrivalOrder = new Map(arrivals.map((card, index) => [card, index]));
    const flights = [];
    const layout = [];
    const reflow = arrivals.length
      ? Math.min(350, interval * arrivals.length)
      : 350;
    this.hand.cards.forEach((card, index) => {
      if (this.isUser) card.faceUp = true;
      const position = positions[index];
      const arrival = arrivalOrder.get(card);
      if (!animate) {
        card.transform.resetMove();
        card.setPosition(position);
      } else if (arrival !== undefined) {
        flights.push(
          card.moveTo(position, interval, 'easeOutCubic', arrival * interval)
        );
      } else {
        layout.push(card.moveTo(position, reflow, 'easeInOutExp'));
      }
    });

    // Incoming cards stay above the hand until they reach their slots.
    if (flights.length) await Promise.all(flights);
    if (!signal?.aborted) this.onHandLayout?.(this.hand.cards);
    if (waitForLayout) await Promise.all(layout);
  }
  toggleHandSort() {
    this.sortByValue = !this.sortByValue;
    this.adjustCardPositions(true);
  }
  sortHandByValue(adjust = true, reverse = false) {
    const direction = reverse ? -1 : 1;
    this.hand.cards.sort((a, b) => {
      const wildOrder = Number(a.color === 'all') - Number(b.color === 'all');
      return (
        direction * (wildOrder || a.value - b.value) || compareColors(a, b)
      );
    });
    if (adjust) {
      this.adjustCardPositions(false);
    }
  }
  sortHandByColor(adjust = true, reverse = false) {
    const direction = reverse ? -1 : 1;
    this.hand.cards.sort(
      (a, b) => direction * (compareColors(a, b) || a.value - b.value)
    );
    if (adjust) {
      this.adjustCardPositions(false);
    }
  }
  sortHandByType(adjust = true, reverse = false) {
    arraySort(this.hand.cards, 'type', reverse);
    if (adjust) {
      this.adjustCardPositions(false);
    }
  }
  toString() {
    return `${this.name}: ${this.hand.cards} `;
  }
}
