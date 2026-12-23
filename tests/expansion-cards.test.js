import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Card } from '../src/components/card.js';
import { Game } from '../src/components/game.js';
import * as companionPicker from '../src/components/companion-picker.js';

beforeEach(() => {
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  vi.spyOn(Card.prototype, 'moveTo').mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const number = (color, value) =>
  new Card({ type: 'number', color, value, symbol: String(value) });
const action = (type, color = 'all') => new Card({ type, color, symbol: type });

function setupRound(hands, stock = [], opening = number('red', 0)) {
  const game = new Game(false, { numPlayers: hands.length });
  game.setOpponentAutoPlay(false);
  game.startingCards = [...hands.flat(), ...stock, opening];
  game.resetDeck();

  const { deck, players } = game.echo;
  deck.drawPile.cards = [...stock].reverse();
  deck.discardPile.cards.push(opening);
  players.forEach((player, seat) => player.hand.cards.push(...hands[seat]));
  game.roundController = new AbortController();
  game.advanceTurn(game.roundController.signal, 0);
  return { game, deck, players };
}

test('accepts a descending mixed-color Sequence through the user picker', async () => {
  const sequence = action('sequence');
  const seven = number('green', 7);
  const six = number('blue', 6);
  const five = number('yellow', 5);
  const otherFive = number('red', 5);
  const yellow = number('yellow', 9);
  const red = number('red', 2);
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound([
    [sequence, seven, six, five, otherFive],
    [yellow, red],
  ]);

  expect(await user.playCard(sequence, undefined, [seven, five])).toBe(false);
  expect(await user.playCard(sequence, undefined, [five, otherFive])).toBe(
    false
  );
  expect(await user.playCard(sequence, undefined, [five, five])).toBe(false);
  game.isRunning = true;
  const picker = vi
    .spyOn(companionPicker, 'chooseCompanions')
    .mockResolvedValue([seven, six, five]);
  expect(await user.playCard(sequence)).toBe(true);
  expect(picker).toHaveBeenCalledOnce();
  expect(deck.discardPile.cards.slice(1)).toEqual([sequence, seven, six, five]);
  expect(user.hand.cards).toEqual([otherFive]);
  expect(game.wildColor).toBeNull();
  expect(game.canPlayCard(opponent, yellow)).toBe(true);
  expect(game.canPlayCard(opponent, red)).toBe(false);
});

test('a computer plays the longest available Sequence and can go out with it', async () => {
  const sequence = action('sequence');
  const run = [number('blue', 1), number('green', 2), number('red', 3)];
  const {
    game,
    deck,
    players: [, opponent],
  } = setupRound([[number('red', 5)], [run[2], sequence, run[0], run[1]]]);
  game.advanceTurn(game.roundController.signal, 1);

  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.winner).toBe(opponent);
  expect(deck.discardPile.cards.slice(1)).toEqual([sequence, ...run]);
});

test('Color Sequence requires its active color and accepts only complete runs of that color', async () => {
  const sequence = action('sequence', 'blue');
  const blueSeven = number('blue', 7);
  const blueSix = number('blue', 6);
  const redSix = number('red', 6);
  const wild = action('wild');
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[sequence, blueSeven, redSix], [number('red', 5)]], [], wild);
  game.wildColor = 'blue';
  expect(game.canPlayCard(user, sequence)).toBe(true);
  expect(await user.playCard(sequence, undefined, [blueSeven])).toBe(false);

  user.hand.cards.push(blueSix);
  game.wildColor = 'red';
  expect(game.canPlayCard(user, sequence)).toBe(false);

  game.wildColor = 'blue';
  expect(game.canPlayCard(user, sequence)).toBe(true);
  expect(await user.playCard(sequence, undefined, [blueSeven, redSix])).toBe(
    false
  );
  expect(await user.playCard(sequence, undefined, [blueSeven, blueSix])).toBe(
    true
  );
  expect(deck.discardPile.cards).toEqual([wild, sequence, blueSeven, blueSix]);
  expect(user.hand.cards).toEqual([redSix]);
});

test('a Color Sequence without a run plays directly and can end the round', async () => {
  const sequence = action('sequence', 'red');
  const {
    game,
    players: [user],
  } = setupRound([[sequence], [number('blue', 3)]]);
  game.isRunning = true;
  const picker = vi.spyOn(companionPicker, 'chooseCompanions');
  expect(await user.playCard(sequence)).toBe(true);
  expect(picker).not.toHaveBeenCalled();
  expect(game.echo.winner).toBe(user);
});

test('a player can choose Play alone even with a matching run available', async () => {
  const sequence = action('sequence', 'red');
  const run = [number('red', 3), number('red', 4)];
  const red = number('red', 7);
  const blue = number('blue', 4);
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound([
    [sequence, ...run],
    [red, blue],
  ]);
  game.isRunning = true;
  vi.spyOn(companionPicker, 'chooseCompanions').mockResolvedValue([]);
  expect(await user.playCard(sequence)).toBe(true);
  expect(deck.discardPile.cards.at(-1)).toBe(sequence);
  expect(user.hand.cards).toEqual(run);
  expect(game.canPlayCard(opponent, red)).toBe(true);
  expect(game.canPlayCard(opponent, blue)).toBe(false);
});

test('a computer can shed Color Sequence with just one matching number, while Wild Sequence still needs a run', async () => {
  const colored = action('sequence', 'red');
  const wild = action('sequence');
  const single = number('red', 3);
  const {
    game,
    deck,
    players: [, opponent],
  } = setupRound([[number('blue', 5)], [wild, single, colored]]);
  game.advanceTurn(game.roundController.signal, 1);
  expect(game.canPlayCard(opponent, wild)).toBe(false);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(deck.discardPile.cards.at(-1)).toBe(colored);
  expect(opponent.hand.cards).toEqual([wild, single]);
});

test('a Bomb consumes its fuel without effects and a counter makes the bomber draw six', async () => {
  const bomb = action('bomb', 'red');
  const counter = action('bomb', 'blue');
  const drawTwo = action('draw2', 'red');
  const wild = action('wild4');
  const wrongColor = number('yellow', 9);
  const {
    game,
    deck,
    players: [user, opponent, third],
  } = setupRound(
    [
      [bomb, drawTwo, wild, wrongColor],
      [counter, number('yellow', 2)],
      [number('blue', 7)],
    ],
    Array.from({ length: 6 }, (_, value) => number('blue', value))
  );
  expect(await user.playCard(bomb, undefined, [wrongColor])).toBe(false);
  expect(await user.playCard(bomb, undefined, [drawTwo, wild])).toBe(true);
  expect(deck.discardPile.cards.slice(1)).toEqual([drawTwo, wild, bomb]);
  expect(game.pendingDraw).toBe(0);

  expect(await game.playOpponentTurn()).toBe(true);
  expect(deck.discardPile.cards.at(-1)).toBe(counter);
  expect(user.hand.cards).toHaveLength(7);
  expect(opponent.hand.cards).toHaveLength(1);
  expect(game.pendingBomb).toBeNull();
  expect(game.activePlayer).toBe(third);
});

test('a Bomb counter after two passes makes only the original bomber draw six', async () => {
  const bomb = action('bomb', 'red');
  const counter = action('bomb', 'blue');
  const fuel = number('red', 2);
  const remaining = number('yellow', 9);
  const missedDraw = number('green', 3);
  const declinedDraw = number('red', 4);
  const penalty = Array.from({ length: 6 }, (_, value) =>
    number('blue', value)
  );
  const firstHand = number('yellow', 1);
  const secondHand = number('yellow', 2);
  const counterHand = number('yellow', 3);
  const {
    game,
    deck,
    players: [bomber, firstPasser, secondPasser, counterPlayer],
  } = setupRound(
    [
      [bomb, fuel, remaining],
      [firstHand],
      [secondHand],
      [counter, counterHand],
    ],
    [missedDraw, declinedDraw, ...penalty]
  );

  expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
  expect(await game.drawCards(firstPasser)).toBe(true);
  expect(game.activePlayer).toBe(secondPasser);
  expect(await game.drawCards(secondPasser)).toBe(true);
  expect(game.activePlayer).toBe(secondPasser);
  expect(await game.drawCards(secondPasser)).toBe(true);
  expect(game.activePlayer).toBe(counterPlayer);

  expect(await game.playOpponentTurn()).toBe(true);
  expect(deck.discardPile.cards.at(-1)).toBe(counter);
  expect(bomber.hand.cards).toHaveLength(7);
  expect(bomber.hand.cards).toEqual(
    expect.arrayContaining([remaining, ...penalty])
  );
  expect(firstPasser.hand.cards).toEqual([firstHand, missedDraw]);
  expect(secondPasser.hand.cards).toEqual([secondHand, declinedDraw]);
  expect(counterPlayer.hand.cards).toEqual([counterHand]);
  expect(game.activePlayer).toBe(bomber);
  expect(game.pendingBomb).toBeNull();
});

test.each(['counter', 'accept', 'no counter'])(
  'resolves a final Bomb when the next player chooses %s',
  async choice => {
    const bomb = action('bomb', 'red');
    const fuel = number('red', 2);
    const counter = action('bomb', 'green');
    const match = number('red', 4);
    const {
      game,
      players: [user, opponent],
    } = setupRound([
      [bomb, fuel],
      choice === 'no counter' ? [match] : [match, counter],
      [action('bomb', 'yellow')],
    ]);

    expect(await user.playCard(bomb, undefined, [fuel])).toBe(true);
    if (choice !== 'no counter') {
      expect(game.echo.winner).toBeNull();
      expect(game.activePlayer).toBe(opponent);
      expect(game.canPlayCard(opponent, match)).toBe(false);
      expect(
        await (choice === 'counter'
          ? opponent.playCard(counter)
          : game.drawCards(opponent))
      ).toBe(true);
    }

    expect(game.echo.winner).toBe(choice === 'counter' ? opponent : user);
    expect(game.pendingBomb).toBeNull();
  }
);

test('a final Battle adds cards before checking whether its player went out', async () => {
  const battle = action('battle');
  const stock = Array.from({ length: 4 }, (_, value) => number('red', value));
  const {
    game,
    players: [user, opponent],
  } = setupRound([[battle], [number('green', 1), action('wild4')]], stock);

  expect(await user.playCard(battle, 'green')).toBe(true);
  expect(user.hand.cards).toEqual(stock);
  expect(game.wildColor).toBe('green');
  expect(game.turnEffect).toContain('Player 1 0, Player 2 1');
  expect(game.echo.winner).toBeNull();
  expect(game.activePlayer).toBe(opponent);
});

test('a tied Battle allows a final card win and leaves the draw pile alone', async () => {
  const battle = action('battle');
  const stock = [number('yellow', 8)];
  const {
    game,
    deck,
    players: [user],
  } = setupRound(
    [[battle], [number('green', 0), action('draw2', 'red')]],
    stock
  );
  expect(await user.playCard(battle, 'blue')).toBe(true);
  expect(game.echo.winner).toBe(user);
  expect(deck.drawPile.cards).toEqual(stock);
});

test('Hand Refresh replaces the remaining cards and puts them under the draw pile', async () => {
  const refresh = action('refresh');
  const old = [number('green', 1), number('red', 8)];
  const fresh = [number('red', 7), number('yellow', 5)];
  const spare = number('red', 3);
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound([[refresh, ...old], [number('yellow', 6)]], [...fresh, spare]);

  expect(await user.playCard(refresh, 'yellow')).toBe(true);
  expect(user.hand.cards).toEqual(fresh);
  expect(deck.drawPile.cards.at(-1)).toBe(spare);
  expect(new Set(deck.drawPile.cards.slice(0, -1))).toEqual(new Set(old));
  expect(old.every(card => !card.faceUp)).toBe(true);
  expect(game.wildColor).toBe('yellow');
  expect(game.activePlayer).toBe(opponent);
});

test.each(['draw pile', 'discard pile'])(
  'a final Hand Refresh draws one from the %s and passes the turn',
  async source => {
    const refresh = action('refresh');
    const opening = number('red', 0);
    const stock = number('yellow', 5);
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound(
      [[refresh], [number('yellow', 6)]],
      source === 'draw pile' ? [stock] : [],
      opening
    );

    expect(await user.playCard(refresh, 'yellow')).toBe(true);
    expect(user.hand.cards).toEqual([source === 'draw pile' ? stock : opening]);
    expect(deck.discardPile.cards.at(-1)).toBe(refresh);
    expect(game.wildColor).toBe('yellow');
    expect(game.echo.winner).toBeNull();
    expect(game.activePlayer).toBe(opponent);
  }
);

test('a final Hand Refresh stays in hand if there is no card it can draw', async () => {
  const refresh = action('refresh');
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[refresh], [number('yellow', 6)]]);
  deck.discardPile.cards.length = 0;

  expect(await user.playCard(refresh, 'yellow')).toBe(false);
  expect(user.hand.cards).toEqual([refresh]);
  expect(game.echo.winner).toBeNull();
});

test.each([1, 8])(
  'Draw to Seven leaves a hand of %i with at least seven and keeps the turn',
  async size => {
    const draw7 = action('draw7');
    const stock = Array.from({ length: 9 }, (_, value) => number('red', value));
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound(
      [
        [draw7, number('yellow', 3)],
        Array.from({ length: size }, (_, value) => number('blue', value)),
      ],
      stock
    );

    expect(await user.playCard(draw7, 'blue')).toBe(true);
    expect(opponent.hand.cards).toHaveLength(Math.max(size, 7));
    expect(deck.drawPile.cards).toHaveLength(
      stock.length - Math.max(0, 7 - size)
    );
    expect(game.activePlayer).toBe(opponent);
    expect(game.pendingDraw).toBe(0);
    expect(game.wildColor).toBe('blue');
  }
);
