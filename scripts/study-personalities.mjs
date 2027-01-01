import { seededRandom } from './seeded-random.mjs';
import { argv, stdout, env } from 'node:process';
import { performance } from 'node:perf_hooks';
import { Game } from '../src/components/game.js';
import { Match } from '../src/components/match.js';
import {
  chooseCarryover,
  chooseOpponentMove,
} from '../src/components/opponent-strategy.js';

const firstSeed = Number(env.ECHO_FIRST_SEED ?? 1);
const count = Number(argv[2] ?? 1000);
const carryover = argv[3] === 'all' ? 'all' : Number(argv[3] ?? 0);
const roster = argv.slice(4);
if (!roster.length)
  roster.push(
    'ethical',
    'dumb',
    'strategist',
    'demolition',
    'bully',
    'collector'
  );
if (
  !Number.isSafeInteger(firstSeed) ||
  firstSeed < 0 ||
  firstSeed + count > 2 ** 32 ||
  ![4, 6].includes(roster.length) ||
  !Number.isSafeInteger(count) ||
  count < 1 ||
  (carryover !== 'all' && (!Number.isSafeInteger(carryover) || carryover < 0))
)
  throw new Error(
    'Expected games per lineup, carryover and four or six personalities.'
  );

const lineups = [];
for (let i = 0; i < roster.length; i++) {
  for (let j = i + 1; j < roster.length; j++) {
    if (roster.length === 6)
      lineups.push(roster.filter((_, seat) => seat !== i && seat !== j));
  }
}
if (roster.length === 4) lineups.push(roster);

const totals = Object.fromEntries(
  roster.map(id => [
    id,
    {
      games: 0,
      wins: 0,
      place: 0,
      rounds: 0,
      roundWins: 0,
      available: 0,
      detonations: 0,
      draws: 0,
      attacks: 0,
      shields: 0,
      refills: 0,
      runs: 0,
      runCards: 0,
      actions: 0,
      samples: 0,
      decisionMs: 0,
    },
  ])
);
const attacks = new Set([
  'draw2',
  'wild4',
  'draw7',
  'skip',
  'battle',
  'bomb',
  'trap',
]);
const unfinished = [];
const winningSeeds = [];
const detonationSeeds = [];

async function simulate(lineup, seed) {
  const random = seededRandom(seed);
  const seats = [...lineup];
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }
  const match = new Match({ carryover }, { random });
  const game = new Game(false, { headless: true, random });
  const players = game.echo.players;
  const stats = seats.map(id => totals[id]);
  seats.forEach((id, seat) => {
    if (!game.setPlayerDifficulty(seat, id))
      throw new Error('Unknown profile ' + id);
    stats[seat].games++;
  });
  game.onEvent = event => {
    if (!event.player) return;
    const row = stats[players.indexOf(event.player)];
    if (event.type === 'draw') row.draws += event.drawn;
    if (event.type === 'shield') row.shields++;
    if (event.type === 'play') {
      if (attacks.has((event.echoSource ?? event.card).type)) row.attacks++;
      if (event.card.type === 'sequence' && event.companions.length) {
        row.runs++;
        row.runCards += event.companions.length;
      }
    }
  };
  game.onRoundEnd = outcome => match.settle(outcome);
  game.echo.deck.onRefill = () => {
    for (const seat of match.activeSeats) stats[seat].refills++;
  };
  const available = new Set();
  do {
    const active = match.activeSeats;
    for (const seat of active) stats[seat].rounds++;
    game.resetDeck(match.roundSetup);
    await game.shuffleDeck();
    await game.deal();
    let actions = 0;
    while (match.phase === 'round') {
      const seat = game.echo.currentPlayer;
      const row = stats[seat];
      if (game.canPlayEchoBomb(game.activePlayer) && !available.has(seat)) {
        row.available++;
        available.add(seat);
      }
      // Sample move selection separately from resolving the action and its effects.
      if (row.actions % 16 === 0 && !game.canPlayEchoBomb(game.activePlayer)) {
        const start = performance.now();
        chooseOpponentMove(
          game,
          game.activePlayer,
          game.activePlayer.difficulty
        );
        row.decisionMs += performance.now() - start;
        row.samples++;
      }
      if (++actions > 6000 || !(await game.playOpponentTurn())) {
        unfinished.push({ seed, lineup, round: match.round });
        return;
      }
      row.actions++;
    }
    const result = match.lastResult;
    stats[result.winnerSeat].roundWins++;
    const out = active.filter(seat =>
      result.finished
        ? seat !== match.champion
        : result.rows[seat].newlyEliminated
    );
    const survivors = active.length - out.length;
    for (const seat of out)
      stats[seat].place += survivors + (out.length + 1) / 2;
    if (result.finished) break;
    if (carryover)
      for (const seat of match.activeSeats) {
        const kept = chooseCarryover(
          result.hands[seat],
          match.carryoverLimit(seat),
          seats[seat],
          result.standings,
          seat,
          match.rules
        );
        if (!match.selectCarryover(seat, kept))
          throw new Error('Invalid carryover');
      }
  } while (match.nextRound(game.startingCards));
  const winner = stats[match.champion];
  winner.wins++;
  winner.place++;
  if (match.lastResult.reason === 'echo-bomb') winner.detonations++;
  if (
    roster.length === 4 &&
    roster.lastIndexOf(roster[0]) === 0 &&
    seats[match.champion] === roster[0]
  ) {
    winningSeeds.push(seed);
    if (match.lastResult.reason === 'echo-bomb') detonationSeeds.push(seed);
  }
}

for (const lineup of lineups) {
  for (let seed = firstSeed; seed < firstSeed + count; seed++)
    await simulate(lineup, seed);
}
stdout.write(
  JSON.stringify({
    firstSeed,
    count,
    carryover,
    totals,
    unfinished,
    winningSeeds,
    detonationSeeds,
  }) + '\n'
);
