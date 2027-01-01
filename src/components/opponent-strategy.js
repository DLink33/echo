import { handCardPoints } from './match.js';
import { COLORS } from './deck.js';
import {
  bestCompanions,
  bombDrawPenalty,
  canAddCompanion,
  numberTotal,
  sequenceAssignments,
} from './expansion-cards.js';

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
  trap: 1,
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
      player.difficulty === 'strategist'
        ? memory.unseen(
            hand,
            game.echo.deck.publicDiscards ?? game.echo.deck.discardPile.cards
          )
        : null,
  };
  return bestChoice(
    COLORS,
    color => colorScore(context, hand, color),
    player.difficulty === 'dumb'
  );
}

// Value a legal finish when the attack lets this player go again.
function extraTurnFollowUp(context, hand, effect, color, symbol) {
  const reverses = effect.type === 'reverse';
  const keepsTurn =
    context.seats === 2
      ? ['skip', 'reverse', 'draw2', 'wild4', 'draw7'].includes(effect.type)
      : reverses && context.multiplier > 1;
  if (!context.odds || !hand.length || !keepsTurn) return 0;

  const targetSize = reverses ? context.reverseTargetSize : context.nextSize;
  const blocked = context.odds.shieldChance(targetSize, color);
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
  const followUp =
    card === context.echoRun?.card ? context.echoRun.followUp : null;
  const playedWithLead = followUp ?? companions;
  const rest = hand.filter(
    item => item !== card && !playedWithLead.includes(item)
  );
  const removed = hand.length - rest.length;
  const effect = (card.type === 'echo' && context.echoSource) || card;
  const last =
    effect.type === 'sequence' && playedWithLead.length
      ? playedWithLead.at(-1)
      : effect;
  let mimicRank;
  let symbol = last.symbol;
  if (last.type === 'mimic') {
    const choices = playedWithLead.length
      ? [...sequenceAssignments(playedWithLead)].map(ranks => ranks.at(-1))
      : game.mimicChoices(card, context.top);
    // A replayed run uses the pending turn's default Mimic assignment.
    mimicRank = followUp
      ? choices[0]
      : bestChoice(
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
        extraTurnFollowUp(context, rest, effect, c, symbol),
      dumb
    );
  let score =
    removed * 2 -
    (card === context.top ? 0 : value(card)) -
    playedWithLead.reduce((sum, c) => sum + value(c), 0);
  score +=
    sequencePotential(rest) +
    Math.min(4, colorScore(context, rest, color)) * 0.45;
  if (odds) {
    score += extraTurnFollowUp(context, rest, effect, color, symbol);
    score += 0.8 * playedWithLead.length;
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
  const trapPenalty = game.trap === 1 ? rules.trapPenalty : 0;
  let finishValue = 1000;

  switch (effect.type) {
    case 'skip':
      score += attack + Math.min(multiplier, context.seats - 1) * 0.6;
      break;
    case 'reverse': {
      const targetThreat = context.reverseTargetSize <= 2 ? 2.5 : 0.55;
      if (context.seats === 2) score += attack;
      else if (multiplier > 1) {
        const shieldChance =
          odds?.shieldChance(context.reverseTargetSize, color) ?? 0;
        score += (1 + targetThreat) * (1 - shieldChance);
      } else if (exposed) score += threat - targetThreat;
      break;
    }
    case 'draw2':
    case 'wild4':
      score +=
        attack *
        Math.min(
          10,
          game.limitDraw(rules[effect.type] * multiplier + trapPenalty)
        ) *
        0.65;
      break;
    case 'draw7':
      score += attack;
      if (nextSize < rules.drawTarget)
        score +=
          attack *
          game.limitDraw(
            (rules.drawTarget - nextSize) * multiplier + trapPenalty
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
        (rules.battlePenalty + trapPenalty) *
        Math.min(3, multiplier) *
        (advantage > 0 ? attack : 1);
      break;
    }
    case 'bomb':
      if (game.canCounterBomb(player)) {
        if (game.pendingBomb === player) {
          score -= game.armedBomb.penalty * multiplier + trapPenalty;
        } else {
          score += game.isBombFinishPending
            ? 200
            : (game.armedBomb.penalty * 2 * multiplier) / 3 + trapPenalty;
        }
      }
      score -= bombRisk * bombDrawPenalty(companions.length, rules.bombPerFuel);
      if (finishing) finishValue = bombRisk === 0 ? 1000 : 20 * (1 - bombRisk);
      if (game.pendingBomb === player && game.echo.deck.drawableCount)
        finishValue = 0;
      break;
    case 'refresh':
      // Refresh replaces resources, including valuable Wilds and almost-complete runs.
      score -=
        rest.reduce((sum, c) => sum + value(c), 0) * 0.35 +
        sequencePotential(rest) +
        trapPenalty * multiplier;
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
      score += game.trap === 1 ? 1.4 * multiplier : -0.5;
      break;
    case 'trap':
      if (game.trap === 1) score += 0.5 * multiplier;
      break;
  }
  if (finishing) score += finishValue;
  return {
    card,
    companions,
    color,
    mimicRank: followUp ? undefined : mimicRank,
    rest,
    score,
    discard: { color, symbol, card: last },
    effect: effect.type,
  };
}

function bombColors(cards) {
  return new Set(
    cards.filter(card => card.type === 'bomb').map(card => card.color)
  );
}

function penalty(cards, rules) {
  return cards.reduce((sum, card) => sum + handCardPoints(card, rules), 0);
}

export function chooseCarryover(
  hand,
  limit,
  personality,
  standings,
  seat,
  rules
) {
  if (personality === 'demolition')
    return COLORS.map(color =>
      hand.find(card => card.type === 'bomb' && card.color === color)
    )
      .filter(Boolean)
      .slice(0, limit)
      .map(card => card.id);

  const kept = [];
  const own = standings[seat].points;
  const strongestOpponent = Math.max(
    0,
    ...standings
      .filter(entry => entry.seat !== seat && !entry.eliminated)
      .map(entry => entry.points)
  );
  const strategist = personality === 'strategist';

  function rate(card) {
    const candidate = [...kept, card];
    const colors = bombColors(kept);
    const addedColor = card.type === 'bomb' && !colors.has(card.color);
    if (personality === 'dumb') return 1 - value(card);
    if (
      personality === 'collector' &&
      ['sequence', 'mimic'].includes(card.type)
    )
      return 3;
    if (personality === 'bully' && attackPriority.has(card.type)) return 3;
    if (!strategist)
      return value(card) - (kept.length >= rules.handSize ? 1.1 : 0.15);
    const points = penalty(candidate, rules);
    const optionValue =
      value(card) +
      (sequencePotential(candidate) - sequencePotential(kept)) * 0.45 +
      (addedColor ? 0.8 + 0.5 * colors.size : 0);
    const extraHandCost = kept.length >= rules.handSize ? 1.45 : 0.4;
    const drawCost =
      kept.length < rules.handSize && colors.size >= 2 && !addedColor
        ? 0.95
        : 0;
    const risk = Math.min(2.5, points / Math.max(1, own));
    const comeback = own * 2 < strongestOpponent && addedColor ? 0.7 : 0;
    return optionValue - extraHandCost - drawCost - risk + comeback;
  }

  const available = [...hand];
  while (kept.length < limit && available.length) {
    const next = bestChoice(available, rate);
    if (rate(next) <= 0) break;
    kept.push(next);
    available.splice(available.indexOf(next), 1);
  }
  return kept.map(card => card.id);
}

function strategicMatchMove(game, context, move) {
  const { match, player, strategist } = context;
  if (!match || !move.rest.length) return 0;
  const { standings, carryover, rules } = match;
  const { players, currentPlayer, nextPlayer } = game.echo;
  const own = standings[currentPlayer].points;
  const restPoints = penalty(move.rest, rules);
  const removedPoints = penalty(context.hand, rules) - restPoints;
  const closest = Math.min(
    ...players
      .filter((other, seat) => other !== player && !standings[seat].eliminated)
      .map(other => other.hand.cards.length)
  );
  const pressure = closest <= 2 ? 0.36 : 0.13;
  const danger = restPoints >= own ? 2 + (closest <= 2 ? 5 : 0) : 0;
  const colors = bombColors(move.rest).size;
  const progress = colors === 3 ? 3 : colors === 2 ? 1 : 0;
  let score = removedPoints * pressure - danger;
  score += progress * (carryover ? 1.5 : 1);

  if (strategist) {
    const opponent = standings[nextPlayer];
    const leader = Math.max(
      ...standings
        .filter(entry => entry.seat !== currentPlayer && !entry.eliminated)
        .map(entry => entry.points)
    );
    if (leader > 2 * own) score += progress * 1.4;
    if (
      opponent &&
      opponent.points <= 30 &&
      ['wild4', 'draw2', 'draw7', 'battle', 'bomb'].includes(move.effect)
    )
      score += (31 - opponent.points) / 18;
  }
  return score;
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

const attackPriority = new Map([
  ['draw7', 8],
  ['wild4', 7],
  ['draw2', 6],
  ['skip', 5],
  ['battle', 4],
  ['bomb', 3],
  ['trap', 2],
  ['powerSurge', 1],
]);

function responseScore(game, context, move) {
  if (!move.rest.length) return 0;
  const { odds, multiplier, memory } = context;
  const { seat } = game.turnAfterPlay(move.effect, multiplier);
  const responder = game.echo.players[seat];
  const size = responder?.hand.cards.length;
  let score = 0;
  // A Shield retained through an opponent's turn can avert a full penalty.
  for (const card of [move.card, ...move.companions]) {
    if (card === context.top) continue;
    if (card.type === 'shield' && game.trap !== 1) score -= 4;
    if (card.type === 'draw7' && context.nextSize > 4) score -= 4;
    if (card.color === 'all' && context.nextSize > 2) score -= 2;
  }
  if (
    move.effect === 'battle' &&
    numberTotal(move.rest) < context.nextSize * context.meanPoints
  )
    score -= 5;
  if (move.effect === 'bomb' && !game.pendingBomb)
    score -= odds.bombChance(context.nextSize) * move.companions.length * 3;
  if (responder === context.player) {
    const block = odds.shieldChance(context.nextSize, move.color);
    score += 1.5 * (1 - block);
  } else if (size && size <= 3) {
    // A pass is weak evidence that the responder cannot follow this color.
    const risk =
      odds.colorShare(move.color) /
      (1 + memory.weaknessAt(responder, move.color));
    score -= (4 - size) * risk;
  }
  // Avoid stranding a lone Bomb without fuel or spending the last flexible finish.
  if (move.rest.length === 1) {
    const [last] = move.rest;
    if (last.type === 'bomb') score -= 5;
    if (last.color === 'all') score += 2;
  }
  return score;
}

const DEADLOCK_ACTIONS = 300;

function chooseSurvivalMove(context, moves, points) {
  const { match } = context;
  const keepLimit =
    match?.carryover === 'all' ? Infinity : (match?.carryover ?? 0);
  return bestChoice(moves, move => {
    const restPoints = penalty(move.rest, match?.rules);
    const refresh = move.effect === 'refresh';
    // Prefer shedding known points over exchanging a hand when elimination is close.
    const risk = restPoints >= points ? 12 + restPoints - points : 0;
    const retained = refresh
      ? 0
      : Math.min(keepLimit, bombColors(move.rest).size);
    return move.score - restPoints * 0.65 - risk - (refresh ? 3 : 0) + retained;
  });
}

function chooseBombHuntMove(game, context, moves) {
  const { hand, player, nextSize, multiplier, match } = context;
  const held = bombColors(hand);
  const preserving = moves.filter(
    move =>
      move.rest.length &&
      (move.effect === 'refresh'
        ? held.size === 0
        : bombColors(move.rest).size === held.size)
  );
  if (game.isBombFinishPending) return preserving[0] ?? moves[0];

  const { deck, players, currentPlayer } = game.echo;
  const stockSize = deck.drawPile.cards.length;
  const opponents = players.filter(
    other => other !== player && !other.departed
  );
  const outlook = game.opponentMemory.bombOutlook(hand, deck.publicDiscards, {
    stockSize,
    opponentSize: opponents.reduce(
      (count, other) => count + other.hand.cards.length,
      0
    ),
    recyclable: deck.drawableCount - stockSize,
    top: deck.discardPile.cards.at(-1),
  });
  const missing = COLORS.filter(color => !held.has(color)).map(outlook);
  const blocked = missing.some(color => color.blocked);
  const closeToGoingOut = opponents.some(
    other => other.hand.cards.length > 0 && other.hand.cards.length <= 2
  );
  // There is little time to wait for another player to discard a missing Bomb.
  const unlikely =
    closeToGoingOut &&
    missing.some(
      ({ stockChance, opponentChance }) =>
        stockChance <= 0.15 && opponentChance > stockChance
    );
  const points = match?.standings[currentPlayer].points ?? Infinity;
  if (blocked || unlikely || penalty(hand, match?.rules) >= points)
    return chooseSurvivalMove(context, moves, points);

  // Break a deadlock when rival collectors have locked up missing colors.
  if (game.computerActions >= DEADLOCK_ACTIONS) {
    const exchange = moves.find(
      move => move.effect === 'refresh' && move.rest.length
    );
    if (exchange) return exchange;
  }
  if (!game.canDraw(player))
    return preserving[0] ?? moves.find(move => move.rest.length) ?? moves[0];

  if (nextSize <= 2) {
    const delayFinish = preserving.find(move =>
      ['skip', 'draw2', 'wild4', 'draw7'].includes(move.effect)
    );
    if (delayFinish) return delayFinish;
    const shedRun = preserving.find(
      move => move.card === context.echoRun?.card
    );
    if (shedRun) return shedRun;
  }

  if (!game.drawnCard && game.echo.deck.drawableCount) {
    return preserving.find(
      move =>
        (move.effect === 'refresh' && move.rest.length >= 3) ||
        (['reverse', 'skip'].includes(move.effect) &&
          game.turnAfterPlay(move.effect, multiplier).seat ===
            game.echo.currentPlayer)
    );
  }
  return preserving[0];
}

function bullyMove(game, hand, playable, echoSource) {
  const targetSize = game.echo.players[game.echo.nextPlayer]?.hand.cards.length;
  const aggression = card => {
    const type = card.type === 'echo' ? echoSource?.type : card.type;
    if (type === 'draw7' && targetSize >= game.rules.drawTarget) return 1;
    if (
      type === 'powerSurge' &&
      targetSize > 2 &&
      hand.some(item => ['draw2', 'wild4', 'skip'].includes(item.type))
    )
      return 9;
    return attackPriority.get(type) ?? 0;
  };
  const attack = bestChoice(playable, aggression);
  if (attack && aggression(attack)) return { card: attack };
}

function collectorMove(game, player, playable, discardRun, echoRun) {
  const hand = player.hand.cards;
  const run = playable
    .filter(card => card.type === 'sequence')
    .map(card => ({ card, companions: bestCompanions(card, hand) }));
  if (discardRun) run.push(discardRun);
  const longest = bestChoice(run, option => option.companions.length);
  const replay =
    echoRun && echoRun.followUp.length > (longest?.companions.length ?? 0);
  const companionCount = replay
    ? echoRun.followUp.length
    : (longest?.companions.length ?? 0);
  const state = game.roundSetup?.publicState;
  const atRisk =
    state &&
    penalty(hand, state.rules) >=
      state.standings[game.echo.currentPlayer].points;
  const pressure =
    atRisk ||
    game.echo.players.some(
      other =>
        other !== player &&
        other.hand.cards.length > 0 &&
        other.hand.cards.length <= 2
    );
  if (
    companionCount >= 2 &&
    (pressure ||
      companionCount >= 3 ||
      companionCount + Number(replay || longest !== discardRun) === hand.length)
  )
    return replay ? { card: echoRun.card } : longest;
  if (!pressure && hand.some(card => card.type === 'sequence')) {
    const spare = playable.find(
      card =>
        !['sequence', 'mimic', 'refresh', 'bomb', 'number', 'echo'].includes(
          card.type
        )
    );
    if (spare) return { card: spare };
    const freeNumber = playable.find(
      card =>
        card.type === 'number' &&
        !hand.some(
          other =>
            other.type === 'number' && Math.abs(other.value - card.value) === 1
        )
    );
    if (freeNumber) return { card: freeNumber };
    if (hand.length < 10 && game.canDraw(player)) return { card: null };
  }
}

export function chooseOpponentMove(game, player, personality) {
  // A table of players avoiding victory must eventually stumble into a finish.
  if (personality === 'dumb' && game.computerActions >= DEADLOCK_ACTIONS)
    personality = 'ethical';
  const hand = player.hand.cards;
  const playable = hand.filter(card => game.canPlayCard(player, card));
  const discardRun = game.discardRun(player);
  if (game.echoSequencePending) return discardRun ?? { card: null };
  if (
    (!playable.length && !discardRun) ||
    (game.isBombFinishPending && personality === 'dumb')
  )
    return { card: null };
  const lastCardSelfCounter =
    playable[0]?.type === 'bomb' &&
    game.pendingBomb === player &&
    game.echo.deck.drawableCount;
  if (
    hand.length === 1 &&
    playable.length &&
    personality !== 'demolition' &&
    !(lastCardSelfCounter && personality === 'strategist')
  )
    return {
      card: personality === 'dumb' && game.canDraw(player) ? null : playable[0],
    };
  // Preserve Ethical's ordering as the tie breaker for equally valued plays.
  const priority = card => {
    if (card.type === 'bomb' && game.canCounterBomb(player)) return 0;
    if (card.type === 'sequence' || card.type === 'bomb') return 1;
    return card.color === 'all' ? 3 : 2;
  };
  playable.sort((a, b) => priority(a) - priority(b));
  const echoCard = playable.find(card => card.type === 'echo');
  const echoSource = echoCard ? game.getEchoSource() : null;
  const followUp =
    echoSource?.type === 'sequence' ? bestCompanions(echoSource, hand) : [];
  const echoRun = followUp.length ? { card: echoCard, followUp } : null;
  const usesCardPriority = ['ethical', 'bully', 'collector'].includes(
    personality
  );
  if (usesCardPriority && echoRun && followUp.length + 1 === hand.length)
    return { card: echoCard };
  if (!game.isBombFinishPending) {
    if (personality === 'bully') {
      const attack = bullyMove(game, hand, playable, echoSource);
      if (attack) return attack;
    }
    if (personality === 'collector') {
      const combo = collectorMove(game, player, playable, discardRun, echoRun);
      if (combo) return combo;
    }
  }
  if (usesCardPriority) {
    if (discardRun || echoRun) {
      const lead = playable[0];
      const handPlaySize =
        lead && game.usesCompanions(player, lead)
          ? 1 + bestCompanions(lead, hand).length
          : 1;
      const discardSize = discardRun?.companions.length ?? 0;
      if (echoRun && followUp.length + 1 > Math.max(discardSize, handPlaySize))
        return { card: echoCard };
      if (discardSize >= handPlaySize) return discardRun;
    }
    return { card: playable[0] };
  }

  const { deck, players, nextPlayer, currentPlayer, direction } = game.echo;
  const next = players[nextPlayer];
  const reverseTarget = players[game.echo.nextSeat(currentPlayer, !direction)];
  const strategist = personality === 'strategist';
  const dumb = personality === 'dumb';
  const odds = strategist
    ? game.opponentMemory.unseen(
        hand,
        deck.publicDiscards ?? deck.discardPile.cards
      )
    : null;
  const context = {
    player,
    hand,
    next,
    nextSize: next?.hand.cards.length ?? 0,
    reverseTargetSize: reverseTarget?.hand.cards.length ?? 0,
    strategist,
    match: !dumb ? game.roundSetup?.publicState : null,
    dumb,
    odds,
    seats: players.filter(p => p.hand.cards.length).length,
    memory: game.opponentMemory,
    meanPoints: odds?.meanPoints ?? game.opponentMemory.averagePoints,
    top: deck.discardPile.cards.at(-1),
    echoSource,
    echoRun,
    multiplier: game.powerSurge?.multiplier ?? 1,
  };
  const moves = [];
  if (discardRun) {
    const { card, companions } = discardRun;
    moves.push(evaluate(game, context, card, companions));
    if (canAddCompanion(card, [], companions.at(-1)))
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
  for (const move of moves) {
    move.score += strategicMatchMove(game, context, move);
    if (strategist) move.score += responseScore(game, context, move);
    if (dumb && move.rest.length)
      move.score -=
        penalty(move.rest, game.roundSetup?.publicState?.rules) * 0.25;
  }
  moves.sort((a, b) => (dumb ? a.score - b.score : b.score - a.score));
  let best = moves[0];
  if (personality === 'demolition')
    best = chooseBombHuntMove(game, context, moves);
  if (!best) return { card: null };
  if (strategist && best.score < 900) {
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
    const triggersTrap = game.trap === 1 && !game.drawnCard;
    const match = context.match;
    const own = match?.standings[game.echo.currentPlayer].points;
    const chaseBomb =
      strategist &&
      !game.drawnCard &&
      match &&
      bombColors(hand).size === 3 &&
      !triggersTrap &&
      game.echo.deck.drawableCount > 0 &&
      (own > penalty(hand, match.rules) + 12 ||
        match.standings.some(
          opponent => !opponent.eliminated && opponent.points > own * 2
        ));
    const drawScore =
      (chaseBomb ? 3.5 : 0) +
      (game.drawnCard ? 0 : -1.5) -
      (triggersTrap ? game.rules.trapPenalty * context.multiplier : 0);
    if (
      (strategist && best.score < drawScore) ||
      (dumb && !best.rest.length) ||
      (dumb && triggersTrap && drawScore < best.score)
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
