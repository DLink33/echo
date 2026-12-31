import { Actor } from './actor.js';
import { Card } from './card.js';
import { ECHO_SHIELD_NAME, EXPANSION_CARD_NAMES } from './expansion-cards.js';

export const COLORS = ['red', 'yellow', 'blue', 'green'];
const DRAW_STACK_OFFSET_CARDS = 4;
const DRAW_STACK_OFFSET = 4;
const DISCARD_MIN_TILT = 5;
const DISCARD_MAX_TILT = 10;
const NUMBER_COPIES = 2;
const COLORED_ACTION_COPIES = 2;

export class Deck extends Actor {
  constructor(params = {}) {
    const {
      pos = { x: 0, y: 0, theta: 0 },
      vel = { vx: 0, vy: 0, omega: 0 },
      headless = false,
      random = () => Math.random(),
    } = params || {};
    super({ pos, vel });
    this.headless = headless;
    this.random = random;
    this.drawPile = { cards: [], pos: pos, parent: this };
    this.discardPile = { cards: [], pos: pos, parent: this };
    this.buried = new Set();
    this.onCardTransferred = null;
    this.onRefill = null;
    this.animateRefill = null;
    this.createDeck();
  }
  createDeck() {
    let id = 0;
    for (const color of COLORS) {
      for (let rank = 0; rank <= 9; rank++) {
        for (let copy = 0; copy < NUMBER_COPIES; copy++) {
          this.drawPile.cards.push(
            new Card({
              value: rank,
              type: 'number',
              color,
              symbol: String(rank),
              pos: this.pos,
              vel: this.vel,
              id: ++id,
            })
          );
        }
      }
      // Add the special cards
      for (let copy = 0; copy < COLORED_ACTION_COPIES; copy++) {
        this.drawPile.cards.push(
          new Card({
            value: 10,
            type: 'reverse',
            color,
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
            color,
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
            color,
            symbol: '+2',
            pos: this.pos,
            vel: this.vel,
            id: ++id,
          })
        );
      }
    }
    // Add the wilds
    for (let copy = 0; copy < 2; copy++) {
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
    }
    for (let copy = 0; copy < 4; copy++) {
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

    const coloredAdditions = [
      { type: 'bomb', value: 15 },
      { type: 'sequence', value: 16 },
      { type: 'echo', value: 20 },
      { type: 'mimic', value: 21 },
      { type: 'powerSurge', value: 22 },
      { type: 'shield', value: 24 },
    ];
    const additions = [
      ...coloredAdditions.flatMap(card =>
        COLORS.flatMap(color =>
          Array.from({ length: COLORED_ACTION_COPIES }, () => ({
            ...card,
            color,
          }))
        )
      ),
      ...Array.from({ length: 4 }, () => ({ type: 'sequence', value: 16 })),
      ...Array.from({ length: 4 }, () => ({ type: 'battle', value: 17 })),
      ...Array.from({ length: 4 }, () => ({ type: 'refresh', value: 18 })),
      ...Array.from({ length: 2 }, () => ({ type: 'draw7', value: 19 })),
      ...Array.from({ length: 4 }, () => ({ type: 'trap', value: 23 })),
      ...Array.from({ length: 2 }, () => ({
        type: 'shield',
        value: 24,
        symbol: ECHO_SHIELD_NAME,
      })),
    ];
    for (const {
      type,
      color = 'all',
      value,
      symbol = EXPANSION_CARD_NAMES[type],
    } of additions) {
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
      const j = Math.floor(this.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
  }
  resetDeck(cards) {
    this.discardPile.cards.length = 0;
    this.buried.clear();
    this.drawPile.cards = cards ? [...cards] : [];
    if (!cards) this.createDeck();
  }
  async transferCards(src, dest, numCards, ms, signal, waitForLayout) {
    signal?.throwIfAborted();
    if (src.cards.length < numCards) {
      console.log('Not enough cards in source to transfer to destination.');
      return;
    }
    const receivingHand = dest === dest.parent.hand;
    for (let i = 0; i < numCards; i++) {
      await this.moveCardToPile(src.cards.pop(), dest, ms, {
        signal,
        waitForLayout: waitForLayout && i === numCards - 1,
      });
      signal?.throwIfAborted();
    }
    await src.parent.adjustCardPositions();
    signal?.throwIfAborted();
    if (!receivingHand) await dest.parent.adjustCardPositions();
    return;
  }
  moveCardToPile(
    card,
    pile,
    ms,
    { easing = 'easeOutCubic', position = pile.pos, signal, waitForLayout } = {}
  ) {
    const receivingHand = pile === pile.parent.hand;
    if (receivingHand) card.faceUp = pile.parent.isUser;
    pile.cards.push(card);
    this.onCardTransferred?.(card);
    if (this.headless) return;
    if (receivingHand)
      return pile.parent.adjustCardPositions(undefined, waitForLayout, {
        arrivals: [card],
        interval: ms,
        signal,
      });
    return card.moveTo(position, ms, easing);
  }
  async discardCard(source, card, ms, signal, easing) {
    signal?.throwIfAborted();
    const index = source.cards.indexOf(card);
    if (index === -1) return false;

    source.cards.splice(index, 1);
    card.faceUp = true;
    const position = this.discardPosition();
    await this.moveCardToPile(card, this.discardPile, ms, { easing, position });
    signal?.throwIfAborted();

    card.setPosition(position);
    card.transform.resetMove();
    await source.parent.adjustCardPositions();
    return true;
  }
  discardPosition() {
    const position = { ...this.discardPile.pos };
    if (!this.headless) {
      const tilt = 2 * Math.random() - 1;
      const degrees =
        DISCARD_MIN_TILT +
        Math.abs(tilt) * (DISCARD_MAX_TILT - DISCARD_MIN_TILT);
      position.theta += tilt < 0 ? -degrees : degrees;
    }
    return position;
  }
  get publicDiscards() {
    return this.discardPile.cards.filter(card => !this.buried.has(card));
  }
  buryHand(hand) {
    const cards = hand.cards.splice(0);
    for (const card of cards) {
      card.faceUp = false;
      this.buried.add(card);
    }
    this.discardPile.cards.unshift(...cards);
  }
  get drawableCount() {
    return (
      this.drawPile.cards.length +
      Math.max(0, this.discardPile.cards.length - 1)
    );
  }
  async drawCards(hand, numCards = 1, ms, signal, onDrawStart, waitForLayout) {
    signal?.throwIfAborted();
    const count = Math.min(numCards, this.drawableCount);
    const fromDrawPile = Math.min(count, this.drawPile.cards.length);
    if (fromDrawPile > 0) {
      onDrawStart?.(count);
      await this.transferCards(
        this.drawPile,
        hand,
        fromDrawPile,
        ms,
        signal,
        waitForLayout
      );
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
        signal,
        waitForLayout
      );
    }
    return count;
  }
  async refreshHand(hand, ms, signal, onDrawStart, onReturn) {
    signal?.throwIfAborted();
    const returned = hand.cards.splice(0);
    if (!returned.length) return 0;

    const { cards } = this.discardPile;
    const previousBottom = cards[0];
    cards.unshift(...returned);
    for (const card of returned) {
      card.faceUp = true;
      this.onCardTransferred?.(card, previousBottom);
    }
    await this.animateHandReturn(returned, ms, signal);
    if (onReturn) await onReturn();
    signal?.throwIfAborted();
    return this.drawCards(hand, returned.length, ms, signal, onDrawStart, true);
  }

  async animateHandReturn(cards, duration, signal) {
    const { pos } = this.discardPile;
    if (!this.headless)
      await Promise.all(
        cards.map(card => card.moveTo(pos, duration, 'easeOutCubic'))
      );
    signal?.throwIfAborted();
    for (const card of cards) {
      card.setPosition(pos);
      card.transform.resetMove();
    }
  }

  async refillDrawPile(signal) {
    const discards = this.discardPile.cards;
    const { cards } = this.drawPile;
    const recycled = discards.splice(0, Math.max(0, discards.length - 1));
    cards.push(...recycled);
    this.onRefill?.(
      recycled.filter(card => !this.buried.has(card)),
      cards.length
    );
    for (const card of recycled) this.buried.delete(card);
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
