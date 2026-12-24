import { Game } from '../components/game.js';
import { deckTemplates, makeCards, validateConfig } from './config.js';
import { createTotals, recordRound, summarize } from './metrics.js';

// Stable identities keep shared cards in the same relative order when counts change.
function seedHash(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function roundRandom(seed) {
  let state = seedHash(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function dealOrder(templates, seed, players, fixedOpening = []) {
  const order = templates
    .map(card => ({
      card,
      priority: seedHash(JSON.stringify([seed, card.identity])),
    }))
    .sort(
      (a, b) =>
        a.priority - b.priority || (a.card.identity < b.card.identity ? -1 : 1)
    )
    .map(({ card }) => card);
  const selected = new Map();
  // Resolve color-specific requests before flexible ones so they can coexist.
  const fixed = fixedOpening.map((spec, index) => {
    const [key, color] = spec.split(':');
    return { key, color, index };
  });
  fixed.sort((a, b) => Number(Boolean(b.color)) - Number(Boolean(a.color)));
  for (const { key, color, index } of fixed) {
    const match = order.findIndex(
      card => card.key === key && (!color || color === card.color)
    );
    if (match < 0) throw new Error(`Cannot reserve opening card ${key}.`);
    selected.set(index, order.splice(match, 1)[0]);
  }
  for (let i = 0; i < fixedOpening.length; i++)
    order.splice(i * players, 0, selected.get(i));
  return order.reverse();
}

async function playRound(config, templates, totals, deal, rotation, trace) {
  const { seed, players, handSize, maxTurns, rules, opening } = config;
  const identity = JSON.stringify([seed, deal]);
  const profiles = Array.from(
    { length: players },
    (_, seat) => config.profiles[(seat - rotation + players) % players]
  );
  const recorder = recordRound(totals, { deal, rotation, profiles, trace });
  const game = new Game(false, {
    numPlayers: players,
    handSize,
    headless: true,
    rules,
    startingCards: makeCards(dealOrder(templates, identity, players, opening)),
    random: roundRandom(identity),
    onEvent: recorder.onEvent,
  });
  profiles.forEach((profile, seat) => game.setPlayerDifficulty(seat, profile));
  await game.deal({ dealMethod: 'round-robin' });
  const firstSeat = game.echo.currentPlayer;
  recorder.afterAction(game.echo.players);
  if (!game.echo.deck.discardPile.cards.length)
    return recorder.finish(game, 'no opening discard', null);
  let status = 'turn limit';

  // The follow-up on a playable draw belongs to the same turn.
  while (game.activePlayer && (recorder.turns < maxTurns || game.drawnCard)) {
    recorder.beginTurn(game);
    if (!(await game.playOpponentTurn())) {
      status = 'no legal move';
      break;
    }
    recorder.afterAction(game.echo.players);
  }
  if (game.echo.winner) status = 'finished';
  return recorder.finish(game, status, firstSeat);
}

export async function simulateBalance(input, onProgress = () => {}) {
  const config = validateConfig(input);
  const templates = deckTemplates(config.counts);
  const totals = createTotals(config.players);
  const rounds = [];
  const rotations = config.rotateSeats ? config.players : 1;
  const expected = config.deals * rotations;
  for (let deal = 1; deal <= config.deals; deal++) {
    for (let rotation = 0; rotation < rotations; rotation++) {
      rounds.push(
        await playRound(config, templates, totals, deal, rotation, false)
      );
      if (rounds.length % 50 === 0) onProgress(rounds.length, expected);
    }
  }
  onProgress(expected, expected);
  return { format: 1, config, totals, rounds, summary: summarize(rounds) };
}

export async function replayBalanceRound(input, deal, rotation = 0) {
  const config = validateConfig(input);
  const maxRotation = config.rotateSeats ? config.players - 1 : 0;
  if (
    !Number.isInteger(deal) ||
    deal < 1 ||
    deal > config.deals ||
    !Number.isInteger(rotation) ||
    rotation < 0 ||
    rotation > maxRotation
  )
    throw new Error('Choose a deal and seat rotation from this report.');
  return playRound(
    config,
    deckTemplates(config.counts),
    createTotals(config.players),
    deal,
    rotation,
    true
  );
}
