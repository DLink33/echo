import { bestCompanions } from '../components/expansion-cards.js';
import { cardGroup, deckGroups } from './config.js';

const names = Object.fromEntries(
  deckGroups.map(({ key, name }) => [key, name])
);
const penaltyBands = ['+1', '+2–3', '+4–5', '+6–8', '+9–15', '+16 or more'];
const tally = (object, key) => {
  object[key] = (object[key] ?? 0) + 1;
};
const counter = () => ({
  entries: 0,
  leads: 0,
  fuel: 0,
  runPieces: 0,
  echoBomb: 0,
  refreshed: 0,
  defensive: 0,
  finish: 0,
  openingHolders: 0,
  openingDecided: 0,
  openingWins: 0,
  heldAtEnd: 0,
  exits: 0,
  turnsHeld: 0,
});

export function createTotals(players) {
  const rate = () => ({ appearances: 0, decided: 0, wins: 0 });
  return {
    seats: Array.from({ length: players }, rate),
    profiles: {},
    cards: Object.fromEntries(deckGroups.map(({ key }) => [key, counter()])),
    recovery: Object.fromEntries(
      penaltyBands.map(key => [
        key,
        {
          penalties: 0,
          recovered: 0,
          turnsToRecover: 0,
          decided: 0,
          wins: 0,
        },
      ])
    ),
    handMilestones: Object.fromEntries(
      [10, 15, 20].map(size => [size, rate()])
    ),
    choices: { zero: 0, one: 0, more: 0, afterDraw: 0 },
    sequences: {
      colorReady: 0,
      echoReady: 0,
      colorSolo: 0,
      echoSolo: 0,
      colorRuns: 0,
      echoRuns: 0,
      lengths: {},
    },
    echoEffects: {},
    drawReasons: {},
    shields: {},
    potato: {},
    surge: {},
  };
}

function cardLabel(card) {
  const prefix = card.color === 'all' ? '' : card.color + ' ';
  return prefix + names[cardGroup(card)];
}

export function recordRound(totals, { deal, rotation, profiles, trace }) {
  const turnsInHand = new Map();
  const penalties = [];
  const pending = [];
  const opening = [];
  const peaks = [];
  const events = [];
  let turn = 0;
  let maxDraw = 0;
  let maxSurge = 0;
  let maxIdle = 0;
  let refills = 0;
  let colorRuns = 0;
  let echoRuns = 0;
  let shields = 0;
  let bombCounters = 0;
  let echoBomb = false;
  let firstOne = null;
  let playedLast = null;
  let opener;
  let idleTurns = [];
  const log = message => {
    if (trace) events.push({ turn, message });
  };

  function entered(card) {
    totals.cards[cardGroup(card)].entries++;
    turnsInHand.set(card, turn);
  }

  function exited(card, outcome) {
    const stats = totals.cards[cardGroup(card)];
    stats[outcome]++;
    stats.exits++;
    stats.turnsHeld += turn - (turnsInHand.get(card) ?? turn);
    turnsInHand.delete(card);
  }

  function onEvent({ type, player, card, ...event }) {
    const who = player?.name;
    switch (type) {
      case 'deal':
        event.players.forEach(p => {
          opening.push(p.hand.cards.map(cardGroup));
          for (const item of p.hand.cards) entered(item);
          log(
            `${p.name} starts with ${p.hand.cards.map(cardLabel).join(', ')}.`
          );
        });
        break;
      case 'opening':
        opener = card ? cardGroup(card) : null;
        log(
          card
            ? `Opening discard is ${cardLabel(card)}.`
            : 'No eligible opening discard.'
        );
        break;
      case 'play': {
        const { companions, echoSource, counter } = event;
        playedLast = {
          player,
          card: event.fromDiscard ? companions.at(-1) : card,
        };
        if (!event.fromDiscard) exited(card, 'leads');
        for (const piece of companions)
          exited(piece, card.type === 'bomb' ? 'fuel' : 'runPieces');
        if (counter) bombCounters++;
        if (card.type === 'sequence') {
          const wild = card.color === 'all';
          if (companions.length) {
            if (wild) echoRuns++;
            else colorRuns++;
            totals.sequences[wild ? 'echoRuns' : 'colorRuns']++;
            tally(totals.sequences.lengths, companions.length);
          } else totals.sequences[wild ? 'echoSolo' : 'colorSolo']++;
        }
        if (echoSource) tally(totals.echoEffects, names[cardGroup(echoSource)]);
        log(
          event.fromDiscard
            ? `${who} plays ${companions.map(cardLabel).join(', ')} on the discarded ${cardLabel(card)}.`
            : `${who} plays ${cardLabel(card)}${companions.length ? ' with ' + companions.map(cardLabel).join(', ') : ''}${echoSource ? ', copying ' + cardLabel(echoSource) : ''}.`
        );
        break;
      }
      case 'echoBomb':
        echoBomb = true;
        for (const item of [...event.bombs, ...event.cards])
          exited(item, 'echoBomb');
        log(
          `${who} plays Echo Bomb and discards ${event.cards.length} remaining cards.`
        );
        break;
      case 'draw': {
        const { cards, drawn, before, reason, refill, combined } = event;
        for (const item of cards) entered(item);
        totals.drawReasons[reason] = (totals.drawReasons[reason] ?? 0) + drawn;
        if (refill) refills++;
        maxDraw = Math.max(maxDraw, drawn + combined);
        const prior = pending.at(-1);
        if (combined && prior?.player === player) {
          prior.count += drawn;
          prior.penalty = true;
        } else
          pending.push({
            player,
            before,
            count: drawn,
            penalty: reason !== 'turn' && reason !== 'refresh',
          });
        log(
          `${who} draws ${drawn} (${names[reason] ?? (reason === 'turn' ? 'turn draw' : reason)}).`
        );
        break;
      }
      case 'shield':
        playedLast = { player, card };
        exited(card, 'defensive');
        shields++;
        tally(totals.shields, event.attack);
        log(`${who} blocks ${event.attack} with ${cardLabel(card)}.`);
        break;
      case 'refresh':
        for (const item of event.returned) exited(item, 'refreshed');
        for (const item of event.cards) entered(item);
        log(`${who} exchanges ${event.returned.length} cards.`);
        break;
      case 'potato':
      case 'surge':
        tally(totals[type], event.outcome);
        maxSurge = Math.max(maxSurge, event.multiplier ?? 0);
        log(
          `${type === 'surge' ? 'Power Surge' : 'Hot Potato'} ${event.outcome}${event.multiplier ? ' ×' + event.multiplier : ''}.`
        );
        break;
    }
  }

  function beginTurn(game) {
    const player = game.activePlayer;
    const seat = game.echo.currentPlayer;
    if (game.drawnCard) {
      totals.choices.afterDraw++;
      return;
    }
    turn++;
    const legal = player.hand.cards.filter(card =>
      game.canPlayCard(player, card)
    );
    const faces = new Set(
      legal.map(card => `${card.color}:${cardGroup(card)}`)
    );
    if (game.canPlayEchoBomb(player)) faces.add('echoBomb');
    const discardRun = game.discardRun(player);
    if (discardRun) faces.add('discardRun');
    if (!game.pendingDraw && !game.isBombFinishPending) {
      const key = faces.size === 0 ? 'zero' : faces.size === 1 ? 'one' : 'more';
      totals.choices[key]++;
      const runs = legal.filter(
        card =>
          card.type === 'sequence' &&
          bestCompanions(card, player.hand.cards).length >= 2
      );
      if (discardRun) runs.push(discardRun.card);
      if (runs.some(card => card.color !== 'all'))
        totals.sequences.colorReady++;
      if (runs.some(card => card.color === 'all')) totals.sequences.echoReady++;
    }
    idleTurns[seat] = faces.size ? 0 : (idleTurns[seat] ?? 0) + 1;
    maxIdle = Math.max(maxIdle, idleTurns[seat]);
    log(
      `${player.name} takes a turn${game.activeColor ? ' on ' + game.activeColor : ''}.`
    );
  }

  function afterAction(players) {
    for (const draw of pending.splice(0)) {
      if (draw.penalty) penalties.push({ ...draw, start: turn });
      const seat = players.indexOf(draw.player);
      peaks[seat] = Math.max(peaks[seat] ?? 0, draw.before + draw.count);
    }
    for (const penalty of penalties) {
      if (
        penalty.recovered === undefined &&
        penalty.player.hand.cards.length <= penalty.before
      )
        penalty.recovered = turn - penalty.start;
    }
    players.forEach(({ hand }, seat) => {
      peaks[seat] = Math.max(peaks[seat] ?? 0, hand.cards.length);
    });
    if (firstOne === null) {
      const seat = players.findIndex(({ hand }) => hand.cards.length === 1);
      if (seat >= 0) firstOne = seat;
    }
  }

  function finish(game, status, firstSeat) {
    const { players, winner } = game.echo;
    const win = winner ? players.indexOf(winner) : null;
    const recordWin = (item, won) => {
      item.appearances++;
      if (win !== null) item.decided++;
      if (won) item.wins++;
    };
    for (const [seat, player] of players.entries()) {
      const profile = profiles[seat];
      totals.profiles[profile] ??= { appearances: 0, decided: 0, wins: 0 };
      recordWin(totals.seats[seat], seat === win);
      recordWin(totals.profiles[profile], seat === win);
      for (const key of new Set(opening[seat])) {
        const stats = totals.cards[key];
        stats.openingHolders++;
        if (win !== null) stats.openingDecided++;
        if (seat === win) stats.openingWins++;
      }
      for (const item of player.hand.cards)
        totals.cards[cardGroup(item)].heldAtEnd++;
      for (const [size, item] of Object.entries(totals.handMilestones)) {
        if (peaks[seat] >= Number(size)) recordWin(item, seat === win);
      }
    }
    for (const penalty of penalties) {
      const band = [1, 3, 5, 8, 15, Infinity].findIndex(
        max => penalty.count <= max
      );
      const stats = totals.recovery[penaltyBands[band]];
      stats.penalties++;
      if (penalty.recovered !== undefined) {
        stats.recovered++;
        stats.turnsToRecover += penalty.recovered;
      }
      if (win !== null) stats.decided++;
      if (winner === penalty.player) stats.wins++;
    }
    if (winner && playedLast?.player === winner)
      totals.cards[cardGroup(playedLast.card)].finish++;
    if (game.hotPotato) tally(totals.potato, 'active at end');
    if (game.powerSurge) tally(totals.surge, 'active at end');
    log(
      winner
        ? `${winner.name} wins.`
        : `Round ended without a winner (${status}).`
    );
    return {
      deal,
      rotation,
      profiles,
      status,
      turns: turn,
      winner: win === null ? null : win + 1,
      firstSeat: firstSeat === null ? null : firstSeat + 1,
      firstOne: firstOne === null ? null : firstOne + 1,
      maxHand: Math.max(0, ...peaks),
      maxDraw,
      maxSurge,
      maxIdle,
      colorRuns,
      echoRuns,
      shields,
      bombCounters,
      echoBomb,
      refills,
      opener,
      ...(trace ? { events } : {}),
    };
  }

  return {
    onEvent,
    beginTurn,
    afterAction,
    finish,
    get turns() {
      return turn;
    },
  };
}

export function summarize(rounds) {
  const lengths = rounds.map(round => round.turns).sort((a, b) => a - b);
  const count = predicate => rounds.filter(predicate).length;
  const won = count(round => round.winner !== null);
  const quantile = rate => lengths[Math.ceil(lengths.length * rate) - 1];
  const firstOne = round => round.winner !== null && round.firstOne !== null;
  return {
    rounds: rounds.length,
    won,
    mean: lengths.reduce((a, b) => a + b, 0) / lengths.length,
    median: quantile(0.5),
    p90: quantile(0.9),
    p95: quantile(0.95),
    over100: count(round => round.turns > 100),
    longDraw: count(round => round.maxDraw > 8),
    largeHand: count(round => round.maxHand >= 15),
    anyRun: count(round => round.colorRuns + round.echoRuns > 0),
    colorRun: count(round => round.colorRuns > 0),
    echoRun: count(round => round.echoRuns > 0),
    shield: count(round => round.shields > 0),
    bomb: count(round => round.bombCounters > 0),
    echoBomb: count(round => round.echoBomb),
    surge: count(round => round.maxSurge >= 4),
    reshuffle: count(round => round.refills > 0),
    firstSeatWin: count(
      round => round.winner !== null && round.winner === round.firstSeat
    ),
    firstOneCases: count(firstOne),
    firstOneWins: count(
      round => firstOne(round) && round.firstOne === round.winner
    ),
  };
}
