export function turnMessage(game) {
  const message = currentTurnMessage(game);
  const activeEffects = [];
  if (game.activePlayer) {
    const top = game.echo.deck.discardPile.cards.at(-1);
    if (top?.type === 'mimic')
      activeEffects.push(`Mimic is ${top.color} ${game.matchSymbol}.`);
    if (game.hotPotato)
      activeEffects.push(`Hot Potato countdown is ${game.hotPotato}.`);
    if (game.powerSurge) activeEffects.push('Power Surge is active.');
  }
  return [game.turnEffect, ...activeEffects, message].filter(Boolean).join(' ');
}

function currentTurnMessage(game) {
  const { winner, deck } = game.echo;
  if (winner) return winner.isUser ? 'You win!' : `${winner.name} wins!`;

  const player = game.activePlayer;
  if (!player) return 'Deal cards to begin.';

  if (game.isBombFinishPending) {
    return player.isUser
      ? 'Play any Bomb to win, or click the draw pile to let their Bomb win.'
      : `${player.name} can counter the final Bomb.`;
  }

  if (player.isUser && game.drawnCard) {
    return 'Play the card you drew, or click the draw pile to pass.';
  }

  if (
    player.isUser &&
    game.canCounterBomb(player) &&
    player.hand.cards.some(card => card.type === 'bomb')
  ) {
    return 'Play any Bomb to detonate, or take your turn as usual.';
  }

  const count = game.drawCountFor(player);
  if (player.isUser) {
    if (!count) {
      return game.canDraw(player)
        ? 'Your turn. Play a matching card or click the draw pile to draw one.'
        : 'Your turn. Match the color, number, or symbol.';
    }
    if (!deck.drawableCount)
      return 'No cards available. Click the draw pile to pass.';
    return game.pendingDraw
      ? `Click the draw pile to draw ${count} cards and end your turn.`
      : 'No matching card. Click the draw pile to draw a card.';
  }

  return count
    ? `${player.name} must ${deck.drawableCount ? `draw ${count}` : 'pass'}.`
    : `${player.name} is taking a turn.`;
}
