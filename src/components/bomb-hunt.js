import { COLORS } from './deck.js';
import { handPoints, MATCH_RULES } from './match.js';
import { chanceInHand } from './opponent-memory.js';

// Read the live piles so a draw, refill, exchange, or undo needs no tracking hook.
export function locateBombs({ deck, players }) {
  const stock = [];
  const discard = [];
  const hands = [];
  for (const [index, card] of deck.drawPile.cards.entries()) {
    if (card.type === 'bomb')
      stock.push({
        color: card.color,
        depth: deck.drawPile.cards.length - index,
      });
  }
  for (const [index, card] of deck.discardPile.cards.entries()) {
    if (card.type === 'bomb')
      discard.push({
        color: card.color,
        depth: deck.discardPile.cards.length - index,
      });
  }
  for (const [seat, player] of players.entries()) {
    for (const [index, card] of player.hand.cards.entries()) {
      if (card.type === 'bomb') hands.push({ color: card.color, seat, index });
    }
  }
  return { stock, discard, hands };
}

export function bombHunt(game, player) {
  const { deck, players } = game.echo;
  const seat = players.indexOf(player);
  const locations = locateBombs(game.echo);
  const held = new Set(
    locations.hands.filter(bomb => bomb.seat === seat).map(bomb => bomb.color)
  );
  const missing = COLORS.filter(color => !held.has(color));
  const nextSeat = game.echo.nextSeat(seat);
  const rivalColors = new Set(
    locations.hands
      .filter(bomb => nextSeat !== seat && bomb.seat === nextSeat)
      .map(bomb => bomb.color)
  );
  const stockSize = deck.drawPile.cards.length;
  const recyclable = Math.max(0, deck.discardPile.cards.length - 1);
  const match = game.roundSetup?.publicState;
  const points = match?.standings[seat].points ?? Infinity;
  const handPointsNow = handPoints(player.hand.cards, match?.rules);
  const bombCost = match?.rules.actionPoints ?? MATCH_RULES.actionPoints;
  const carryLimit =
    match?.carryover === 'all' ? COLORS.length : (match?.carryover ?? 0);
  const opponents = players.filter(
    (other, index) =>
      other !== player && !other.departed && !match?.standings[index].eliminated
  );
  // A lone Bomb needs fuel unless a counter is available.
  const threatSize = other => {
    const size = other.hand.cards.length;
    if (
      size === 1 &&
      !game.armedBomb &&
      locations.hands.some(bomb => players[bomb.seat] === other)
    )
      return Infinity;
    return size;
  };
  const closest = Math.min(...opponents.map(threatSize));
  const underPressure = closest <= 2;
  const blocked = missing.some(
    color =>
      locations.discard.some(bomb => bomb.color === color) &&
      !locations.stock.some(bomb => bomb.color === color) &&
      !locations.hands.some(bomb => bomb.color === color)
  );
  const closeToRefill = stockSize <= game.startingCards.length * 0.37;
  const canSurviveBombs = held.size * bombCost < points;
  const canCarry = carryLimit >= 2 && held.size >= 2 && canSurviveBombs;
  const echoOnly = !match || opponents.length <= 1;
  const preferReset =
    blocked &&
    (echoOnly || closeToRefill || held.size === 3 || !canSurviveBombs);
  // Even in a larger game, don't take an ordinary finish that known Bomb
  // penalties alone would turn into a championship.
  const canFinish =
    !echoOnly &&
    blocked &&
    !closeToRefill &&
    ((!preferReset && !canCarry) || (underPressure && !canSurviveBombs)) &&
    match.standings.some(
      other =>
        other.seat !== seat &&
        !other.eliminated &&
        !players[other.seat].departed &&
        other.points >
          bombCost *
            locations.hands.filter(bomb => bomb.seat === other.seat).length
    );
  const canImproveCarry = gain =>
    !echoOnly &&
    carryLimit >= 2 &&
    held.size + gain >= 2 &&
    carryLimit > held.size &&
    (held.size + gain) * bombCost < points;
  const recycledCopies = color =>
    locations.discard.filter(bomb => bomb.depth > 1 && bomb.color === color)
      .length;
  const drawProgress = (count, colors = missing, offset = 0) =>
    colors.reduce((total, color) => {
      if (
        locations.stock.some(
          bomb =>
            bomb.color === color &&
            bomb.depth > offset &&
            bomb.depth <= offset + count
        )
      )
        return total + 1;
      const refillDraws = Math.max(
        0,
        offset + count - Math.max(offset, stockSize)
      );
      return (
        total + chanceInHand(recycledCopies(color), recyclable, refillDraws)
      );
    }, 0);
  return {
    held,
    missing,
    completesOnDraw:
      missing.length > 0 &&
      missing.every(
        color =>
          game.exposedEchoBomb?.color === color ||
          locations.stock.some(bomb => bomb.depth === 1 && bomb.color === color)
      ),
    rivalColors,
    missingColorHeldByNext:
      missing.length === 1 && rivalColors.has(missing[0]) ? missing[0] : null,
    points,
    handPointsNow,
    underPressure,
    closest,
    nextThreat: threatSize(players[nextSeat] ?? player),
    blocked,
    preferReset,
    echoOnly,
    canFinish,
    canCarry,
    canSurviveBombs,
    canImproveCarry,
    drawProgress,
  };
}

export function declineDemolitionShield(game, player, penalty) {
  const hunt = bombHunt(game, player);
  if (player.hand.cards.length === 1 && !hunt.canFinish) return true;
  // A Shield would cover the fourth color just exposed by a counter.
  if (
    hunt.missing.length === 1 &&
    game.exposedEchoBomb?.color === hunt.missing[0]
  )
    return true;
  const count = Math.min(game.limitDraw(penalty), game.echo.deck.drawableCount);
  if (!count || !hunt.missing.length) return false;
  const trap = game.trap === 1 ? game.rules.trapPenalty : 0;
  const total = count + game.limitDraw(trap, count);
  const gain = hunt.drawProgress(total);
  if (gain === hunt.missing.length) return true;
  if (hunt.underPressure) return gain >= 1 && hunt.canImproveCarry(gain);
  if (hunt.preferReset) return true;
  return (
    gain > 0 && (hunt.echoOnly || hunt.handPointsNow + 6 * total < hunt.points)
  );
}
