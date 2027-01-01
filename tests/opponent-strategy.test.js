import { beforeEach, afterEach, expect, test, vi } from 'vitest';
import { Game } from '../src/components/game.js';
import { Card } from '../src/components/card.js';
import { Deck } from '../src/components/deck.js';
import { Match } from '../src/components/match.js';
import {
  chooseCarryover,
  chooseOpponentMove,
} from '../src/components/opponent-strategy.js';
import { OpponentMemory } from '../src/components/opponent-memory.js';
import { bombHunt, locateBombs } from '../src/components/bomb-hunt.js';

const num = (color, value) =>
  new Card({ color, type: 'number', symbol: String(value), value });
const action = (type, color = 'all') => new Card({ color, type, symbol: type });
const stock = count =>
  Array.from({ length: count }, (_, i) => num('yellow', i % 10));

beforeEach(() => {
  vi.stubGlobal('document', {
    getElementById: () => ({ width: 500, height: 500 }),
  });
  vi.spyOn(Card.prototype, 'moveTo').mockResolvedValue();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function table(
  hand,
  opponents = [stock(5), stock(5)],
  top = num('red', 0),
  pile = stock(14)
) {
  const game = new Game(false, {
    numPlayers: 1 + opponents.length,
    debug: true,
  });
  game.setOpponentAutoPlay(false);
  game.startingCards = [...hand, ...opponents.flat(), ...pile, top];
  game.resetDeck();
  const { deck, players } = game.echo;
  deck.drawPile.cards = [...pile].reverse();
  deck.discardPile.cards.push(top);
  [hand, ...opponents].forEach((cards, i) =>
    players[i].hand.cards.push(...cards)
  );
  game.roundController = new AbortController();
  game.advanceTurn(game.roundController.signal, 0);
  return game;
}

test('Strategist finds a finish that Ethical’s first Sequence misses', async () => {
  const sequence = action('sequence', 'red');
  const bomb = action('bomb', 'red');
  const game = table([sequence, bomb, num('red', 1), num('red', 2)]);
  const bot = game.activePlayer;
  expect(chooseOpponentMove(game, bot, 'ethical').card).toBe(sequence);
  game.setPlayerDifficulty(0, 'strategist');
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.deck.discardPile.cards.at(-1)).toBe(bomb);
  expect(game.echo.winner).toBe(bot);
});

test('Dumb avoids winning and declines to counter a final Bomb', async () => {
  const card = num('red', 2);
  const drawn = num('blue', 5);
  const game = table([card], undefined, num('red', 1), [drawn]);
  const bot = game.activePlayer;
  game.setPlayerDifficulty(0, 'dumb');
  expect(await game.playOpponentTurn()).toBe(true);
  expect(bot.hand.cards).toContain(drawn);
  expect(game.echo.winner).toBeNull();
  const finalBomb = action('bomb', 'red');
  const fuel = num('red', 3);
  const counter = action('bomb', 'blue');
  const another = table([finalBomb, fuel], [[counter, num('blue', 1)]]);
  another.setPlayerDifficulty(1, 'dumb');
  const human = another.activePlayer;
  await human.playCard(finalBomb, undefined, [fuel]);
  expect(await another.playOpponentTurn()).toBe(true);
  expect(another.echo.winner).toBe(human);
});

test('Dumb takes a surging Trap penalty when it could play a Shield', async () => {
  const shield = action('shield', 'red');
  const game = table([shield, num('blue', 2)], undefined, num('red', 4));
  const bot = game.activePlayer;
  game.setPlayerDifficulty(0, 'dumb');
  game.trap = 1;
  game.powerSurge = { owner: bot, multiplier: 2, turnsRemaining: null };
  expect(game.canPlayCard(bot, shield)).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(bot.hand.cards).toContain(shield);
  expect(bot.hand.cards).toHaveLength(9);
  expect(game.trap).toBe(0);
});

test('Strategist keeps a Draw Two in reserve and uses it against a one-card opponent', () => {
  const drawTwo = action('draw2', 'red');
  const ordinary = num('red', 3);
  const hand = [drawTwo, ordinary, num('blue', 8)];
  const safe = table(hand);
  expect(chooseOpponentMove(safe, safe.activePlayer, 'strategist').card).toBe(
    ordinary
  );
  const urgent = table(hand, [[num('green', 2)], stock(5)]);
  expect(
    chooseOpponentMove(urgent, urgent.activePlayer, 'strategist').card
  ).toBe(drawTwo);
});

test('Collector saves the consecutive numbers for its colored Sequence', () => {
  const safe = num('blue', 9);
  const hand = [num('red', 4), safe, num('red', 5), action('sequence', 'red')];
  const game = table(hand, undefined, num('blue', 4));
  expect(chooseOpponentMove(game, game.activePlayer, 'collector').card).toBe(
    safe
  );
});

test('Strategist estimates Battle from its own numbers and the opponent’s hand size', () => {
  const battle = action('battle');
  const low = table([battle, num('red', 0), num('blue', 0)]);
  const high = table(
    [battle, num('red', 9), num('blue', 9)],
    [[num('blue', 9)], stock(4)]
  );
  expect(chooseOpponentMove(low, low.activePlayer, 'strategist').card).not.toBe(
    battle
  );
  expect(chooseOpponentMove(high, high.activePlayer, 'strategist').card).toBe(
    battle
  );
});

test('Strategist intentionally draws and then passes to avoid a likely Battle loss', async () => {
  const battle = action('battle');
  const drawn = action('battle');
  const game = table(
    [battle, action('shield', 'blue')],
    [stock(8)],
    num('red', 3),
    [drawn, ...stock(12)]
  );
  const bot = game.activePlayer;
  game.setPlayerDifficulty(0, 'strategist');
  game.powerSurge = { owner: bot, multiplier: 2, turnsRemaining: null };
  expect(game.canPlayCard(bot, battle)).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.drawnCard).toBe(drawn);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.activePlayer).not.toBe(bot);
  expect(bot.hand.cards).toContain(drawn);
  expect(game.powerSurge).not.toBeNull();
});

test('Demolition Expert draws the missing color even with a legal ordinary play', async () => {
  const bombs = ['red', 'blue', 'green'].map(color => action('bomb', color));
  const fourth = action('bomb', 'yellow');
  const ordinary = num('red', 2);
  const game = table([...bombs, ordinary], undefined, num('red', 1), [fourth]);
  const bot = game.activePlayer;
  const onRoundEnd = vi.fn();
  game.onRoundEnd = onRoundEnd;
  expect(game.setPlayerDifficulty(0, 'demolition')).toBe(true);
  expect(game.canPlayCard(bot, ordinary)).toBe(true);
  expect(game.canPlayEchoBomb(bot)).toBe(false);

  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.drawnCard).toBe(fourth);
  expect(game.canPlayEchoBomb(bot)).toBe(true);

  expect(await game.playOpponentTurn()).toBe(true);
  expect(onRoundEnd).toHaveBeenCalledWith(
    expect.objectContaining({ winnerSeat: 0, reason: 'echo-bomb' })
  );
});

test('Demolition Expert holds distinct Bomb colors when playing after a draw', async () => {
  const bombs = ['red', 'blue', 'green'].map(color => action('bomb', color));
  const ordinary = num('red', 2);
  const game = table(bombs, undefined, num('red', 1), [
    ordinary,
    action('bomb', 'yellow'),
  ]);
  const bot = game.activePlayer;
  game.setPlayerDifficulty(0, 'demolition');

  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.drawnCard).toBe(ordinary);
  expect(game.canPlayCard(bot, bombs[0])).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.deck.discardPile.cards.at(-1)).toBe(ordinary);
  expect(bot.hand.cards).toEqual(bombs);
});

test('Demolition Expert clears stock ahead of a needed Bomb only when it gets the next draw', () => {
  const attack = action('draw2', 'red');
  const needed = action('bomb', 'yellow');
  const bombs = ['red', 'blue', 'green'].map(color => action('bomb', color));
  const game = table(
    [...bombs, attack, num('red', 2)],
    [stock(5)],
    num('red', 0),
    [...stock(2), needed]
  );
  const choose = () =>
    chooseOpponentMove(game, game.activePlayer, 'demolition');
  expect(choose().card).toBe(attack);
  const three = table(
    [...bombs, attack, num('red', 2)],
    [stock(5), stock(5)],
    num('red', 0),
    [...stock(2), needed]
  );
  expect(
    chooseOpponentMove(three, three.activePlayer, 'demolition').card
  ).not.toBe(attack);

  const { cards } = game.echo.deck.drawPile;
  cards.splice(cards.indexOf(needed), 1);
  cards.push(needed);
  expect(choose().card).toBeNull();
});

test('Strategist infers a color weakness from a pass, restores it on redo and forgets it on reset', async () => {
  const wild = action('wild');
  const hand = [wild, num('red', 8), num('blue', 2)];
  const game = table(hand, [[num('green', 1)], stock(3)], num('blue', 7), [
    num('green', 9),
  ]);
  const [bot, target] = game.echo.players;
  game.advanceTurn(game.roundController.signal, 1);
  await game.drawCards(target);
  expect(game.opponentMemory.weaknessAt(target, 'blue')).toBe(1);
  expect(game.undoLastAction()).toBe(true);
  expect(game.opponentMemory.weaknessAt(target, 'blue')).toBe(0);
  expect(game.redoLastAction()).toBe(true);
  game.advanceTurn(game.roundController.signal, 0);
  game.echo.deck.discardPile.cards.push(num('yellow', 4));
  expect(chooseOpponentMove(game, bot, 'strategist').color).toBe('blue');
  game.resetDeck();
  expect(game.opponentMemory.weaknessAt(target, 'blue')).toBe(0);
});

test('unseen Bomb odds use visible cards and account for a discard refill', () => {
  const bomb = action('bomb', 'red');
  const cards = [bomb, ...stock(4)];
  const memory = new OpponentMemory(cards);
  expect(memory.unseen([], [bomb]).bombChance(2)).toBe(0);
  expect(memory.unseen([], []).bombChance(2)).toBeCloseTo(2 / 5);
  expect(memory.unseen([cards[1]], []).bombChance(2)).toBeCloseTo(1 / 2);
});

test('other personalities decide from public information when opponents and stock are face down', () => {
  const game = table([
    action('bomb', 'red'),
    num('red', 1),
    action('battle'),
    action('wild'),
  ]);
  const hide = cards =>
    new Proxy(cards, {
      get(target, key) {
        if (key === 'length') return target.length;
        throw new Error('Strategy read a hidden card');
      },
    });
  game.echo.deck.drawPile.cards = hide(game.echo.deck.drawPile.cards);
  for (const other of game.echo.players.slice(1))
    other.hand.cards = hide(other.hand.cards);
  for (const personality of [
    'dumb',
    'ethical',
    'strategist',
    'bully',
    'collector',
  ]) {
    expect(
      chooseOpponentMove(game, game.activePlayer, personality)
    ).toHaveProperty('card');
  }
});

test('Demolition Expert reads positions and colors of Bombs only', () => {
  const hiddenNumber = new Proxy(num('green', 9), {
    get(card, key) {
      if (key === 'type') return card.type;
      throw new Error('Strategy read a hidden non-Bomb card');
    },
  });
  const game = table(
    [num('red', 1), action('bomb', 'red')],
    [[num('red', 2), action('bomb', 'green')]],
    num('red', 0),
    [num('blue', 1), action('bomb', 'yellow')]
  );
  const { players, deck } = game.echo;
  players[1].hand.cards[0] = hiddenNumber;
  deck.drawPile.cards[1] = hiddenNumber;
  expect(locateBombs(game.echo)).toEqual({
    stock: [{ color: 'yellow', depth: 2 }],
    discard: [],
    hands: [
      { color: 'red', seat: 0, index: 1 },
      { color: 'green', seat: 1, index: 1 },
    ],
  });
  expect(chooseOpponentMove(game, players[0], 'demolition')).toHaveProperty(
    'card'
  );
});

test.each([
  ['demolition', 2, false],
  ['demolition', 3, true],
  ['ethical', 2, true],
])(
  '%s blocks Draw Two with a needed Bomb %i cards deep = %s',
  async (personality, depth, blocks) => {
    const attack = action('draw2', 'red');
    const shield = action('shield', 'red');
    const needed = action('bomb', 'yellow');
    const bombs = ['red', 'blue', 'green'].map(color => action('bomb', color));
    const pile = stock(4);
    pile[depth - 1] = needed;
    const game = table(
      [attack, num('red', 1)],
      [[shield, ...bombs]],
      num('red', 0),
      pile
    );
    const [attacker, defender] = game.echo.players;
    game.setPlayerDifficulty(1, personality);

    expect(await attacker.playCard(attack)).toBe(true);
    expect(defender.hand.cards.includes(shield)).toBe(!blocks);
    expect(defender.hand.cards.includes(needed)).toBe(!blocks);
    expect(game.echo.deck.discardPile.cards.at(-1)).toBe(
      blocks ? shield : attack
    );
  }
);

test('Demolition Expert declines a freshly drawn Shield when Trap can draw the last Bomb color', async () => {
  const shield = action('shield', 'red');
  const needed = action('bomb', 'yellow');
  const bombs = ['red', 'blue', 'green'].map(color => action('bomb', color));
  const game = table(bombs, undefined, num('red', 0), [
    shield,
    needed,
    ...stock(2),
  ]);
  const bot = game.activePlayer;
  game.setPlayerDifficulty(0, 'demolition');
  game.trap = 1;

  expect(await game.playOpponentTurn()).toBe(true);
  expect(bot.hand.cards).toEqual(expect.arrayContaining([shield, needed]));
  expect(game.canPlayEchoBomb(bot)).toBe(false);
  expect(game.trap).toBe(0);
});

test('unseen Shield odds count an Echo Shield for every attack color', () => {
  const echoShield = action('shield');
  const redShield = action('shield', 'red');
  const memory = new OpponentMemory([echoShield, redShield, ...stock(3)]);
  expect(memory.unseen([], []).shieldChance(1, 'red')).toBeCloseTo(2 / 5);
  expect(memory.unseen([], []).shieldChance(1, 'blue')).toBeCloseTo(1 / 5);
  expect(memory.unseen([], [echoShield]).shieldChance(1, 'blue')).toBe(0);
});

test('seat settings survive a reset and only computer-controlled seats can be stepped', async () => {
  const game = table([num('red', 1), num('blue', 2)]);
  expect(game.getPlayerDifficulty(0)).toBe('human');
  expect(game.getPlayerDifficulty(1)).toBe('ethical');
  expect(await game.playOpponentTurn()).toBe(false);
  game.setPlayerDifficulty(0, 'bully');
  game.setPlayerDifficulty(1, 'strategist');
  expect(await game.playOpponentTurn()).toBe(true);
  game.resetDeck();
  expect(game.getPlayerDifficulty(0)).toBe('bully');
  expect(game.getPlayerDifficulty(1)).toBe('strategist');
  expect(game.setPlayerDifficulty(0, 'human')).toBe(true);
  expect(game.setPlayerDifficulty(1, 'human')).toBe(false);
});

test('Strategist keeps a Wild Sequence as a finish available on any color next turn', () => {
  const sequence = action('sequence');
  const single = num('red', 9);
  const game = table(
    [sequence, num('yellow', 6), num('green', 5), single],
    [stock(5), stock(5), stock(5)],
    num('red', 2)
  );
  const bot = game.activePlayer;
  expect(chooseOpponentMove(game, bot, 'ethical').card).toBe(sequence);
  expect(chooseOpponentMove(game, bot, 'strategist').card).toBe(single);
});

test('Strategist plays a Bomb more readily when all potential counters have been discarded', () => {
  const bombs = new Deck().drawPile.cards.filter(card => card.type === 'bomb');
  const bomb = bombs.find(card => card.color === 'red');
  const nine = num('red', 9);
  const game = table(
    [bomb, num('blue', 4), nine, num('green', 9), action('skip', 'blue')],
    [stock(55), stock(14), stock(14)],
    num('red', 2)
  );
  const bot = game.activePlayer;
  expect(chooseOpponentMove(game, bot, 'strategist').card).toBe(nine);
  game.echo.deck.discardPile.cards.unshift(
    ...bombs.filter(card => card !== bomb)
  );
  expect(chooseOpponentMove(game, bot, 'strategist').card).toBe(bomb);
});

test('Strategist wins a duel by playing Draw Two before its last matching number', async () => {
  const last = num('green', 9);
  const drawTwo = action('draw2', 'green');
  const game = table([last, drawTwo], [stock(6)], num('green', 8));
  const bot = game.activePlayer;
  game.setPlayerDifficulty(0, 'strategist');
  expect(chooseOpponentMove(game, bot, 'strategist').card).toBe(drawTwo);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.activePlayer).toBe(bot);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.winner).toBe(bot);
});

test('Strategist accounts for Shields against both Reverse and Skip in a duel', () => {
  const skip = action('skip', 'yellow');
  const reverse = action('reverse', 'yellow');
  const game = table(
    [skip, reverse],
    [[action('shield', 'yellow'), ...stock(4)]],
    num('yellow', 8)
  );
  expect(chooseOpponentMove(game, game.activePlayer, 'strategist').card).toBe(
    skip
  );
});

test('Strategist calls a color that sets up a finish after Wild Draw Four', () => {
  const drawFour = action('wild4');
  const game = table([drawFour, num('blue', 6)], [stock(5)]);
  const [bot, opponent] = game.echo.players;
  game.opponentMemory.observePass(opponent, 'red');
  game.opponentMemory.observePass(opponent, 'red');
  expect(chooseOpponentMove(game, bot, 'strategist')).toMatchObject({
    card: drawFour,
    color: 'blue',
  });
});

test('Strategist sheds a high rank to avoid elimination', () => {
  const high = num('red', 9);
  const low = num('red', 2);
  const game = table([low, high, num('blue', 5)], [[num('green', 3)]]);
  const match = new Match({ opponents: 1, startingPoints: 10 });
  game.roundSetup = match.roundSetup;
  expect(chooseOpponentMove(game, game.activePlayer, 'strategist').card).toBe(
    high
  );
});

test('carryover depends on personality and can favor a fourth Bomb color over a duplicate', () => {
  const match = new Match({ opponents: 1, startingPoints: 85, carryover: 3 });
  const hand = [
    action('bomb', 'red'),
    action('bomb', 'green'),
    action('bomb', 'blue'),
    action('bomb', 'yellow'),
    action('bomb', 'red'),
    num('red', 0),
  ].map((card, id) => Object.assign(card, { id }));

  const select = difficulty =>
    chooseCarryover(hand, 3, difficulty, match.standings(), 1, match.rules);
  expect(select('dumb')).toContain(5);
  expect(new Set(select('strategist').map(id => hand[id].color)).size).toBe(3);
  expect(select('strategist')).not.toContain(5);
});

test('Strategist uses a surged Reverse to go out at a three-player table', async () => {
  const last = num('red', 8);
  const reverse = action('reverse', 'red');
  const game = table([last, reverse], [stock(4), stock(4)], num('red', 5));
  const bot = game.activePlayer;
  game.setPlayerDifficulty(0, 'strategist');
  game.powerSurge = { owner: bot, multiplier: 2, turnsRemaining: null };

  expect(chooseOpponentMove(game, bot, 'strategist').card).toBe(reverse);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.activePlayer).toBe(bot);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.winner).toBe(bot);
});

test('Bully spends a draw attack where Ethical plays a matching number', () => {
  const first = num('red', 3);
  const attack = action('wild4');
  const game = table([first, attack, num('green', 1)]);
  expect(chooseOpponentMove(game, game.activePlayer, 'ethical').card).toBe(
    first
  );
  expect(chooseOpponentMove(game, game.activePlayer, 'bully').card).toBe(
    attack
  );
});

test('Collector cashes in a short run when another player is about to go out', () => {
  const sequence = action('sequence', 'red');
  const pair = [num('red', 2), num('blue', 3)];
  const game = table([sequence, ...pair, action('skip', 'red')]);
  const move = () => chooseOpponentMove(game, game.activePlayer, 'collector');
  expect(move().card.type).toBe('skip');
  game.echo.players[1].hand.cards.length = 1;
  expect(move()).toEqual({ card: sequence, companions: pair });
});

test.each(['ethical', 'bully', 'collector', 'strategist'])(
  '%s takes a winning Echo replay and completes the mixed-color run',
  async personality => {
    const echo = action('echo', 'red');
    const sequence = action('sequence', 'red');
    const run = [
      num('red', 4),
      num('blue', 3),
      num('yellow', 2),
      action('mimic', 'green'),
    ];
    const game = table([...run, echo]);
    game.echo.deck.discardPile.cards.unshift(sequence);
    game.setPlayerDifficulty(0, personality);
    const bot = game.activePlayer;

    expect(chooseOpponentMove(game, bot, personality).card).toBe(echo);
    expect(await game.playOpponentTurn()).toBe(true);
    expect(game.activePlayer).toBe(bot);
    expect(game.echoSequencePending).toBe(true);
    expect(game.echo.deck.discardPile.cards.slice(-2)).toEqual([
      echo,
      sequence,
    ]);
    expect(await game.playOpponentTurn()).toBe(true);
    expect(game.echo.deck.discardPile.cards.slice(-run.length)).toEqual(run);
    expect(game.echo.winner).toBe(bot);
  }
);

test('Collector cashes in a long Echo run while holding another Sequence', () => {
  const echo = action('echo', 'red');
  const saved = action('sequence', 'blue');
  const sequence = action('sequence', 'red');
  const game = table([
    saved,
    num('red', 4),
    num('blue', 5),
    num('green', 6),
    echo,
  ]);
  game.echo.deck.discardPile.cards.unshift(sequence);

  expect(chooseOpponentMove(game, game.activePlayer, 'collector')).toEqual({
    card: echo,
  });
});

test('Demolition Expert replays a Sequence under pressure and keeps its Bomb', async () => {
  const echo = action('echo', 'red');
  const sequence = action('sequence', 'all');
  const bomb = action('bomb', 'blue');
  const run = [num('red', 4), num('green', 5)];
  const game = table(
    [...run, echo, bomb],
    [stock(1), stock(5)],
    num('red', 0),
    [
      ...stock(8),
      ...['red', 'green', 'yellow'].map(color => action('bomb', color)),
    ]
  );
  game.echo.deck.discardPile.cards.unshift(sequence);
  game.setPlayerDifficulty(0, 'demolition');
  const bot = game.activePlayer;

  expect(chooseOpponentMove(game, bot, 'demolition').card).toBe(echo);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echoSequencePending).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(bot.hand.cards).toEqual([bomb]);
  expect(game.activePlayer).not.toBe(bot);
});

test('Dumb uses an Echoed Sequence when its run leaves a card in hand', async () => {
  const echo = action('echo', 'red');
  const sequence = action('sequence', 'blue');
  const spare = num('yellow', 9);
  const run = [num('blue', 3), num('green', 4)];
  const game = table([...run, echo]);
  game.echo.deck.discardPile.cards.unshift(sequence);
  game.setPlayerDifficulty(0, 'dumb');
  const bot = game.activePlayer;

  expect(chooseOpponentMove(game, bot, 'dumb').card).toBeNull();
  bot.hand.cards.push(spare);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echoSequencePending).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(bot.hand.cards).toEqual([spare]);
});

test.each(['quick', 'elimination'])(
  'Demolition Expert refuses a normal final card in a %s duel',
  async mode => {
    const game = table([num('red', 1)], [stock(4)]);
    game.roundSetup = new Match({ mode, opponents: 1 }).roundSetup;
    game.setPlayerDifficulty(0, 'demolition');
    const bot = game.activePlayer;
    expect(await game.playOpponentTurn()).toBe(true);
    expect(game.echo.winner).toBeNull();
    expect(bot.hand.cards).toHaveLength(2);
  }
);

test('a last-card Shield cannot deliberately end a duel', async () => {
  const shield = action('shield', 'red');
  const attack = action('draw2', 'red');
  const game = table([attack, num('blue', 6)], [[shield]]);
  game.setPlayerDifficulty(1, 'demolition');
  await game.activePlayer.playCard(attack);
  expect(game.echo.players[1].hand.cards).toHaveLength(3);
  expect(game.echo.winner).toBeNull();
});

test('Demolition Expert passes on an Echo follow-up that would empty its hand', async () => {
  const game = table(
    [num('red', 3), num('green', 4)],
    [stock(5)],
    action('sequence', 'red')
  );
  game.setPlayerDifficulty(0, 'demolition');
  game.echoSequencePending = true;
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.currentPlayer).toBe(1);
  expect(game.echo.winner).toBeNull();
});

test('Demolition Expert concedes instead of playing its last Bomb as a winning counter', async () => {
  const bomb = action('bomb', 'red');
  const fuel = num('red', 4);
  const game = table([bomb, fuel], [[action('bomb', 'blue')]]);
  game.setPlayerDifficulty(1, 'demolition');
  await game.activePlayer.playCard(bomb, undefined, [fuel]);
  expect(game.isBombFinishPending).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.winner).toBe(game.echo.players[0]);
});

test('a compulsory play remains legal with an exhausted deck', async () => {
  const game = table([num('red', 1)], [stock(4)], num('red', 0), []);
  game.setPlayerDifficulty(0, 'demolition');
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echo.winner).toBe(game.echo.players[0]);
});

test('a duplicate Bomb draws out the last color and the bot leaves the counter exposed', async () => {
  const bombs = ['red', 'red', 'blue', 'green'].map(color =>
    action('bomb', color)
  );
  const shield = action('shield', 'yellow');
  const counter = action('bomb', 'yellow');
  const game = table(
    [...bombs, shield, num('red', 4)],
    [[counter, ...stock(5)]]
  );
  game.setPlayerDifficulty(0, 'demolition');
  const [bot, rival] = game.echo.players;
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.pendingBomb).toBe(bot);
  expect(
    bot.hand.cards.filter(card => card.color === 'red' && card.type === 'bomb')
  ).toHaveLength(1);
  expect(await rival.playCard(counter)).toBe(true);
  expect(bot.hand.cards).toContain(shield);
  expect(game.canPlayEchoBomb(bot)).toBe(true);
  expect(await game.playOpponentTurn()).toBe(true);
  expect(game.echoBombWon).toBe(true);
});

test('a stalled bot will exchange a split set after 300 actions', () => {
  const refresh = action('refresh');
  const game = table(
    [refresh, action('bomb', 'red'), num('red', 1)],
    [stock(5)]
  );
  const choose = () =>
    chooseOpponentMove(game, game.activePlayer, 'demolition');
  game.computerActions = 299;
  expect(choose().card).not.toBe(refresh);
  game.computerActions++;
  expect(choose().card).toBe(refresh);
  game.echo.deck.drawPile.cards.unshift(
    ...['green', 'blue', 'yellow'].map(color => action('bomb', color))
  );
  expect(choose().card).not.toBe(refresh);
});

function blockedHunt(stockCount, colors, carryover, startingPoints = 100) {
  const hand = [...colors.map(color => action('bomb', color)), num('red', 4)];
  const game = table(
    hand,
    [stock(5), stock(5)],
    num('red', 0),
    stock(stockCount)
  );
  game.roundSetup = new Match({
    opponents: 2,
    carryover,
    startingPoints,
  }).roundSetup;
  const { deck } = game.echo;
  deck.discardPile.cards.unshift(
    action('bomb', 'yellow'),
    action('bomb', 'yellow')
  );
  deck.discardPile.cards.unshift(
    ...stock(
      178 - deck.discardPile.cards.length - stockCount - hand.length - 10
    )
  );
  game.startingCards = [
    ...deck.discardPile.cards,
    ...deck.drawPile.cards,
    ...game.echo.players.flatMap(p => p.hand.cards),
  ];
  return game;
}

test.each([65, 66])(
  'a blocked hunt with %i of 178 cards left uses the 37 percent threshold',
  count => {
    const game = blockedHunt(count, [], 0);
    const move = chooseOpponentMove(game, game.activePlayer, 'demolition');
    expect(Boolean(move.card)).toBe(count === 66);
    game.roundSetup.publicState.standings[2].eliminated = true;
    game.echo.players[2].hand.cards = [];
    expect(
      chooseOpponentMove(game, game.activePlayer, 'demolition').card
    ).toBeNull();
  }
);

test.each([
  [1, 100, false, false, true],
  [2, 17, true, false, false],
  [3, 16, false, true, false],
])(
  'carryover limit %i with %i points changes the plan for two distinct colors',
  (limit, points, canCarry, preferReset, canFinish) => {
    const game = blockedHunt(100, ['red', 'blue'], limit, points);
    expect(bombHunt(game, game.activePlayer)).toMatchObject({
      canCarry,
      preferReset,
      canFinish,
    });
  }
);

test('an imminent loss permits an emergency round win if Bomb penalties alone are lethal', () => {
  const game = blockedHunt(100, ['red', 'blue', 'green'], 3, 20);
  expect(bombHunt(game, game.activePlayer).canFinish).toBe(false);
  game.echo.players[1].hand.cards = [num('red', 1)];
  expect(bombHunt(game, game.activePlayer).canFinish).toBe(true);
});

test.each([1, 2, 3])(
  'under pressure a second color is worth drawing with carryover limit %i only if it can be kept',
  carryover => {
    const needed = action('bomb', 'blue');
    const high = num('red', 9);
    const game = table(
      [action('bomb', 'green'), high],
      [stock(1), stock(5)],
      num('red', 0),
      [needed, ...stock(10)]
    );
    game.roundSetup = new Match({ opponents: 2, carryover }).roundSetup;
    const choose = () =>
      chooseOpponentMove(game, game.activePlayer, 'demolition');
    expect(choose().card).toBe(carryover === 1 ? high : null);
    game.roundSetup.publicState.standings[0].points = 16;
    expect(choose().card).toBe(high);
  }
);

test('a missing color in an opposing hand keeps an ordinary finish off the table', () => {
  const game = blockedHunt(100, [], 0);
  const { deck, players } = game.echo;
  const index = deck.discardPile.cards.findIndex(card => card.type === 'bomb');
  players[1].hand.cards.push(...deck.discardPile.cards.splice(index, 1));
  expect(bombHunt(game, game.activePlayer).blocked).toBe(false);
  expect(
    chooseOpponentMove(game, game.activePlayer, 'demolition').card
  ).toBeNull();
});

test('the Expert avoids a championship guaranteed by opponents’ known Bomb penalties', () => {
  const game = blockedHunt(100, [], 0, 8);
  game.echo.players[1].hand.cards.push(action('bomb', 'green'));
  game.echo.players[2].hand.cards.push(action('bomb', 'blue'));
  expect(bombHunt(game, game.activePlayer).canFinish).toBe(false);
});

test('Demolition Expert carries distinct colors between rounds', () => {
  const match = new Match();
  const cards = ['red', 'red', 'green'].map((color, id) => ({
    ...action('bomb', color),
    id,
  }));
  expect(
    chooseCarryover(cards, 3, 'demolition', match.standings(), 0, match.rules)
  ).toEqual([0, 2]);
});

test('Dumb eventually takes a legal finish when everyone has been stalling', () => {
  const last = num('red', 1);
  const game = table([last]);
  expect(chooseOpponentMove(game, game.activePlayer, 'dumb').card).toBeNull();
  game.computerActions = 300;
  expect(chooseOpponentMove(game, game.activePlayer, 'dumb').card).toBe(last);
});

test('Strategist keeps a defensive Shield when it can play a matching number', () => {
  const shield = action('shield', 'red');
  const number = num('red', 8);
  const game = table([shield, number, num('green', 1)]);
  expect(chooseOpponentMove(game, game.activePlayer, 'strategist').card).toBe(
    number
  );
});

test('Demolition Expert favors a reset with three colors and sheds points under pressure', () => {
  const high = num('yellow', 9);
  const low = num('yellow', 2);
  const bombs = ['red', 'blue', 'green'].map(color => action('bomb', color));
  const needed = ['yellow', 'yellow'].map(color => action('bomb', color));
  const game = table([...bombs, low, high], undefined, num('yellow', 0), [
    ...needed,
    ...stock(12),
  ]);
  game.roundSetup = new Match({ opponents: 2 }).roundSetup;
  const { deck } = game.echo;
  const choose = () =>
    chooseOpponentMove(game, game.activePlayer, 'demolition');

  deck.drawPile.cards.splice(deck.drawPile.cards.indexOf(needed[0]), 1);
  deck.discardPile.cards.unshift(needed[0]);
  expect(choose().card).toBeNull();

  deck.drawPile.cards.splice(deck.drawPile.cards.indexOf(needed[1]), 1);
  deck.discardPile.cards.unshift(needed[1]);
  expect(choose().card).toBeNull();
  game.echo.players[1].hand.cards = [num('red', 1)];
  expect(choose().card).toBe(high);
});

test('Bomb locations follow buried cards through a refill and into a hand', async () => {
  const recycled = action('bomb', 'yellow');
  const top = action('bomb', 'yellow');
  const game = table([num('red', 9)], [stock(5)], top, [
    recycled,
    ...stock(14),
  ]);
  const { deck } = game.echo;
  const hand = game.echo.players[1].hand;
  hand.cards.push(...deck.drawPile.cards.splice(0));
  deck.buryHand(hand);
  expect(locateBombs(game.echo).discard).toEqual([
    { color: 'yellow', depth: 2 },
    { color: 'yellow', depth: 1 },
  ]);
  await deck.refillDrawPile(game.roundController.signal);
  expect(locateBombs(game.echo)).toMatchObject({
    stock: [
      {
        color: 'yellow',
        depth:
          deck.drawPile.cards.length - deck.drawPile.cards.indexOf(recycled),
      },
    ],
    discard: [{ color: 'yellow', depth: 1 }],
    hands: [],
  });
  await deck.drawCards(
    hand,
    deck.drawPile.cards.length,
    0,
    game.roundController.signal
  );
  expect(locateBombs(game.echo)).toMatchObject({
    stock: [],
    discard: [{ color: 'yellow', depth: 1 }],
    hands: [{ color: 'yellow', seat: 1, index: hand.cards.indexOf(recycled) }],
  });
});

test('Demolition Expert unloads penalty points when the current hand could eliminate it', () => {
  const high = num('yellow', 9);
  const game = table(
    [num('yellow', 2), high, num('blue', 8)],
    undefined,
    num('yellow', 0)
  );
  game.roundSetup = new Match({ opponents: 2, startingPoints: 12 }).roundSetup;
  expect(chooseOpponentMove(game, game.activePlayer, 'demolition').card).toBe(
    high
  );
});
