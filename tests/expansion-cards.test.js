import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Card } from '../src/components/card.js';
import { Game } from '../src/components/game.js';
import * as mimicNumberPad from '../src/components/mimic-number-pad.js';
import * as shieldResponse from '../src/components/shield-response.js';
import * as wildColorPicker from '../src/components/wild-color-picker.js';
import * as display from '../src/display.js';

beforeEach(() => {
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  vi.spyOn(Card.prototype, 'moveTo').mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const number = (color, value) =>
  new Card({ type: 'number', color, value, symbol: String(value) });
const action = (type, color = 'all') => new Card({ type, color, symbol: type });
const fourBombs = () =>
  ['red', 'yellow', 'blue', 'green'].map(color => action('bomb', color));

function setupRound(
  hands,
  stock = [],
  opening = number('red', 0),
  debug = false
) {
  const game = new Game(false, { numPlayers: hands.length, debug });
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

function boardClicks(game, touch = false) {
  for (const [index, card] of game.echo.players[0].hand.cards.entries()) {
    card.setPosition({ x: 75 + index * 75, y: 428, theta: 0 });
  }
  vi.spyOn(display, 'cardContainsPoint').mockImplementation(
    (card, x, y, lift = 0) =>
      Math.abs(x - card.pos.x) <= 35 && Math.abs(y - card.pos.y + lift) <= 50
  );
  const canvas = {
    width: 500,
    height: 500,
    clientWidth: 500,
    clientHeight: 500,
  };
  return card =>
    game.handleBoardClick(
      {
        currentTarget: canvas,
        offsetX: card.pos.x,
        offsetY: card.pos.y - game.cardLiftFor(card, 0),
      },
      touch
    );
}

test.each([
  { slowPlay: false, fromDiscard: false, duration: 165 },
  { slowPlay: true, fromDiscard: false, duration: 420 },
  { slowPlay: true, fromDiscard: true, duration: 420 },
])(
  'uses $duration ms per Sequence discard (slow: $slowPlay, from discard: $fromDiscard)',
  async ({ slowPlay, fromDiscard, duration }) => {
    const sequence = action('sequence', 'red');
    const run = [number('red', 1), number('red', 2)];
    const hand = fromDiscard ? run : [sequence, ...run];
    const opening = fromDiscard ? sequence : number('red', 0);
    const {
      game,
      deck,
      players: [player],
    } = setupRound([hand, [number('blue', 5)]], [], opening);
    game.slowPlay = slowPlay;
    const discard = vi.spyOn(deck, 'discardCard');
    expect(await player.playCard(sequence, undefined, run)).toBe(true);
    expect(discard.mock.calls.map(([, card, time]) => [card, time])).toEqual(
      hand.map(card => [card, duration])
    );
  }
);

test('touch selects, changes, rejects and cancels before playing or drawing', async () => {
  const first = number('red', 1);
  const second = number('red', 2);
  const illegal = number('blue', 4);
  const { game, deck, players } = setupRound(
    [[first, second, illegal], [number('blue', 5)]],
    [number('yellow', 3)]
  );
  const tap = boardClicks(game, true);
  deck.discardPile.cards.at(-1).setPosition(deck.discardPile.pos);
  const play = vi.spyOn(players[0], 'playCard').mockResolvedValue(true);
  const draw = vi.spyOn(game, 'drawCards').mockResolvedValue(true);
  game.onTouchHint = vi.fn();
  tap(first);
  expect(game.cardLiftFor(first, 0)).toBeGreaterThan(0);
  tap(first);
  expect(game.touchCard).toBeNull();
  tap(first);
  tap(second);
  tap(illegal);
  expect(game.onTouchHint).toHaveBeenCalled();
  expect(game.touchCard).toBe(second);
  expect(play).not.toHaveBeenCalled();
  tap(deck.discardPile);
  expect(play).toHaveBeenCalledExactlyOnceWith(second);
  tap(deck.drawPile);
  expect(game.touchCard).toBeNull();
  expect(draw).not.toHaveBeenCalled();
  tap(deck.drawPile);
  expect(draw).toHaveBeenCalledExactlyOnceWith(players[0]);
});

test('touch keeps incomplete combinations and removes fuel or cancels on the table', () => {
  const bomb = action('bomb', 'red');
  const fuel = number('red', 2);
  const extraFuel = number('red', 3);
  const { game, deck, players } = setupRound([
    [bomb, fuel, extraFuel],
    [number('blue', 5)],
  ]);
  const tap = boardClicks(game, true);
  deck.discardPile.cards.at(-1).setPosition(deck.discardPile.pos);
  const play = vi.spyOn(players[0], 'playCard').mockResolvedValue(true);
  tap(bomb);
  tap(deck.discardPile);
  expect(game.comboSelection.card).toBe(bomb);
  expect(play).not.toHaveBeenCalled();
  tap(fuel);
  expect(game.comboReady).toBe(true);
  tap(extraFuel);
  tap(fuel);
  expect(game.comboSelection.companions).toEqual([extraFuel]);
  tap(extraFuel);
  expect(game.comboReady).toBe(false);
  tap({ pos: { x: 30, y: 120 } });
  expect(game.comboSelection).toBeNull();
  tap(bomb);
  tap(fuel);
  tap(deck.discardPile);
  expect(play).toHaveBeenCalledExactlyOnceWith(bomb, undefined, [fuel]);
});

test.each([true, false])(
  'touch removes one Sequence card and can restore a gap (from discard: %s)',
  fromDiscard => {
    const sequence = action('sequence', 'red');
    const run = [number('red', 1), number('red', 2), number('red', 3)];
    const hand = fromDiscard ? run : [sequence, ...run];
    const opening = fromDiscard ? sequence : number('red', 9);
    const { game, deck, players } = setupRound(
      [hand, [number('blue', 5)]],
      [],
      opening
    );
    const tap = boardClicks(game, true);
    opening.setPosition(deck.discardPile.pos);
    const play = vi.spyOn(players[0], 'playCard').mockResolvedValue(true);
    tap(fromDiscard ? deck.discardPile : sequence);
    run.forEach(tap);
    expect(game.comboReady).toBe(true);
    tap(run[1]);
    expect(game.comboSelection.companions).toEqual([run[0], run[2]]);
    expect(game.comboSelection.lifts.has(run[1])).toBe(false);
    expect(game.comboReady).toBe(false);
    tap(deck.discardPile);
    tap({ pos: { x: 490, y: 440 } });
    expect(play).not.toHaveBeenCalled();
    expect(game.comboSelection.companions).toEqual([run[0], run[2]]);
    tap(run[1]);
    expect(game.comboSelection.companions).toEqual(run);
    expect(game.comboReady).toBe(true);
    tap(deck.discardPile);
    expect(play).toHaveBeenCalledExactlyOnceWith(sequence, undefined, run);
    tap({ pos: { x: 30, y: 120 } });
    expect(game.comboSelection).toBeNull();
  }
);

function drawEffectFrames(game) {
  const ctx = {
    canvas: { width: 500, height: 500 },
    globalAlpha: 1,
    save() {},
    restore() {},
    strokeText() {},
    fillText() {},
    translate() {},
    scale() {},
    measureText: () => ({ width: 24 }),
  };
  vi.spyOn(game, 'draw').mockImplementation(() => {
    game.effectMessages.draw(ctx, performance.now());
  });
  return () => game.integrate();
}

async function finishEffectFrames(game) {
  const frame = drawEffectFrames(game);
  while (game.effectMessages.isPlaying) {
    frame();
    await vi.advanceTimersByTimeAsync(1200);
    frame();
    await vi.advanceTimersByTimeAsync(0);
  }
}

async function finishAnimatedPlay(game) {
  await vi.runAllTimersAsync();
  while (game.effectMessages.isPlaying || game.forcedDraw) {
    await finishEffectFrames(game);
    if (game.forcedDraw)
      expect(await game.drawCards(game.forcedDraw.player)).toBe(true);
    await vi.runAllTimersAsync();
  }
}

test.each([
  ['OBLITERATE!', 0.049, false],
  ['ECHO BOMB', 0.05, false],
  ['ECHO BOMB', 0.05, true],
])('Echo Bomb %s, roll %s, exposed %s', async (banner, roll, fromDiscard) => {
  vi.useFakeTimers();
  const bombs = fourBombs();
  const exposed = fromDiscard ? bombs[3] : null;
  const handBombs = fromDiscard ? bombs.slice(0, 3) : bombs;
  const rest = [action('wild4'), action('refresh'), action('battle')];
  const opening = number('green', 9);
  const shield = action('shield');
  const counter = action('bomb', 'red');
  const stock = [number('blue', 1)];
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [
      [...handBombs, ...rest],
      [shield, counter],
    ],
    stock,
    exposed ?? opening,
    true
  );
  expect(game.canPlayEchoBomb(opponent)).toBe(false);
  game.pendingDraw = 2;
  expect(await game.playEchoBomb(user)).toBe(false);
  game.pendingDraw = 0;
  game.isRunning = true;
  const click = boardClicks(game);
  const message = vi.spyOn(game.effectMessages, 'show');
  expect(await game.playEchoBomb(user)).toBe(false);
  const play = vi.spyOn(game, 'playEchoBomb');
  if (exposed) exposed.setPosition(deck.discardPile.pos);
  bombs.slice(0, 3).forEach(click);
  click(deck.discardPile);
  expect(play).not.toHaveBeenCalled();
  if (exposed) expect(game.comboSelection.bombs).toEqual(bombs);
  else click(bombs[3]);
  click(deck.discardPile);
  expect(game.echoBombEffect.phase).toBe('fusion');
  expect(game.echoBombEffect.bombs).toEqual(bombs);
  const finish = play.mock.results[0].value;
  click(deck.discardPile);
  await vi.runAllTimersAsync();
  expect(game.echoBombEffect.phase).toBe('hover');
  expect(user.hand.cards).toEqual(rest);
  expect(game.canDraw(user)).toBe(false);
  expect(game.canUndo).toBe(false);
  click(deck.discardPile);
  await vi.runAllTimersAsync();
  expect(game.echoBombEffect.phase).toBe('hover');
  expect(game.echo.winner).toBeNull();
  // Make each flight take time so the ordering is observable.
  for (const card of rest) {
    vi.spyOn(card, 'moveTo').mockImplementation(
      (_pos, ms) => new Promise(resolve => setTimeout(resolve, ms))
    );
  }
  click({ pos: game.echoBombEffect.hoverPosition(performance.now()) });
  await vi.advanceTimersByTimeAsync(1);
  expect(user.hand.cards).toHaveLength(2);
  expect(deck.discardPile.cards.at(-1)).toBe(rest[0]);
  await vi.advanceTimersByTimeAsync(235);
  expect(user.hand.cards).toHaveLength(1);
  expect(deck.discardPile.cards.at(-1)).toBe(rest[1]);
  await vi.advanceTimersByTimeAsync(470);
  expect(game.echoBombEffect.phase).toBe('slam');
  expect(message).not.toHaveBeenCalled();
  vi.spyOn(Math, 'random').mockReturnValue(roll);
  await vi.advanceTimersByTimeAsync(420);
  expect(game.echoBombEffect.phase).toBe('shockwave');
  expect(message).toHaveBeenCalledExactlyOnceWith(banner, {
    motion: 'impact',
  });
  expect(game.echo.winner).toBeNull();
  await vi.runAllTimersAsync();
  expect(await finish).toBe(true);
  expect(message).toHaveBeenCalledOnce();
  expect(game.echo.winner).toBe(user);
  expect(game.turnEffect).toContain('Echo Bomb');
  expect(user.hand.cards).toEqual([]);
  expect(opponent.hand.cards).toEqual([shield, counter]);
  expect(deck.drawPile.cards).toEqual(stock);
  expect(deck.discardPile.cards).toEqual([
    exposed ?? opening,
    ...handBombs,
    ...rest,
  ]);
  expect(game.debugHistory.actions).toHaveLength(1);
  expect(game.undoLastAction()).toBe(true);
  expect(game.echoBombWon).toBe(false);
  expect(game.echo.winner).toBeNull();
  expect(game.canPlayEchoBomb(user)).toBe(true);
  expect(deck.discardPile.cards).toEqual([exposed ?? opening]);
  expect(game.redoLastAction()).toBe(true);
  expect(game.echoBombWon).toBe(true);
  expect(game.echo.winner).toBe(user);
});

test('Echo Bomb accepts the chosen copies in any order and can be cancelled before or during the reveal', async () => {
  vi.useFakeTimers();
  const [red, yellow, blue, green] = fourBombs();
  const otherRed = action('bomb', 'red');
  const fuel = number('red', 7);
  const {
    game,
    deck,
    players: [user],
  } = setupRound([
    [red, yellow, blue, green, otherRed, fuel],
    [action('shield')],
  ]);
  game.isRunning = true;
  const click = boardClicks(game);
  click(blue);
  click(green);
  click(blue);
  expect(game.comboSelection.bombs).toEqual([green]);
  await game.handleKeyDown({ key: 'Escape' });
  expect(game.comboSelection).toBeNull();
  click(red);
  click(fuel);
  expect(game.comboSelection.companions).toEqual([fuel]);
  await game.handleKeyDown({ key: 'Escape' });
  [otherRed, green, red, fuel, yellow, blue].forEach(click);
  expect(game.comboSelection.bombs).toEqual([otherRed, green, yellow, blue]);
  const play = vi.spyOn(game, 'playEchoBomb');
  click(deck.discardPile);
  await vi.runAllTimersAsync();
  expect(user.hand.cards).toEqual([red, fuel]);
  game.resetDeck();
  expect(await play.mock.results[0].value).toBe(false);
  expect(game.echoBombEffect).toBeNull();
  expect(game.echo.gameOver).toBe(false);
  expect(deck.discardPile.cards).toEqual([]);
});

test('a full set can still play a single counter against an armed Bomb', async () => {
  const bombs = fourBombs();
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [bombs, [number('blue', 2)]],
    [number('red', 3), number('red', 4)],
    action('bomb', 'red')
  );
  game.armedBomb = { player: opponent, penalty: 2 };
  const click = boardClicks(game);
  const play = vi.spyOn(user, 'playCard');
  click(bombs[2]);
  click(deck.discardPile);
  expect(await play.mock.results[0].value).toBe(true);
  expect(opponent.hand.cards).toHaveLength(3);
  expect(game.echo.winner).toBeNull();
});

test('Echo Bomb needs all four colors and can be completed by a voluntary draw', async () => {
  const [red, yellow, blue, green] = fourBombs();
  const extraRed = action('bomb', 'red');
  const {
    game,
    players: [user],
  } = setupRound(
    [[red, yellow, blue, extraRed], [number('yellow', 4)]],
    [green]
  );
  expect(game.canPlayEchoBomb(user)).toBe(false);
  expect(await game.drawCards(user)).toBe(true);
  expect(game.canPlayCard(user, green)).toBe(false);
  expect(game.activePlayer).toBe(user);
  expect(game.canPlayEchoBomb(user)).toBe(true);
  expect(await game.playEchoBomb(user)).toBe(true);
  expect(game.echo.winner).toBe(user);
});

test('a voluntary draw can complete a set with the exposed Bomb, including on the follow-up', async () => {
  const [red, yellow, blue, green] = fourBombs();
  const buried = action('bomb', 'red');
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[yellow, blue], [number('red', 5)]], [green], red);
  deck.discardPile.cards.unshift(buried);
  expect(game.canPlayEchoBomb(user)).toBe(false);
  await game.drawCards(user);
  expect(game.activePlayer).toBe(user);
  expect(game.canPlayCard(user, green)).toBe(false);
  expect(game.echoBombCards(user)).toEqual([red, yellow, blue, green]);
  expect(await game.playEchoBomb(user, [buried, yellow, blue, green])).toBe(
    false
  );
  game.drawPlayOptions.delete(green);
  expect(game.canPlayEchoBomb(user)).toBe(false);
  game.drawPlayOptions.add(green);
  expect(await game.playEchoBomb(user)).toBe(true);
  expect(deck.discardPile.cards).toEqual([buried, red, yellow, blue, green]);
});

test('a computer can win with Echo Bomb when just the four Bombs are left', async () => {
  const bombs = fourBombs();
  const {
    game,
    players: [, opponent],
  } = setupRound([[number('red', 1)], bombs]);
  game.advanceTurn(game.roundController.signal, 1);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.winner).toBe(opponent);
  expect(game.echo.deck.discardPile.cards.slice(-4)).toEqual(bombs);
});

test.each([false, true])(
  'an Echo Bomb cannot be used as a response to a final Bomb with exposed ingredient %s',
  async fromDiscard => {
    const bombs = fromDiscard ? fourBombs().slice(1) : fourBombs();
    const bomb = action('bomb', 'red');
    const {
      game,
      players: [user, opponent],
    } = setupRound([bombs, [bomb, number('red', 3)]]);
    game.advanceTurn(game.roundController.signal, 1);
    expect(await opponent.playCard(bomb)).toBe(true);
    expect(game.isBombFinishPending).toBe(true);
    expect(game.canPlayEchoBomb(user)).toBe(false);
    expect(game.canPlayCard(user, bombs[0])).toBe(true);
  }
);

test('the debugger rewinds and restores the full action log and clears redo after a new play', async () => {
  const numbers = Array.from({ length: 8 }, (_, rank) =>
    number('red', rank + 1)
  );
  const opening = number('red', 0);
  const { game, deck, players } = setupRound(
    [
      numbers.filter((_, index) => index % 2 === 0),
      numbers.filter((_, index) => index % 2 !== 0),
    ],
    [],
    opening,
    true
  );
  expect(game.canUndo).toBe(false);
  expect(game.canRedo).toBe(false);
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  for (const card of numbers.slice(0, 6)) {
    const play = game.activePlayer.playCard(card);
    now += 300;
    expect(await play).toBe(true);
  }
  const loggedCards = () =>
    game.debugHistory.actions.map(action => action.cards[0]);
  expect(loggedCards()).toEqual(numbers.slice(0, 6));
  expect(game.debugHistory.actions.at(-1).durationMs).toBe(300);

  expect(game.undoLastAction()).toBe(true);
  expect(deck.discardPile.cards).toEqual([opening, ...numbers.slice(0, 5)]);
  expect(players[1].hand.cards).toEqual([numbers[5], numbers[7]]);
  expect(game.activePlayer).toBe(players[1]);
  expect(loggedCards()).toEqual(numbers.slice(0, 5));
  expect(game.undoLastAction()).toBe(true);
  expect(loggedCards()).toEqual(numbers.slice(0, 4));
  expect(game.redoLastAction()).toBe(true);
  expect(game.activePlayer).toBe(players[1]);
  expect(loggedCards()).toEqual(numbers.slice(0, 5));
  expect(game.redoLastAction()).toBe(true);
  expect(game.canRedo).toBe(false);
  expect(deck.discardPile.cards).toEqual([opening, ...numbers.slice(0, 6)]);
  expect(players[1].hand.cards).toEqual([numbers[7]]);
  expect(loggedCards()).toEqual(numbers.slice(0, 6));
  expect(game.debugHistory.actions.at(-1).durationMs).toBe(300);

  expect(game.undoLastAction()).toBe(true);
  expect(game.canRedo).toBe(true);
  expect(await players[1].playCard(numbers[7])).toBe(true);
  expect(game.redoLastAction()).toBe(false);
  expect(loggedCards()).toEqual([...numbers.slice(0, 5), numbers[7]]);

  expect(game.undoLastAction()).toBe(true);
  game.resetDeck();
  expect(game.debugHistory.actions).toEqual([]);
  expect(game.canUndo).toBe(false);
  expect(game.canRedo).toBe(false);
});

test('undo restores the hand, draw pile, and Surge before an amplified draw attack', async () => {
  const surge = action('powerSurge', 'red');
  const wildFour = action('wild4');
  const stock = Array.from({ length: 8 }, (_, rank) => number('green', rank));
  const {
    game,
    deck,
    players: [owner, attacker, target],
  } = setupRound(
    [
      [surge, number('red', 9)],
      [wildFour, number('blue', 8)],
      [number('red', 7)],
    ],
    stock,
    number('red', 0),
    true
  );
  expect(await owner.playCard(surge)).toBe(true);
  expect(await attacker.playCard(wildFour, 'blue')).toBe(true);
  expect(game.debugHistory.actions.at(-1)).toMatchObject({
    cards: [wildFour],
    penalty: 8,
    target: target.name,
    wildColor: 'blue',
  });
  expect(target.hand.cards).toHaveLength(9);

  game.setOpponentAutoPlay(true);
  expect(game.undoLastAction()).toBe(true);
  expect(game.autoPlayOpponents).toBe(false);
  expect(deck.drawPile.cards).toEqual([...stock].reverse());
  expect(stock.every(card => !card.faceUp)).toBe(true);
  expect(target.hand.cards).toHaveLength(1);

  expect(game.activePlayer).toBe(attacker);
  expect(game.pendingDraw).toBe(0);
  expect(game.powerSurge).toEqual({
    owner,
    multiplier: 2,
    turnsRemaining: null,
  });
  expect(game.wildColor).toBeNull();
  expect(attacker.hand.cards).toContain(wildFour);

  expect(game.redoLastAction()).toBe(true);
  expect(game.wildColor).toBe('blue');
  expect(game.powerSurge).toBeNull();
  expect(deck.discardPile.cards.at(-1)).toBe(wildFour);
  expect(game.pendingDraw).toBe(0);
  expect(game.activePlayer).toBe(owner);
  expect(target.hand.cards.slice(1)).toEqual(stock);
  expect(deck.drawPile.cards).toEqual([]);
  expect(game.debugHistory.actions.at(-1).effect).toContain('drew 8');
  expect(game.autoPlayOpponents).toBe(false);
});

test('undoing a pass restores the option to play the card that was drawn', async () => {
  const drawn = number('red', 5);
  const original = number('blue', 2);
  const {
    game,
    deck,
    players: [user],
  } = setupRound(
    [[original], [number('red', 8)]],
    [drawn],
    number('red', 0),
    true
  );
  expect(await game.drawCards(user)).toBe(true);
  expect(await game.drawCards(user)).toBe(true);
  expect(game.debugHistory.actions.at(-1).message).toBe('passed.');

  expect(game.undoLastAction()).toBe(true);
  expect(game.activePlayer).toBe(user);
  expect(game.canPlayCard(user, drawn)).toBe(true);
  expect(deck.drawPile.cards).toHaveLength(0);
  expect(game.undoLastAction()).toBe(true);
  expect(user.hand.cards).toEqual([original]);
  expect(deck.drawPile.cards).toEqual([drawn]);
});

test('undo reopens a round and redo restores the original winner', async () => {
  const last = number('red', 5);
  const {
    game,
    players: [user],
  } = setupRound([[last], [number('blue', 8)]], [], number('red', 0), true);
  expect(await user.playCard(last)).toBe(true);
  expect(game.echo.winner).toBe(user);
  expect(game.debugHistory.actions.at(-1).won).toBe(true);
  expect(game.undoLastAction()).toBe(true);
  expect(game.echo.winner).toBeNull();
  expect(game.echo.gameOver).toBe(false);
  expect(game.activePlayer).toBe(user);
  expect(user.hand.cards).toEqual([last]);
  expect(game.redoLastAction()).toBe(true);
  expect(game.echo.winner).toBe(user);
  expect(game.echo.gameOver).toBe(true);
  expect(game.activePlayer).toBeNull();
  expect(user.hand.cards).toEqual([]);
});

test('Echo replays the original action with Power Surge and matches its color', async () => {
  const surge = action('powerSurge', 'red');
  const copy = action('echo', 'red');
  const drawTwo = action('draw2', 'blue');
  const blue = number('blue', 4);
  const red = number('red', 5);
  const {
    game,
    deck,
    players: [owner, copier, target],
  } = setupRound(
    [[surge, red, blue], [copy, number('blue', 2)], [number('red', 6)]],
    Array.from({ length: 4 }, (_, rank) => number('green', rank)),
    number('red', 9)
  );
  expect(await owner.playCard(surge)).toBe(true);
  deck.discardPile.cards.push(drawTwo, number('red', 1));
  expect(await copier.playCard(copy)).toBe(true);
  expect(deck.discardPile.cards.slice(-2)).toEqual([copy, drawTwo]);
  expect(game.powerSurge).toBeNull();
  expect(game.activePlayer).toBe(owner);
  expect(target.hand.cards).toHaveLength(5);
  expect(game.canPlayCard(owner, blue)).toBe(true);
  expect(game.canPlayCard(owner, red)).toBe(false);
});

test.each([
  { multiplier: 1, shielded: false, penalty: 4 },
  { multiplier: 2, shielded: false, penalty: 8 },
  { multiplier: 2, shielded: true, penalty: 0 },
])(
  'Echo replays Wild Draw Four with ×$multiplier and a Shield present = $shielded',
  async ({ multiplier, shielded, penalty }) => {
    vi.useFakeTimers();
    const earlier = action('draw2', 'red');
    const wildFour = action('wild4');
    const copy = action('echo', 'red');
    const shield = action('shield', 'blue');
    const blue = number('blue', 4);
    const red = number('red', 4);
    const {
      game,
      deck,
      players: [user, target, next],
    } = setupRound(
      [
        [copy, number('red', 8)],
        shielded ? [shield, number('red', 6)] : [number('red', 6)],
        [blue, red],
      ],
      Array.from({ length: 8 }, (_, rank) => number('green', rank)),
      earlier
    );
    deck.discardPile.cards.push(wildFour, number('red', 9));
    if (multiplier > 1)
      game.powerSurge = { owner: user, multiplier, turnsRemaining: null };
    game.isRunning = true;
    const choose = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockImplementation(async () => {
        expect(deck.discardPile.cards.slice(-2)).toEqual([copy, wildFour]);
        expect(user.hand.cards).not.toContain(copy);
        return 'blue';
      });

    const play = user.playCard(copy);
    expect(choose).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    await finishEffectFrames(game);
    if (shielded) {
      expect(game.forcedDraw).toMatchObject({ player: user, count: 8 });
      expect(user.hand.cards).toHaveLength(1);
      boardClicks(game)(deck.drawPile.cards.at(-1));
      await vi.runAllTimersAsync();
    }
    expect(await play).toBe(true);
    expect(choose).toHaveBeenCalledExactlyOnceWith(
      game.roundController.signal,
      {
        required: true,
      }
    );
    expect(game.activePlayer).toBe(shielded ? target : next);
    expect(game.powerSurge).toBeNull();
    expect(game.turnEffect).toContain('Echo copied Wild Draw Four.');

    if (shielded) {
      expect(deck.discardPile.cards.at(-1)).toBe(shield);
      expect(game.pendingDraw).toBe(0);
      expect(user.hand.cards).toHaveLength(1 + 4 * multiplier);
    } else {
      expect(game.wildColor).toBe('blue');
      expect(target.hand.cards).toHaveLength(1 + penalty);
      expect(game.activePlayer).toBe(next);
      expect(game.canPlayCard(next, blue)).toBe(true);
      expect(game.canPlayCard(next, red)).toBe(false);
    }
  }
);

test.each(['finish', 'reset'])(
  'Echo moves the original action card and can %s safely',
  async outcome => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
    const choice = vi.spyOn(mimicNumberPad, 'chooseMimicRank');
    const actionCard = action('draw2', 'blue');
    const copy = action('echo', 'red');
    const opening = number('red', 9);
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound(
      [[copy, number('red', 3)], [number('blue', 4)]],
      [number('blue', 1), number('blue', 2)],
      actionCard,
      true
    );
    deck.discardPile.cards.push(opening);
    actionCard.setPosition(deck.discardPile.pos);
    game.isRunning = true;
    const play = user.playCard(copy);

    await vi.advanceTimersByTimeAsync(300);
    expect(choice).not.toHaveBeenCalled();
    expect(game.actors.at(-1)).toBe(actionCard);
    expect(deck.discardPile.cards).toEqual([actionCard, opening, copy]);
    expect(game.pendingDraw).toBe(0);
    expect(game.activePlayer).toBe(user);

    await vi.advanceTimersByTimeAsync(175);
    game.update();
    expect(actionCard.pos.x).toBeCloseTo(deck.discardPile.pos.x + 44);

    if (outcome === 'reset') {
      game.resetDeck();
      await vi.runAllTimersAsync();
      expect(await play).toBe(false);
      expect(deck.discardPile.cards).toEqual([]);
      expect(
        deck.drawPile.cards.filter(card => card === actionCard)
      ).toHaveLength(1);
      expect(game.activePlayer).toBeNull();
      expect(game.pendingDraw).toBe(0);
      return;
    }

    await vi.advanceTimersByTimeAsync(320);
    game.update();
    expect(actionCard.pos.x).toBeCloseTo(deck.discardPile.pos.x + 44);
    await vi.advanceTimersByTimeAsync(145);
    expect(game.actors.at(-1)).toBe(actionCard);
    expect(actionCard.pos).toMatchObject({
      x: deck.discardPile.pos.x,
      y: deck.discardPile.pos.y,
    });
    expect(deck.discardPile.cards).toEqual([opening, copy, actionCard]);
    expect(game.pendingDraw).toBe(0);

    await finishAnimatedPlay(game);
    expect(await play).toBe(true);
    game.update();
    expect(deck.discardPile.cards).toEqual([opening, copy, actionCard]);
    game.actors = [
      actionCard,
      ...game.actors.filter(card => card !== actionCard),
    ];
    expect(
      game
        .actorsInDrawOrder()
        .filter(card => deck.discardPile.cards.includes(card))
        .at(-1)
    ).toBe(actionCard);
    expect(game.activePlayer).toBe(user);
    expect(opponent.hand.cards).toHaveLength(3);
    expect(game.undoLastAction()).toBe(true);
    expect(deck.discardPile.cards).toEqual([actionCard, opening]);
    expect(user.hand.cards).toContain(copy);
  }
);

test.each([
  ['reverse', 'draw2', false, 2],
  ['draw2', 'reverse', true, 0],
  ['reverse', 'mimic', true, 0],
])(
  'Echo skips the Bomb and copies its latest eligible fuel when %s is followed by %s',
  async (earlierType, laterType, direction, penalty) => {
    const bomb = action('bomb', 'red');
    const earlier = action(earlierType, 'red');
    const later = action(laterType, 'red');
    const bridge = number('red', 6);
    const copy = action('echo', 'red');
    const {
      game,
      deck,
      players: [bomber, intervening, copier, next],
    } = setupRound(
      [
        [bomb, earlier, later, number('red', 3)],
        [bridge, number('blue', 7)],
        [copy, number('blue', 3)],
        [number('green', 8)],
      ],
      [number('yellow', 0), number('yellow', 1)]
    );

    expect(await bomber.playCard(bomb, undefined, [earlier, later])).toBe(true);
    expect(game.echo.direction).toBe(false);
    expect(game.activePlayer).toBe(intervening);
    expect(game.pendingDraw).toBe(0);
    expect(await intervening.playCard(bridge)).toBe(true);
    expect(await copier.playCard(copy)).toBe(true);
    expect(game.echo.direction).toBe(direction);
    expect(game.activePlayer).toBe(direction ? intervening : bomber);
    expect(next.hand.cards).toHaveLength(1 + penalty);
    expect(deck.discardPile.cards.at(-1)).toBe(
      laterType === 'mimic' ? earlier : later
    );
    expect(deck.discardPile.cards).toContain(bomb);
  }
);

test.each([
  ['wild', 'all', { wildColor: 'blue' }, 1],
  ['battle', 'all', { wildColor: 'blue' }, 5],
  ['refresh', 'all', { wildColor: 'blue' }, 1],
  ['draw7', 'all', { wildColor: 'blue' }, 7],
  ['trap', 'all', { wildColor: 'blue', trap: 5 }, 1],
  ['powerSurge', 'red', { powerSurge: { multiplier: 2 } }, 1],
  ['shield', 'red', { trap: 0 }, 1],
  ['reverse', 'red', {}, 1],
  ['skip', 'red', {}, 1],
])(
  'Echo replays %s through the normal card rules',
  async (type, color, state, targetSize) => {
    const source = action(type, color);
    const copy = action('echo', 'red');
    const highCard = number('red', 9);
    const stock = Array.from({ length: 6 }, (_, rank) =>
      number('yellow', rank)
    );
    const {
      game,
      deck,
      players: [user, target, next],
    } = setupRound(
      [[copy, highCard], [number('red', 1)], [number('red', 7)]],
      stock,
      source
    );
    // Earlier Echoes and ordinary number cards are transparent to the search.
    deck.discardPile.cards.push(action('echo', 'red'), number('red', 3));
    if (type === 'shield') game.trap = 1;

    expect(await user.playCard(copy, 'blue')).toBe(true);
    expect(deck.discardPile.cards.slice(-2)).toEqual([copy, source]);
    expect(game).toMatchObject(state);
    expect(target.hand.cards).toHaveLength(targetSize);
    expect(game.activePlayer).toBe(
      ['reverse', 'skip', 'draw7'].includes(type) ? next : target
    );
    if (type === 'refresh') expect(user.hand.cards).toEqual([stock[0]]);
  }
);

test.each(['red', 'all'])(
  'Echo replays a %s Sequence and lets the same player complete a mixed-color run',
  async color => {
    const sequence = action('sequence', color);
    const three = number('red', 3);
    const four = number('red', 4);
    const copy = action('echo', 'red');
    const drawTwo = action('draw2', 'red');
    const six = number('red', 6);
    const five = number('green', 5);
    const spare = number('yellow', 9);
    const {
      game,
      deck,
      players: [runner, copier, next],
    } = setupRound(
      [
        [sequence, three, four, number('yellow', 8)],
        [copy, six, five, spare],
        [number('red', 9)],
      ],
      [number('green', 1), number('green', 2)],
      drawTwo
    );
    expect(await runner.playCard(sequence, undefined, [three, four])).toBe(
      true
    );
    expect(
      await copier.playCard(copy, color === 'all' ? 'blue' : undefined)
    ).toBe(true);
    expect(deck.discardPile.cards).toEqual([
      drawTwo,
      three,
      four,
      copy,
      sequence,
    ]);
    expect(game.activePlayer).toBe(copier);
    expect(game.echoSequencePending).toBe(true);
    expect(await copier.playCard(six)).toBe(false);
    expect(await copier.playCard(sequence, undefined, [six, five])).toBe(true);
    expect(deck.discardPile.cards.slice(-3)).toEqual([sequence, six, five]);
    expect(copier.hand.cards).toEqual([spare]);
    expect(game.echoSequencePending).toBe(false);
    expect(game.activePlayer).toBe(next);
    expect(next.hand.cards).toHaveLength(1);
  }
);

test('Echo exposes the Sequence and ends the turn when the copier has no legal run', async () => {
  const sequence = action('sequence', 'red');
  const copy = action('echo', 'red');
  const lead = number('red', 3);
  const next = number('green', 4);
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [
      [copy, number('blue', 8)],
      [lead, next],
    ],
    [],
    number('red', 6)
  );
  deck.discardPile.cards.unshift(sequence);
  expect(await user.playCard(copy)).toBe(true);
  expect(deck.discardPile.cards.at(-1)).toBe(sequence);
  expect(game.activePlayer).toBe(opponent);
  expect(game.echoSequencePending).toBe(false);
  expect(game.discardRun(opponent)?.companions).toEqual([lead, next]);
});

test('Echo stays on top when a played Mimic has no eligible action beneath it', async () => {
  const mimic = action('mimic', 'red');
  const copy = action('echo', 'red');
  const {
    game,
    deck,
    players: [user, copier],
  } = setupRound(
    [
      [mimic, number('yellow', 9)],
      [copy, number('green', 7)],
    ],
    [],
    number('blue', 5)
  );
  expect(await user.playCard(mimic)).toBe(true);
  expect(game.matchSymbol).toBe('5');
  expect(await copier.playCard(copy)).toBe(true);
  expect(deck.discardPile.cards.slice(-2)).toEqual([mimic, copy]);
  expect(game.matchSymbol).toBe(copy.symbol);
  expect(game.activeColor).toBe(copy.color);
});

test('Mimic can match a number across colors and leaves its printed color active', async () => {
  const mimic = action('mimic', 'blue');
  const redSix = number('red', 6);
  const blueThree = number('blue', 3);
  const redThree = number('red', 3);
  const {
    game,
    players: [user, opponent],
  } = setupRound(
    [
      [mimic, number('green', 8)],
      [redSix, blueThree, redThree],
    ],
    [],
    number('yellow', 6)
  );
  expect(await user.playCard(mimic)).toBe(true);
  expect(game.matchSymbol).toBe('6');
  expect(game.canPlayCard(opponent, redSix)).toBe(true);
  expect(game.canPlayCard(opponent, blueThree)).toBe(true);
  expect(game.canPlayCard(opponent, redThree)).toBe(false);
});

test('MIMIC finishes before the chosen number is revealed and Undo reverses it', async () => {
  vi.useFakeTimers();
  const mimic = action('mimic', 'red');
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [[mimic, number('yellow', 9)], [number('blue', 5)]],
    [],
    number('red', 0),
    true
  );
  game.isRunning = true;
  const frame = drawEffectFrames(game);
  const message = vi.spyOn(game.effectMessages, 'show');
  vi.spyOn(mimicNumberPad, 'chooseMimicRank').mockResolvedValue(5);
  const play = user.playCard(mimic);
  await vi.advanceTimersByTimeAsync(300);
  expect(message).toHaveBeenCalledExactlyOnceWith('MIMIC', {
    motion: 'refresh',
  });
  frame();
  await vi.advanceTimersByTimeAsync(1199);
  frame();
  expect(game.mimicTransform).toBeNull();
  expect(game.mimicFaces.has(mimic)).toBe(false);

  await vi.advanceTimersByTimeAsync(1);
  frame();
  await vi.advanceTimersByTimeAsync(0);
  expect(game.mimicTransform).toMatchObject({ card: mimic, rank: 5 });
  expect(game.activePlayer).toBe(user);
  expect(deck.discardPile.cards.at(-1)).toBe(mimic);

  await vi.runAllTimersAsync();
  expect(await play).toBe(true);
  expect(game.mimicTransform).toBeNull();
  expect(game.mimicFaces.get(mimic)).toBe(5);
  expect(game.activePlayer).toBe(opponent);

  expect(game.undoLastAction()).toBe(true);
  expect(game.mimicFaces.has(mimic)).toBe(false);
  expect(user.hand.cards).toContain(mimic);
  expect(game.redoLastAction()).toBe(true);
  expect(game.mimicFaces.get(mimic)).toBe(5);
  expect(deck.discardPile.cards.at(-1)).toBe(mimic);
});

test('recycling clears a Mimic’s chosen face and preserves the Mimic on top', async () => {
  const recycled = action('mimic', 'red');
  const top = action('mimic', 'blue');
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [
      [recycled, number('green', 8)],
      [top, number('green', 9)],
    ],
    [],
    number('yellow', 5),
    true
  );
  vi.spyOn(deck, 'shuffleCards').mockImplementation(() => {});
  expect(await user.playCard(recycled)).toBe(true);
  expect(await opponent.playCard(top)).toBe(true);
  expect(game.mimicFaces.get(recycled)).toBe(5);

  const draw = game.drawCards(user);
  expect(deck.discardPile.cards).toEqual([top]);
  expect(deck.drawPile.cards).toContain(recycled);
  expect(game.mimicFaces.has(recycled)).toBe(false);
  expect(game.mimicFaces.get(top)).toBe(5);
  expect(game.matchSymbol).toBe('5');
  expect(await draw).toBe(true);
  expect(user.hand.cards).toContain(recycled);
  expect(recycled.type).toBe('mimic');

  expect(game.undoLastAction()).toBe(true);
  expect(deck.discardPile.cards).toContain(recycled);
  expect(game.mimicFaces.get(recycled)).toBe(5);
  expect(game.redoLastAction()).toBe(true);
  expect(user.hand.cards).toContain(recycled);
  expect(game.mimicFaces.has(recycled)).toBe(false);
});

test.each(['blue', 'all'])(
  'Mimic can end a %s Sequence at a chosen rank',
  async color => {
    vi.useFakeTimers();
    const mimic = action('mimic', 'green');
    const sequence = action('sequence', color);
    const four = number('blue', 4);
    const {
      game,
      players: [user],
    } = setupRound(
      [[sequence, four, mimic, number('yellow', 3)], [number('red', 9)]],
      [],
      number('blue', 8)
    );
    game.isRunning = true;
    const message = vi.spyOn(game.effectMessages, 'show');
    const choice = vi
      .spyOn(mimicNumberPad, 'chooseMimicRank')
      .mockResolvedValue(3);
    const play = user.playCard(sequence, undefined, [four, mimic]);
    await vi.runAllTimersAsync();
    expect(message).toHaveBeenCalledExactlyOnceWith('MIMIC', {
      motion: 'refresh',
    });
    expect(game.mimicTransform).toBeNull();
    expect(game.mimicFaces.has(mimic)).toBe(false);
    await finishEffectFrames(game);
    expect(game.mimicTransform).toMatchObject({ card: mimic, rank: 3 });
    await vi.runAllTimersAsync();
    expect(await play).toBe(true);
    expect(choice.mock.calls[0][0]).toEqual([5, 3]);
    expect(game.matchSymbol).toBe('3');
    expect(game.activeColor).toBe('green');
    expect(game.mimicFaces.get(mimic)).toBe(3);
  }
);

test('Trap counts forced and voluntary draws once and keeps its count on discards and passes', async () => {
  const trap = action('trap');
  const secondTrap = action('trap');
  const drawTwo = action('draw2', 'red');
  const userPlay = number('red', 7);
  const drawn = number('red', 6);
  const {
    game,
    players: [user, opponent],
  } = setupRound(
    [
      [trap, userPlay],
      [drawTwo, secondTrap, number('blue', 9)],
    ],
    [number('green', 3), number('yellow', 4), drawn]
  );
  expect(await user.playCard(trap, 'red')).toBe(true);
  expect(game.trap).toBe(5);
  expect(await opponent.playCard(drawTwo)).toBe(true);
  expect(user.hand.cards).toHaveLength(3);
  expect(game.trap).toBe(4);
  expect(await game.drawCards(opponent)).toBe(true);
  expect(game.drawnCard).toBe(drawn);
  expect(game.trap).toBe(3);
  expect(await game.drawCards(opponent)).toBe(true);
  expect(game.trap).toBe(3);
  expect(await user.playCard(userPlay)).toBe(true);
  expect(game.trap).toBe(3);
  expect(await opponent.playCard(secondTrap, 'red')).toBe(true);
  expect(game.trap).toBe(5);
});

test.each([
  ['red', true],
  ['all', true],
  ['red', false],
])(
  'a newly drawn %s Shield can block the Trap (accepted: %s)',
  async (color, block) => {
    vi.useFakeTimers();
    const shield = action('shield', color);
    const held = number('green', 8);
    const extras = [number('blue', 2), number('green', 3), number('yellow', 4)];
    const {
      game,
      deck,
      players: [user, next],
    } = setupRound([[held], [number('yellow', 9)]], [shield, ...extras]);
    game.isRunning = true;
    game.canvas = {};
    game.trap = 1;
    let respond;
    const choice = new Promise(resolve => {
      respond = resolve;
    });
    const prompt = vi
      .spyOn(shieldResponse, 'showShieldResponse')
      .mockReturnValue({ card: shield, choice, dismiss: () => respond(null) });
    const picker = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockResolvedValue('blue');

    const draw = game.drawCards(user);
    await vi.runAllTimersAsync();
    await finishEffectFrames(game);
    expect(prompt).toHaveBeenCalledExactlyOnceWith(
      game.canvas,
      [shield],
      'Trap',
      game.roundController.signal
    );
    expect(game.forcedDraw).toBeNull();
    expect(new Set(user.hand.cards)).toEqual(new Set([held, shield]));
    expect(game.activePlayer).toBe(user);

    respond(block ? shield : null);
    await finishAnimatedPlay(game);

    expect(await draw).toBe(true);
    expect(game.trap).toBe(0);
    expect(game.forcedDraw).toBeNull();
    if (block) {
      expect(user.hand.cards).toEqual([held]);
      expect(deck.discardPile.cards.at(-1)).toBe(shield);
      expect(deck.drawPile.cards).toHaveLength(3);
      expect(game.activeColor).toBe(color === 'all' ? 'blue' : color);
      expect(game.activePlayer).toBe(next);
      expect(game.drawnCard).toBeNull();
      expect(game.turnEffect).toContain('defused the Trap');
    } else {
      expect(user.hand.cards).toEqual(
        expect.arrayContaining([held, shield, ...extras])
      );
      expect(game.drawnCard).toBe(shield);
      expect(game.activePlayer).toBe(user);
    }
    expect(picker).toHaveBeenCalledTimes(color === 'all' ? 1 : 0);
  }
);

test('a mismatched new Shield and previously held Shields cannot block the triggered Trap', async () => {
  const held = action('shield', 'red');
  const wrongColor = action('shield', 'blue');
  const extras = [action('shield'), number('green', 3), number('yellow', 4)];
  const {
    game,
    deck,
    players: [user, next],
  } = setupRound([[held], [number('yellow', 9)]], [wrongColor, ...extras]);
  game.trap = 1;

  expect(await game.drawCards(user)).toBe(true);
  expect(new Set(user.hand.cards)).toEqual(
    new Set([held, wrongColor, ...extras])
  );
  expect(deck.discardPile.cards).toHaveLength(1);
  expect(game.activePlayer).toBe(next);
});

test('blocking the Trap after Draw Two still applies the original draw and skip', async () => {
  const attack = action('draw2', 'red');
  const shield = action('shield', 'red');
  const held = number('green', 3);
  const drawn = number('yellow', 6);
  const extras = [number('blue', 4), number('green', 8), number('yellow', 4)];
  const {
    game,
    deck,
    players: [attacker, defender, next],
  } = setupRound(
    [[attack, number('blue', 8)], [held], [number('blue', 9)]],
    [drawn, shield, ...extras]
  );
  game.trap = 1;
  const message = vi.spyOn(game.effectMessages, 'show');

  expect(await attacker.playCard(attack)).toBe(true);
  expect(new Set(defender.hand.cards)).toEqual(new Set([held, drawn]));
  expect(deck.discardPile.cards.at(-1)).toBe(shield);
  expect(game.activePlayer).toBe(next);
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'DRAW 2',
    'TRIPPED',
    'DEFUSED',
  ]);
});

test('a voluntary draw trips the Trap with the stacked Power Surge', async () => {
  const first = action('powerSurge', 'red');
  const second = action('powerSurge', 'blue');
  const drawn = number('blue', 2);
  const stock = Array.from({ length: 12 }, (_, rank) =>
    number('blue', rank % 10)
  );
  const {
    game,
    players: [user, opponent],
  } = setupRound(
    [
      [first, number('red', 8)],
      [second, number('red', 9)],
    ],
    [drawn, ...stock]
  );
  game.trap = 1;

  expect(await user.playCard(first)).toBe(true);
  expect(game.trap).toBe(1);
  expect(await opponent.playCard(second)).toBe(true);
  expect(game.powerSurge?.multiplier).toBe(4);
  expect(game.trap).toBe(1);
  expect(await game.drawCards(user)).toBe(true);
  expect(user.hand.cards).toHaveLength(14);
  expect(game.trap).toBe(0);
  expect(game.powerSurge).toBeNull();
  expect(game.drawnCard).toBe(drawn);
  expect(game.canPlayCard(user, drawn)).toBe(true);
  expect(game.canPlayCard(user, stock[0])).toBe(false);
  expect(game.turnEffect).toContain('draw 12 with Power Surge ×4');
});

test('TRAP SET appears on play and TRIPPED appears on the fifth draw', async () => {
  const trap = action('trap');
  const stock = Array.from({ length: 8 }, (_, rank) => number('blue', rank));
  const {
    game,
    players: [user, opponent],
  } = setupRound([[trap, number('blue', 9)], [number('blue', 8)]], stock);
  const message = vi.spyOn(game.effectMessages, 'show');

  expect(await user.playCard(trap, 'red')).toBe(true);
  expect(message.mock.calls.map(([text]) => text)).toEqual(['RED', 'TRAP SET']);
  for (let remaining = 4; remaining > 0; remaining--) {
    expect(await game.drawCards(game.activePlayer)).toBe(true);
    expect(game.trap).toBe(remaining);
    expect(message).toHaveBeenCalledTimes(2);
  }

  expect(game.activePlayer).toBe(opponent);
  expect(await game.drawCards(opponent)).toBe(true);
  expect(game.trap).toBe(0);
  expect(opponent.hand.cards).toHaveLength(7);
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'RED',
    'TRAP SET',
    'TRIPPED',
    'DRAW 3',
  ]);
});

test('Trap adds three cards to a draw resolved during another player’s turn', async () => {
  const drawSeven = action('draw7');
  const stock = Array.from({ length: 10 }, (_, rank) => number('green', rank));
  const {
    game,
    players: [user, opponent],
  } = setupRound([[drawSeven, number('red', 8)], [number('red', 9)]], stock);
  game.trap = 1;

  expect(await user.playCard(drawSeven, 'red')).toBe(true);
  expect(opponent.hand.cards).toHaveLength(10);
  expect(game.trap).toBe(0);
  expect(game.activePlayer).toBe(user);
  expect(game.turnEffect).toContain('drew 6 from Draw to Seven.');
  expect(game.turnEffect).toContain('draw 3.');
});

test('a forced draw and its Trap penalty finish their banners and flights before the turn moves', async () => {
  vi.useFakeTimers();
  const attack = action('draw2', 'red');
  const stock = Array.from({ length: 5 }, (_, rank) => number('green', rank));
  const last = stock.at(-1);
  const {
    game,
    deck,
    players: [attacker, defender, next],
  } = setupRound(
    [[attack, number('red', 8)], [number('blue', 9)], [number('yellow', 7)]],
    stock
  );
  game.trap = 1;
  game.isRunning = true;
  const frame = drawEffectFrames(game);
  const message = vi.spyOn(game.effectMessages, 'show');
  const glow = vi.spyOn(game.turnGlow, 'moveTo');
  const finalFlight = vi.fn(
    (_position, duration) =>
      new Promise(resolve => setTimeout(resolve, duration))
  );
  last.moveTo = finalFlight;

  const play = attacker.playCard(attack);
  await vi.advanceTimersByTimeAsync(0);
  expect(message.mock.calls.map(([text]) => text)).toEqual(['DRAW 2']);
  expect(defender.hand.cards).toHaveLength(1);
  expect(glow).not.toHaveBeenCalled();
  frame();
  await vi.advanceTimersByTimeAsync(1200);
  frame();
  await vi.advanceTimersByTimeAsync(0);
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'DRAW 2',
    'TRIPPED',
    'DRAW 3',
  ]);
  expect(defender.hand.cards).toHaveLength(3);
  expect(game.activePlayer).toBe(attacker);

  frame();
  await vi.advanceTimersByTimeAsync(1200);
  frame();
  frame();
  await vi.advanceTimersByTimeAsync(1199);
  frame();
  expect(deck.drawPile.cards).toHaveLength(3);
  expect(glow).not.toHaveBeenCalled();
  expect(finalFlight).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);
  frame();
  await vi.advanceTimersByTimeAsync(164);
  expect(finalFlight).toHaveBeenCalledOnce();
  expect(glow).not.toHaveBeenCalled();
  expect(game.activePlayer).toBe(attacker);
  await vi.runAllTimersAsync();
  expect(await play).toBe(true);
  expect(finalFlight).toHaveBeenCalledOnce();
  expect(defender.hand.cards).toHaveLength(6);
  expect(game.activePlayer).toBe(next);
  expect(glow).toHaveBeenCalledExactlyOnceWith(next, undefined, false);
});

test.each(['click', 'reset'])(
  'a human player’s Trap extras stay pending until %s',
  async outcome => {
    vi.useFakeTimers();
    const stock = Array.from({ length: 4 }, (_, rank) =>
      number('blue', rank + 1)
    );
    const {
      game,
      deck,
      players: [user, next],
    } = setupRound([[number('green', 3)], [number('yellow', 9)]], stock);
    game.isRunning = true;
    game.trap = 1;
    const message = vi.spyOn(game.effectMessages, 'show');

    const click = boardClicks(game);
    click(deck.drawPile.cards.at(-1));
    await vi.runAllTimersAsync();
    await finishEffectFrames(game);
    expect(game.forcedDraw).toMatchObject({ player: user, count: 3 });
    expect(user.hand.cards).toHaveLength(2);
    expect(game.activePlayer).toBe(user);
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      'TRIPPED',
      'DRAW 3',
    ]);

    if (outcome === 'click') {
      click(deck.drawPile.cards.at(-1));
      await vi.runAllTimersAsync();
      expect(user.hand.cards).toHaveLength(5);
      const fillText = vi.fn();
      game.drawCardCounts(
        {
          globalAlpha: 1,
          save() {},
          restore() {},
          beginPath() {},
          roundRect() {},
          fill() {},
          fillText,
        },
        performance.now()
      );
      expect(fillText).toHaveBeenCalledExactlyOnceWith(
        '+3',
        expect.any(Number),
        expect.any(Number)
      );
      expect(game.activePlayer).toBe(next);
    } else {
      game.resetDeck();
      await vi.runAllTimersAsync();
      expect(deck.drawPile.cards).toEqual(game.startingCards);
      expect(user.hand.cards).toHaveLength(0);
    }
    expect(game.forcedDraw).toBeNull();
  }
);

test.each([
  ['red', true],
  ['red', false],
  ['all', true],
  ['all', false],
])(
  'a %s Shield skips defusing Trap only on a single-card win = %s',
  async (color, finalCard) => {
    const shield = action('shield', color);
    const stock = Array.from({ length: 4 }, (_, rank) => number('green', rank));
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound(
      [
        finalCard ? [shield] : [shield, number('blue', 7)],
        [number('yellow', 8)],
      ],
      stock
    );
    game.trap = 1;
    const surge = { owner: user, multiplier: 2, turnsRemaining: null };
    game.powerSurge = surge;
    expect(
      await user.playCard(shield, color === 'all' ? 'blue' : undefined)
    ).toBe(true);
    expect(game.trap).toBe(finalCard ? 1 : 0);
    expect(game.turnEffect).toBe(
      finalCard ? '' : 'Player 1 defused the Trap with a Shield.'
    );
    expect(game.powerSurge).toBe(surge);
    expect(game.wildColor).toBe(!finalCard && color === 'all' ? 'blue' : null);
    expect(deck.discardPile.cards.at(-1)).toBe(shield);
    expect(deck.drawPile.cards).toEqual([...stock].reverse());
    expect(game.echo.winner).toBe(finalCard ? user : null);
    expect(game.activePlayer).toBe(finalCard ? null : opponent);
  }
);

test('Power Surge doubles Skip and is consumed', async () => {
  const surge = action('powerSurge', 'red');
  const skip = action('skip', 'red');
  const {
    game,
    players: [user, opponent],
  } = setupRound([
    [surge, number('red', 8)],
    [skip, number('red', 2)],
    [number('red', 3)],
    [number('red', 4)],
  ]);
  expect(await user.playCard(surge)).toBe(true);
  expect(await opponent.playCard(skip)).toBe(true);
  expect(game.activePlayer).toBe(user);
  expect(game.powerSurge).toBeNull();
});

test('an unused Power Surge stays active on its owner’s next turn and one turn after it', async () => {
  const surge = action('powerSurge', 'red');
  const ordinary = number('red', 7);
  const ownerPlay = number('red', 9);
  const lastPlay = number('red', 8);
  const drawn = number('red', 4);
  const {
    game,
    players: [owner, other],
  } = setupRound(
    [
      [surge, ownerPlay, number('blue', 9)],
      [ordinary, lastPlay, number('blue', 2)],
    ],
    [drawn],
    number('red', 0),
    true
  );
  expect(await owner.playCard(surge)).toBe(true);
  expect(game.powerSurge).toEqual({
    owner,
    multiplier: 2,
    turnsRemaining: null,
  });
  expect(await other.playCard(ordinary)).toBe(true);
  expect(game.powerSurge?.turnsRemaining).toBe(2);
  expect(await owner.playCard(ownerPlay)).toBe(true);
  expect(game.powerSurge?.turnsRemaining).toBe(1);
  expect(await game.drawCards(other)).toBe(true);
  expect(game.activePlayer).toBe(other);
  expect(game.powerSurge?.turnsRemaining).toBe(1);
  const message = vi.spyOn(game.effectMessages, 'show');
  expect(await other.playCard(drawn)).toBe(true);
  expect(game.powerSurge).toBeNull();
  expect(message).toHaveBeenCalledExactlyOnceWith('SURGE EXPIRED', undefined);
  expect(game.debugHistory.actions.at(-1).powerSurgeExpired).toBe(true);
});

test('four consecutive Power Surges stack to ×16 and apply that multiplier once', async () => {
  const surges = ['red', 'blue', 'green', 'yellow'].map(color =>
    action('powerSurge', color)
  );
  const wildFour = action('wild4');
  const stock = Array.from({ length: 64 }, (_, rank) =>
    number('green', rank % 10)
  );
  const { game, players } = setupRound(
    surges.map((surge, seat) => [
      surge,
      number('red', seat),
      ...(seat === 0 ? [wildFour] : []),
    ]),
    stock,
    number('red', 0),
    true
  );
  for (const [seat, surge] of surges.entries()) {
    expect(await players[seat].playCard(surge)).toBe(true);
    expect(game.powerSurge).toEqual({
      owner: players[seat],
      multiplier: 2 ** (seat + 1),
      turnsRemaining: null,
    });
  }
  expect(game.undoLastAction()).toBe(true);
  expect(game.powerSurge).toEqual({
    owner: players[2],
    multiplier: 8,
    turnsRemaining: null,
  });
  expect(game.redoLastAction()).toBe(true);
  expect(game.powerSurge).toEqual({
    owner: players[3],
    multiplier: 16,
    turnsRemaining: null,
  });

  expect(await players[0].playCard(wildFour, 'red')).toBe(true);
  expect(game.powerSurge).toBeNull();
  expect(players[1].hand.cards).toHaveLength(65);
});

test('a Power Surge on the last active turn stacks across other cards and resets the deadline', async () => {
  const first = action('powerSurge', 'red');
  const second = action('powerSurge', 'red');
  const bridge = number('red', 4);
  const ordinary = number('red', 9);
  const fourth = number('red', 6);
  const fifth = number('red', 5);
  const drawTwo = action('draw2', 'red');
  const {
    game,
    players: [a, b],
  } = setupRound(
    [
      [first, ordinary, fourth, drawTwo, number('red', 1)],
      [bridge, second, fifth, number('red', 2)],
    ],
    Array.from({ length: 8 }, (_, rank) => number('green', rank))
  );
  expect(await a.playCard(first)).toBe(true);
  expect(await b.playCard(bridge)).toBe(true);
  expect(await a.playCard(ordinary)).toBe(true);
  expect(game.powerSurge?.turnsRemaining).toBe(1);
  expect(await b.playCard(second)).toBe(true);
  expect(game.powerSurge).toEqual({
    owner: b,
    multiplier: 4,
    turnsRemaining: null,
  });
  expect(await a.playCard(fourth)).toBe(true);
  expect(game.powerSurge?.turnsRemaining).toBe(2);
  expect(await b.playCard(fifth)).toBe(true);
  expect(game.powerSurge?.turnsRemaining).toBe(1);
  const message = vi.spyOn(game.effectMessages, 'show');
  expect(await a.playCard(drawTwo)).toBe(true);
  expect(message).not.toHaveBeenCalledWith('SURGE EXPIRED');
  expect(b.hand.cards).toHaveLength(9);
  expect(game.powerSurge).toBeNull();
});

test('Power Surge labels the discard pile and jitters only its top card', async () => {
  const surge = action('powerSurge', 'red');
  const skip = action('skip', 'red');
  const handCard = number('red', 8);
  const stock = number('green', 0);
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [
      [surge, handCard],
      [skip, number('red', 2)],
    ],
    [stock]
  );
  const [opening] = deck.discardPile.cards;
  const tilts = new Map();
  vi.spyOn(Card.prototype, 'draw').mockImplementation(function (_, __, tilt) {
    tilts.set(this, tilt);
  });
  const fillText = vi.fn();
  vi.spyOn(display, 'getCanvasCtx').mockReturnValue({
    canvas: { width: 500, height: 500 },
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    strokeText() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    fillText,
  });
  vi.spyOn(display, 'clearCanvas').mockImplementation(() => {});
  vi.spyOn(display, 'drawBg').mockImplementation(() => {});
  vi.spyOn(display, 'drawWildColorGlow').mockImplementation(() => {});
  vi.spyOn(game.turnGlow, 'draw').mockImplementation(() => {});

  expect(await user.playCard(surge)).toBe(true);
  const position = surge.getPosition();
  game.draw(19);
  expect(fillText).toHaveBeenCalledWith(
    '×2',
    deck.discardPile.pos.x + 64,
    deck.discardPile.pos.y + 37.5
  );
  const firstTilt = tilts.get(surge);
  expect(Math.abs(firstTilt)).toBeGreaterThan(0);
  expect(Math.abs(firstTilt)).toBeLessThan(2);
  expect(tilts.get(opening)).toBe(0);
  expect(tilts.get(handCard)).toBe(0);
  expect(tilts.get(stock)).toBe(0);

  game.draw(80);
  expect(tilts.get(surge)).not.toBe(firstTilt);
  surge.transform.setMove(
    surge.getPosition(),
    deck.discardPile.pos,
    150,
    progress => progress
  );
  game.draw(80);
  expect(tilts.get(surge)).toBe(0);
  expect(tilts.get(opening)).toBe(0);
  expect(surge.pos).toEqual(position);

  expect(await opponent.playCard(skip)).toBe(true);
  fillText.mockClear();
  game.draw(19);
  expect(fillText.mock.calls.some(([label]) => label.startsWith('×'))).toBe(
    false
  );
  expect(tilts.get(surge)).toBe(0);
  expect(tilts.get(skip)).toBe(0);
});

test('Trap counts down in logo colors and jitters the draw pile until collected', async () => {
  const stock = Array.from({ length: 7 }, (_, rank) => number('green', rank));
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[number('red', 8)], [number('red', 9)]], stock);
  const [discard] = deck.discardPile.cards;
  const tilts = new Map();
  const drawCard = vi
    .spyOn(Card.prototype, 'draw')
    .mockImplementation(function (_, __, tilt) {
      tilts.set(this, tilt);
    });
  const labels = vi.fn();
  vi.spyOn(display, 'getCanvasCtx').mockReturnValue({
    canvas: { width: 500, height: 500 },
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    strokeText() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    fillText(label, x, y) {
      labels(label, x, y, this.fillStyle);
    },
  });
  vi.spyOn(display, 'clearCanvas').mockImplementation(() => {});
  vi.spyOn(display, 'drawBg').mockImplementation(() => {});
  vi.spyOn(display, 'drawWildColorGlow').mockImplementation(() => {});
  const drawFrame = vi
    .spyOn(game.turnGlow, 'draw')
    .mockImplementation(() => {});

  const { x, y } = deck.drawPile.pos;
  game.trap = 5;
  game.effectMessages.show('BLOCKED');
  game.draw(0);
  const [countdownOrder] = labels.mock.invocationCallOrder;
  expect(countdownOrder).toBeLessThan(drawFrame.mock.invocationCallOrder[0]);
  expect(countdownOrder).toBeLessThan(drawCard.mock.invocationCallOrder[0]);
  expect(labels.mock.calls.at(-1)[0]).toBe('BLOCKED');
  game.effectMessages.clear();

  const colors = ['#fff', '#4974ed', '#23985d', '#e6ae13', '#e94152'];
  for (const [index, color] of colors.entries()) {
    game.trap = 5 - index;
    labels.mockClear();
    game.draw(19);
    expect(labels).toHaveBeenCalledWith(String(5 - index), x - 74, y, color);
    expect(labels.mock.calls.some(([label]) => label.includes('Trap'))).toBe(
      false
    );
    expect(tilts.get(stock[0])).not.toBe(0);
    expect(tilts.get(stock[1])).toBe(0);
    expect(tilts.get(discard)).toBe(0);
    expect(tilts.get(user.hand.cards[0])).toBe(0);
  }
  const firstTilt = tilts.get(stock[0]);
  game.draw(80);
  expect(tilts.get(stock[0])).not.toBe(firstTilt);

  expect(await game.drawCards(user)).toBe(true);
  expect(game.trap).toBe(0);
  labels.mockClear();
  game.draw(19);
  expect(tilts.get(deck.drawPile.cards.at(-1))).toBe(0);
  expect(labels.mock.calls.some(([label]) => /^\d+$/.test(label))).toBe(false);
});

test.each(
  [
    ['draw2', 'red', undefined, 2],
    ['skip', 'red', undefined, 1],
    ['wild4', 'all', 'blue', 4],
    ['draw7', 'all', 'blue', 5],
    ['battle', 'all', 'blue', 4],
  ].flatMap(attack =>
    ['matching', 'echo', 'replay'].map(shieldType => [...attack, shieldType])
  )
)(
  'blocking %s (%s, chosen color %s) redirects %i cards with a %s Shield',
  async (type, color, wildColor, drawCount, shieldType) => {
    const attack = action(type, color);
    const attackColor = wildColor ?? color;
    const shield = action(
      'shield',
      shieldType === 'echo' ? 'all' : attackColor
    );
    const response =
      shieldType === 'replay' ? action('echo', attackColor) : shield;
    const fallback = number('yellow', 3);
    const stock = Array.from({ length: 8 }, (_, rank) => number('green', rank));
    const {
      game,
      deck,
      players: [attacker, defender],
    } = setupRound(
      [[attack, number('red', 8)], [response, fallback], [number('red', 2)]],
      stock
    );
    if (shieldType === 'replay') deck.discardPile.cards.unshift(shield);
    game.trap = 2;
    const message = vi.spyOn(game.effectMessages, 'show');
    expect(await attacker.playCard(attack, wildColor)).toBe(true);
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      ...(wildColor ? [wildColor.toUpperCase()] : []),
      ...(shieldType === 'replay' ? ['ECHO'] : []),
      ...(shieldType === 'echo' ? ['YELLOW'] : []),
      'BLOCKED',
      `DRAW ${drawCount}`,
    ]);
    const discarded =
      shieldType === 'replay' ? [attack, response, shield] : [attack, shield];
    expect(deck.discardPile.cards.slice(-discarded.length)).toEqual(discarded);
    expect(deck.drawPile.cards).toEqual(stock.slice(drawCount).reverse());
    expect(attacker.hand.cards).toHaveLength(1 + drawCount);
    expect(attacker.hand.cards).toEqual(
      expect.arrayContaining(stock.slice(0, drawCount))
    );
    expect(defender.hand.cards).toEqual([fallback]);
    expect(game.activePlayer).toBe(defender);
    expect(game.pendingDraw).toBe(0);
    expect(game.activeColor).toBe(
      shieldType === 'echo' ? fallback.color : shield.color
    );
    expect(game.trap).toBe(1);
    expect(game.turnEffect).toContain('Player 2 blocked');
    expect(game.turnEffect).toContain(
      `Player 1 drew ${drawCount === 1 ? 'one' : drawCount}.`
    );
  }
);

test('a boosted Draw to Seven block redirects the capped penalty before Trap extras', async () => {
  const attack = action('draw7');
  const shield = action('shield', 'blue');
  const defenderHand = [
    number('blue', 1),
    number('blue', 2),
    number('blue', 3),
  ];
  const stock = Array.from({ length: 8 }, (_, rank) => number('green', rank));
  const {
    game,
    deck,
    players: [attacker, defender],
  } = setupRound(
    [
      [attack, number('red', 8)],
      [shield, ...defenderHand],
    ],
    stock
  );
  game.rules.maxDraw = 5;
  game.powerSurge = { owner: attacker, multiplier: 2, turnsRemaining: null };
  game.trap = 1;

  expect(await attacker.playCard(attack, 'blue')).toBe(true);
  expect(attacker.hand.cards).toHaveLength(6);
  expect(defender.hand.cards).toEqual(defenderHand);
  expect(deck.drawPile.cards).toEqual(stock.slice(5).reverse());
  expect(game.turnEffect).toContain('Player 1 drew 5.');
  expect(game.trap).toBe(0);
  expect(game.powerSurge).toBeNull();
});

test('a Battle Shield keeps the one-card penalty if the defender would not draw', async () => {
  const battle = action('battle');
  const shield = action('shield', 'blue');
  const {
    game,
    players: [attacker, defender],
  } = setupRound(
    [
      [battle, number('red', 1)],
      [shield, number('blue', 9)],
    ],
    [number('green', 0), number('green', 1)]
  );
  expect(await attacker.playCard(battle, 'blue')).toBe(true);
  expect(attacker.hand.cards).toHaveLength(2);
  expect(defender.hand.cards).toHaveLength(1);
  expect(game.turnEffect).toContain('Player 1 drew one.');
});

test('a player can use colored Echo to replay an Echo Shield against Skip', async () => {
  vi.useFakeTimers();
  const skip = action('skip', 'red');
  const mimic = action('mimic', 'red');
  const echo = action('echo', 'red');
  const echoShield = action('shield');
  const handShield = action('shield', 'red');
  const drawn = number('green', 4);
  const {
    game,
    deck,
    players: [defender, attacker],
  } = setupRound(
    [
      [mimic, echo, handShield],
      [skip, number('red', 8)],
    ],
    [drawn]
  );
  deck.discardPile.cards.unshift(echoShield);
  game.advanceTurn(game.roundController.signal, 1);
  game.isRunning = true;
  let pick;
  const choice = new Promise(resolve => (pick = resolve));
  const prompt = vi
    .spyOn(shieldResponse, 'showShieldResponse')
    .mockReturnValue({
      card: echo,
      choice,
      dismiss: () => pick(null),
    });
  expect(await attacker.playCard(skip)).toBe(true);
  expect(prompt).toHaveBeenCalledWith(
    game.canvas,
    [handShield, echo],
    'Skip',
    game.roundController.signal
  );
  const chooseColor = vi
    .spyOn(wildColorPicker, 'chooseWildColor')
    .mockImplementation(async () => {
      expect(deck.discardPile.cards.at(-1)).toBe(echoShield);
      return 'green';
    });
  pick(echo);
  await vi.runAllTimersAsync();
  await finishEffectFrames(game);

  expect(game.activePlayer).toBe(defender);
  expect(chooseColor).toHaveBeenCalledOnce();
  expect(defender.hand.cards).toEqual([mimic, handShield]);
  expect(attacker.hand.cards).toContain(drawn);
  expect(deck.discardPile.cards.slice(-3)).toEqual([skip, echo, echoShield]);
  expect(game.activeColor).toBe('green');
});

test.each([
  'ordinary action',
  'wrong Shield color',
  'wrong Echo color',
  'Mimic',
])('%s cannot provide a block against Draw Two', async scenario => {
  const attack = action('draw2', 'red');
  const response = action(
    scenario === 'Mimic' ? 'mimic' : 'echo',
    scenario === 'wrong Echo color' ? 'blue' : 'red'
  );
  const {
    deck,
    players: [attacker, defender],
  } = setupRound([
    [attack, number('red', 8)],
    [response, number('green', 3)],
  ]);
  deck.discardPile.cards.unshift(
    action('shield', scenario === 'wrong Shield color' ? 'blue' : 'red')
  );
  if (scenario === 'ordinary action')
    deck.discardPile.cards.splice(1, 0, action('reverse', 'red'));

  expect(await attacker.playCard(attack)).toBe(true);
  expect(defender.hand.cards).toContain(response);
  expect(deck.discardPile.cards.at(-1)).toBe(attack);
  expect(defender.hand.cards).toHaveLength(4);
});

test.each([true, false])(
  '×4 Skip lets the human decide before the next CPU can block (human blocks: %s)',
  async useShield => {
    vi.useFakeTimers();
    const skip = action('skip', 'red');
    const humanShield = action('shield', 'red');
    const cpuShield = action('shield', 'red');
    const drawn = number('green', 1);
    const {
      game,
      deck,
      players: [human, cpu, attacker],
    } = setupRound(
      [
        [humanShield, number('red', 2)],
        [cpuShield, number('red', 3)],
        [skip, number('red', 4)],
        [number('red', 5)],
      ],
      [drawn]
    );
    let choose;
    const choice = new Promise(resolve => {
      choose = resolve;
    });
    const dismiss = vi.fn(() => choose(null));
    vi.spyOn(shieldResponse, 'showShieldResponse').mockReturnValue({
      card: humanShield,
      choice,
      dismiss,
    });
    game.isRunning = true;
    game.canvas = {};
    game.advanceTurn(game.roundController.signal, 2);
    game.powerSurge = { owner: attacker, multiplier: 4, turnsRemaining: null };

    const play = attacker.playCard(skip);
    await vi.runAllTimersAsync();
    expect(game.shieldResponse.offer.defender).toBe(human);
    expect(dismiss).not.toHaveBeenCalled();
    expect(deck.discardPile.cards.at(-1)).toBe(skip);
    expect(cpu.hand.cards).toContain(cpuShield);

    choose(useShield ? humanShield : null);
    await finishAnimatedPlay(game);
    expect(await play).toBe(true);
    expect(game.activePlayer).toBe(useShield ? human : cpu);
    expect(deck.discardPile.cards.at(-1)).toBe(
      useShield ? humanShield : cpuShield
    );
    expect((useShield ? cpu : human).hand.cards).toContain(
      useShield ? cpuShield : humanShield
    );
    expect(attacker.hand.cards).toContain(drawn);
    expect(game.shieldResponse).toBeNull();
  }
);

test('Shield against a multi-skip shows +1 during the draw and fades it afterward', async () => {
  vi.useFakeTimers();
  const skip = action('skip', 'red');
  const shield = action('shield', 'red');
  const drawn = number('green', 1);
  const { game, players } = setupRound(
    [
      [skip, number('red', 8)],
      [number('red', 4)],
      [shield, number('red', 5)],
      [number('red', 6)],
    ],
    [drawn]
  );
  const attacker = players[0];
  game.powerSurge = { owner: attacker, multiplier: 4, turnsRemaining: null };
  drawn.moveTo = vi
    .fn()
    .mockResolvedValue(undefined)
    .mockImplementationOnce(
      () => new Promise(resolve => setTimeout(resolve, 1000))
    );
  const play = attacker.playCard(skip);
  await vi.advanceTimersByTimeAsync(0);
  expect(game.activePlayer).toBe(attacker);
  const ctx = {
    globalAlpha: 1,
    save() {},
    restore() {
      this.globalAlpha = 1;
    },
    beginPath() {},
    roundRect() {},
    fill() {},
    fillText: vi.fn(function () {
      return this.globalAlpha;
    }),
  };
  const now = performance.now();
  game.drawCardCounts(ctx, now + 900);
  expect(ctx.fillText.mock.calls).toEqual([
    ['+1', attacker.pos.x, attacker.pos.y - 84],
  ]);
  expect(ctx.fillText).toHaveReturnedWith(1);

  await vi.runAllTimersAsync();
  expect(await play).toBe(true);
  expect(game.activePlayer).toBe(players[2]);
  expect(attacker.hand.cards).toHaveLength(2);
  expect(attacker.hand.cards).toContain(drawn);

  ctx.fillText.mockClear();
  const finished = performance.now();
  game.drawCardCounts(ctx, finished + 300);
  const opacity = ctx.fillText.mock.results[0].value;
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(1);
  ctx.fillText.mockClear();
  game.drawCardCounts(ctx, finished + 900);
  expect(ctx.fillText).not.toHaveBeenCalled();
});

test.each([
  ['skip', true],
  ['skip', false],
  ['reverse', true],
  ['reverse', false],
])('the raised Shield against %s can be used = %s', async (type, useShield) => {
  vi.useFakeTimers();
  const attack = action(type, 'red');
  const shield = action('shield', 'red');
  const wildShield = action('shield');
  const drawn = number('green', 1);
  const followUp = number('green', 4);
  const {
    game,
    deck,
    players: [defender, attacker],
  } = setupRound(
    [
      [shield, wildShield, followUp],
      [attack, number('red', 8)],
    ],
    [drawn]
  );
  game.isRunning = true;
  game.canvas = {};
  game.advanceTurn(game.roundController.signal, 1);
  let pick;
  const choice = new Promise(resolve => {
    pick = resolve;
  });
  const prompt = vi
    .spyOn(shieldResponse, 'showShieldResponse')
    .mockReturnValue({ card: shield, choice, dismiss: () => pick(null) });
  const modal = vi.spyOn(mimicNumberPad, 'chooseMimicRank');
  let chooseColor;
  const colorChoice = vi
    .spyOn(wildColorPicker, 'chooseWildColor')
    .mockImplementation(
      () =>
        new Promise(resolve => {
          chooseColor = resolve;
        })
    );
  const message = vi.spyOn(game.effectMessages, 'show');
  const retaliation = vi.spyOn(game, 'drawShieldRetaliation');
  const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');
  const frame = drawEffectFrames(game);

  const play = attacker.playCard(attack);
  await vi.advanceTimersByTimeAsync(150);
  expect(await play).toBe(true);
  expect(prompt).toHaveBeenCalledWith(
    game.canvas,
    [shield, wildShield],
    type === 'skip' ? 'Skip' : 'Reverse',
    game.roundController.signal
  );
  expect(modal).not.toHaveBeenCalled();
  expect(game.activePlayer).toBe(attacker);
  expect(game.actorsInDrawOrder().at(-1)).toBe(shield);
  expect(game.cardLiftFor(shield, 0)).toBeGreaterThan(0);
  expect(message).not.toHaveBeenCalled();
  expect(colorChoice).not.toHaveBeenCalled();
  expect(moveGlow).not.toHaveBeenCalled();

  pick(useShield ? wildShield : null);
  await vi.advanceTimersByTimeAsync(0);
  if (useShield) {
    expect(colorChoice).toHaveBeenCalledExactlyOnceWith(
      game.roundController.signal,
      { required: true }
    );
    expect(deck.discardPile.cards.at(-1)).toBe(wildShield);
    expect(game.activePlayer).toBe(attacker);
    expect(attacker.hand.cards).not.toContain(drawn);
    chooseColor('green');
  } else {
    expect(colorChoice).not.toHaveBeenCalled();
  }
  await vi.runAllTimersAsync();
  if (useShield) {
    frame();
    await vi.advanceTimersByTimeAsync(1200);
    frame();
    await vi.advanceTimersByTimeAsync(0);
    frame();
    await vi.advanceTimersByTimeAsync(1199);
    frame();
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      'GREEN',
      'BLOCKED',
    ]);
    expect(retaliation).not.toHaveBeenCalled();
    expect(deck.drawPile.cards).toContain(drawn);
    expect(attacker.hand.cards).not.toContain(drawn);

    await vi.advanceTimersByTimeAsync(1);
    frame();
    await vi.runAllTimersAsync();
    expect(retaliation).toHaveBeenCalledOnce();
    if (type === 'reverse') {
      frame();
      await vi.advanceTimersByTimeAsync(1199);
      frame();
      expect(attacker.hand.cards).not.toContain(drawn);
      expect(moveGlow).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      frame();
      await vi.runAllTimersAsync();
    }
    expect(game.effectMessages.has('DRAW 1')).toBe(true);
    expect(attacker.hand.cards).not.toContain(drawn);
    await finishEffectFrames(game);
  }
  expect(game.shieldResponse).toBeNull();
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    ...(useShield ? ['GREEN', 'BLOCKED'] : []),
    ...(type === 'reverse' ? ['REVERSED'] : useShield ? [] : ['SKIPPED']),
    ...(useShield ? ['DRAW 1'] : []),
  ]);
  expect(game.echo.direction).toBe(type === 'reverse');
  expect(game.activePlayer).toBe(useShield ? defender : attacker);
  if (!useShield) {
    frame();
    await vi.advanceTimersByTimeAsync(1199);
    frame();
    expect(moveGlow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    frame();
  }
  expect(moveGlow).toHaveBeenCalledExactlyOnceWith(
    game.activePlayer,
    undefined,
    type === 'reverse'
  );
  expect(defender.hand.cards.includes(wildShield)).toBe(!useShield);
  expect(attacker.hand.cards.includes(drawn)).toBe(useShield);
  expect(deck.discardPile.cards.at(-1)).toBe(useShield ? wildShield : attack);
  expect(game.activeColor).toBe(useShield ? 'green' : 'red');
  expect(game.canPlayCard(defender, followUp)).toBe(useShield);
});

test.each(['manual', 'automatic'])(
  'the next %s play closes the Shield window',
  async mode => {
    vi.useFakeTimers();
    const attack = action('skip', 'red');
    const shield = action('shield', 'red');
    const nextCard = number('red', 8);
    const {
      game,
      deck,
      players: [defender, next, attacker],
    } = setupRound([
      [shield, number('red', 4)],
      [nextCard, number('blue', 3)],
      [attack, number('red', 9)],
    ]);
    game.isRunning = true;
    game.canvas = {};
    game.advanceTurn(game.roundController.signal, 2);
    let pick;
    const choice = new Promise(resolve => {
      pick = resolve;
    });
    const dismiss = vi.fn();
    vi.spyOn(shieldResponse, 'showShieldResponse').mockReturnValue({
      card: shield,
      choice,
      dismiss,
    });
    const message = vi.spyOn(game.effectMessages, 'show');
    const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');

    expect(await attacker.playCard(attack)).toBe(true);
    expect(game.activePlayer).toBe(next);
    expect(game.shieldResponse).not.toBeNull();
    expect(moveGlow).not.toHaveBeenCalled();
    game.setOpponentAutoPlay(true);
    await vi.advanceTimersByTimeAsync(1500);
    expect(deck.discardPile.cards.at(-1)).toBe(attack);
    if (mode === 'manual') {
      expect(await game.playOpponentTurn()).toBe(true);
    } else {
      const frame = drawEffectFrames(game);
      await vi.advanceTimersByTimeAsync(1000);
      expect(deck.discardPile.cards.at(-1)).toBe(attack);
      frame();
      await vi.advanceTimersByTimeAsync(1199);
      frame();
      expect(moveGlow).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      frame();
      expect(moveGlow).toHaveBeenCalledExactlyOnceWith(next, undefined, false);
      expect(deck.discardPile.cards.at(-1)).toBe(attack);
      await vi.advanceTimersByTimeAsync(650);
    }
    expect(dismiss).toHaveBeenCalledOnce();
    expect(game.shieldResponse).toBeNull();
    pick(shield);
    await vi.advanceTimersByTimeAsync(0);
    expect(deck.discardPile.cards.at(-1)).toBe(nextCard);
    expect(defender.hand.cards).toContain(shield);
    expect(message).toHaveBeenCalledExactlyOnceWith('SKIPPED', {
      motion: 'skip',
    });
  }
);

test.each([
  ['skip', 'SKIPPED', false],
  ['reverse', 'REVERSED', true],
])(
  'the turn indicator waits for a %s to finish showing %s',
  async (type, banner, direction) => {
    vi.useFakeTimers();
    const card = action(type, 'red');
    const {
      game,
      players: [user, , next],
    } = setupRound([
      [card, number('red', 9)],
      [number('yellow', 2)],
      [number('red', 4), number('green', 5)],
    ]);
    game.isRunning = true;
    const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');
    const frame = drawEffectFrames(game);

    expect(await user.playCard(card)).toBe(true);
    expect(game.activePlayer).toBe(next);
    expect(game.effectMessages.has(banner)).toBe(true);
    frame();
    await vi.advanceTimersByTimeAsync(1199);
    frame();
    expect(moveGlow).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    frame();
    expect(moveGlow).toHaveBeenCalledExactlyOnceWith(
      next,
      undefined,
      direction
    );
  }
);

test('an automatic opponent waits for both banners before playing again after Reverse', async () => {
  vi.useFakeTimers();
  const reverse = action('reverse', 'red');
  const next = number('red', 8);
  const { game, deck } = setupRound([
    [number('yellow', 2)],
    [reverse, next, number('yellow', 3)],
  ]);
  game.isRunning = true;
  const frame = drawEffectFrames(game);
  game.advanceTurn(game.roundController.signal, 1);
  game.setOpponentAutoPlay(true);
  await vi.advanceTimersByTimeAsync(650);
  expect(deck.discardPile.cards.at(-1)).toBe(reverse);
  game.effectMessages.show('DRAW 4');

  frame();
  await vi.advanceTimersByTimeAsync(1200);
  frame();
  frame();
  await vi.advanceTimersByTimeAsync(1199);
  frame();
  expect(deck.discardPile.cards.at(-1)).toBe(reverse);

  await vi.advanceTimersByTimeAsync(1);
  frame();
  await vi.advanceTimersByTimeAsync(0);
  expect(deck.discardPile.cards.at(-1)).toBe(next);
});

test('the board waits before accepting another click from the same player after Reverse', async () => {
  vi.useFakeTimers();
  const reverse = action('reverse', 'red');
  const next = number('red', 8);
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[reverse, next], [number('yellow', 2)]]);
  game.isRunning = true;
  const click = boardClicks(game);
  const frame = drawEffectFrames(game);

  expect(await user.playCard(reverse)).toBe(true);
  expect(game.activePlayer).toBe(user);
  frame();
  click(next);
  expect(deck.discardPile.cards.at(-1)).toBe(reverse);

  await vi.advanceTimersByTimeAsync(1200);
  frame();
  click(next);
  await vi.advanceTimersByTimeAsync(0);
  expect(deck.discardPile.cards.at(-1)).toBe(next);
});

test.each(['shield', 'sequence', 'echo'])(
  'playing %s without its effect leaves the banner queue empty',
  async type => {
    const card = action(type, 'red');
    const {
      game,
      deck,
      players: [user],
    } = setupRound([[card, number('red', 8)], [number('yellow', 2)]]);

    expect(await user.playCard(card, undefined, [])).toBe(true);
    expect(deck.discardPile.cards.at(-1)).toBe(card);
    expect(game.effectMessages.isPlaying).toBe(false);
  }
);

test('playing a Sequence run shows the Sequence banner', async () => {
  const sequence = action('sequence', 'red');
  const run = [number('red', 3), number('red', 4)];
  const {
    game,
    players: [user],
  } = setupRound([[sequence, ...run], [number('yellow', 2)]]);
  const message = vi.spyOn(game.effectMessages, 'show');
  expect(await user.playCard(sequence, undefined, run)).toBe(true);
  expect(message).toHaveBeenCalledExactlyOnceWith('SEQUENCE', {
    motion: 'sequence',
  });
});

test.each([false, true])(
  'a Full Sequence makes each active opponent draw four (from discard: %s)',
  async fromDiscard => {
    const sequence = action('sequence', 'red');
    const run = Array.from({ length: 10 }, (_, rank) => number('red', rank));
    if (fromDiscard) {
      run.reverse();
      run[9] = action('mimic', 'red');
    }
    const rest = number('blue', 7);
    const stock = Array.from({ length: 8 }, (_, rank) => number('blue', rank));
    const {
      game,
      deck,
      players: [user, next, , last],
    } = setupRound(
      [
        fromDiscard ? [...run, rest] : [sequence, ...run],
        [number('yellow', 2)],
        [],
        [number('yellow', 3)],
      ],
      stock,
      fromDiscard ? sequence : number('red', 0)
    );
    game.echo.direction = fromDiscard;
    const [firstDraw, secondDraw] = fromDiscard ? [last, next] : [next, last];
    const message = vi.spyOn(game.effectMessages, 'show');
    const result = vi.fn();
    game.onRoundEnd = result;

    expect(await user.playCard(sequence, undefined, run)).toBe(true);
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      'FULL SEQUENCE',
      'DRAW 4',
      'DRAW 4',
    ]);
    expect(firstDraw.hand.cards).toHaveLength(5);
    expect(firstDraw.hand.cards).toEqual(
      expect.arrayContaining(stock.slice(0, 4))
    );
    expect(secondDraw.hand.cards).toHaveLength(5);
    expect(secondDraw.hand.cards).toEqual(
      expect.arrayContaining(stock.slice(4))
    );
    expect(game.echo.players[2].hand.cards).toHaveLength(0);
    expect(deck.drawPile.cards).toHaveLength(0);
    expect(deck.discardPile.cards.at(-1)).toBe(run.at(-1));
    if (fromDiscard) {
      expect(game.matchSymbol).toBe('0');
      expect(user.hand.cards).toEqual([rest]);
      expect(game.activePlayer).toBe(firstDraw);
      expect(result).not.toHaveBeenCalled();
    } else {
      expect(game.echo.winner).toBe(user);
      expect(result.mock.calls[0][0].hands.map(hand => hand.length)).toEqual([
        0, 5, 0, 5,
      ]);
    }
  }
);

test('a Shield accepted while the next player draws still blocks the skip', async () => {
  vi.useFakeTimers();
  const attack = action('skip', 'red');
  const shield = action('shield', 'red');
  const drawn = number('green', 1);
  const retaliation = number('blue', 2);
  const {
    game,
    deck,
    players: [defender, attacker],
  } = setupRound(
    [
      [shield, number('red', 4)],
      [attack, number('blue', 8)],
    ],
    [drawn, retaliation]
  );
  game.isRunning = true;
  game.canvas = {};
  game.advanceTurn(game.roundController.signal, 1);
  let pick;
  const choice = new Promise(resolve => {
    pick = resolve;
  });
  vi.spyOn(shieldResponse, 'showShieldResponse').mockReturnValue({
    card: shield,
    choice,
    dismiss: () => pick(null),
  });
  drawn.moveTo = vi
    .fn()
    .mockImplementationOnce(
      () => new Promise(resolve => setTimeout(resolve, 1000))
    )
    .mockResolvedValue(undefined);

  expect(await attacker.playCard(attack)).toBe(true);
  const draw = game.drawCards(attacker);
  expect(game.playInProgress).toBe(true);
  pick(shield);
  await vi.runAllTimersAsync();
  await finishEffectFrames(game);
  expect(await draw).toBe(true);
  expect(game.activePlayer).toBe(defender);
  expect(deck.discardPile.cards.at(-1)).toBe(shield);
  expect(attacker.hand.cards).toEqual(
    expect.arrayContaining([drawn, retaliation])
  );
});

test('a Reverse that only changes direction does not offer a Shield', async () => {
  const reverse = action('reverse', 'red');
  const shield = action('shield', 'red');
  const { game, players } = setupRound([
    [shield, number('blue', 1)],
    [reverse, number('red', 8)],
    [number('yellow', 4)],
  ]);
  game.advanceTurn(game.roundController.signal, 1);
  const prompt = vi.spyOn(game, 'tryShield');
  expect(await players[1].playCard(reverse)).toBe(true);
  expect(prompt).not.toHaveBeenCalled();
  expect(game.activePlayer).toBe(players[0]);
  expect(players[0].hand.cards).toContain(shield);
});

test('a colored Shield can follow a different colored Shield on a regular turn', async () => {
  const redShield = action('shield', 'red');
  const blueShield = action('shield', 'blue');
  const red = number('red', 5);
  const blue = number('blue', 7);
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound([
    [redShield, red, blue],
    [blueShield, number('yellow', 3)],
  ]);

  expect(await user.playCard(redShield)).toBe(true);
  expect(game.canPlayCard(opponent, blueShield)).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(deck.discardPile.cards.slice(-2)).toEqual([redShield, blueShield]);
  expect(game.activeColor).toBe('blue');
  expect(game.canPlayCard(user, blue)).toBe(true);
  expect(game.canPlayCard(user, red)).toBe(false);
});

test.each([
  ['draw2', 'red', 1, 2, true],
  ['wild4', 'red', 2, 8, true],
  ['wild4', 'blue', 1, 4, false],
  ['draw7', 'red', 1, 5, true],
])(
  '%s with a %s Shield and ×%s waits for a click to draw %s cards',
  async (type, shieldColor, multiplier, count, offered) => {
    vi.useFakeTimers();
    const attack = action(type, type === 'draw2' ? 'red' : 'all');
    const shield = action('shield', shieldColor);
    const stock = Array.from({ length: 8 }, (_, rank) => number('green', rank));
    const {
      game,
      deck,
      players: [user, next, attacker],
    } = setupRound(
      [
        [shield, number('red', 7)],
        [number('blue', 9)],
        [attack, number('blue', 8)],
      ],
      stock
    );
    game.isRunning = true;
    game.trap = 2;
    if (multiplier > 1)
      game.powerSurge = { multiplier, owner: attacker, turnsRemaining: null };
    const choice = vi
      .spyOn(shieldResponse, 'showShieldResponse')
      .mockReturnValue({
        card: shield,
        choice: Promise.resolve(null),
        dismiss() {},
      });
    const message = vi.spyOn(game.effectMessages, 'show');
    game.advanceTurn(game.roundController.signal, 2);
    const moveGlow = vi.spyOn(game.turnGlow, 'moveTo');
    const play = attacker.playCard(attack, 'red');
    await vi.advanceTimersByTimeAsync(0);
    const click = boardClicks(game);
    click(deck.drawPile.cards.at(-1));
    expect(game.forcedDraw).toBeNull();
    expect(game.activePlayer).toBe(attacker);
    expect(moveGlow).not.toHaveBeenCalled();
    expect(user.hand.cards).toHaveLength(2);
    await finishEffectFrames(game);
    expect(game.forcedDraw).toMatchObject({ player: user, count });
    expect(game.activePlayer).toBe(attacker);
    expect(moveGlow).not.toHaveBeenCalled();
    expect(deck.drawPile.cards).toEqual([...stock].reverse());
    expect(await game.drawCards(attacker)).toBe(false);
    click(deck.discardPile);
    expect(game.forcedDraw?.player).toBe(user);
    click(deck.drawPile.cards.at(-1));
    click(deck.drawPile.cards.at(-1));
    await vi.runAllTimersAsync();
    expect(await play).toBe(true);
    expect(choice).toHaveBeenCalledTimes(Number(offered));
    const banners = [...(type !== 'draw2' ? ['RED'] : []), `DRAW ${count}`];
    expect(message.mock.calls.map(([text]) => text)).toEqual(banners);
    expect(user.hand.cards).toContain(shield);
    expect(deck.discardPile.cards.at(-1)).toBe(attack);
    expect(user.hand.cards).toHaveLength(2 + count);
    expect(deck.drawPile.cards).toEqual(stock.slice(count).reverse());
    expect(game.activePlayer).toBe(next);
    expect(moveGlow).toHaveBeenCalledExactlyOnceWith(next, undefined, false);
    expect(game.trap).toBe(1);
  }
);

test('an opening Draw Two waits for a click and reports only the available cards', async () => {
  vi.useFakeTimers();
  const first = number('yellow', 1);
  const opening = action('draw2', 'red');
  const extra = number('green', 3);
  const game = new Game(false, {
    numPlayers: 2,
    handSize: 1,
    startingCards: [extra, opening, number('blue', 2), first],
  });
  game.setOpponentAutoPlay(false);
  game.isRunning = true;
  const {
    deck,
    players: [user, opponent],
  } = game.echo;
  const message = vi.spyOn(game.effectMessages, 'show');

  const deal = game.deal({ dealMethod: 'batch' });
  await vi.runAllTimersAsync();
  await finishEffectFrames(game);
  expect(message.mock.calls.map(([text]) => text)).toEqual(['DRAW 1']);
  expect(game.activePlayer).toBeNull();
  expect(game.forcedDraw).toMatchObject({ player: user, count: 1 });
  expect(user.hand.cards).toEqual([first]);

  boardClicks(game)(deck.drawPile.cards.at(-1));
  await vi.runAllTimersAsync();
  await deal;
  expect(user.hand.cards).toEqual([first, extra]);
  expect(game.activePlayer).toBe(opponent);
});

test('a four-card penalty can be accepted at the empty stock before recycling', async () => {
  vi.useFakeTimers();
  const attack = action('wild4');
  const opening = number('red', 0);
  const remaining = number('red', 2);
  const {
    game,
    deck,
    players: [user, attacker],
  } = setupRound([[remaining], [attack, number('red', 8)]], [], opening);
  game.isRunning = true;
  game.advanceTurn(game.roundController.signal, 1);
  const message = vi.spyOn(game.effectMessages, 'show');

  const play = attacker.playCard(attack, 'red');
  await vi.runAllTimersAsync();
  await finishEffectFrames(game);
  expect(message.mock.calls.map(([text]) => text)).toEqual(['RED', 'DRAW 1']);
  expect(game.forcedDraw).toMatchObject({ player: user, count: 1 });
  expect(deck.drawPile.cards).toHaveLength(0);
  expect(user.hand.cards).toEqual([remaining]);

  boardClicks(game)(deck.drawPile);
  expect(await play).toBe(true);
  expect(user.hand.cards).toHaveLength(2);
  expect(user.hand.cards).toContain(opening);
});

test.each(['wild', 'wild4', 'sequence', 'battle', 'draw7', 'trap', 'shield'])(
  '%s starts flying to the discard pile while showing the chosen color',
  async type => {
    vi.useFakeTimers();
    const card = action(type);
    const stock = Array.from({ length: 6 }, (_, rank) => number('green', rank));
    const {
      game,
      deck,
      players: [user],
    } = setupRound([[card, number('red', 8)], [number('yellow', 9)]], stock);
    game.isRunning = true;
    let choose;
    const choice = new Promise(resolve => {
      choose = resolve;
    });
    const picker = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockReturnValue(choice);
    const message = vi.spyOn(game.effectMessages, 'show');
    let land;
    card.moveTo = vi.fn(() => new Promise(resolve => (land = resolve)));

    const play = user.playCard(card, undefined, []);
    expect(picker).toHaveBeenCalledOnce();
    expect(message).not.toHaveBeenCalled();
    expect(card.moveTo).not.toHaveBeenCalled();
    expect(user.hand.cards).toContain(card);
    choose('blue');
    await vi.advanceTimersByTimeAsync(0);
    expect(message).toHaveBeenCalledExactlyOnceWith('BLUE', {
      motion: 'pulse',
      color: display.WILD_COLOR_SWATCHES.blue,
    });
    expect(card.moveTo).toHaveBeenCalledOnce();
    expect(deck.discardPile.cards.at(-1)).toBe(card);
    expect(game.activePlayer).toBe(user);

    land();
    await finishAnimatedPlay(game);
    expect(await play).toBe(true);
    expect(deck.discardPile.cards.at(-1)).toBe(card);
    expect(game.wildColor).toBe('blue');
    if (type === 'wild4') expect(message.mock.calls[1][0]).toBe('DRAW 4');
  }
);

test('an Echo Sequence run takes its last card’s color without a color picker', async () => {
  const sequence = action('sequence');
  const run = [number('red', 3), number('green', 4)];
  const {
    game,
    players: [user],
  } = setupRound([
    [sequence, ...run, number('yellow', 8)],
    [number('blue', 9)],
  ]);
  game.isRunning = true;
  const picker = vi
    .spyOn(wildColorPicker, 'chooseWildColor')
    .mockResolvedValue('blue');
  const message = vi.spyOn(game.effectMessages, 'show');

  expect(await user.playCard(sequence, undefined, run)).toBe(true);
  expect(picker).not.toHaveBeenCalled();
  expect(game.activeColor).toBe('green');
  expect(message).toHaveBeenCalledExactlyOnceWith('SEQUENCE', {
    motion: 'sequence',
  });
});

test.each(['shield', 'echo'])(
  'choosing an Echo Shield color with %s shows the color before the turn passes',
  async type => {
    vi.useFakeTimers();
    const shield = action('shield');
    const played = type === 'echo' ? action('echo', 'red') : shield;
    const {
      game,
      deck,
      players: [user, next],
    } = setupRound([[played, number('red', 8)], [number('blue', 9)]]);
    if (type === 'echo') deck.discardPile.cards.unshift(shield);
    game.isRunning = true;
    const frame = drawEffectFrames(game);
    const message = vi.spyOn(game.effectMessages, 'show');
    const picker = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockResolvedValue('blue');

    const play = user.playCard(played);
    await vi.runAllTimersAsync();
    if (type === 'echo') {
      expect(picker).not.toHaveBeenCalled();
      frame();
      await vi.advanceTimersByTimeAsync(1200);
      frame();
      await vi.advanceTimersByTimeAsync(0);
      expect(deck.discardPile.cards.at(-1)).toBe(shield);
    }
    expect(picker).toHaveBeenCalledOnce();
    expect(message.mock.calls.map(([text]) => text)).toEqual(
      type === 'echo' ? ['ECHO', 'BLUE'] : ['BLUE']
    );
    expect(message).toHaveBeenCalledWith('BLUE', {
      motion: 'pulse',
      color: display.WILD_COLOR_SWATCHES.blue,
    });
    frame();
    await vi.advanceTimersByTimeAsync(1199);
    frame();
    expect(game.activePlayer).toBe(user);
    expect(game.effectMessages.has('BLUE')).toBe(true);

    await vi.advanceTimersByTimeAsync(1);
    frame();
    expect(await play).toBe(true);
    expect(game.activePlayer).toBe(next);
    expect(game.activeColor).toBe('blue');
  }
);

test.each(['draw7', 'echo'])(
  'Draw to Seven played as %s shows the chosen color before the attack',
  async type => {
    vi.useFakeTimers();
    const drawSeven = action('draw7');
    const played = type === 'echo' ? action('echo', 'red') : drawSeven;
    const defenderCard = number('blue', 9);
    const stock = Array.from({ length: 6 }, (_, rank) => number('green', rank));
    const {
      game,
      deck,
      players: [user, defender],
    } = setupRound([[played, number('red', 8)], [defenderCard]], stock);
    if (type === 'echo') deck.discardPile.cards.unshift(drawSeven);
    game.isRunning = true;
    const frame = drawEffectFrames(game);
    const picker = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockResolvedValue('blue');
    const shield = vi.spyOn(game, 'tryShield');
    const message = vi.spyOn(game.effectMessages, 'show');

    const play = user.playCard(played);
    await vi.runAllTimersAsync();
    if (type === 'echo') {
      expect(picker).not.toHaveBeenCalled();
      frame();
      await vi.advanceTimersByTimeAsync(1200);
      frame();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(picker).toHaveBeenCalledOnce();
    expect(message).toHaveBeenCalledWith('BLUE', {
      motion: 'pulse',
      color: display.WILD_COLOR_SWATCHES.blue,
    });
    frame();
    await vi.advanceTimersByTimeAsync(1199);
    frame();
    expect(game.effectMessages.has('BLUE')).toBe(true);
    expect(shield).not.toHaveBeenCalled();
    expect(defender.hand.cards).toEqual([defenderCard]);

    await vi.advanceTimersByTimeAsync(1);
    frame();
    await finishAnimatedPlay(game);
    expect(await play).toBe(true);
    expect(game.activeColor).toBe('blue');
    expect(shield).toHaveBeenCalledOnce();
    expect(defender.hand.cards).toHaveLength(7);
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      ...(type === 'echo' ? ['ECHO'] : []),
      'BLUE',
      'DRAW 6',
    ]);
  }
);

test('a boosted draw announces only the two available cards', async () => {
  const attack = action('wild4');
  const {
    game,
    players: [attacker, defender],
  } = setupRound(
    [[attack, number('red', 8)], [number('blue', 9)]],
    [number('green', 0)]
  );
  game.rules.maxDraw = 3;
  game.powerSurge = { multiplier: 2, owner: attacker, turnsRemaining: null };
  const message = vi.spyOn(game.effectMessages, 'show');

  expect(await attacker.playCard(attack, 'red')).toBe(true);
  expect(message.mock.calls.map(([text]) => text)).toEqual(['RED', 'DRAW 2']);
  expect(defender.hand.cards).toHaveLength(3);
});

test.each(['shield', 'echo', 'replay'])(
  'the original bomber can block a detonation with a %s card',
  async shieldType => {
    vi.useFakeTimers();
    const bomb = action('bomb', 'red');
    const counter = action('bomb', 'blue');
    const coloredShield = action('shield', 'blue');
    const echoShield = action('shield');
    const coloredEcho = action('echo', 'blue');
    const replayedShield = action('shield', 'blue');
    const shield = {
      shield: coloredShield,
      echo: echoShield,
      replay: coloredEcho,
    }[shieldType];
    const fuel = number('red', 2);
    const stock = Array.from({ length: 6 }, (_, rank) => number('green', rank));
    const {
      game,
      deck,
      players: [bomber, counterPlayer, next],
    } = setupRound(
      [
        [
          bomb,
          fuel,
          coloredShield,
          echoShield,
          coloredEcho,
          number('yellow', 7),
        ],
        [counter, number('blue', 8)],
        [number('green', 3)],
      ],
      stock
    );
    deck.discardPile.cards.unshift(replayedShield);
    game.isRunning = true;
    let pick;
    const selected = new Promise(resolve => {
      pick = resolve;
    });
    const choice = vi
      .spyOn(shieldResponse, 'showShieldResponse')
      .mockReturnValue({ card: shield, choice: selected, dismiss() {} });
    const chooseColor = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockImplementation(async () => {
        expect(deck.discardPile.cards.at(-1)).toBe(echoShield);
        return 'yellow';
      });
    const message = vi.spyOn(game.effectMessages, 'show');
    expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
    expect(message).toHaveBeenCalledExactlyOnceWith('BOMB ARMED', {
      motion: 'pulse',
    });
    message.mockClear();
    game.powerSurge = {
      owner: bomber,
      multiplier: 2,
      turnsRemaining: null,
    };
    const play = counterPlayer.playCard(counter);
    await vi.waitFor(() => expect(choice).toHaveBeenCalled());
    expect(choice).toHaveBeenCalledExactlyOnceWith(
      game.canvas,
      [coloredShield, echoShield, coloredEcho],
      'Bomb detonation',
      game.roundController.signal
    );
    expect(game.actorsInDrawOrder().at(-1)).toBe(shield);
    expect(message).not.toHaveBeenCalled();
    pick(shield);
    await vi.runAllTimersAsync();
    if (shieldType === 'echo') {
      expect(chooseColor).not.toHaveBeenCalled();
      const frame = drawEffectFrames(game);
      frame();
      await vi.advanceTimersByTimeAsync(1200);
      frame();
      await vi.advanceTimersByTimeAsync(0);
      expect(message.mock.calls.map(([text]) => text)).toEqual(['YELLOW']);
      frame();
      await vi.advanceTimersByTimeAsync(1200);
      frame();
      await vi.advanceTimersByTimeAsync(0);
    }
    const banners = [
      ...(shieldType === 'replay' ? ['ECHO'] : []),
      ...(shieldType === 'echo' ? ['YELLOW'] : []),
      'DEFUSED',
    ];
    expect(message.mock.calls.map(([text]) => text)).toEqual(banners);
    expect(counterPlayer.hand.cards).not.toContain(stock[0]);
    await finishEffectFrames(game);
    expect(await play).toBe(true);
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      ...banners,
      'DRAW 4',
    ]);
    const discarded = [bomb, counter, shield];
    if (shieldType === 'replay') discarded.push(replayedShield);
    expect(deck.discardPile.cards.slice(-discarded.length)).toEqual(discarded);
    expect(deck.drawPile.cards).toEqual(stock.slice(4).reverse());
    expect(counterPlayer.hand.cards).toHaveLength(5);
    expect(counterPlayer.hand.cards).toEqual(
      expect.arrayContaining(stock.slice(0, 4))
    );
    expect(bomber.hand.cards).toHaveLength(3);
    expect(chooseColor).toHaveBeenCalledTimes(shieldType === 'echo' ? 1 : 0);
    expect(game.activeColor).toBe(shieldType === 'echo' ? 'yellow' : 'blue');
    expect(game.activePlayer).toBe(next);
    expect(game.pendingBomb).toBeNull();
  }
);

test.each(['shield', 'echo'])(
  'blocking with a %s as the defender’s last card wins the round',
  async type => {
    const skip = action('skip', 'red');
    const shield = action(type, 'red');
    const {
      game,
      deck,
      players: [user, defender],
    } = setupRound([[skip, number('red', 6)], [shield], [number('blue', 3)]]);
    if (type === 'echo')
      deck.discardPile.cards.unshift(action('shield', 'red'));
    expect(await user.playCard(skip)).toBe(true);
    expect(game.echo.winner).toBe(defender);
  }
);

test('Click to play is drawn in white when a Sequence is ready', () => {
  const sequence = action('sequence', 'red');
  const { game } = setupRound([
    [sequence, number('red', 2)],
    [number('blue', 9)],
  ]);
  game.comboSelection = { card: sequence, companions: [] };
  const fillText = vi.fn();
  const ctx = {
    save() {},
    restore() {},
    fillText(label) {
      fillText(label, this.fillStyle);
    },
  };
  vi.spyOn(display, 'getCanvasCtx').mockReturnValue(ctx);
  vi.spyOn(display, 'clearCanvas').mockImplementation(() => {});
  vi.spyOn(display, 'drawBg').mockImplementation(() => {});
  vi.spyOn(game.turnGlow, 'draw').mockImplementation(() => {});
  vi.spyOn(game, 'actorsInDrawOrder').mockReturnValue([]);

  game.draw();
  expect(fillText).toHaveBeenCalledWith('Click to play', 'white');
});

test('a mixed-color Sequence is picked in descending order and confirmed on the discard pile', async () => {
  vi.useFakeTimers();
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
  const click = boardClicks(game);
  click(sequence);
  click(seven);
  click(five);
  expect(game.comboSelection.companions).toEqual([seven]);
  click(deck.discardPile);
  expect(user.hand.cards).toHaveLength(5);
  click(six);
  click(five);
  await vi.advanceTimersByTimeAsync(140);
  expect(game.cardLiftFor(seven, 0)).toBeGreaterThan(22);
  expect(game.comboSelection.companions).toEqual([seven, six, five]);
  click(deck.discardPile);
  await vi.runAllTimersAsync();
  expect(game.comboSelection).toBeNull();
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

test('an exposed Color Sequence needs a matching lead but can continue in other colors', async () => {
  vi.useFakeTimers();
  const sequence = action('sequence', 'red');
  const six = number('red', 6);
  const mimic = action('mimic', 'blue');
  const four = number('green', 4);
  const wrong = number('blue', 5);
  const hand = [six, mimic, four, wrong];
  const {
    game,
    deck,
    players: [user, next],
  } = setupRound([hand, [number('yellow', 2)]], [], sequence, true);
  game.isRunning = true;
  const click = boardClicks(game);
  const pile = deck.discardPile;
  sequence.setPosition(pile.pos);
  expect(await user.playCard(sequence, undefined, [])).toBe(false);
  expect(await user.playCard(sequence, undefined, [six])).toBe(false);
  click(pile);
  expect(game.comboReady).toBe(false);
  click(wrong);
  expect(game.comboSelection.companions).toEqual([]);
  expect(await user.playCard(sequence, undefined, [wrong, six])).toBe(false);
  click(six);
  click(pile);
  expect(game.comboSelection.companions).toEqual([six]);
  click(mimic);
  click(four);
  expect(game.comboReady).toBe(true);
  click(pile);
  await vi.runAllTimersAsync();
  expect(pile.cards).toEqual([sequence, six, mimic]);
  expect(game.mimicTransform).toBeNull();
  expect(game.mimicFaces.has(mimic)).toBe(false);
  await finishEffectFrames(game);
  expect(game.mimicTransform).toMatchObject({ card: mimic, rank: 5 });
  await vi.runAllTimersAsync();
  expect(pile.cards).toEqual([sequence, six, mimic, four]);
  expect(game.mimicFaces.get(mimic)).toBe(5);
  expect(user.hand.cards).toEqual([wrong]);
  expect(game.activePlayer).toBe(next);
  expect(game.discardRun(next)).toBeNull();
  expect(game.undoLastAction()).toBe(true);
  expect(pile.cards).toEqual([sequence]);
  expect(user.hand.cards).toEqual(hand);
});

test('an off-color voluntary draw can complete a discard run, but a forced draw cannot be bypassed', async () => {
  const sequence = action('sequence', 'red');
  const three = number('red', 3);
  const four = number('blue', 4);
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[three], [number('yellow', 7)]], [four], sequence);
  expect(game.discardRun(user)).toBeNull();
  expect(await game.drawCards(user)).toBe(true);
  expect(game.drawnCard).toBe(four);
  expect(game.activePlayer).toBe(user);
  game.pendingDraw = 2;
  expect(await user.playCard(sequence, undefined, [three, four])).toBe(false);
  game.pendingDraw = 0;
  expect(await user.playCard(sequence, undefined, [three, four])).toBe(true);
  expect(deck.discardPile.cards).toEqual([sequence, three, four]);
  expect(game.echo.winner).toBe(user);
});

test('an off-color draw can extend an exposed Color Sequence past two cards', async () => {
  const sequence = action('sequence', 'red');
  const three = number('red', 3);
  const four = number('blue', 4);
  const five = number('green', 5);
  const {
    game,
    players: [user],
  } = setupRound([[three, four], [number('yellow', 7)]], [five], sequence);
  expect(await game.drawCards(user)).toBe(true);
  expect(game.drawnCard).toBe(five);
  expect(game.discardRun(user)?.companions).toEqual([three, four, five]);
});

test.each(['ethical', 'strategist'])(
  '%s computer uses the off-color end of an exposed Sequence',
  async difficulty => {
    const sequence = action('sequence', 'blue');
    const three = number('blue', 3);
    const four = number('blue', 4);
    const five = number('red', 5);
    const six = number('green', 6);
    const {
      game,
      deck,
      players: [, bot],
    } = setupRound(
      [[number('yellow', 9)], [three, four, five, six]],
      [],
      sequence
    );
    game.setPlayerDifficulty(1, difficulty);
    game.advanceTurn(game.roundController.signal, 1);
    expect(await game.playOpponentTurn()).toBe(true);
    expect(deck.discardPile.cards).toEqual([sequence, three, four, five, six]);
    expect(game.echo.winner).toBe(bot);
  }
);

test.each(['ethical', 'bully', 'collector', 'strategist', 'dumb'])(
  '%s computer uses a discarded Echo Sequence across colors',
  async difficulty => {
    const sequence = action('sequence');
    const low = number('red', 4);
    const high = number('blue', 5);
    const spare = number('yellow', 9);
    const {
      game,
      deck,
      players: [user, bot],
    } = setupRound([[number('green', 1)], [low, high, spare]], [], sequence);
    game.setPlayerDifficulty(1, difficulty);
    game.wildColor = 'green';
    game.advanceTurn(game.roundController.signal, 1);
    expect(game.drawCountFor(bot)).toBe(0);
    expect(await game.playOpponentTurn()).toBe(true);
    expect(deck.discardPile.cards[0]).toBe(sequence);
    expect(deck.discardPile.cards.slice(1)).toHaveLength(2);
    expect(bot.hand.cards).toEqual([spare]);
    expect(game.activeColor).toBe(deck.discardPile.cards.at(-1).color);
    expect(game.activePlayer).toBe(user);
  }
);

test.each(['sequence', 'bomb'])(
  'selecting a %s and its companion preserves hit order in an overlapping hand',
  async type => {
    vi.useFakeTimers();
    const lead = action(type, 'red');
    const three = number('red', 3);
    const four = number('red', 4);
    const { game } = setupRound([[lead, three, four], [number('blue', 8)]]);
    const click = boardClicks(game);
    const order = game.actorsInDrawOrder().slice();
    click(lead);
    click(three);
    await vi.advanceTimersByTimeAsync(150);
    expect(game.comboSelection.companions).toEqual([three]);
    expect(game.actorsInDrawOrder()).toEqual(order);
    four.setPosition({ ...three.pos, x: three.pos.x + 15 });
    click(four);
    expect(game.comboSelection.companions).toEqual([three, four]);
  }
);

test('a Color Sequence run must start in its color and can finish in another color', async () => {
  const sequence = action('sequence', 'blue');
  const blueSeven = number('blue', 7);
  const blueSix = number('blue', 6);
  const redSix = number('red', 6);
  const wild = action('wild');
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [[sequence, blueSeven, redSix], [action('sequence', 'blue')]],
    [],
    wild
  );
  game.wildColor = 'blue';
  expect(game.canPlayCard(user, sequence)).toBe(true);
  expect(await user.playCard(sequence, undefined, [blueSeven])).toBe(false);

  user.hand.cards.push(blueSix);
  game.wildColor = 'red';
  expect(game.canPlayCard(user, sequence)).toBe(false);

  game.wildColor = 'blue';
  expect(game.canPlayCard(user, sequence)).toBe(true);
  expect(await user.playCard(sequence, undefined, [redSix, blueSeven])).toBe(
    false
  );
  expect(await user.playCard(sequence, undefined, [blueSeven, redSix])).toBe(
    true
  );
  expect(deck.discardPile.cards).toEqual([wild, sequence, blueSeven, redSix]);
  expect(game.activeColor).toBe('red');
  expect(game.matchSymbol).toBe('6');
  expect(user.hand.cards).toEqual([blueSix]);
  expect(game.canPlayCard(opponent, opponent.hand.cards[0])).toBe(false);
});

test.each(['ethical', 'bully', 'collector', 'strategist'])(
  '%s can finish with a descending mixed-color run anchored by a matching Mimic',
  async level => {
    const sequence = action('sequence', 'blue');
    const blueMimic = action('mimic', 'blue');
    const run = [blueMimic, number('red', 1), number('green', 0)];
    const {
      game,
      deck,
      players: [, opponent],
    } = setupRound(
      [[number('red', 5)], [run[2], sequence, run[0], run[1]]],
      [],
      number('blue', 8)
    );
    game.setPlayerDifficulty(1, level);
    game.advanceTurn(game.roundController.signal, 1);

    expect(await game.playOpponentTurn()).toBe(true);
    expect(deck.discardPile.cards.slice(1)).toEqual([sequence, ...run]);
    expect(game.mimicFaces.get(blueMimic)).toBe(2);
    expect(game.echo.winner).toBe(opponent);
  }
);

test.each(['red', 'all'])(
  'a Color Sequence can follow a solo %s Sequence without companions',
  async color => {
    const first = action('sequence', color);
    const second = action('sequence', 'blue');
    const red = number('red', 9);
    const blue = number('blue', 9);
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound([
      [first, red, blue],
      [second, number('yellow', 8)],
    ]);

    expect(await user.playCard(first, 'red', [])).toBe(true);
    expect(game.activeColor).toBe('red');
    expect(await game.playOpponentTurn()).toBe(true);
    expect(deck.discardPile.cards.slice(-2)).toEqual([first, second]);
    expect(game.activeColor).toBe('blue');
    expect(game.canPlayCard(user, blue)).toBe(true);
    expect(game.canPlayCard(user, red)).toBe(false);
    expect(opponent.hand.cards).toHaveLength(1);
  }
);

test.each([number('red', 0), action('sequence', 'blue')])(
  'clicking a legal Color Sequence with no run plays it immediately on %s',
  async opening => {
    vi.useFakeTimers();
    const sequence = action('sequence', 'red');
    const {
      game,
      deck,
      players: [user],
    } = setupRound([[sequence], [number('blue', 3)]], [], opening);
    game.isRunning = true;
    const click = boardClicks(game);
    click(sequence);
    expect(game.comboSelection).toBeNull();
    await vi.runAllTimersAsync();
    expect(game.echo.winner).toBe(user);
    expect(deck.discardPile.cards.at(-1)).toBe(sequence);
  }
);

test('a Color Sequence can be confirmed alone even with a mixed-color run available', async () => {
  vi.useFakeTimers();
  const sequence = action('sequence', 'red');
  const run = [number('red', 3), number('blue', 4)];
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
  const click = boardClicks(game);
  click(sequence);
  expect(game.comboSelection.card).toBe(sequence);
  click(deck.discardPile);
  await vi.runAllTimersAsync();
  expect(deck.discardPile.cards.at(-1)).toBe(sequence);
  expect(user.hand.cards).toEqual(run);
  expect(game.canPlayCard(opponent, red)).toBe(true);
  expect(game.canPlayCard(opponent, blue)).toBe(false);
});

test.each([true, false])(
  'Echo Sequence can be confirmed alone with a run available = %s',
  async hasRun => {
    vi.useFakeTimers();
    const sequence = action('sequence');
    const run = hasRun ? [number('red', 3), number('blue', 4)] : [];
    const red = number('red', 7);
    const blue = number('blue', 6);
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound([
      [sequence, ...run],
      [red, blue],
    ]);
    game.isRunning = true;
    const choose = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockResolvedValue('blue');
    const click = boardClicks(game);
    click(sequence);
    if (hasRun) {
      expect(game.comboReady).toBe(true);
      expect(choose).not.toHaveBeenCalled();
      click(deck.discardPile);
    } else {
      expect(game.comboSelection).toBeNull();
    }
    await vi.runAllTimersAsync();
    expect(choose).toHaveBeenCalledTimes(Number(hasRun));
    await finishEffectFrames(game);
    expect(deck.discardPile.cards.at(-1)).toBe(sequence);
    expect(user.hand.cards).toEqual(run);
    expect(game.wildColor).toBe(hasRun ? 'blue' : null);
    expect(game.echo.winner).toBe(hasRun ? null : user);
    if (hasRun) {
      expect(game.canPlayCard(opponent, blue)).toBe(true);
      expect(game.canPlayCard(opponent, red)).toBe(false);
    }
  }
);

test('a Bomb can be canceled, edited, and confirmed using cards in hand', async () => {
  vi.useFakeTimers();
  const bomb = action('bomb', 'red');
  const red = number('red', 3);
  const wild = action('wild');
  const other = number('blue', 7);
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[bomb, red, wild, other], [number('blue', 4)]]);
  const click = boardClicks(game);
  click(bomb);
  click(red);
  await vi.advanceTimersByTimeAsync(140);
  expect(game.cardLiftFor(red, 0)).toBeGreaterThan(22);
  await game.handleKeyDown({ key: 'Escape' });
  expect(game.comboSelection).toBeNull();
  expect(user.hand.cards).toHaveLength(4);
  click(bomb);
  click(other);
  expect(game.comboReady).toBe(false);
  click(red);
  click(wild);
  click(red);
  expect(game.comboSelection.companions).toEqual([wild]);
  click(deck.discardPile);
  await vi.runAllTimersAsync();
  expect(deck.discardPile.cards.slice(-2)).toEqual([wild, bomb]);
  expect(user.hand.cards).toEqual([red, other]);
});

test.each(['red', 'all'])(
  'a computer can play a %s Sequence without a run',
  async color => {
    const sequence = action('sequence', color);
    const single = number('red', 3);
    const {
      game,
      deck,
      players: [, opponent],
    } = setupRound([[number('blue', 5)], [single, sequence]]);
    game.advanceTurn(game.roundController.signal, 1);
    expect(game.canPlayCard(opponent, sequence)).toBe(true);
    expect(await game.playOpponentTurn()).toBe(true);
    expect(deck.discardPile.cards.at(-1)).toBe(sequence);
    expect(opponent.hand.cards).toEqual([single]);
    expect(game.wildColor).toBe(color === 'all' ? 'red' : null);
  }
);

test.each([
  [1, 1, 2],
  [2, 1, 4],
  [3, 1, 6],
  [2, 2, 8],
])(
  'a Bomb with %i fuel at ×%i makes the bomber draw %i when countered',
  async (fuelCount, multiplier, penalty) => {
    const bomb = action('bomb', 'red');
    const counter = action('bomb', 'blue');
    const fuel = [
      action('draw2', 'red'),
      action('wild4'),
      number('red', 4),
    ].slice(0, fuelCount);
    const wrongColor = number('yellow', 9);
    const {
      game,
      deck,
      players: [user, opponent, third],
    } = setupRound(
      [
        [bomb, ...fuel, wrongColor],
        [counter, number('yellow', 2)],
        [number('blue', 7)],
      ],
      Array.from({ length: 8 }, (_, value) => number('blue', value))
    );
    expect(await user.playCard(bomb, undefined, [wrongColor])).toBe(false);
    expect(await user.playCard(bomb, undefined, fuel)).toBe(true);
    expect(deck.discardPile.cards.slice(1)).toEqual([...fuel, bomb]);
    expect(game.pendingDraw).toBe(0);
    if (multiplier > 1)
      game.powerSurge = { owner: user, multiplier, turnsRemaining: null };

    expect(await game.playOpponentTurn()).toBe(true);
    expect(deck.discardPile.cards.at(-1)).toBe(counter);
    expect(user.hand.cards).toHaveLength(1 + penalty);
    expect(opponent.hand.cards).toHaveLength(1);
    expect(game.pendingBomb).toBe(opponent);
    expect(game.activePlayer).toBe(third);
  }
);

test('a Bomb penalty starts drawing only after DETONATED and the capped DRAW banner', async () => {
  vi.useFakeTimers();
  const bomb = action('bomb', 'red');
  const fuel = number('red', 2);
  const counter = action('bomb', 'blue');
  const remaining = number('yellow', 7);
  const stock = Array.from({ length: 5 }, (_, rank) => number('green', rank));
  const {
    game,
    deck,
    players: [bomber, counterPlayer],
  } = setupRound(
    [
      [bomb, fuel, remaining],
      [counter, number('blue', 8)],
    ],
    stock
  );
  game.isRunning = true;
  game.rules.maxDraw = 3;
  expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
  await finishEffectFrames(game);
  game.powerSurge = { owner: bomber, multiplier: 2, turnsRemaining: null };
  const message = vi.spyOn(game.effectMessages, 'show');
  const drawCards = vi.spyOn(deck, 'drawCards');
  const frame = drawEffectFrames(game);

  const play = counterPlayer.playCard(counter);
  await vi.advanceTimersByTimeAsync(0);
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'DETONATED',
    'DRAW 3',
  ]);
  frame();
  await vi.advanceTimersByTimeAsync(1200);
  frame();
  frame();
  await vi.advanceTimersByTimeAsync(1199);
  frame();
  expect(drawCards).not.toHaveBeenCalled();
  expect(bomber.hand.cards).toEqual([remaining]);
  expect(deck.drawPile.cards).toEqual([...stock].reverse());

  await vi.advanceTimersByTimeAsync(1);
  frame();
  await vi.advanceTimersByTimeAsync(0);
  expect(game.forcedDraw).toMatchObject({ player: bomber, count: 3 });
  expect(drawCards).not.toHaveBeenCalled();
  boardClicks(game)(deck.drawPile.cards.at(-1));
  await vi.runAllTimersAsync();
  expect(await play).toBe(true);
  expect(drawCards).toHaveBeenCalledOnce();
  expect(bomber.hand.cards).toHaveLength(4);
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'DETONATED',
    'DRAW 3',
  ]);
});

test('Bomb chains use the fuel of the previous Bomb and charge two for a fuel-free counter', async () => {
  const [first, second, third] = ['red', 'blue', 'green'].map(color =>
    action('bomb', color)
  );
  const fuel = [number('red', 2), number('red', 3)];
  const endChain = number('green', 8);
  const { game, deck, players } = setupRound(
    [
      [first, ...fuel, endChain],
      [second, number('blue', 8)],
      [third, number('green', 8)],
    ],
    Array.from({ length: 6 }, (_, rank) => number('yellow', rank)),
    number('red', 0),
    true
  );
  const [firstPlayer, secondPlayer, thirdPlayer] = players;
  expect(await firstPlayer.playCard(first, undefined, fuel)).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(players.map(player => player.hand.cards.length)).toEqual([5, 1, 2]);
  expect(game.undoLastAction()).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(players.map(player => player.hand.cards.length)).toEqual([5, 1, 2]);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(players.map(player => player.hand.cards.length)).toEqual([5, 3, 1]);
  expect(deck.discardPile.cards.slice(-3)).toEqual([first, second, third]);
  expect(game.pendingBomb).toBe(thirdPlayer);
  expect(game.activePlayer).toBe(firstPlayer);
  expect(game.turnEffect).toContain(`detonated ${secondPlayer.name}’s Bomb`);
  expect(await firstPlayer.playCard(endChain)).toBe(true);
  expect(game.pendingBomb).toBeNull();
});

test('a Bomb counter after two passes makes only the original bomber draw', async () => {
  const bomb = action('bomb', 'red');
  const counter = action('bomb', 'blue');
  const fuel = number('red', 2);
  const remaining = number('yellow', 9);
  const missedDraw = number('green', 3);
  const declinedDraw = number('red', 4);
  const penalty = Array.from({ length: 2 }, (_, value) =>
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
  expect(bomber.hand.cards).toHaveLength(3);
  expect(bomber.hand.cards).toEqual(
    expect.arrayContaining([remaining, ...penalty])
  );
  expect(firstPasser.hand.cards).toEqual([firstHand, missedDraw]);
  expect(secondPasser.hand.cards).toEqual([secondHand, declinedDraw]);
  expect(counterPlayer.hand.cards).toEqual([counterHand]);
  expect(game.activePlayer).toBe(bomber);
  expect(game.pendingBomb).toBe(counterPlayer);
});

test.each(['counter', 'matching Echo only', 'accept', 'no counter'])(
  'resolves a final Bomb when the next player chooses %s',
  async choice => {
    const bomb = action('bomb', 'red');
    const fuel = number('red', 2);
    const counter = action('bomb', 'green');
    const matchingEcho = action('echo', 'red');
    const hasCounter = ['counter', 'accept'].includes(choice);
    const match = number('red', 4);
    const {
      game,
      players: [user, opponent, third],
    } = setupRound(
      [
        [bomb, fuel],
        hasCounter
          ? [match, counter, matchingEcho]
          : choice === 'matching Echo only'
            ? [match, matchingEcho]
            : [match],
        [action('bomb', 'yellow'), number('yellow', 3)],
      ],
      Array.from({ length: 12 }, (_, rank) => number('blue', rank % 10))
    );

    expect(await user.playCard(bomb, undefined, [fuel])).toBe(true);
    if (hasCounter) {
      expect(game.echo.winner).toBeNull();
      expect(game.activePlayer).toBe(opponent);
      expect(game.canPlayCard(opponent, match)).toBe(false);
      expect(game.canPlayCard(opponent, matchingEcho)).toBe(false);
      expect(
        await (choice === 'counter'
          ? opponent.playCard(counter)
          : game.drawCards(opponent))
      ).toBe(true);
    }

    if (choice === 'counter') {
      expect(game.echo.winner).toBeNull();
      expect(user.hand.cards).toHaveLength(2);
      expect(game.activePlayer).toBe(third);
      expect(game.pendingBomb).toBe(opponent);
      expect(await game.playOpponentTurn()).toBe(true);
      expect(opponent.hand.cards).toHaveLength(4);
      expect(game.pendingBomb).toBe(third);
    } else {
      expect(game.echo.winner).toBe(user);
      expect(game.pendingBomb).toBeNull();
    }
  }
);

test.each(['resolve', 'reset'])(
  'Battle plays its banner, then shows both totals before %s',
  async outcome => {
    vi.useFakeTimers();
    const battle = action('battle');
    const remaining = number('red', 1);
    const stock = Array.from({ length: 4 }, (_, value) => number('red', value));
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound(
      [
        [battle, remaining],
        [number('green', 2), action('wild4')],
      ],
      stock
    );

    game.isRunning = true;
    const frame = drawEffectFrames(game);
    const message = vi.spyOn(game.effectMessages, 'show');
    const play = user.playCard(battle, 'green');
    await vi.advanceTimersByTimeAsync(0);
    expect(message).toHaveBeenNthCalledWith(2, 'BATTLE', {
      motion: 'battle',
    });
    frame();
    await vi.advanceTimersByTimeAsync(1200);
    frame();
    frame();
    await vi.advanceTimersByTimeAsync(1199);
    frame();
    expect(game.battleReveal).toBeNull();
    expect(user.hand.cards).toEqual([remaining]);

    await vi.advanceTimersByTimeAsync(1);
    frame();
    await vi.advanceTimersByTimeAsync(0);
    expect(game.battleReveal).toEqual({
      totals: [
        { player: user, total: 1 },
        { player: opponent, total: 2 },
      ],
      loser: user,
    });
    expect(game.playInProgress).toBe(true);
    expect(user.hand.cards).toEqual([remaining]);
    expect(game.echo.winner).toBeNull();
    expect(game.activePlayer).toBe(user);

    if (outcome === 'reset') {
      game.resetDeck();
      expect(game.battleReveal).toBeNull();
      await vi.runAllTimersAsync();
      expect(await play).toBe(false);
      expect(user.hand.cards).toHaveLength(0);
      expect(game.activePlayer).toBeNull();
      return;
    }

    await vi.runAllTimersAsync();
    await finishEffectFrames(game);
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      'GREEN',
      'BATTLE',
      'DRAW 4',
    ]);
    expect(game.forcedDraw).toMatchObject({ player: user, count: 4 });
    expect(user.hand.cards).toEqual([remaining]);
    boardClicks(game)(deck.drawPile.cards.at(-1));
    expect(await play).toBe(true);
    expect(game.battleReveal).toBeNull();
    expect(new Set(user.hand.cards)).toEqual(new Set([remaining, ...stock]));
    expect(game.wildColor).toBe('green');
    expect(game.turnEffect).toContain('Player 1 1, Player 2 2');
    expect(game.echo.winner).toBeNull();
    expect(game.activePlayer).toBe(opponent);
  }
);

test.each(['resolve', 'reset'])(
  'Echo finishes its banners before starting a replayed Battle (%s)',
  async outcome => {
    vi.useFakeTimers();
    const echo = action('echo', 'red');
    const battle = action('battle');
    const opponentCard = number('red', 1);
    const stock = Array.from({ length: 4 }, (_, rank) => number('green', rank));
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound([[echo, number('red', 9)], [opponentCard]], stock);
    deck.discardPile.cards.unshift(battle);
    game.isRunning = true;
    const frame = drawEffectFrames(game);
    const show = vi.spyOn(game.effectMessages, 'show');
    const offerShield = vi.spyOn(game, 'tryShield');

    const play = user.playCard(echo, 'red');
    await vi.runAllTimersAsync();
    expect(show.mock.calls.map(([text]) => text)).toEqual([
      'ECHO',
      'RED',
      'BATTLE',
    ]);
    expect(deck.discardPile.cards.slice(-2)).toEqual([echo, battle]);

    frame();
    await vi.advanceTimersByTimeAsync(1200);
    frame();
    frame();
    await vi.advanceTimersByTimeAsync(1200);
    frame();
    frame();
    await vi.advanceTimersByTimeAsync(1199);
    frame();
    expect(game.battleReveal).toBeNull();
    expect(offerShield).not.toHaveBeenCalled();
    expect(opponent.hand.cards).toEqual([opponentCard]);

    if (outcome === 'reset') {
      game.resetDeck();
      expect(await play).toBe(false);
      expect(game.battleReveal).toBeNull();
      expect(offerShield).not.toHaveBeenCalled();
      return;
    }

    await vi.advanceTimersByTimeAsync(1);
    frame();
    await vi.advanceTimersByTimeAsync(0);
    expect(game.effectMessages.isPlaying).toBe(false);
    expect(game.battleReveal?.loser).toBe(opponent);
    expect(opponent.hand.cards).toEqual([opponentCard]);
    await finishAnimatedPlay(game);
    expect(await play).toBe(true);
    expect(opponent.hand.cards).toHaveLength(5);
    expect(show.mock.calls.map(([text]) => text)).toEqual([
      'ECHO',
      'RED',
      'BATTLE',
      'DRAW 4',
    ]);
  }
);

test('a tied Battle leaves the draw pile alone', async () => {
  vi.useFakeTimers();
  const battle = action('battle');
  const remaining = number('red', 1);
  const stock = [number('yellow', 8)];
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [
      [battle, remaining],
      [number('green', 1), action('draw2', 'red')],
    ],
    stock
  );
  game.isRunning = true;
  const play = user.playCard(battle, 'blue');
  await vi.advanceTimersByTimeAsync(0);
  await finishEffectFrames(game);
  expect(game.battleReveal).toEqual({
    totals: [
      { player: user, total: 1 },
      { player: opponent, total: 1 },
    ],
    loser: null,
  });
  expect(game.echo.winner).toBeNull();
  await vi.runAllTimersAsync();
  expect(await play).toBe(true);
  expect(game.activePlayer).toBe(opponent);
  expect(deck.drawPile.cards).toEqual(stock);
});

test('Solo keeps Hand Refresh returns face down even when face-up viewing is enabled', async () => {
  const returned = action('skip', 'red');
  const top = action('refresh');
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[returned], [number('blue', 9)]], [number('yellow', 4)], top);
  await deck.refreshHand(user.hand, 0);
  vi.spyOn(display, 'getCanvasCtx').mockReturnValue({
    save() {},
    restore() {},
    fillText() {},
  });
  vi.spyOn(display, 'clearCanvas').mockImplementation(() => {});
  vi.spyOn(display, 'drawBg').mockImplementation(() => {});
  vi.spyOn(game.turnGlow, 'draw').mockImplementation(() => {});
  vi.spyOn(game, 'actorsInDrawOrder').mockReturnValue([returned, top]);
  const drawReturned = vi.spyOn(returned, 'draw').mockImplementation(() => {});
  const drawTop = vi.spyOn(top, 'draw').mockImplementation(() => {});
  game.spectatorHands = true;
  for (const showFaces of [false, true]) {
    game.showFaces = showFaces;
    game.draw();
    expect(drawReturned.mock.lastCall[0]).toBe(false);
    expect(drawTop.mock.lastCall[0]).toBe(true);
  }
  expect(game.getEchoSource(top)).toBeUndefined();
});

test.each(['refresh', 'echo'])(
  'playing %s buries the old hand in the discard pile, then asks for a color',
  async type => {
    vi.useFakeTimers();
    const refresh = action('refresh');
    const lead = type === 'echo' ? action('echo', 'red') : refresh;
    const old = [number('green', 1), number('red', 8)];
    const fresh = [number('red', 7), number('yellow', 5)];
    const spare = number('red', 3);
    const opening = number('red', 0);
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound(
      [[lead, ...old], [number('yellow', 6)]],
      [...fresh, spare],
      opening
    );
    for (const card of old) card.moveTo = vi.fn().mockResolvedValue(undefined);
    if (type === 'echo') deck.discardPile.cards.unshift(refresh);
    game.isRunning = true;
    const message = vi.spyOn(game.effectMessages, 'show');
    let bannersBeforePick;
    const choose = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockImplementation(async () => {
        expect(deck.discardPile.cards.at(-1)).toBe(refresh);
        expect(user.hand.cards).toEqual(fresh);
        expect(game.activePlayer).toBe(user);
        expect(game.effectMessages.isPlaying).toBe(false);
        expect(message.mock.calls.map(([text]) => text)).toEqual([
          ...(type === 'echo' ? ['ECHO'] : []),
          'HAND REFRESH',
        ]);
        bannersBeforePick = message.mock.calls.length;
        return 'yellow';
      });

    const play = user.playCard(lead);
    expect(choose).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(choose).not.toHaveBeenCalled();
    await finishEffectFrames(game);
    expect(game.forcedDraw).toBeNull();
    expect(await play).toBe(true);
    expect(message.mock.calls.slice(bannersBeforePick)).toEqual([
      [
        'YELLOW',
        { motion: 'pulse', color: display.WILD_COLOR_SWATCHES.yellow },
      ],
    ]);
    expect(choose).toHaveBeenCalledExactlyOnceWith(
      game.roundController.signal,
      { required: true }
    );
    expect(user.hand.cards).toEqual(fresh);
    expect(deck.drawPile.cards).toEqual([spare]);
    expect(new Set(deck.discardPile.cards.slice(0, old.length))).toEqual(
      new Set(old)
    );
    expect(deck.discardPile.cards.slice(old.length)).toEqual(
      type === 'echo' ? [opening, lead, refresh] : [opening, refresh]
    );
    const order = game.actorsInDrawOrder();
    for (const card of old) {
      expect(card.moveTo).toHaveBeenCalledWith(
        deck.discardPile.pos,
        165,
        'easeOutCubic'
      );
      expect(card.pos).toEqual(deck.discardPile.pos);
      expect(card.faceUp).toBe(false);
      expect(deck.publicDiscards).not.toContain(card);
      expect(order.indexOf(card)).toBeLessThan(order.indexOf(opening));
    }
    expect(game.wildColor).toBe('yellow');
    expect(game.activePlayer).toBe(opponent);
  }
);

test('a Trap triggered by Hand Refresh still waits for the draw pile', async () => {
  vi.useFakeTimers();
  const refresh = action('refresh');
  const fresh = [number('red', 5), number('yellow', 6)];
  const extras = [number('red', 9), number('green', 7), number('blue', 2)];
  const {
    game,
    deck,
    players: [user],
  } = setupRound(
    [[refresh, number('red', 1), number('blue', 3)], [number('yellow', 4)]],
    [...fresh, ...extras]
  );
  game.isRunning = true;
  game.trap = 1;
  const picker = vi
    .spyOn(wildColorPicker, 'chooseWildColor')
    .mockResolvedValue('yellow');
  const message = vi.spyOn(game.effectMessages, 'show');
  const play = user.playCard(refresh);

  await vi.runAllTimersAsync();
  await finishEffectFrames(game);
  expect(game.forcedDraw).toMatchObject({ player: user, count: 3 });
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'HAND REFRESH',
    'TRIPPED',
    'DRAW 3',
  ]);
  expect(user.hand.cards).toEqual(fresh);
  expect(picker).not.toHaveBeenCalled();
  boardClicks(game)(deck.drawPile.cards.at(-1));
  await finishAnimatedPlay(game);

  expect(await play).toBe(true);
  expect(user.hand.cards).toEqual(
    expect.arrayContaining([...fresh, ...extras])
  );
  expect(picker).toHaveBeenCalledOnce();
});

test('an Echo Shield drawn by Hand Refresh sets the color when it defuses the Trap', async () => {
  vi.useFakeTimers();
  const refresh = action('refresh');
  const shield = action('shield');
  const kept = number('green', 7);
  const {
    game,
    deck,
    players: [user, next],
  } = setupRound(
    [[refresh, number('red', 1), number('blue', 3)], [number('yellow', 4)]],
    [shield, kept]
  );
  game.isRunning = true;
  game.canvas = {};
  game.trap = 1;
  const prompt = vi
    .spyOn(shieldResponse, 'showShieldResponse')
    .mockReturnValue({
      card: shield,
      choice: Promise.resolve(shield),
      dismiss() {},
    });
  const picker = vi
    .spyOn(wildColorPicker, 'chooseWildColor')
    .mockResolvedValue('blue');

  const play = user.playCard(refresh);
  await finishAnimatedPlay(game);

  expect(await play).toBe(true);
  expect(prompt).toHaveBeenCalledExactlyOnceWith(
    game.canvas,
    [shield],
    'Trap',
    game.roundController.signal
  );
  expect(picker).toHaveBeenCalledOnce();
  expect(user.hand.cards).toEqual([kept]);
  expect(deck.discardPile.cards.at(-1)).toBe(shield);
  expect(game.activeColor).toBe('blue');
  expect(game.activePlayer).toBe(next);
});

test.each([
  ['wild', 'all'],
  ['wild4', 'all'],
  ['battle', 'all'],
  ['refresh', 'all'],
  ['draw7', 'all'],
  ['trap', 'all'],
  ['shield', 'all'],
  ['echo', 'red'],
  ['mimic', 'red'],
  ['powerSurge', 'red'],
  ['skip', 'red'],
  ['reverse', 'red'],
  ['draw2', 'red'],
])(
  'a lone playable %s wins without choices, effects, or banners',
  async (type, color) => {
    const lastCard = action(type, color);
    const opening = action('battle');
    const stock = number('yellow', 5);
    const opponentCard = action('shield');
    const {
      game,
      deck,
      players: [user, opponent],
    } = setupRound([[lastCard], [opponentCard]], [stock], opening);
    game.isRunning = true;
    game.wildColor = 'red';
    game.trap = 1;
    const surge = { owner: user, multiplier: 2, turnsRemaining: null };
    game.powerSurge = surge;
    const chooseColor = vi
      .spyOn(wildColorPicker, 'chooseWildColor')
      .mockResolvedValue('blue');
    const chooseRank = vi
      .spyOn(mimicNumberPad, 'chooseMimicRank')
      .mockResolvedValue(5);
    const tryShield = vi.spyOn(game, 'tryShield');

    expect(await user.playCard(lastCard)).toBe(true);
    expect(game.echo.winner).toBe(user);
    expect(game.activePlayer).toBeNull();
    expect(deck.discardPile.cards).toEqual([opening, lastCard]);
    expect(deck.drawPile.cards).toEqual([stock]);
    expect(opponent.hand.cards).toEqual([opponentCard]);
    expect(chooseColor).not.toHaveBeenCalled();
    expect(chooseRank).not.toHaveBeenCalled();
    expect(tryShield).not.toHaveBeenCalled();
    expect(game.mimicFaces.has(lastCard)).toBe(false);
    expect(game.battleReveal).toBeNull();
    expect(game.effectMessages.isPlaying).toBe(false);
    expect(game.wildColor).toBeNull();
    expect(game.trap).toBe(1);
    expect(game.powerSurge).toBe(surge);
    expect(game.echo.direction).toBe(false);
    expect(game.pendingDraw).toBe(0);
  }
);

test('a final Hand Refresh can win when both piles are empty', async () => {
  const refresh = action('refresh');
  const {
    game,
    deck,
    players: [user],
  } = setupRound([[refresh], [number('yellow', 6)]]);
  deck.discardPile.cards.length = 0;

  expect(await user.playCard(refresh)).toBe(true);
  expect(user.hand.cards).toEqual([]);
  expect(game.echo.winner).toBe(user);
});

test('a last-card Bomb needs a legal counter and detonates before winning', async () => {
  const bomb = action('bomb', 'red');
  const fuel = number('red', 2);
  const counter = action('bomb', 'blue');
  const remaining = number('yellow', 7);
  const stock = number('green', 4);
  const {
    game,
    deck,
    players: [bomber, defender],
  } = setupRound([[bomb, fuel, remaining], [counter]], [stock]);
  game.advanceTurn(game.roundController.signal, 1);
  expect(await defender.playCard(counter)).toBe(false);
  game.advanceTurn(game.roundController.signal, 0);
  expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
  game.effectMessages.clear();

  expect(await defender.playCard(counter)).toBe(true);
  expect(game.echo.winner).toBe(defender);
  expect(deck.discardPile.cards.at(-1)).toBe(counter);
  expect(bomber.hand.cards).toHaveLength(3);
  expect(bomber.hand.cards).toEqual(expect.arrayContaining([remaining, stock]));
  expect(deck.discardPile.cards).toEqual([counter]);
  expect(game.effectMessages.isPlaying).toBe(true);
});

test.each([
  [1, 1, 6],
  [3, 1, 4],
  [4, 1, 3],
  [4, 2, 6],
  [4, 4, 12],
  [7, 2, 0],
  [8, 2, 0],
])(
  'Draw to Seven against %i cards at ×%i draws %i',
  async (size, multiplier, penalty) => {
    const draw7 = action('draw7');
    const stock = Array.from({ length: 15 }, (_, value) =>
      number('red', value % 10)
    );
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
    if (multiplier > 1)
      game.powerSurge = { owner: user, multiplier, turnsRemaining: null };

    const message = vi.spyOn(game.effectMessages, 'show');
    expect(await user.playCard(draw7, 'blue')).toBe(true);
    expect(message.mock.calls.map(([text]) => text)).toEqual([
      'BLUE',
      ...(penalty ? [`DRAW ${penalty}`] : []),
    ]);
    expect(opponent.hand.cards).toHaveLength(size + penalty);
    expect(deck.drawPile.cards).toHaveLength(stock.length - penalty);
    expect(game.powerSurge).toBeNull();
    expect(game.activePlayer).toBe(user);
    expect(game.pendingDraw).toBe(0);
    expect(game.wildColor).toBe('blue');
  }
);

test('a matching Shield blocks the Draw to Seven skip even when there is no draw', async () => {
  const drawSeven = action('draw7');
  const shield = action('shield', 'blue');
  const hand = Array.from({ length: 7 }, (_, value) => number('blue', value));
  const shieldPenalty = number('green', 4);
  const {
    game,
    deck,
    players: [user, opponent],
  } = setupRound(
    [[drawSeven, number('yellow', 3)], [shield, ...hand], [number('red', 8)]],
    [shieldPenalty]
  );
  game.powerSurge = { owner: user, multiplier: 2, turnsRemaining: null };

  expect(await user.playCard(drawSeven, 'blue')).toBe(true);
  expect(deck.discardPile.cards.at(-1)).toBe(shield);
  expect(opponent.hand.cards).toEqual(hand);
  expect(user.hand.cards).toContain(shieldPenalty);
  expect(game.activePlayer).toBe(opponent);
  expect(game.powerSurge).toBeNull();
});

test('a last-card Bomb settles a boosted detonation and Trap before reporting the losing hand', async () => {
  const bomb = action('bomb', 'red');
  const fuel = number('red', 3);
  const counter = action('bomb', 'blue');
  const stock = Array.from({ length: 7 }, (_, rank) => number('yellow', rank));
  const {
    game,
    players: [bomber, counterPlayer],
  } = setupRound([[bomb, fuel], [counter]], stock);
  const result = vi.fn();
  game.onRoundEnd = result;
  expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
  expect(game.echo.winner).toBeNull();
  game.powerSurge = {
    owner: counterPlayer,
    multiplier: 2,
    turnsRemaining: null,
  };
  game.trap = 1;
  expect(await counterPlayer.playCard(counter)).toBe(true);
  expect(result).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      winnerSeat: 1,
      hands: [stock, []],
    })
  );
});

test.each([true, false])(
  'a Shield can reflect the last-card Bomb before victory (last card: %s)',
  async lastCard => {
    const bomb = action('bomb', 'red');
    const fuel = number('red', 3);
    const counter = action('bomb', 'blue');
    const shield = action('shield', 'blue');
    const stock = [number('green', 1), number('yellow', 2)];
    const hand = lastCard
      ? [bomb, fuel, shield]
      : [bomb, fuel, shield, number('yellow', 1)];
    const {
      game,
      players: [bomber, counterPlayer],
    } = setupRound([hand, [counter]], stock);
    expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
    expect(await counterPlayer.playCard(counter)).toBe(true);
    expect(counterPlayer.hand.cards).toEqual(stock);
    expect(game.echo.winner).toBe(lastCard ? bomber : null);
    expect(game.pendingBomb).toBeNull();
  }
);

test('last-card self-counters refill the hand before checking for victory', async () => {
  const bomb = action('bomb', 'red');
  const fuel = number('red', 3);
  const counter = action('bomb', 'blue');
  const stock = [number('green', 1), number('yellow', 2)];
  const {
    game,
    players: [bomber, opponent],
  } = setupRound(
    [[bomb, fuel, counter], [number('yellow', 9)]],
    [number('green', 7), ...stock]
  );
  expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
  expect(await game.drawCards(opponent)).toBe(true);
  expect(game.activePlayer).toBe(bomber);
  expect(await bomber.playCard(counter)).toBe(true);
  expect(new Set(bomber.hand.cards)).toEqual(new Set(stock));
  expect(game.echo.winner).toBeNull();
  expect(game.pendingBomb).toBe(bomber);
});

test('a Shield drawn from a Bomb penalty can cover the countering Bomb to defuse the Trap', async () => {
  const bomb = action('bomb', 'red');
  const fuel = number('red', 3);
  const counter = action('bomb', 'blue');
  const shield = action('shield', 'blue');
  const drawn = number('green', 1);
  const held = number('yellow', 5);
  const {
    game,
    deck,
    players: [bomber, counterPlayer],
  } = setupRound(
    [
      [bomb, fuel, held],
      [counter, number('yellow', 2)],
    ],
    [shield, drawn]
  );
  game.trap = 1;

  expect(await bomber.playCard(bomb, undefined, [fuel])).toBe(true);
  expect(await counterPlayer.playCard(counter)).toBe(true);
  expect(new Set(bomber.hand.cards)).toEqual(new Set([held, drawn]));
  expect(deck.discardPile.cards.at(-1)).toBe(shield);
  expect(game.pendingBomb).toBeNull();
});

test.each([true, false])(
  'offers the human a different-colored Shield counter before anyone draws (accepted: %s)',
  async accept => {
    vi.useFakeTimers();
    const attack = action('draw2', 'red');
    const counter = action('shield', 'blue');
    const shield = action('shield', 'red');
    const stock = [number('blue', 6), number('blue', 7)];
    const {
      game,
      deck,
      players: [attacker, defender, next],
    } = setupRound(
      [
        [attack, counter, number('red', 8)],
        [shield, number('red', 3)],
        [number('yellow', 5)],
      ],
      stock
    );
    game.isRunning = true;
    game.canvas = {};
    let respond;
    const choice = new Promise(resolve => {
      respond = resolve;
    });
    const prompt = vi
      .spyOn(shieldResponse, 'showShieldResponse')
      .mockReturnValue({ card: counter, choice, dismiss: () => respond(null) });
    const message = vi.spyOn(game.effectMessages, 'show');

    const play = attacker.playCard(attack);
    await vi.runAllTimersAsync();
    await finishEffectFrames(game);
    expect(prompt).toHaveBeenCalledExactlyOnceWith(
      game.canvas,
      [counter],
      'Shield',
      game.roundController.signal
    );
    expect(deck.drawPile.cards).toHaveLength(2);
    expect(game.activePlayer).toBe(attacker);
    expect(game.forcedDraw).toBeNull();
    respond(accept ? counter : null);
    await vi.runAllTimersAsync();
    expect(deck.drawPile.cards).toHaveLength(2);
    await finishEffectFrames(game);
    if (accept) {
      expect(game.forcedDraw).toBeNull();
    } else {
      expect(game.forcedDraw).toMatchObject({ player: attacker, count: 2 });
      expect(deck.drawPile.cards).toHaveLength(2);
      boardClicks(game)(deck.drawPile.cards.at(-1));
    }

    expect(await play).toBe(true);
    expect(message.mock.calls.map(([text]) => text)).toEqual(
      accept ? ['BLOCKED', 'COUNTERED', 'DRAW 2'] : ['BLOCKED', 'DRAW 2']
    );
    expect((accept ? defender : attacker).hand.cards).toEqual(
      expect.arrayContaining(stock)
    );
    expect(game.activePlayer).toBe(accept ? next : defender);
  }
);

test('a three-Shield chain checks for victory after the boosted draw and Trap', async () => {
  const attack = action('draw2', 'red');
  const reply = action('shield', 'red');
  const first = action('shield', 'red');
  const last = action('shield', 'red');
  const stock = Array.from({ length: 7 }, (_, rank) => number('green', rank));
  const {
    game,
    deck,
    players: [attacker, defender],
  } = setupRound(
    [
      [attack, reply],
      [first, last],
    ],
    stock
  );
  game.powerSurge = { owner: attacker, multiplier: 2, turnsRemaining: null };
  game.trap = 1;
  const result = vi.fn();
  game.onRoundEnd = result;
  const message = vi.spyOn(game.effectMessages, 'show');

  expect(await attacker.playCard(attack)).toBe(true);
  expect(deck.discardPile.cards.slice(-4)).toEqual([
    attack,
    first,
    reply,
    last,
  ]);
  expect(game.echo.winner).toBe(defender);
  expect(result).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      winnerSeat: 1,
      hands: [stock, []],
    })
  );
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'BLOCKED',
    'COUNTERED',
    'COUNTERED',
    'DRAW 4',
    'TRIPPED',
    'DRAW 3',
  ]);
});

test.each(['red', 'blue'])(
  'an Echo Shield can be countered regardless of the color it chose (%s)',
  async color => {
    const attack = action('draw2', 'red');
    const first = action('shield', 'all');
    const reply = action('shield', color);
    const {
      game,
      deck,
      players: [attacker, defender],
    } = setupRound(
      [
        [attack, reply, number('red', 3)],
        [first, number('blue', 2)],
      ],
      [number('green', 4), number('green', 6)]
    );

    expect(await attacker.playCard(attack)).toBe(true);
    expect(deck.discardPile.cards.slice(-2)).toEqual([first, reply]);
    expect(defender.hand.cards).toHaveLength(3);
    expect(game.activeColor).toBe(color);
  }
);

test('countering a delayed Skip block with a different color keeps the original skip in effect', async () => {
  vi.useFakeTimers();
  const skip = action('skip', 'red');
  const first = action('shield', 'red');
  const counter = action('shield', 'blue');
  const drawn = number('yellow', 1);
  const {
    game,
    players: [defender, attacker],
  } = setupRound(
    [
      [first, number('red', 8)],
      [skip, counter, number('green', 2)],
    ],
    [drawn]
  );
  game.isRunning = true;
  game.canvas = {};
  game.advanceTurn(game.roundController.signal, 1);
  let respond;
  const choice = new Promise(resolve => {
    respond = resolve;
  });
  vi.spyOn(shieldResponse, 'showShieldResponse').mockReturnValue({
    card: first,
    choice,
    dismiss: () => respond(null),
  });
  const message = vi.spyOn(game.effectMessages, 'show');

  expect(await attacker.playCard(skip)).toBe(true);
  expect(game.activePlayer).toBe(attacker);
  respond(first);
  await vi.runAllTimersAsync();
  await finishEffectFrames(game);
  expect(game.forcedDraw).toMatchObject({ player: defender, count: 1 });
  expect(defender.hand.cards).not.toContain(drawn);
  expect(game.confirmForcedDraw(defender)).toBe(true);
  await vi.runAllTimersAsync();
  expect(defender.hand.cards).toContain(drawn);
  expect(game.activePlayer).toBe(attacker);
  expect(message.mock.calls.map(([text]) => text)).toEqual([
    'BLOCKED',
    'COUNTERED',
    'DRAW 1',
  ]);
});

test.each([
  { seats: 2, clockwise: false, multiplier: 2 },
  { seats: 3, clockwise: false, multiplier: 2 },
  { seats: 4, clockwise: true, multiplier: 4 },
])(
  'a ×$multiplier Reverse at $seats seats gives exactly one extra turn',
  async ({ seats, clockwise, multiplier }) => {
    const reverse = action('reverse', 'red');
    const followUp = number('red', 5);
    const { game, players } = setupRound([
      [reverse, followUp, number('blue', 3)],
      ...Array.from({ length: seats - 1 }, () => [number('yellow', 7)]),
    ]);
    const [user] = players;
    game.echo.direction = clockwise;
    game.powerSurge = { owner: players[1], multiplier, turnsRemaining: null };

    expect(await user.playCard(reverse)).toBe(true);
    expect(game.echo.direction).toBe(!clockwise);
    expect(game.powerSurge).toBeNull();
    expect(game.activePlayer).toBe(user);
    expect(await user.playCard(followUp)).toBe(true);
    expect(game.activePlayer).toBe(players[clockwise ? 1 : seats - 1]);
  }
);

test.each([false, true])(
  'only the next player in the new direction can block a surged Reverse (countered: %s)',
  async countered => {
    const reverse = action('reverse', 'red');
    const firstShield = action('shield', 'red');
    const reverseShield = action('shield', 'red');
    const reply = action('shield', 'red');
    const drawn = number('green', 2);
    const {
      game,
      players: [user, originalNext, , reversedNext],
    } = setupRound(
      [
        [reverse, ...(countered ? [reply] : []), number('blue', 4)],
        [firstShield, number('yellow', 2)],
        [number('blue', 9)],
        [reverseShield, number('green', 7)],
      ],
      [drawn]
    );
    game.powerSurge = { owner: user, multiplier: 4, turnsRemaining: null };

    expect(await user.playCard(reverse)).toBe(true);
    expect(game.powerSurge).toBeNull();
    expect(game.echo.direction).toBe(true);
    expect(originalNext.hand.cards).toContain(firstShield);
    expect(reversedNext.hand.cards).not.toContain(reverseShield);
    expect(game.activePlayer).toBe(countered ? user : reversedNext);
    expect((countered ? reversedNext : user).hand.cards).toContain(drawn);
  }
);

test('a colored Echo replaying Reverse spends the Surge and grants the extra turn', async () => {
  const reverse = action('reverse', 'red');
  const echo = action('echo', 'red');
  const {
    game,
    players: [user],
  } = setupRound(
    [[echo, number('blue', 3)], [number('yellow', 7)], [number('green', 2)]],
    [],
    reverse
  );
  game.echo.deck.discardPile.cards.push(number('red', 2));
  game.powerSurge = { owner: user, multiplier: 2, turnsRemaining: null };

  expect(await user.playCard(echo)).toBe(true);
  expect(game.activePlayer).toBe(user);
  expect(game.echo.direction).toBe(true);
  expect(game.powerSurge).toBeNull();
});
