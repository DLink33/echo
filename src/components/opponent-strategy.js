import { COLORS } from './deck.js';
import {
  bestCompanions,
  bombDrawPenalty,
  canAddCompanion,
  numberTotal,
  sequenceAssignments,
} from './expansion-cards.js';

export const COMPUTER_LEVELS = ['dumb', 'easy', 'medium', 'hard'];

// Values are in roughly the same units as shedding one card. Prefer spending
// a number and keeping a flexible answer when two plays do similar things.
const keepValue = {
  number: 0,
  mimic: 0.7,
  reverse: 0.4,
  skip: 0.6,
  draw2: 0.9,
  shield: 1.1,
  sequence: 0.8,
  bomb: 0.8,
  echo: 0.8,
  powerSurge: 0.5,
  wild: 1.3,
  wild4: 1.8,
  draw7: 1.4,
  refresh: 1.1,
  battle: 1.2,
  hotPotato: 1,
};
const value = card => keepValue[card.type] ?? 0;
const activeColor = card => (card?.color !== 'all' ? card?.color : null);

function bestChoice(options, score, lowest = false) {
  let best = options[0];
  let bestScore = -Infinity;
  for (const option of options) {
    const rating = score(option) * (lowest ? -1 : 1);
    if (rating > bestScore) {
      best = option;
      bestScore = rating;
    }
  }
  return best;
}

function companionOptions(card, hand, counter) {
  if (card.type === 'bomb' && !counter) {
    const fuel = hand
      .filter(item => canAddCompanion(card, [], item))
      .sort((a, b) => value(a) - value(b));
    return [fuel.slice(0, 3), fuel.slice(0, 1), fuel.slice(-1)].filter(
      group => group.length
    );
  }
  if (card.type === 'sequence') {
    const run = bestCompanions(card, hand);
    const options = [[]];
    if (run.length >= 2) {
      options.push(run);
      if (canAddCompanion(card, [], run.at(-1)))
        options.push([...run].reverse());
      if (run.length > 2) options.push(run.slice(0, 2));
    }
    return options;
  }
  return [[]];
}

// Future value of holding a Sequence plus pieces that can form a run.
// Score each rank at most once; two copies of a seven cannot form 7, 7.
function sequencePotential(hand) {
  let best = 0;
  const numbers = hand.filter(card => card.type === 'number');
  const ranks = new Set(numbers.map(card => card.value));
  for (const color of new Set(
    hand.filter(c => c.type === 'sequence').map(c => c.color)
  )) {
    const starts =
      color === 'all'
        ? ranks
        : new Set(
            numbers.filter(card => card.color === color).map(card => card.value)
          );
    let potential = 0;
    for (const rank of ranks) {
      if (ranks.has(rank + 1) && (starts.has(rank) || starts.has(rank + 1)))
        potential += 1.5;
      else if (
        ranks.has(rank + 2) &&
        (starts.has(rank) || starts.has(rank + 2))
      )
        potential += 0.5;
    }
    best = Math.max(best, potential);
  }
  return Math.min(5, best);
}

function colorScore(context, hand, color) {
  const inHand = hand.filter(card => card.color === color).length;
  if (!context.odds) return inHand;
  return (
    inHand +
    2 * context.memory.weaknessAt(context.next, color) -
    context.odds.colorShare(color)
  );
}

// Used for an opening Wild and for Hand Refresh, whose new hand is only
// known after the exchange. Use the same policy as a Wild played on turn.
export function chooseOpponentColor(game, player) {
  const hand = player.hand.cards;
  const memory = game.opponentMemory;
  const seat = game.echo.players.indexOf(player);
  const context = {
    next: game.echo.players[game.echo.nextSeat(seat)],
    memory,
    odds:
      player.difficulty === 'hard'
        ? memory.unseen(hand, game.echo.deck.discardPile.cards)
        : null,
  };
  return bestChoice(
    COLORS,
    color => colorScore(context, hand, color),
    player.difficulty === 'dumb'
  );
}

// In a duel, a Skip, Reverse or unanswered draw penalty gives us the next
// play. Treat a legal finish on that turn differently from a speculative one.
function duelFollowUp(context, hand, effect, color, symbol) {
  const skipsOpponent = ['skip', 'reverse', 'draw2', 'wild4', 'draw7'].includes(
    effect.type
  );
  if (!context.odds || context.seats !== 2 || !hand.length || !skipsOpponent)
    return 0;

  const blocked = context.odds.shieldChance(context.nextSize, color);
  if (hand.length === 1) {
    const [last] = hand;
    const legalFinish =
      last.color === 'all'
        ? !['refresh', 'battle'].includes(last.type)
        : last.type !== 'bomb' &&
          (last.color === color ||
            (last.type === 'mimic' && /^\d$/.test(symbol)) ||
            (effect.color !== 'all' &&
              last.symbol === symbol &&
              !['shield', 'sequence'].includes(last.type)));
    if (legalFinish) return 100 * (1 - blocked);
  }
  const hasFollowUp = hand.some(
    card =>
      card.color === 'all' || (card.color === color && card.type !== 'bomb')
  );
  return hasFollowUp ? 2.5 * (1 - blocked) : 0;
}

function evaluate(game, context, card, companions) {
  const { player, next, nextSize, hand, odds, multiplier, dumb } = context;
  const rest = hand.filter(item => item !== card && !companions.includes(item));
  const removed = hand.length - rest.length;
  const effect = (card.type === 'echo' && context.echoSource) || card;
  const last =
    card.type === 'sequence' && companions.length ? companions.at(-1) : effect;
  let mimicRank;
  let symbol = last.symbol;
  if (last.type === 'mimic') {
    const choices = companions.length
      ? [...sequenceAssignments(companions)].map(ranks => ranks.at(-1))
      : game.mimicChoices(card, context.top);
    mimicRank = bestChoice(
      choices,
      n => rest.filter(c => c.type === 'number' && c.value === n).length,
      dumb
    );
    symbol = String(mimicRank);
  }
  const color =
    activeColor(last) ??
    bestChoice(
      COLORS,
      c =>
        colorScore(context, rest, c) +
        duelFollowUp(context, rest, effect, c, symbol),
      dumb
    );
  let score =
    removed * 2 -
    (card === context.top ? 0 : value(card)) -
    companions.reduce((sum, c) => sum + value(c), 0);
  score +=
    sequencePotential(rest) +
    Math.min(4, colorScore(context, rest, color)) * 0.45;
  if (odds) {
    score += duelFollowUp(context, rest, effect, color, symbol);
    if (companions.length) score += 0.8 * companions.length;
    if (card.color === 'all' && last.color === 'all' && nextSize > 2) {
      // Save color control if the Wild leaves us with little to play in that color.
      score -= Math.max(0, 2 - rest.filter(c => c.color === color).length);
    }
  }
  const threat = nextSize <= 2 ? 2.5 : 0.55;
  const exposed = player !== next;
  const blockChance = odds && exposed ? odds.shieldChance(nextSize, color) : 0;
  const attack = exposed ? threat * (1 - blockChance) : 0;
  const bombRisk = odds && exposed ? odds.bombChance(nextSize) : 0.2;
  const finishing = rest.length === 0;
  const { rules } = game;
  const potatoPenalty = game.hotPotato === 1 ? rules.hotPotatoPenalty : 0;
  let finishValue = 1000;

  switch (effect.type) {
    case 'skip':
      score += attack + Math.min(multiplier, context.seats - 1) * 0.6;
      break;
    case 'reverse': {
      const previous =
        game.echo.players[
          game.echo.nextSeat(game.echo.currentPlayer, !game.echo.direction)
        ];
      if (context.seats === 2) score += attack;
      else if (exposed)
        score += threat - (previous.hand.cards.length <= 2 ? 2.5 : 0.55);
      break;
    }
    case 'draw2':
    case 'wild4':
      score +=
        attack *
        Math.min(
          10,
          game.limitDraw(rules[effect.type] * multiplier + potatoPenalty)
        ) *
        0.65;
      break;
    case 'draw7':
      score += attack;
      if (nextSize < rules.drawTarget)
        score +=
          attack *
          game.limitDraw(
            rules.drawTarget - nextSize + potatoPenalty * multiplier
          ) *
          0.6;
      break;
    case 'battle': {
      if (!exposed) break;
      const expected = nextSize * context.meanPoints;
      const advantage =
        (numberTotal(rest) - expected) / (2 + Math.sqrt(nextSize) * 2.5);
      score +=
        Math.tanh(advantage) *
        (rules.battlePenalty + potatoPenalty) *
        Math.min(3, multiplier) *
        (advantage > 0 ? attack : 1);
      // An empty hand can only tie or lose; a penalty can prevent going out.
      if (finishing) finishValue = Math.max(0, 6 - nextSize * 2);
      break;
    }
    case 'bomb':
      if (game.canCounterBomb(player)) {
        if (game.pendingBomb === player) {
          score -= game.armedBomb.penalty * multiplier + potatoPenalty;
        } else {
          score += game.isBombFinishPending
            ? 200
            : (game.armedBomb.penalty * 2 * multiplier) / 3 + potatoPenalty;
        }
      }
      score -= bombRisk * bombDrawPenalty(companions.length, rules.bombPerFuel);
      if (finishing) finishValue = bombRisk === 0 ? 1000 : 20 * (1 - bombRisk);
      if (game.pendingBomb === player && game.echo.deck.drawableCount)
        finishValue = 0;
      break;
    case 'refresh':
      finishValue = 0;
      // Refresh replaces resources, including valuable Wilds and almost-complete runs.
      score -=
        rest.reduce((sum, c) => sum + value(c), 0) * 0.35 +
        sequencePotential(rest) +
        potatoPenalty * multiplier;
      break;
    case 'powerSurge':
      score += rest.some(c =>
        ['draw2', 'skip', 'wild4', 'battle'].includes(c.type)
      )
        ? 0.9
        : -0.7;
      if (nextSize <= 2) score -= 1;
      break;
    case 'shield':
      score += game.hotPotato === 1 ? 1.4 * multiplier : -0.5;
      break;
    case 'hotPotato':
      if (game.hotPotato === 1) score += 0.5 * multiplier;
      break;
  }
  if (finishing) score += finishValue;
  return {
    card,
    companions,
    color,
    mimicRank,
    rest,
    score,
    discard: { color, symbol, card: last },
    effect: effect.type,
  };
}

// Project continuations across the next two own turns. Opponents may change
// the discard, so a follow-up in the same color is discounted; a repeated
// turn after a Skip or Reverse has no such uncertainty.
function continuation(hand, { color, symbol, card: topCard }, depth, certain) {
  if (!hand.length || !depth) return 0;
  const options = [];
  const seen = new Set();
  for (const card of hand) {
    const key = card.color + card.symbol;
    if (seen.has(key)) continue;
    seen.add(key);
    const sameColor = card.color === color;
    let matchesSymbol = card.symbol === symbol;
    if (card.type === 'sequence') matchesSymbol = topCard.type === 'sequence';
    if (card.type === 'shield')
      matchesSymbol = topCard.type === 'shield' && topCard.color !== 'all';
    if (
      card.color !== 'all' &&
      !sameColor &&
      !matchesSymbol &&
      !(card.type === 'mimic' && /^\d$/.test(symbol))
    )
      continue;
    let group = [];
    if (card.type === 'bomb' || card.type === 'sequence') {
      group = bestCompanions(card, hand);
      if (!group.length && card.type === 'bomb') continue;
    }
    const rest = hand.filter(c => c !== card && !group.includes(c));
    const last = card.type === 'sequence' && group.length ? group.at(-1) : card;
    const nextColor =
      activeColor(last) ??
      bestChoice(COLORS, c => rest.filter(x => x.color === c).length);
    let gain = 1 + group.length - value(card) * 0.2;
    if (!rest.length && !['refresh', 'battle'].includes(card.type)) gain += 5;
    const likelihood =
      certain || card.color === 'all' ? 1 : sameColor ? 0.65 : 0.25;
    options.push({
      rest,
      discard: { color: nextColor, symbol: last.symbol, card: last },
      gain: gain * likelihood,
    });
  }
  options.sort((a, b) => b.gain - a.gain);
  let best = 0;
  for (const option of options.slice(0, 3)) {
    best = Math.max(
      best,
      option.gain +
        0.5 * continuation(option.rest, option.discard, depth - 1, false)
    );
  }
  return best;
}

export function chooseOpponentMove(game, player, difficulty) {
  const hand = player.hand.cards;
  const playable = hand.filter(card => game.canPlayCard(player, card));
  const discardRun = game.discardRun(player);
  if (
    (!playable.length && !discardRun) ||
    (game.isBombFinishPending && difficulty === 'dumb')
  )
    return { card: null };
  // Preserve Easy's ordering as the tie breaker for equally valued plays.
  const priority = card => {
    if (card.type === 'bomb' && game.canCounterBomb(player)) return 0;
    if (card.type === 'sequence' || card.type === 'bomb') return 1;
    return card.color === 'all' ? 3 : 2;
  };
  playable.sort((a, b) => priority(a) - priority(b));
  if (difficulty === 'easy') {
    if (discardRun) {
      const lead = playable[0];
      const handPlaySize =
        lead && game.usesCompanions(player, lead)
          ? 1 + bestCompanions(lead, hand).length
          : 1;
      if (discardRun.companions.length >= handPlaySize) return discardRun;
    }
    return { card: playable[0] };
  }

  const { deck, players, nextPlayer } = game.echo;
  const next = players[nextPlayer];
  const hard = difficulty === 'hard';
  const dumb = difficulty === 'dumb';
  const odds = hard
    ? game.opponentMemory.unseen(hand, deck.discardPile.cards)
    : null;
  const context = {
    player,
    hand,
    next,
    nextSize: next?.hand.cards.length ?? 0,
    dumb,
    odds,
    seats: players.filter(p => p.hand.cards.length).length,
    memory: game.opponentMemory,
    meanPoints: odds?.meanPoints ?? game.opponentMemory.averagePoints,
    top: deck.discardPile.cards.at(-1),
    echoSource: playable.some(card => card.type === 'echo')
      ? game.getEchoSource()
      : null,
    multiplier: game.powerSurge?.multiplier ?? 1,
  };
  const moves = [];
  if (discardRun) {
    const { card, companions } = discardRun;
    moves.push(evaluate(game, context, card, companions));
    moves.push(evaluate(game, context, card, [...companions].reverse()));
  }
  const seen = new Set();
  for (const card of playable) {
    const key = card.color + card.symbol;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const companions of companionOptions(
      card,
      hand,
      game.canCounterBomb(player)
    )) {
      moves.push(evaluate(game, context, card, companions));
    }
  }
  moves.sort((a, b) => (dumb ? a.score - b.score : b.score - a.score));
  let best = moves[0];
  if (!best) return { card: null };
  if (hard && best.score < 900) {
    const finalists = moves.slice(0, 6);
    for (const move of finalists) {
      const retainedTurn =
        game.turnAfterPlay(move.effect, context.multiplier).seat ===
        game.echo.currentPlayer;
      if (move.effect !== 'refresh')
        move.score +=
          0.65 * continuation(move.rest, move.discard, 2, retainedTurn);
    }
    best = bestChoice(finalists, m => m.score);
  }
  if (!game.isBombFinishPending && game.canDraw(player)) {
    const triggersPotato = game.hotPotato === 1 && !game.drawnCard;
    const drawScore =
      (game.drawnCard ? 0 : -1.5) -
      (triggersPotato ? game.rules.hotPotatoPenalty * context.multiplier : 0);
    if (
      (hard && best.score < drawScore) ||
      (dumb && !best.rest.length && best.score > 10) ||
      (dumb && triggersPotato && drawScore < best.score)
    )
      return { card: null };
  }
  // Computer Refresh chooses its color from the replacement hand.
  const { card, companions, color, mimicRank, effect } = best;
  return {
    card,
    companions,
    color: effect === 'refresh' ? undefined : color,
    mimicRank,
  };
}
