import { seededRandom } from './seeded-random.mjs';
import { argv, stdout } from 'node:process';
import { Game } from '../src/components/game.js';
import { Match } from '../src/components/match.js';

const games = Number(argv[2] ?? 10000);
const seed = Number(argv[3] ?? 0x4543484f);
if (!Number.isSafeInteger(games) || games < 1 || seed !== seed >>> 0)
  throw new Error(
    'Usage: npm run study:echo-bomb -- [game count] [32-bit seed]'
  );

const settings = {
  mode: 'elimination',
  opponents: 3,
  startingPoints: 100,
  carryover: 0,
};
const profiles = ['featured', 'ethical', 'collector', 'strategist'];

async function playMatch(initial, featured) {
  const random = seededRandom(initial);
  const seats = [...profiles];
  for (let seat = seats.length - 1; seat > 0; seat--) {
    const swap = Math.floor(random() * (seat + 1));
    [seats[seat], seats[swap]] = [seats[swap], seats[seat]];
  }
  const match = new Match(settings, { random });
  const game = new Game(false, {
    numPlayers: seats.length,
    headless: true,
    random,
  });
  seats.forEach((profile, seat) => {
    if (
      !game.setPlayerDifficulty(
        seat,
        profile === 'featured' ? featured : profile
      )
    )
      throw new Error(`Unknown strategy ${profile}.`);
  });
  game.onRoundEnd = result => match.settle(result);
  let opportunity;

  do {
    game.resetDeck(match.roundSetup);
    await game.shuffleDeck();
    await game.deal();
    let actions = 0;
    while (match.phase === 'round') {
      if (game.canPlayEchoBomb(game.activePlayer)) {
        opportunity ??= {
          profile: seats[game.echo.currentPlayer],
          round: match.round,
          afterDraw: Boolean(game.drawnCard),
        };
      }
      if (++actions > 6000 || !(await game.playOpponentTurn()))
        throw new Error(
          `Match seed ${initial}, ${featured}, round ${match.round} stalled.`
        );
    }
  } while (match.nextRound(game.startingCards));

  const winner = seats[match.champion];
  const bombWin = match.lastResult.reason === 'echo-bomb';
  if (
    bombWin !== Boolean(opportunity) ||
    (bombWin && winner !== opportunity.profile)
  )
    throw new Error(
      `Match seed ${initial}, ${featured} had inconsistent Echo Bomb results.`
    );
  return { winner, rounds: match.round, opportunity };
}

const nextSeed = seededRandom(seed);
const matchSeeds = Array.from({ length: games }, () =>
  Math.floor(nextSeed() * 4294967296)
);
for (const featured of ['strategist', 'demolition']) {
  const results = Object.fromEntries(
    profiles.map(profile => [profile, { wins: 0, playable: 0 }])
  );
  const rounds = [];
  let playable = 0;
  let firstRound = 0;
  let afterDraw = 0;
  for (const initial of matchSeeds) {
    const result = await playMatch(initial, featured);
    results[result.winner].wins++;
    rounds.push(result.rounds);
    if (result.opportunity) {
      playable++;
      results[result.opportunity.profile].playable++;
      firstRound += Number(result.opportunity.round === 1);
      afterDraw += Number(result.opportunity.afterDraw);
    }
  }
  rounds.sort((a, b) => a - b);
  stdout.write(
    JSON.stringify(
      {
        featured,
        games,
        seed,
        rounds: rounds.reduce((sum, count) => sum + count, 0),
        medianRounds:
          (rounds[Math.floor((games - 1) / 2)] +
            rounds[Math.floor(games / 2)]) /
          2,
        playable,
        firstRound,
        afterDraw,
        results,
      },
      null,
      2
    ) + '\n'
  );
}
