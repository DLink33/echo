import { expect, test } from 'vitest';
import { Game } from '../src/components/game.js';
import { seededRandom } from '../scripts/seeded-random.mjs';

test('a headless table waits for a human outside seat zero', async () => {
  const game = new Game(false, {
    headless: true,
    humanSeats: [2, 3],
    random: seededRandom(883),
  });
  await game.deal({ dealMethod: 'round-robin' });
  const players = game.echo.players;
  expect(players.every(player => !player.isUser)).toBe(true);
  expect(game.getPlayerDifficulty(0)).toBe('ethical');
  expect(game.getPlayerDifficulty(2)).toBe('human');
  game.advanceTurn(game.roundController.signal, 2);
  expect(await game.playOpponentTurn()).toBe(false);
  expect(game.activePlayer).toBe(players[2]);
  expect(await game.drawCards(players[3])).toBe(false);
  const action = game.drawCards(players[2]);
  expect(await game.drawCards(players[2])).toBe(false);
  expect(await action).toBe(true);
  const { drawPile, discardPile } = game.echo.deck;
  const cards = [
    ...drawPile.cards,
    ...discardPile.cards,
    ...players.flatMap(player => player.hand.cards),
  ];
  expect(new Set(cards)).toEqual(new Set(game.startingCards));
});
