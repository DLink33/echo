import { Actor } from './actor.js';
import { Card } from './card.js';

var colors = ['red', 'yellow', 'blue', 'green'];

export class Deck extends Actor {
  constructor(params = {}) {
    const { pos = { x: 0, y: 0, theta: 0 }, vel = { vx: 0, vy: 0, omega: 0 } } =
      params || {};
    super({ pos, vel });
    this.drawPile = { cards: [], pos: pos, parent: this };
    this.discardPile = { cards: [], pos: pos, parent: this };
    this.onCardTransferred = null;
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
          color: colors[i],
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
            color: colors[i],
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
            color: colors[i],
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
            color: colors[i],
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
            color: colors[i],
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
            color: colors[i],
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
  }
  shuffleCards(cards) {
    let size = cards.length;
    for (let i = size - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.drawPile.cards[i], this.drawPile.cards[j]] = [
        this.drawPile.cards[j],
        this.drawPile.cards[i],
      ];
    }
  }
  resetDeck(cards) {
    this.discardPile.cards.length = 0;
    this.drawPile.cards = cards ? [...cards] : [];
    if (!cards) this.createDeck();
  }
  async transferCards(src, dest, numCards, ms, signal) {
    signal?.throwIfAborted();
    if (src.length < numCards) {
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
  moveCardToPile(card, pile, ms) {
    pile.cards.push(card);
    this.onCardTransferred?.(card);
    return card.moveTo(pile.pos, ms, 'easeOutCubic');
  }
  async discardCard(hand, card, ms, signal) {
    signal?.throwIfAborted();
    const index = hand.cards.indexOf(card);
    if (index === -1) return false;

    hand.cards.splice(index, 1);
    card.faceUp = true;
    await this.moveCardToPile(card, this.discardPile, ms);
    signal?.throwIfAborted();

    card.setPosition(this.discardPile.pos);
    card.transform.resetMove();
    await hand.parent.adjustCardPositions();
    return true;
  }
  async drawCards(hand, numCards = 1, ms, signal) {
    let totalDrawableCards =
      this.discardPile.cards.length + this.drawPile.cards.length;
    if (totalDrawableCards >= numCards) {
      if (this.drawPile.cards.length >= numCards) {
        await this.transferCards(this.drawPile, hand, numCards, ms, signal);
        return;
      } else {
        let numRemainingCards = numCards - this.drawPile.cards.length;
        await this.transferCards(
          this.drawPile,
          hand,
          this.drawPile.cards.length,
          ms,
          signal
        );
        await this.transferCards(
          this.discardPile,
          this.drawPile,
          this.discardPile.cards.length,
          ms,
          signal
        );
        signal?.throwIfAborted();
        this.shuffleCards(this.drawPile);
        await this.transferCards(
          this.drawPile,
          hand,
          numRemainingCards,
          ms,
          signal
        );
        return;
      }
    } else {
      await this.transferCards(
        this.drawPile,
        hand,
        this.drawPile.cards.length,
        ms,
        signal
      );
      signal?.throwIfAborted();
      this.shuffleCards(this.discardPile);
      await this.transferCards(
        this.discardPile,
        hand,
        this.discardPile.cards.length,
        ms,
        signal
      );
      return;
    }
  }
  async adjustCardPositions() {
    let numCards = 5;
    let currCard;
    let pos;
    if (this.drawPile.cards.length < numCards) {
      numCards = this.drawPile.cards.length;
    }
    for (let i = 0; i < numCards; i++) {
      //currCard = this.drawPile.cards[this.drawPile.cards.length - 1 - i];
      currCard = this.drawPile.cards[i];
      pos = {
        x: this.drawPile.pos.x - i * 4,
        y: this.drawPile.pos.y,
        theta: this.drawPile.pos.theta,
      };
      currCard.moveTo(pos, 0, 'linear');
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
