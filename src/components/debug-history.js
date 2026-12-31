export class DebugHistory {
  entries = [];
  redoEntries = [];

  get canUndo() {
    return this.entries.length > 0;
  }

  get canRedo() {
    return this.redoEntries.length > 0;
  }

  get actions() {
    return this.entries.map(entry => entry.action);
  }

  capture(game) {
    const capturedAt = performance.now();
    const { deck, players, currentPlayer, direction, winner, gameOver } =
      game.echo;
    const {
      wildColor,
      pendingDraw,
      armedBomb,
      trap,
      powerSurge,
      mimicRank,
      mimicFaces,
      turnEffect,
      echoSequencePending,
      drawnCard,
      drawPlayOptions,
    } = game;
    return {
      capturedAt,
      shieldOffer: game.shieldResponse?.offer,
      round: { currentPlayer, direction, winner, gameOver },
      // Evidence records are replaced rather than mutated by OpponentMemory.
      weakness: new Map(game.opponentMemory.weakness),
      refill: game.opponentMemory.refill,
      game: {
        echoBombWon: game.echoBombWon,
        computerActions: game.computerActions,
        wildColor,
        pendingDraw,
        armedBomb,
        trap,
        powerSurge,
        mimicRank,
        mimicFaces: new Map(mimicFaces),
        turnEffect,
        echoSequencePending,
        drawnCard,
        drawPlayOptions,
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
    const durationMs = performance.now() - before.capturedAt;
    this.entries.push({ before, action: { ...action, durationMs } });
    this.redoEntries.length = 0;
  }

  undo(game) {
    const { before, action } = this.entries.pop();
    this.redoEntries.push({ after: this.capture(game), action });
    this.restore(game, before);
  }

  redo(game) {
    const { after, action } = this.redoEntries.pop();
    this.entries.push({ before: this.capture(game), action });
    this.restore(game, after);
  }

  restore(game, snapshot) {
    game.dismissShieldResponse();
    game.opponentMemory.weakness = new Map(snapshot.weakness);
    game.opponentMemory.refill = snapshot.refill;
    Object.assign(game.echo, snapshot.round);
    Object.assign(game, snapshot.game);
    for (const { pile, cards } of snapshot.piles) pile.cards = cards;
    game.echo.players.forEach((player, seat) => {
      player.sortByValue = snapshot.handSort[seat];
    });
    for (const { card, faceUp, position } of snapshot.cards) {
      card.transform.resetMove();
      card.setPosition(position);
      card.faceUp = faceUp;
    }
    game.actors = snapshot.cards.map(({ card }) => card);
    if (game.isRunning && snapshot.shieldOffer?.defender.isUser) {
      game.offerShieldResponse(
        snapshot.shieldOffer,
        game.roundController.signal
      );
    }
  }

  clear() {
    this.entries.length = 0;
    this.redoEntries.length = 0;
  }
}
