const VISIBLE_ACTIONS = 5;

export class DebugHistory {
  entries = [];

  get canUndo() {
    return this.entries.length > 0;
  }

  get recentActions() {
    return this.entries
      .slice(-VISIBLE_ACTIONS)
      .reverse()
      .map(entry => entry.action);
  }

  capture(game) {
    const { deck, players, currentPlayer, direction, winner, gameOver } =
      game.echo;
    const {
      wildColor,
      pendingDraw,
      pendingBomb,
      hotPotato,
      powerSurge,
      mimicRank,
      turnEffect,
      drawnCard,
    } = game;
    return {
      round: { currentPlayer, direction, winner, gameOver },
      game: {
        wildColor,
        pendingDraw,
        pendingBomb,
        hotPotato,
        powerSurge,
        mimicRank,
        turnEffect,
        drawnCard,
      },
      piles: [
        deck.drawPile,
        deck.discardPile,
        ...players.map(player => player.hand),
      ].map(pile => ({ pile, cards: [...pile.cards] })),
      handSort: players.map(player => player.sortByValue),
      cards: game.actors.map(card => ({
        card,
        faceUp: card.faceUp,
        position: card.transform.dest ?? card.getPosition(),
      })),
    };
  }

  record(before, action) {
    this.entries.push({ before, action });
  }

  restore(game) {
    const { before } = this.entries.pop();
    Object.assign(game.echo, before.round);
    Object.assign(game, before.game);
    for (const { pile, cards } of before.piles) pile.cards = cards;
    game.echo.players.forEach((player, seat) => {
      player.sortByValue = before.handSort[seat];
    });
    for (const { card, faceUp, position } of before.cards) {
      card.transform.resetMove();
      card.setPosition(position);
      card.faceUp = faceUp;
    }
    game.actors = before.cards.map(({ card }) => card);
  }

  clear() {
    this.entries.length = 0;
  }
}
