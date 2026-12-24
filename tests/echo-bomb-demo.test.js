import { expect, test } from 'vitest';
import { COLORS } from '../src/components/deck.js';
import {
  echoBombDemoDeck,
  ECHO_BOMB_DEMO_HAND_SIZE,
} from '../src/components/echo-bomb-demo.js';
import { Game } from '../src/components/game.js';

test('the Echo Bomb demo deals a winning combo against an opponent with a Bomb and Shield', async () => {
  const game = new Game(false, {
    numPlayers: 2,
    headless: true,
    startingCards: echoBombDemoDeck(),
  });
  await game.deal({ dealMethod: 'batch', handSize: ECHO_BOMB_DEMO_HAND_SIZE });

  const [player, opponent] = game.echo.players;
  expect(game.activePlayer).toBe(player);
  expect(game.echo.deck.discardPile.cards.at(-1)).toMatchObject({
    color: 'blue',
    value: 9,
  });
  expect(
    player.hand.cards
      .filter(card => card.type === 'bomb')
      .map(card => card.color)
  ).toEqual(COLORS);
  expect(player.hand.cards.slice(-3).map(card => card.type)).toEqual([
    'number',
    'wild4',
    'refresh',
  ]);
  expect(opponent.hand.cards.slice(0, 2).map(card => card.type)).toEqual([
    'bomb',
    'shield',
  ]);
  expect(game.canPlayEchoBomb(player)).toBe(true);

  const opposingHand = [...opponent.hand.cards];
  expect(await game.playEchoBomb(player)).toBe(true);
  expect(game.echo.winner).toBe(player);
  expect(game.echo.deck.discardPile.cards).toHaveLength(8);
  expect(opponent.hand.cards).toEqual(opposingHand);
});
