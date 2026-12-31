export function turnMessage(game) {
  return [...effectMessages(game), currentTurnMessage(game)]
    .filter(Boolean)
    .join(' ');
}

export function effectMessages(game) {
  const activeEffects = [];
  if (game.activePlayer) {
    const top = game.echo.deck.discardPile.cards.at(-1);
    if (top?.type === 'mimic')
      activeEffects.push(`Mimic is ${top.color} ${game.matchSymbol}.`);
    if (game.trap) activeEffects.push(`Trap countdown is ${game.trap}.`);
    if (game.powerSurge) {
      const { multiplier, owner, turnsRemaining } = game.powerSurge;
      const duration =
        turnsRemaining === undefined || !owner
          ? ''
          : turnsRemaining === null
            ? `The final two turns start with ${owner.name}’s next turn.`
            : `${turnsRemaining} ${turnsRemaining === 1 ? 'turn' : 'turns'} left, including this one.`;
      activeEffects.push(
        [`Power Surge ×${multiplier} is active.`, duration]
          .filter(Boolean)
          .join(' ')
      );
    }
  }
  return [game.turnEffect, ...activeEffects].filter(Boolean);
}

export function currentTurnMessage(game) {
  const { winner } = game.echo;
  if (winner) return winner.isUser ? 'You win!' : `${winner.name} wins!`;
  if (game.forcedDraw) {
    const { count } = game.forcedDraw;
    return `Click the draw pile to draw ${count} ${count === 1 ? 'card' : 'cards'}.`;
  }

  const player = game.activePlayer;
  if (!player) return 'Deal cards to begin.';

  if (game.echoBombEffect) {
    const { phase } = game.echoBombEffect;
    if (phase === 'fusion') return 'The four Bombs are fusing.';
    if (phase === 'hover' && player.isUser)
      return 'Click the hovering Echo Bomb to release it.';
    return `${player.name} is releasing the Echo Bomb.`;
  }

  if (game.touchCard)
    return 'Tap the discard pile to play or empty space to cancel.';

  if (player.isUser && game.comboSelection?.bombs) {
    const { bombs } = game.comboSelection;
    if (bombs.length === 4)
      return 'All four colors are ready. Click the discard pile to fuse them, or click a selected Bomb to take it back.';
    const lead = bombs[0];
    const exposed = game.exposedEchoBomb;
    const discardOption =
      exposed &&
      !bombs.some(card => card.color === exposed.color) &&
      game.echoBombCards(player, { fromDiscard: true });
    let ordinary = '';
    if (
      bombs.length === 1 &&
      lead !== exposed &&
      game.canPlayCard(player, lead)
    ) {
      ordinary = game.canCounterBomb(player)
        ? ' Or click the discard pile now to counter with this Bomb alone.'
        : ` Or select ${lead.color} or wild fuel to play this Bomb normally.`;
    }
    const useDiscard = discardOption
      ? game.comboReady
        ? ` To use the exposed ${exposed.color} Bomb, select it after another hand Bomb.`
        : ` You can select the exposed ${exposed.color} Bomb on the discard pile.`
      : '';
    return `Selected ${bombs.map(card => card.color).join(', ')}. Choose a Bomb of each missing color.${useDiscard}${ordinary} Press Esc to cancel.`;
  }

  if (player.isUser && game.comboSelection) {
    const { card, companions } = game.comboSelection;
    const selected = companions.map(next => next.toString()).join(' → ');
    if (game.comboSelection.fromDiscard) {
      const colors =
        card.color === 'all'
          ? 'in any colors'
          : `starting with ${card.color}, then using any colors`;
      return [
        selected,
        game.comboReady
          ? 'Click the Sequence on the discard pile to play your run.'
          : `Select at least two consecutive numbers or Mimics, ${colors}.`,
        'Press Esc to cancel.',
      ]
        .filter(Boolean)
        .join(' ');
    }
    const instruction = game.comboReady
      ? card.type === 'sequence' && !companions.length
        ? card.color === 'all'
          ? 'Click the discard pile to play alone, or select a run of at least two consecutive cards.'
          : `Click the discard pile to play alone, or start a run with a ${card.color} number or Mimic.`
        : 'Click the discard pile to play.'
      : card.type === 'bomb'
        ? `Select one to three ${card.color} or Wild cards.`
        : 'Select a run of at least two consecutive cards in order.';
    return [
      selected,
      instruction,
      'Click the lead card again or press Esc to cancel.',
    ]
      .filter(Boolean)
      .join(' ');
  }

  if (game.isBombFinishPending) {
    return player.isUser
      ? 'Counter with any Bomb, or click the draw pile to let their Bomb win.'
      : `${player.name} can counter the final Bomb.`;
  }

  if (player.isUser && game.canPlayEchoBomb(player)) {
    if (game.echoBombCards(player, { fromDiscard: true }))
      return 'Select the exposed Bomb and a Bomb of each other color from your hand. Click the discard pile again to fuse them.';
    return 'You hold all four Bomb colors. Select one of each, then click the discard pile to fuse an Echo Bomb.';
  }

  if (player.isUser && game.echoSequencePending)
    return 'Click the replayed Sequence to build a run, or click the draw pile to pass.';

  if (player.isUser && game.discardRun(player))
    return 'Click the Sequence on the discard pile to build a run, or take your turn as usual.';

  if (player.isUser && game.drawnCard) {
    return 'Play the card you drew or another matching card, or click the draw pile to pass.';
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
    if (!game.drawableCount)
      return 'No cards available. Click the draw pile to pass.';
    return 'No matching card. Click the draw pile to draw a card.';
  }

  return count
    ? `${player.name} must ${game.drawableCount ? `draw ${count}` : 'pass'}.`
    : `${player.name} is taking a turn.`;
}
