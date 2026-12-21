export function turnMessage(game) {
  const message = currentTurnMessage(game);
  return game.turnEffect ? `${game.turnEffect} ${message}` : message;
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

  if (
    player.isUser &&
    game.pendingBomb &&
    player.hand.cards.some(card => card.type === 'bomb')
  ) {
    return 'Play any Bomb to detonate, or take your turn as usual.';
  }

  const count = game.drawCountFor(player);
  if (player.isUser) {
    if (!count) {
      return game.canDraw(player)
        ? 'Your turn. Play a matching card or click the draw pile to draw and pass.'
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
