import { argv, env, stdout } from 'node:process';
import { Game } from '../src/components/game.js';
import { Match } from '../src/components/match.js';
import { DEADLOCK_ACTIONS } from '../src/components/opponent-strategy.js';
import { seededRandom } from './seeded-random.mjs';

const firstSeed = Number(env.ECHO_FIRST_SEED ?? 1);
const count = Number(argv[2] ?? 1000);
const mode = argv[3] ?? 'elimination';
const turnLimit = 500;
if (
  !Number.isSafeInteger(firstSeed) ||
  firstSeed < 0 ||
  !Number.isSafeInteger(count) ||
  count < 1 ||
  firstSeed + count > 2 ** 32 ||
  !['quick', 'elimination'].includes(mode)
)
  throw new Error('Expected a positive match count and quick or elimination.');

async function duel(seed, enableBreaker) {
  const random = seededRandom(seed);
  const match = new Match({ mode, opponents: 1 }, { random });
  const game = new Game(false, { numPlayers: 2, headless: true, random });
  for (const seat of [0, 1]) game.setPlayerDifficulty(seat, 'demolition');
  let turns = 0;
  let activated = false;
  let refills = 0;
  game.echo.deck.onRefill = () => refills++;
  game.onRoundEnd = outcome => match.settle(outcome);
  do {
    game.resetDeck(match.roundSetup);
    await game.shuffleDeck();
    await game.deal();
    while (match.phase === 'round' && turns < turnLimit) {
      // A playable draw or a replayed Sequence continues the same turn.
      // A Skip can start a new turn for the same player.
      if (game.computerActions >= DEADLOCK_ACTIONS) {
        activated = true;
        if (!enableBreaker) game.computerActions = DEADLOCK_ACTIONS - 1;
      }
      if (!(await game.playOpponentTurn()))
        throw new Error('Illegal move at seed ' + seed);
      if (game.echo.gameOver || (!game.drawnCard && !game.echoSequencePending))
        turns++;
    }
  } while (turns < turnLimit && match.nextRound(game.startingCards));
  const result =
    match.phase !== 'finished'
      ? 'capped'
      : match.lastResult.reason === 'echo-bomb'
        ? 'detonated'
        : 'ordinary';
  return { turns, activated, result, refills };
}

function summarize(rows) {
  const completed = rows.filter(row => row.result !== 'capped');
  const lengths = completed.map(row => row.turns).sort((a, b) => a - b);
  const percentile = fraction =>
    lengths[Math.ceil(lengths.length * fraction) - 1] ?? null;
  return {
    games: rows.length,
    capped: rows.length - completed.length,
    detonated: rows.filter(row => row.result === 'detonated').length,
    ordinary: rows.filter(row => row.result === 'ordinary').length,
    refills: rows.reduce((sum, row) => sum + row.refills, 0),
    medianCompleted: percentile(0.5),
    p95Completed: percentile(0.95),
    longestCompleted: percentile(1),
  };
}

const enabled = [];
const disabled = [];
const cappedSeeds = [];
let rescued = 0;
let newlyCapped = 0;
for (let seed = firstSeed; seed < firstSeed + count; seed++) {
  const actual = await duel(seed, true);
  if (actual.result === 'capped') cappedSeeds.push(seed);
  // The two policies are identical until the first escalation.
  const control = actual.activated ? await duel(seed, false) : actual;
  enabled.push(actual);
  disabled.push(control);
  if (control.result === 'capped' && actual.result !== 'capped') rescued++;
  if (actual.result === 'capped' && control.result !== 'capped') newlyCapped++;
}
stdout.write(
  JSON.stringify(
    {
      mode,
      firstSeed,
      count,
      turnLimit,
      actionThreshold: DEADLOCK_ACTIONS,
      enabled: summarize(enabled),
      disabled: summarize(disabled),
      afterThreshold: summarize(enabled.filter(row => row.activated)),
      rescued,
      newlyCapped,
      cappedSeeds,
    },
    null,
    2
  ) + '\n'
);
