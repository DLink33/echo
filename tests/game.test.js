import { afterEach, expect, test, vi } from 'vitest';
import { Card } from '../src/components/card.js';
import { Game } from '../src/components/game.js';
import * as wildColorPicker from '../src/components/wild-color-picker.js';
import * as display from '../src/display.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setDrawOrder(game, ...cards) {
  game.startingCards = cards
    .map(
      ([color, symbol, type = 'number']) =>
        new Card({ color, symbol, type, value: Number(symbol) })
    )
    .reverse();
  game.resetDeck();
}

test.each([
  [2, [0, 180]],
  [3, [0, -90, 90]],
  [4, [0, -90, 180, 90]],
])(
  'a %i-player table arranges hands around the board',
  (numPlayers, angles) => {
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const { players } = new Game(false, { numPlayers }).echo;
    const boardPositions = {
      0: { x: 250, y: 428, theta: 0 },
      180: { x: 250, y: 20, theta: 180 },
      '-90': { x: 480, y: 228, theta: -90 },
      90: { x: 20, y: 228, theta: 90 },
    };
    expect(players.map(player => player.hand.pos)).toEqual(
      angles.map(angle => boardPositions[angle])
    );
  }
);

test('keeps Echo cards in the draw pile when they would open a round', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(false, { numPlayers: 2, handSize: 1 });
  game.setOpponentAutoPlay(false);
  setDrawOrder(
    game,
    ['red', '1'],
    ['blue', '2'],
    ['red', 'Bomb', 'bomb'],
    ['all', 'Sequence', 'sequence'],
    ['all', 'Wild Battle', 'battle'],
    ['all', 'Hand Refresh', 'refresh'],
    ['all', 'Draw to Seven', 'draw7'],
    ['red', '3']
  );

  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;

  const { deck } = game.echo;
  expect(deck.discardPile.cards.at(-1).symbol).toBe('3');
  expect(deck.drawPile.cards.map(card => card.type).sort()).toEqual([
    'battle',
    'bomb',
    'draw7',
    'refresh',
    'sequence',
  ]);
});

test('deals seven cards per seat and waits for the face-up opener to land', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });

  const game = new Game();
  const { deck, players } = game.echo;
  const { cards } = deck.drawPile;
  const stackOffsets = [-16, -12, -8, -4, 0, 0];
  expect(
    cards.slice(0, 6).map(card => card.pos.x - deck.drawPile.pos.x)
  ).toEqual(stackOffsets);
  const openingIndex = cards.length - 29;
  const numberIndex = cards.findIndex(card => card.type === 'number');
  [cards[openingIndex], cards[numberIndex]] = [
    cards[numberIndex],
    cards[openingIndex],
  ];
  const opener = cards[openingIndex];
  const deal = game.deal({ dealMethod: 'round-robin', dealDuration: 20 });

  await vi.advanceTimersByTimeAsync(560);
  expect(players.map(player => player.hand.cards.length)).toEqual([7, 7, 7, 7]);
  expect(deck.drawPile.cards).toHaveLength(openingIndex);
  expect(deck.discardPile.cards).toEqual([opener]);
  expect(game.actors.at(-1)).toBe(opener);
  expect(opener.faceUp).toBe(true);
  expect(game.activePlayer).toBeNull();

  await vi.runAllTimersAsync();
  await deal;

  expect(opener.pos).toMatchObject({
    x: deck.discardPile.pos.x,
    y: deck.discardPile.pos.y,
  });
  expect(
    cards.slice(0, 6).map(card => card.pos.x - deck.drawPile.pos.x)
  ).toEqual(stackOffsets);
  expect(game.activePlayer).toBe(players[0]);
  expect(game.echo.nextPlayer).toBe(1);
});

test.each([
  ['skip', 'X', false, 1, 2],
  ['reverse', '<->', false, 3, 2],
  ['skip', 'X', true, 3, 2],
  ['reverse', '<->', true, 1, 2],
])(
  'an opening %s (%s) with clockwise=%s determines the first seat',
  async (type, symbol, clockwise, firstSeat, nextSeat) => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { handSize: 1 });
    game.setOpponentAutoPlay(false);
    setDrawOrder(
      game,
      ['red', '1'],
      ['blue', '2'],
      ['green', '3'],
      ['yellow', '4'],
      ['red', symbol, type]
    );
    game.echo.direction = clockwise;

    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;

    expect(game.echo.deck.discardPile.cards.at(-1).type).toBe(type);
    expect(game.activePlayer).toBe(game.echo.players[firstSeat]);
    expect(game.echo.nextPlayer).toBe(nextSeat);
    expect(game.echo.direction).toBe(
      type === 'reverse' ? !clockwise : clockwise
    );
  }
);

test('an opening Draw Two finishes the penalty before the next player starts', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(false, { handSize: 1 });
  game.setOpponentAutoPlay(false);
  setDrawOrder(
    game,
    ['red', '1'],
    ['blue', '2'],
    ['green', '3'],
    ['yellow', '4'],
    ['red', '+2', 'draw2'],
    ['blue', '5'],
    ['blue', '6']
  );
  const { players, deck } = game.echo;
  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.advanceTimersByTimeAsync(380);
  expect(game.activePlayer).toBeNull();
  expect(deck.discardPile.cards.at(-1).type).toBe('draw2');

  await vi.runAllTimersAsync();
  await deal;
  expect(players[0].hand.cards.map(card => card.symbol).sort()).toEqual([
    '1',
    '5',
    '6',
  ]);
  expect(game.activePlayer).toBe(players[1]);
  expect(deck.drawPile.cards).toHaveLength(0);
  expect(game.pendingDraw).toBe(0);
});

test.each(['choose a color', 'reset the table'])(
  'an opening Wild waits for the first player to %s',
  async action => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 2, handSize: 2 });
    game.setOpponentAutoPlay(false);
    game.isRunning = true;
    setDrawOrder(
      game,
      ['red', '1'],
      ['blue', '2'],
      ['green', '3'],
      ['green', '4'],
      ['all', '~', 'wild']
    );
    let choose;
    const picker = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockImplementation(
        signal =>
          new Promise(resolve => {
            choose = resolve;
            signal.addEventListener('abort', () => resolve('blue'), {
              once: true,
            });
          })
      );
    const [user] = game.echo.players;

    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    expect(picker).toHaveBeenCalledWith(expect.any(AbortSignal), {
      required: true,
    });
    expect(game.activePlayer).toBeNull();
    expect(game.echo.deck.discardPile.cards.at(-1).type).toBe('wild');
    expect(game.canDraw(user)).toBe(false);

    if (action === 'reset the table') {
      game.resetDeck();
      await deal;
      expect(game.wildColor).toBeNull();
      expect(game.activePlayer).toBeNull();
      expect(game.echo.deck.discardPile.cards).toHaveLength(0);
    } else {
      choose('blue');
      await vi.advanceTimersByTimeAsync(0);
      expect(game.activePlayer).toBeNull();
      expect(game.effectMessages.has('BLUE')).toBe(true);
      const ctx = {
        canvas: { width: 500, height: 500 },
        globalAlpha: 1,
        save() {},
        restore() {},
        translate() {},
        scale() {},
        strokeText() {},
        fillText() {},
      };
      game.effectMessages.draw(ctx, 0);
      game.effectMessages.draw(ctx, 1200);
      await deal;
      expect(game.wildColor).toBe('blue');
      expect(game.activePlayer).toBe(user);
      const [red, blue] = user.hand.cards;
      expect(game.canPlayCard(user, red)).toBe(false);
      expect(game.canPlayCard(user, blue)).toBe(true);
    }
  }
);

test.each(['eligible replacement', 'only Wild Draw Fours', 'full-deck deal'])(
  'handles the opening discard with %s',
  async scenario => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 2, handSize: 1 });
    game.setOpponentAutoPlay(false);
    setDrawOrder(
      game,
      ['red', '1'],
      ['blue', '2'],
      ['all', '+4', 'wild4'],
      ['all', '+4', 'wild4'],
      ...(scenario === 'eligible replacement' ? [['green', '3']] : [])
    );
    const { deck, players } = game.echo;
    // Simulate a shuffle that still leaves a Wild Draw Four on top.
    const shuffle = vi.spyOn(deck, 'shuffleCards').mockImplementation(() => {});
    const dealAll = scenario === 'full-deck deal';
    const deal = game.deal({ dealAll, dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;

    expect(game.activePlayer).toBe(players[0]);
    expect(game.pendingDraw).toBe(0);
    expect(players.map(player => player.hand.cards.length)).toEqual(
      dealAll ? [2, 2] : [1, 1]
    );
    if (scenario === 'eligible replacement') {
      expect(shuffle).toHaveBeenCalledOnce();
      expect(deck.discardPile.cards.map(String)).toEqual(['green 3']);
      expect(deck.drawPile.cards.map(card => card.type)).toEqual([
        'wild4',
        'wild4',
      ]);
    } else {
      expect(deck.discardPile.cards).toHaveLength(0);
      expect(deck.drawPile.cards).toHaveLength(dealAll ? 0 : 2);
    }
  }
);

test.each(['batch', 'round-robin'])(
  'draws arrivals in front and layers the sorted hand by slot after a %s deal',
  async dealMethod => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });

    const game = new Game(true, {
      numPlayers: 1,
      handSize: 10,
    });
    const { cards } = game.echo.players[0].hand;
    const deal = game.deal({ dealMethod, dealDuration: 80 });

    await vi.advanceTimersByTimeAsync(80);
    expect(cards).toHaveLength(2);
    expect(String(game.actors.at(-1))).toBe('green 2');

    await vi.runAllTimersAsync();
    await deal;

    const paintedHand = game.actors.filter(card => cards.includes(card));
    expect(cards).toHaveLength(10);
    expect(String(cards.at(-1))).toBe('green 3');
    expect(paintedHand.map(String)).toEqual(cards.map(String));
  }
);

test('starts the glow on play and passes the turn only after the card lands', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(false, { numPlayers: 2, handSize: 2 });
  setDrawOrder(
    game,
    ['red', '3'],
    ['green', '1'],
    ['red', '3'],
    ['blue', '3'],
    ['red', '5']
  );
  const {
    deck,
    players: [player, opponent],
  } = game.echo;
  const deal = game.deal({ dealMethod: 'round-robin', dealDuration: 20 });

  expect(player.hasTurn).toBe(false);
  expect(await player.playCard(player.hand.cards[0])).toBe(false);
  await vi.runAllTimersAsync();
  await deal;

  const [firstCopy, selected] = player.hand.cards;
  const [nonMatchingCard, opponentCard] = opponent.hand.cards;
  const [opener] = deck.discardPile.cards;
  expect(String(firstCopy)).toBe(String(selected));
  expect(await opponent.playCard(opponentCard)).toBe(false);
  expect(await player.playCard(opponentCard)).toBe(false);

  const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');
  const play = player.playCard(selected);
  expect(moveGlow).toHaveBeenCalledWith(opponent, undefined, false);
  expect(player.hasTurn).toBe(true);
  expect(await player.playCard(firstCopy)).toBe(false);
  expect(deck.discardPile.cards).toEqual([opener, selected]);
  expect(player.hand.cards).toEqual([firstCopy]);
  expect(opponent.hand.cards).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(299);
  expect(player.hasTurn).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(await play).toBe(true);
  expect(selected.pos).toMatchObject({
    x: deck.discardPile.pos.x,
    y: deck.discardPile.pos.y,
  });
  expect(opponent.hasTurn).toBe(true);

  await vi.advanceTimersByTimeAsync(649);
  expect(deck.discardPile.cards).toHaveLength(2);
  await vi.runAllTimersAsync();
  expect(deck.discardPile.cards.at(-1)).toBe(opponentCard);
  expect(opponentCard.faceUp).toBe(true);
  expect(opponent.hand.cards).toEqual([nonMatchingCard]);
  expect(player.hasTurn).toBe(true);
  expect(opponent.hasTurn).toBe(false);
});

test('a click leaves an unmatched card in hand and discards a matching symbol', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(false, { numPlayers: 1, handSize: 3 });
  setDrawOrder(
    game,
    ['green', 'X', 'skip'],
    ['yellow', '+2'],
    ['all', '~'],
    ['blue', 'X', 'skip']
  );
  const {
    deck,
    players: [player],
  } = game.echo;
  const deal = game.deal({ dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;

  const [nonMatchingCard, matchingCard, wild] = player.hand.cards;
  const cardAt = vi.spyOn(game, 'userCardAt').mockReturnValue(nonMatchingCard);
  const [opener] = deck.discardPile.cards;
  game.handleBoardClick({});
  expect(game.canPlayCard(player, wild)).toBe(true);
  expect(game.canPlayCard(player, matchingCard)).toBe(true);
  expect(player.hand.cards).toEqual([nonMatchingCard, matchingCard, wild]);
  expect(deck.discardPile.cards).toEqual([opener]);
  expect(player.hasTurn).toBe(true);

  cardAt.mockReturnValue(matchingCard);
  game.handleBoardClick({});
  await vi.runAllTimersAsync();
  expect(player.hand.cards).toEqual([nonMatchingCard, wild]);
  expect(deck.discardPile.cards).toEqual([opener, matchingCard]);
});

test.each(['~', '+4'])(
  'a wild %s sets the color until the next colored card',
  async symbol => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 1, handSize: 3 });
    setDrawOrder(
      game,
      ['all', symbol],
      ['blue', '2'],
      ['green', '2'],
      ['red', '4']
    );
    const {
      deck,
      players: [player],
    } = game.echo;
    const deal = game.deal({ dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;
    const [blue, green, wild] = player.hand.cards;

    expect(await player.playCard(wild, 'purple')).toBe(false);
    expect(deck.discardPile.cards).toHaveLength(1);
    const play = player.playCard(wild, 'blue');
    await vi.runAllTimersAsync();
    expect(await play).toBe(true);
    expect(deck.discardPile.cards.at(-1)).toBe(wild);
    expect(game.wildColor).toBe('blue');
    expect(game.canPlayCard(player, green)).toBe(false);
    expect(game.canPlayCard(player, blue)).toBe(true);

    const followUp = player.playCard(blue);
    await vi.runAllTimersAsync();
    expect(await followUp).toBe(true);
    expect(game.wildColor).toBeNull();
    expect(game.canPlayCard(player, green)).toBe(true);
  }
);

test('a wild click waits for a color and reset cancels the selection', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(false, { numPlayers: 1, handSize: 2 });
  setDrawOrder(game, ['all', '~'], ['blue', '2'], ['blue', '4']);
  const {
    deck,
    players: [player],
  } = game.echo;
  const deal = game.deal({ dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;
  const [blue, wild] = player.hand.cards;
  game.isRunning = true;
  vi.spyOn(game, 'userCardAt').mockReturnValue(wild);
  let choose;
  const picker = vi
    .spyOn(wildColorPicker, 'chooseWildColor')
    .mockImplementation(
      signal =>
        new Promise(resolve => {
          choose = resolve;
          signal.addEventListener('abort', () => resolve('red'), {
            once: true,
          });
        })
    );

  game.handleBoardClick({});
  expect(picker).toHaveBeenCalledOnce();
  expect(player.hasTurn).toBe(true);
  expect(player.hand.cards).toContain(wild);
  expect(await player.playCard(blue)).toBe(false);
  expect(deck.discardPile.cards).toHaveLength(1);

  choose('');
  await vi.runAllTimersAsync();
  expect(player.hand.cards).toContain(wild);
  expect(game.canPlayCard(player, blue)).toBe(true);

  game.handleBoardClick({});
  game.resetDeck();
  await vi.runAllTimersAsync();
  expect(deck.discardPile.cards).toHaveLength(0);
  expect(game.wildColor).toBeNull();
  expect(game.playInProgress).toBe(false);
});

test('an opponent uses a wild when needed and chooses a color in their hand', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(false, { numPlayers: 2, handSize: 3 });
  setDrawOrder(
    game,
    ['red', '1'],
    ['red', '5'],
    ['blue', '2'],
    ['green', '4'],
    ['all', '~'],
    ['green', '5'],
    ['red', '7']
  );
  const {
    deck,
    players: [player, opponent],
  } = game.echo;
  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;
  const wild = opponent.hand.cards.find(card => card.color === 'all');

  const play = player.playCard(
    player.hand.cards.find(card => card.symbol === '1')
  );
  await vi.runAllTimersAsync();
  expect(await play).toBe(true);
  expect(deck.discardPile.cards.at(-1)).toBe(wild);
  expect(game.wildColor).toBe('green');
  expect(player.hasTurn).toBe(true);
  expect(player.hand.cards.every(card => !game.canPlayCard(player, card))).toBe(
    true
  );
});

test.each([false, true])(
  'a Reverse flips direction from clockwise=%s before the next opponent draws',
  async clockwise => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 3, handSize: 2 });
    setDrawOrder(
      game,
      ['red', '1'],
      ['green', '2'],
      ['blue', '1'],
      ['red', '<->', 'reverse'],
      ['green', '3'],
      ['blue', '3'],
      ['all', '~']
    );
    const { deck, players } = game.echo;
    const [player] = players;
    const previousNext = clockwise ? 2 : 1;
    const opponent = players[clockwise ? 1 : 2];
    game.echo.direction = clockwise;
    const deal = game.deal({ dealMethod: 'round-robin', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;

    expect(game.echo.nextPlayer).toBe(previousNext);
    const selected = player.hand.cards.find(card => card.type === 'reverse');
    const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');
    const play = player.playCard(selected);
    expect(moveGlow).toHaveBeenCalledWith(opponent, undefined, !clockwise);
    await vi.advanceTimersByTimeAsync(299);
    expect(game.activePlayer).toBe(player);
    expect(game.echo.direction).toBe(clockwise);
    await vi.advanceTimersByTimeAsync(1);
    expect(await play).toBe(true);
    expect(game.echo.direction).toBe(!clockwise);
    expect(game.activePlayer).toBe(opponent);
    expect(game.echo.nextPlayer).toBe(previousNext);
    expect(opponent.hand.cards).toHaveLength(2);
    expect(deck.discardPile.cards).toHaveLength(2);
    expect(deck.discardPile.cards.at(-1)).toBe(selected);
    const [wild] = deck.discardPile.cards;
    await vi.advanceTimersByTimeAsync(650 + 300 + 165 + 350);
    expect(opponent.hand.cards).toContain(wild);
    expect(opponent.hasTurn).toBe(true);
    expect(deck.discardPile.cards).toEqual([selected]);
    await vi.advanceTimersByTimeAsync(650 + 300);
    expect(deck.discardPile.cards.at(-1)).toBe(wild);
    expect(game.activePlayer).toBe(players[previousNext]);
  }
);

test.each([false, true])(
  'a Skip bypasses exactly one player with clockwise=%s',
  async clockwise => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 4, handSize: 2 });
    setDrawOrder(
      game,
      ['red', 'X', 'skip'],
      ['red', '1'],
      ['red', '2'],
      ['green', '2'],
      ['red', '3'],
      ['green', '3'],
      ['red', '4'],
      ['green', '4'],
      ['blue', 'X', 'skip']
    );
    const { deck, players } = game.echo;
    const [player, right, opposite, left] = players;
    const skipped = clockwise ? left : right;
    game.echo.direction = clockwise;
    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;

    expect(game.activePlayer).toBe(player);
    expect(players[game.echo.nextPlayer]).toBe(skipped);
    const card = player.hand.cards.find(candidate => candidate.type === 'skip');
    const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');
    const play = player.playCard(card);
    expect(moveGlow).toHaveBeenCalledWith(opposite, undefined, clockwise);
    await vi.advanceTimersByTimeAsync(300);
    expect(await play).toBe(true);
    expect(skipped.hasTurn).toBe(false);
    expect(opposite.hasTurn).toBe(true);
    expect(game.echo.direction).toBe(clockwise);
    expect(players[game.echo.nextPlayer]).toBe(clockwise ? right : left);
    await vi.advanceTimersByTimeAsync(650 + 300);
    expect(deck.discardPile.cards.at(-1)?.symbol).toBe('3');
    expect(skipped.hand.cards).toHaveLength(2);
  }
);

test.each([
  ['skip', 'X', false],
  ['reverse', '<->', true],
])(
  'playing %s with two players gives the same player another turn',
  async (type, symbol, direction) => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 2, handSize: 2 });
    setDrawOrder(
      game,
      ['red', symbol, type],
      ['red', '1'],
      ['red', '2'],
      ['red', '3'],
      ['red', '4']
    );
    const [player, opponent] = game.echo.players;
    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;

    const play = player.playCard(
      player.hand.cards.find(card => card.type === type)
    );
    await vi.runAllTimersAsync();
    expect(await play).toBe(true);
    expect(player.hasTurn).toBe(true);
    expect(opponent.hand.cards).toHaveLength(2);
    expect(game.echo.nextPlayer).toBe(1);
    expect(game.echo.direction).toBe(direction);
    expect(game.canPlayCard(player, player.hand.cards[0])).toBe(true);
  }
);

test.each(['red', 'green'])(
  'a player with no match draws once, with a %s card available',
  async color => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 2, handSize: 1 });
    game.setOpponentAutoPlay(false);
    setDrawOrder(
      game,
      ['blue', '2'],
      ['red', '3'],
      ['red', '5'],
      [color, '4'],
      ['red', '6']
    );
    const {
      deck,
      players: [player, opponent],
    } = game.echo;
    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;
    const drawnCard = deck.drawPile.cards.at(-1);

    expect(game.drawCountFor(player)).toBe(1);
    expect(await game.drawCards(opponent)).toBe(false);
    const draw = game.drawCards(player);
    expect(await game.drawCards(player)).toBe(false);
    await vi.runAllTimersAsync();
    expect(await draw).toBe(true);
    expect(player.hand.cards).toContain(drawnCard);
    expect(drawnCard.faceUp).toBe(true);
    expect(game.activePlayer).toBe(color === 'red' ? player : opponent);
    expect(game.canPlayCard(player, drawnCard)).toBe(color === 'red');
    expect(deck.drawableCount).toBe(1);
    expect(await game.drawCards(player)).toBe(color === 'red');
    expect(deck.drawPile.cards).toHaveLength(1);
    expect(game.activePlayer).toBe(opponent);
  }
);

test.each([0, 1])(
  'a draw into seat %i uses the correct face during flight',
  async seat => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 2, handSize: 1 });
    game.setOpponentAutoPlay(false);
    setDrawOrder(
      game,
      ['blue', '2'],
      ['red', '3'],
      ['red', '5'],
      ['red', '4'],
      ['red', '6']
    );
    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;

    const { deck, players } = game.echo;
    game.advanceTurn(game.roundController.signal, seat);
    const card = deck.drawPile.cards.at(-1);
    expect(card.faceUp).toBe(false);

    const draw = game.drawCards(players[seat]);
    const player = players[seat];
    const slot = player.hand.cards.indexOf(card);
    expect(card.transform.dest).toEqual(player.calculateCardPositions()[slot]);
    expect(card.transform.dest).not.toEqual(player.hand.pos);
    expect(card.faceUp).toBe(seat === 0);
    expect(deck.drawPile.cards.at(-1).faceUp).toBe(false);
    await vi.runAllTimersAsync();
    expect(await draw).toBe(true);
    expect(card.faceUp).toBe(seat === 0);
  }
);

test.each(['play the new card', 'play the original card', 'pass', 'miss'])(
  'a player who already has a match can draw and %s',
  async outcome => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 2, handSize: 1 });
    game.setOpponentAutoPlay(false);
    setDrawOrder(
      game,
      ['red', '8'],
      ['red', '3'],
      ['red', '5'],
      [outcome === 'miss' ? 'green' : 'red', '4'],
      ['red', '6']
    );
    const {
      deck,
      players: [player, opponent],
    } = game.echo;
    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;
    game.isRunning = true;
    const message = vi.spyOn(game.effectMessages, 'show');
    const [matchingCard] = player.hand.cards;
    const [opener] = deck.discardPile.cards;
    const drawnCard = deck.drawPile.cards.at(-1);

    expect(game.canPlayCard(player, matchingCard)).toBe(true);
    expect(game.drawCountFor(player)).toBe(0);
    expect(game.canDraw(player)).toBe(true);
    const draw = game.drawCards(player);
    expect(player.hasTurn).toBe(true);
    expect(await game.drawCards(player)).toBe(false);
    expect(await player.playCard(matchingCard)).toBe(false);
    await vi.runAllTimersAsync();

    expect(await draw).toBe(true);
    expect(message).not.toHaveBeenCalled();
    expect(game.forcedDraw).toBeNull();
    expect(player.hand.cards).toHaveLength(2);
    expect(player.hand.cards).toContain(drawnCard);
    expect(drawnCard.faceUp).toBe(true);
    expect(deck.drawPile.cards).toHaveLength(1);
    expect(deck.discardPile.cards).toEqual([opener]);

    if (outcome !== 'miss') {
      expect(game.activePlayer).toBe(player);
      expect(player.hand.cards[0]).toBe(drawnCard);
      expect(game.canPlayCard(player, drawnCard)).toBe(true);
      expect(game.canPlayCard(player, matchingCard)).toBe(true);

      if (outcome !== 'pass') {
        const playOriginal = outcome === 'play the original card';
        const playedCard = playOriginal ? matchingCard : drawnCard;
        const keptCard = playOriginal ? drawnCard : matchingCard;
        const play = player.playCard(playedCard);
        await vi.runAllTimersAsync();
        expect(await play).toBe(true);
        expect(deck.discardPile.cards).toEqual([opener, playedCard]);
        expect(player.hand.cards).toEqual([keptCard]);
      } else {
        vi.spyOn(display, 'cardContainsPoint').mockImplementation(
          card => card === deck.drawPile.cards.at(-1)
        );
        game.handleBoardClick({
          currentTarget: {
            width: 500,
            height: 500,
            clientWidth: 500,
            clientHeight: 500,
          },
          offsetX: deck.drawPile.pos.x,
          offsetY: deck.drawPile.pos.y,
        });
        expect(player.hand.cards).toContain(drawnCard);
        expect(deck.discardPile.cards).toEqual([opener]);
      }
    } else {
      expect(game.canPlayCard(player, drawnCard)).toBe(false);
    }

    expect(deck.drawPile.cards).toHaveLength(1);
    expect(game.activePlayer).toBe(opponent);
  }
);

test.each([
  ['red', '+2', 'draw2', 2],
  ['all', '+4', 'wild4', 4],
])(
  'an opponent can issue a %s %s penalty that draws and skips the player',
  async (color, symbol, type, count) => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(false, { numPlayers: 2, handSize: 2 });
    game.setOpponentAutoPlay(false);
    setDrawOrder(
      game,
      ['red', '1'],
      [type === 'wild4' ? 'blue' : 'red', '7'],
      [color, symbol, type],
      ['blue', '2'],
      ['red', '4'],
      ['blue', '3'],
      ['blue', '4'],
      ['blue', '5'],
      ['blue', '6']
    );
    const {
      deck,
      players: [player, opponent],
    } = game.echo;
    const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
    await vi.runAllTimersAsync();
    await deal;
    const [first, otherwisePlayable] = player.hand.cards;
    const play = player.playCard(first);
    await vi.runAllTimersAsync();
    expect(await play).toBe(true);
    expect(opponent.hasTurn).toBe(true);
    expect(deck.discardPile.cards.at(-1)).toBe(first);
    const step = game.playOpponentTurn();
    await vi.advanceTimersByTimeAsync(300);
    expect(deck.discardPile.cards.at(-1).type).toBe(type);
    expect(await player.playCard(otherwisePlayable)).toBe(false);
    await vi.runAllTimersAsync();
    expect(await step).toBe(true);
    expect(player.hand.cards).toHaveLength(1 + count);
    expect(deck.drawPile.cards).toHaveLength(4 - count);
    expect(game.pendingDraw).toBe(0);
    expect(opponent.hasTurn).toBe(true);
    expect(game.wildColor).toBe(type === 'wild4' ? 'blue' : null);
  }
);

test('reset aborts a draw penalty before the remaining cards transfer', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(false, { numPlayers: 2, handSize: 2 });
  setDrawOrder(
    game,
    ['red', '+2', 'draw2'],
    ['red', '7'],
    ['blue', '2'],
    ['blue', '3'],
    ['red', '4'],
    ['green', '5'],
    ['green', '6']
  );
  const {
    deck,
    players: [player, opponent],
  } = game.echo;
  const deal = game.deal({ dealMethod: 'batch', dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;
  const play = player.playCard(
    player.hand.cards.find(card => card.type === 'draw2')
  );
  await vi.advanceTimersByTimeAsync(300 + 1);
  expect(opponent.hand.cards).toHaveLength(3);
  game.resetDeck();
  await vi.runAllTimersAsync();
  expect(await play).toBe(false);
  expect(deck.drawPile.cards).toEqual(game.startingCards);
  expect(deck.discardPile.cards).toHaveLength(0);
  expect(opponent.hand.cards).toHaveLength(0);
  expect(game.pendingDraw).toBe(0);
});

test('ends the game when a last card lands and clears the winner on reset', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  const game = new Game(true, { numPlayers: 4, deckSize: 2 });
  setDrawOrder(game, ['all', '~'], ['green', '2']);
  const [player, opponent] = game.echo.players;
  const deal = game.deal({ dealAll: true, dealDuration: 20 });
  await vi.runAllTimersAsync();
  await deal;

  game.echo.direction = true;
  expect(game.echo.nextPlayer).toBe(1);
  const play = player.playCard(player.hand.cards[0], 'blue');
  expect(player.hand.cards).toHaveLength(0);
  expect(game.echo.winner).toBeNull();
  await vi.runAllTimersAsync();
  expect(await play).toBe(true);

  expect(game.echo.winner).toBe(player);
  expect(game.echo.gameOver).toBe(true);
  expect(game.activePlayer).toBeNull();
  expect(game.echo.nextPlayer).toBeNull();
  expect(opponent.hand.cards).toHaveLength(1);
  expect(await opponent.playCard(opponent.hand.cards[0])).toBe(false);
  expect(game.echo.deck.discardPile.cards).toHaveLength(1);
  expect(game.turnGlow.transition).toBeNull();

  game.resetDeck();
  expect(game.echo.winner).toBeNull();
  expect(game.echo.gameOver).toBe(false);
  expect(game.echo.direction).toBe(false);
});

test.each([
  [0, false, 1],
  [650, false, 2],
  [650, true, 1],
  [1600, true, 2],
])(
  'resets and redeals %i ms into the opponent turn (slow: %s)',
  async (opponentTime, slowPlay, discardCount) => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });
    const game = new Game(true, { numPlayers: 2, deckSize: 4, slowPlay });
    const {
      deck,
      players: [player, opponent],
    } = game.echo;
    const original = [...deck.drawPile.cards];
    const options = { dealAll: true, dealDuration: 20 };
    const deal = game.deal(options);
    await vi.runAllTimersAsync();
    await deal;

    const play = player.playCard(player.hand.cards[0]);
    await vi.advanceTimersByTimeAsync(300);
    expect(await play).toBe(true);
    expect(opponent.hasTurn).toBe(true);
    await vi.advanceTimersByTimeAsync(opponentTime);
    expect(deck.discardPile.cards).toHaveLength(discardCount);

    game.resetDeck();
    expect(game.activePlayer).toBeNull();
    expect(deck.drawPile.cards).toEqual(original);
    expect(deck.discardPile.cards).toHaveLength(0);
    const newDeal = game.deal(options);
    await vi.runAllTimersAsync();
    await newDeal;

    expect(player.hasTurn).toBe(true);
    expect(player.hand.cards).toHaveLength(2);
    expect(opponent.hand.cards).toHaveLength(2);
    expect(deck.discardPile.cards).toHaveLength(0);
  }
);

test('sorts matching values by color and keeps that sort after drawing cards', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });

  const game = new Game(true, {
    numPlayers: 1,
    handSize: 9,
  });
  const [player] = game.echo.players;
  const { cards } = player.hand;
  const deal = game.deal({ dealMethod: 'batch', dealDuration: 80 });
  await vi.runAllTimersAsync();
  await deal;

  player.toggleHandSort();
  expect(cards.slice(0, 3).map(String)).toEqual([
    'blue 1',
    'yellow 1',
    'green 1',
  ]);

  const draw = game.echo.deck.drawCards(player.hand, 3, 80);
  await vi.runAllTimersAsync();
  await draw;

  const colors = ['red', 'blue', 'yellow', 'green'];
  const values = [1, 2, 3];
  const [opener] = game.echo.deck.discardPile.cards;
  const numberFirst = values
    .flatMap(value => colors.map(color => `${color} ${value}`))
    .filter(card => card !== String(opener));
  expect(cards.map(String)).toEqual(numberFirst);
  expect(game.actors.filter(card => card !== opener).map(String)).toEqual(
    numberFirst
  );

  player.toggleHandSort();
  expect(cards.map(String)).toEqual(
    colors
      .flatMap(color => values.map(value => `${color} ${value}`))
      .filter(card => card !== String(opener))
  );
});

test.each(['batch', 'round-robin'])(
  'waits to deal and restores the original deck when resetting a %s deal',
  async dealMethod => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });

    const game = new Game(false, { numPlayers: 2, deckSize: 10 });
    const { players, deck } = game.echo;
    const originalPile = [...deck.drawPile.cards];
    const handSizes = () => players.map(player => player.hand.cards.length);
    await vi.runAllTimersAsync();
    expect(game.dealFinished).toBeNull();
    expect(handSizes()).toEqual([0, 0]);
    expect(deck.drawPile.cards).toEqual(originalPile);

    const options = { dealAll: true, dealMethod, dealDuration: 80 };
    const interruptedDeal = game.deal(options);
    expect(game.deal(options)).toBe(interruptedDeal);
    await vi.advanceTimersByTimeAsync(80);
    expect(deck.drawPile.cards).toHaveLength(8);

    game.resetDeck();
    expect(handSizes()).toEqual([0, 0]);
    expect(deck.drawPile.cards).toEqual(originalPile);
    expect(game.actors).toEqual(originalPile);
    expect(originalPile.every(card => !card.faceUp)).toBe(true);

    const nextDeal = game.deal(options);
    await vi.runAllTimersAsync();
    await Promise.all([interruptedDeal, nextDeal]);
    expect(handSizes()).toEqual([5, 5]);
    expect(deck.drawPile.cards).toHaveLength(0);

    game.resetDeck();
    expect(handSizes()).toEqual([0, 0]);
    expect(deck.drawPile.cards).toEqual(originalPile);
  }
);
