import { Actor } from './actor.js';
import { Card } from './card.js';
import { ECHO_SHIELD_NAME, EXPANSION_CARD_NAMES } from './expansion-cards.js';

export const COLORS = ['red', 'yellow', 'blue', 'green'];
const DRAW_STACK_OFFSET_CARDS = 4;
const DRAW_STACK_OFFSET = 4;
const DISCARD_MIN_TILT = 5;
const DISCARD_MAX_TILT = 10;

export class Deck extends Actor {
  constructor(params = {}) {
    const { pos = { x: 0, y: 0, theta: 0 }, vel = { vx: 0, vy: 0, omega: 0 } } =
      params || {};
    super({ pos, vel });
    this.drawPile = { cards: [], pos: pos, parent: this };
    this.discardPile = { cards: [], pos: pos, parent: this };
    this.onCardTransferred = null;
    this.animateRefill = null;
    this.createDeck();
  }
  createDeck() {
    let id = 0;
    // for each color...
    for (let i = 0; i < 4; i++) {
      // Add one zero card
      this.drawPile.cards.push(
        new Card({
          value: 0,
          type: 'number',
          color: COLORS[i],
          symbol: '0',
          pos: this.pos,
          vel: this.vel,
          id: ++id,
        })
      );
      for (var j = 1; j <= 9; j++) {
        // Add two version of the 1-9
        this.drawPile.cards.push(
          new Card({
            value: j,
            type: 'number',
            color: COLORS[i],
            symbol: j.toString(),
            pos: this.pos,
            vel: this.vel,
            id: ++id,
          })
        );
        this.drawPile.cards.push(
          new Card({
            value: j,
            type: 'number',
            color: COLORS[i],
            symbol: j.toString(),
            pos: this.pos,
            vel: this.vel,
            id: ++id,
          })
        );
      }
      // Add the special cards
      for (j = 1; j <= 2; j++) {
        this.drawPile.cards.push(
          new Card({
            value: 10,
            type: 'reverse',
            color: COLORS[i],
            symbol: '<->',
            pos: this.pos,
            vel: this.vel,
            id: ++id,
          })
        );
        this.drawPile.cards.push(
          new Card({
            value: 11,
            type: 'skip',
            color: COLORS[i],
            symbol: 'X',
            pos: this.pos,
            vel: this.vel,
            id: ++id,
          })
        );
        this.drawPile.cards.push(
          new Card({
            value: 12,
            type: 'draw2',
            color: COLORS[i],
            symbol: '+2',
            pos: this.pos,
            vel: this.vel,
            id: ++id,
          })
        );
      }
    }
    // Add the wilds
    for (j = 0; j < 4; j++) {
      this.drawPile.cards.push(
        new Card({
          value: 13,
          type: 'wild',
          color: 'all',
          symbol: '~',
          pos: this.pos,
          vel: this.vel,
          id: ++id,
        })
      );
      this.drawPile.cards.push(
        new Card({
          value: 14,
          type: 'wild4',
          color: 'all',
          symbol: '+4',
          pos: this.pos,
          vel: this.vel,
          id: ++id,
        })
      );
    }

    const additions = [
      ...COLORS.map(color => ({ type: 'bomb', color, value: 15 })),
      ...COLORS.map(color => ({ type: 'sequence', color, value: 16 })),
      ...Array.from({ length: 2 }, () => ({ type: 'sequence', value: 16 })),
      ...Array.from({ length: 4 }, () => ({ type: 'battle', value: 17 })),
      ...Array.from({ length: 4 }, () => ({ type: 'refresh', value: 18 })),
      ...Array.from({ length: 2 }, () => ({ type: 'draw7', value: 19 })),
      ...COLORS.map(color => ({ type: 'echo', color, value: 20 })),
      ...COLORS.map(color => ({ type: 'mimic', color, value: 21 })),
      ...COLORS.map(color => ({ type: 'powerSurge', color, value: 22 })),
      ...Array.from({ length: 4 }, () => ({ type: 'hotPotato', value: 23 })),
      ...COLORS.map(color => ({ type: 'shield', color, value: 24 })),
      ...Array.from({ length: 2 }, () => ({ type: 'shield', value: 24, symbol: ECHO_SHIELD_NAME })),
    ];
    for (const { type, color = 'all', value, symbol = EXPANSION_CARD_NAMES[type] } of additions) {
      this.drawPile.cards.push(
        new Card({
          type,
          color,
          value,
          symbol,
          pos: this.pos,
          vel: this.vel,
          id: ++id,
        })
      );
    }
  }
  shuffleCards(cards) {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
  }
  resetDeck(cards) {
    this.discardPile.cards.length = 0;
    this.drawPile.cards = cards ? [...cards] : [];
    if (!cards) this.createDeck();
  }
  async transferCards(src, dest, numCards, ms, signal) {
    signal?.throwIfAborted();
    if (src.cards.length < numCards) {
      console.log('Not enough cards in source to transfer to destination.');
      return;
    }
    for (let i = 0; i < numCards; i++) {
      await this.moveCardToPile(src.cards.pop(), dest, ms);
      signal?.throwIfAborted();
    }
    await src.parent.adjustCardPositions();
    signal?.throwIfAborted();
    await dest.parent.adjustCardPositions();
    return;
  }
  moveCardToPile(card, pile, ms, easing = 'easeOutCubic', position = pile.pos) {
    pile.cards.push(card);
    this.onCardTransferred?.(card);
    return card.moveTo(position, ms, easing);
  }
  async discardCard(source, card, ms, signal, easing) {
    signal?.throwIfAborted();
    const index = source.cards.indexOf(card);
    if (index === -1) return false;

    source.cards.splice(index, 1);
    card.faceUp = true;
    const position = { ...this.discardPile.pos };
    const tilt = 2 * Math.random() - 1;
    const degrees =
      DISCARD_MIN_TILT + Math.abs(tilt) * (DISCARD_MAX_TILT - DISCARD_MIN_TILT);
    position.theta += tilt < 0 ? -degrees : degrees;
    await this.moveCardToPile(card, this.discardPile, ms, easing, position);
    signal?.throwIfAborted();

    card.setPosition(position);
    card.transform.resetMove();
    await source.parent.adjustCardPositions();
    return true;
  }
  get drawableCount() {
    return (
      this.drawPile.cards.length +
      Math.max(0, this.discardPile.cards.length - 1)
    );
  }
  async drawCards(hand, numCards = 1, ms, signal, onDrawStart) {
    signal?.throwIfAborted();
    const count = Math.min(numCards, this.drawableCount);
    const fromDrawPile = Math.min(count, this.drawPile.cards.length);
    if (fromDrawPile > 0) {
      onDrawStart?.(count);
      await this.transferCards(this.drawPile, hand, fromDrawPile, ms, signal);
    }
    if (count > fromDrawPile) {
      signal?.throwIfAborted();
      await this.refillDrawPile(signal);
      signal?.throwIfAborted();
      if (!fromDrawPile) onDrawStart?.(count);
      await this.transferCards(
        this.drawPile,
        hand,
        count - fromDrawPile,
        ms,
        signal
      );
    }
    return count;
  }
  async refreshHand(hand, ms, signal, onDrawStart) {
    signal?.throwIfAborted();
    const returned = hand.cards.splice(0);
    if (!returned.length) return 0;

    const { cards } = this.drawPile;
    cards.unshift(...returned);
    await Promise.all(
      returned.map((card, index) => {
        card.faceUp = false;
        this.onCardTransferred?.(card);
        return card.moveTo(
          this.drawPileCardPosition(index),
          ms,
          'easeOutCubic'
        );
      })
    );
    signal?.throwIfAborted();
    for (const [index, card] of cards.entries()) {
      this.onCardTransferred?.(card);
      card.setPosition(this.drawPileCardPosition(index));
      card.transform.resetMove();
    }
    return this.drawCards(hand, returned.length, ms, signal, onDrawStart);
  }
  async refillDrawPile(signal) {
    const discards = this.discardPile.cards;
    const { cards } = this.drawPile;
    cards.push(...discards.splice(0, Math.max(0, discards.length - 1)));
    this.shuffleCards(cards);
    for (const card of cards) {
      card.faceUp = false;
      this.onCardTransferred?.(card);
    }
    if (this.animateRefill) {
      await this.animateRefill(signal);
    } else {
      for (const [index, card] of cards.entries()) {
        card.setPosition(this.drawPileCardPosition(index));
        card.transform.resetMove();
      }
    }
  }
  drawPileCardPosition(index) {
    const { pos } = this.drawPile;
    const offset =
      Math.max(0, DRAW_STACK_OFFSET_CARDS - index) * DRAW_STACK_OFFSET;
    return { ...pos, x: pos.x - offset };
  }
  async adjustCardPositions() {
    const numCards = Math.min(
      DRAW_STACK_OFFSET_CARDS,
      this.drawPile.cards.length
    );
    for (let i = 0; i < numCards; i++) {
      const card = this.drawPile.cards[i];
      card.setPosition(this.drawPileCardPosition(i));
      card.transform.resetMove();
    }
  }
  async discardCards(hand, numCards = 1) {
    await this.transferCards(hand, this.discardPile, numCards);
    return;
  }

  toString() {
    return this.drawPile.join(', ');
  }
}
