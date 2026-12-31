import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/multiplayer/settings.js';
import { begin, arrange, act, play } from './multiplayer-fixture.js';

const quick = { ...DEFAULT_SETTINGS, mode: 'quick', timer: 30 };
const off = { ...quick, timer: 0 };
const red = 'number:red:1';
const blue = 'number:blue:2';
const yellow = 'number:yellow:3';
const green = 'number:green:4';

test('the public move log outlasts animation events and keeps drawn cards private', async () => {
  const t = await arrange(begin({ settings: off }), {
    hands: [[red, blue], [yellow]],
    discard: [red],
    stock: ['number:red:9'],
  });
  const { table, host, humans, clock } = t;
  act(t, 'draw');
  await clock.advance(0);
  expect(host.view.room.table.hand.some(card => card.value === 9)).toBe(true);
  expect(humans[1].view.room.table.moves.at(-1)).toEqual(
    expect.objectContaining({ player: 'Rook', action: 'Drew 1 card' })
  );
  for (let i = 0; i < 20; i++) table.event({ type: 'banner', text: 'Test' });
  expect(table.events).toHaveLength(16);
  expect(table.view(humans[1].session).moves.at(-1)).not.toHaveProperty('card');
  expect(table.view(humans[1].session).moves.at(-1)).not.toHaveProperty(
    'cards'
  );
});

test('ordinary expiry charges one miss, skips without drawing, and advances Surge while keeping Trap', async () => {
  const game = await arrange(begin({ settings: quick }), {
    hands: [[blue], [yellow]],
    discard: [red],
  });
  const { clock, table } = game;
  const engine = table.game;
  engine.trap = 1;
  engine.powerSurge = {
    owner: engine.echo.players[1],
    multiplier: 2,
    turnsRemaining: null,
  };
  const decision = table.pending.id;
  const before = engine.echo.deck.drawPile.cards.length;
  await clock.advance(29_999);
  expect(table.pending.id).toBe(decision);
  expect(table.roster[0].misses).toBe(0);
  await clock.advance(1);
  expect(table.pending.seat).toBe(1);
  expect(table.roster[0].misses).toBe(1);
  expect(engine.echo.deck.drawPile.cards.length).toBe(before);
  expect(engine.trap).toBe(1);
  expect(engine.powerSurge.turnsRemaining).toBe(2);
  expect(engine.echo.deck.discardPile.cards.at(-1).symbol).toBe('1');
  expect(() =>
    table.command(table.roster[0].session, {
      type: 'draw',
      match: table.version,
      decision,
    })
  ).toThrow(/decision/i);
});

test.each([
  [2_000, 28_000],
  [29_999, 15_000],
])(
  'offers a playable draw follow-up for the greater duration',
  async (elapsed, duration) => {
    const game = await arrange(begin({ settings: quick }), {
      hands: [[blue], [yellow]],
      discard: [red],
      stock: ['number:red:8'],
    });
    const { clock, table } = game;
    await clock.advance(elapsed);
    act(game, 'draw');
    await clock.advance(0);
    expect(table.pending.kind).toBe('follow-up');
    expect(table.pending.deadline - clock.now()).toBe(duration);
    await clock.advance(duration - 1);
    expect(table.pending.kind).toBe('follow-up');
    await clock.advance(1);
    expect(table.pending.seat).toBe(1);
    expect(table.roster[0].misses).toBe(0);
    expect(table.game.echo.players[0].hand.cards).toHaveLength(2);
  }
);

test('timer Off stays unlimited after a draw that enables a discard run or Echo Bomb', async () => {
  for (const [hands, discard, stock, property] of [
    [
      [['number:red:8'], [yellow]],
      ['sequence:red'],
      ['number:red:9'],
      'discardRun',
    ],
    [
      [['bomb:red', 'bomb:yellow', 'bomb:blue'], [yellow]],
      [red],
      ['bomb:green'],
      'echoBomb',
    ],
  ]) {
    const game = await arrange(begin({ settings: off }), {
      hands,
      discard,
      stock,
    });
    expect(game.table.pending.deadline).toBeNull();
    act(game, 'draw');
    await game.clock.advance(0);
    expect(game.host.view.room.table.pending[property]).toBe(true);
    expect(game.table.pending.kind).toBe('follow-up');
    expect(game.table.pending.deadline).toBeNull();
  }
});

test.each(['play', 'pass', 'expire'])(
  'a replayed Sequence gives the multiplayer Echo player a run-only follow-up they can %s',
  async outcome => {
    const t = await arrange(begin({ settings: quick }), {
      hands: [
        ['echo:red', 'number:red:4', 'number:blue:5', 'number:red:9'],
        [yellow],
      ],
      discard: ['sequence:red', red],
    });
    const { table, clock, host } = t;
    const originalDecision = table.pending.id;
    await clock.advance(2_000);
    play(t, 0);
    await clock.advance(0);
    expect(table.pending).toMatchObject({
      kind: 'follow-up',
      seat: 0,
      deadline: clock.now() + 28_000,
    });
    expect(table.pending.id).not.toBe(originalDecision);
    expect(host.view.room.table.pending).toMatchObject({
      echoSequence: true,
      discardRun: true,
      playable: [],
      draw: true,
    });
    expect(table.game.echo.deck.discardPile.cards.at(-1).type).toBe('sequence');

    expect(() => play(t, 2)).toThrow(/not legal/);
    const stock = table.game.echo.deck.drawPile.cards.length;
    if (outcome === 'play') play(t, 0, { discard: true, companions: [0, 1] });
    else if (outcome === 'pass') act(t, 'draw');
    else await clock.advance(28_000);
    await clock.advance(0);
    expect(table.pending).toMatchObject({ kind: 'turn', seat: 1 });
    expect(table.game.echoSequencePending).toBe(false);
    expect(table.game.echo.deck.drawPile.cards).toHaveLength(stock);
    expect(table.game.echo.deck.discardPile.cards.at(-1).type).toBe(
      outcome === 'play' ? 'number' : 'sequence'
    );
  }
);

test('Shield and nested counters are private, with independent timers and one forced draw', async () => {
  const game = await arrange(begin({ settings: off }), {
    hands: [
      ['draw2:red', 'shield:blue', 'shield:green', blue],
      ['shield:red', yellow],
    ],
    discard: [red],
  });
  const { table, clock, host, humans } = game;
  play(game, 0);
  await clock.advance(0);
  expect(table.pending.kind).toBe('shield');
  expect(host.view.room.table.pending).toBeNull();
  expect(humans[1].view.room.table.pending.cards).toHaveLength(1);
  await clock.advance(14_999);
  act(game, 'respond', { card: humans[1].view.room.table.pending.cards[0] });
  await clock.advance(0);
  expect(table.pending.kind).toBe('shield');
  expect(table.pending.seat).toBe(0);
  const counterCards = host.view.room.table.pending.cards;
  expect(counterCards).toHaveLength(2);
  const blueShield = host.view.room.table.hand.find(
    card => card.type === 'shield' && card.color === 'blue'
  );
  expect(counterCards).toContain(blueShield.id);
  expect(humans[1].view.room.table.pending).toBeNull();
  act(game, 'respond', { card: blueShield.id });
  await clock.advance(0);
  expect(table.pending.kind).toBe('forced-draw');
  expect(table.pending.seat).toBe(1);
  expect(table.game.activeColor).toBe('blue');
  const player = table.game.echo.players[1];
  const before = player.hand.cards.length;
  const stale = table.pending.id;
  await clock.advance(6_999);
  expect(player.hand.cards).toHaveLength(before);
  await clock.advance(1);
  expect(player.hand.cards).toHaveLength(before + 2);
  expect(() =>
    table.command(table.roster[1].session, {
      type: 'respond',
      match: table.version,
      decision: stale,
    })
  ).toThrow(/decision/i);
  expect(table.roster.every(entry => entry.misses === 0)).toBe(true);
});

test.each(['skip', 'reverse'])(
  '%s offers a private Shield and keeps existing resolution',
  async attack => {
    const game = await arrange(begin({ settings: off }), {
      hands: [
        [attack + ':red', blue],
        ['shield:red', yellow],
      ],
      discard: [red],
    });
    play(game, 0);
    await game.clock.advance(0);
    expect(game.table.pending.kind).toBe('shield');
    await game.clock.advance(14_999);
    expect(game.table.pending.kind).toBe('shield');
    await game.clock.advance(1);
    expect(game.table.pending.kind).toBe('turn');
    expect(game.table.pending.seat).toBe(0);
    expect(game.table.game.echo.direction).toBe(attack === 'reverse');
  }
);

test.each(['none', 'timeout', 'accept'])(
  'resolves a final Bomb counter with %s',
  async reaction => {
    const game = await arrange(begin({ settings: off }), {
      hands: [
        ['bomb:red', 'number:red:8'],
        reaction === 'none' ? [blue] : ['bomb:blue'],
      ],
      discard: [red],
    });
    play(game, 0, { companions: [1] });
    await game.clock.advance(0);
    if (reaction === 'none') {
      expect(game.room.phase).toBe('waiting');
      expect(game.table.winner).toBe(0);
      return;
    }
    expect(game.table.pending.kind).toBe('bomb');
    await game.clock.advance(14_999);
    if (reaction === 'timeout') {
      await game.clock.advance(1);
      expect(game.table.winner).toBe(0);
    } else {
      play(game, 0);
      await game.clock.advance(0);
      expect(game.table.pending.kind).toBe('forced-draw');
      act(game, 'respond');
      await game.clock.advance(0);
      expect(game.table.winner).toBe(1);
    }
    expect(game.room.phase).toBe('waiting');
    expect(game.table.roster.every(entry => entry.misses === 0)).toBe(true);
  }
);

test.each(['refresh', 'echo', 'shield'])(
  '%s resolves its committed color with the most-held legal fallback',
  async action => {
    const configs = {
      refresh: {
        hands: [['refresh', blue, red], [yellow]],
        discard: [green],
        stock: ['number:blue:8', 'number:red:8'],
      },
      echo: {
        hands: [['echo:red', blue, red], [yellow]],
        discard: ['wild', 'number:red:6'],
      },
      shield: {
        hands: [
          ['draw2:red', green],
          ['shield:all', blue, red],
        ],
        discard: ['number:red:6'],
      },
    };
    const game = await arrange(begin({ settings: off }), configs[action]);
    play(game, 0);
    await game.clock.advance(0);
    if (action === 'shield') {
      act(game, 'respond', {
        card: game.humans[1].view.room.table.pending.cards[0],
      });
      await game.clock.advance(0);
    }
    expect(game.table.pending.kind).toBe('color');
    await game.clock.advance(14_999);
    expect(game.table.pending.kind).toBe('color');
    await game.clock.advance(1);
    expect(game.table.game.activeColor).toBe('red');
  }
);

test('an opening Wild prompts before the first clock, including with the timer Off', async () => {
  const game = begin({ settings: off, seed: 143 });
  const { drawPile } = game.table.game.echo.deck;
  const i = drawPile.cards.findIndex(card => card.type === 'wild');
  const [opening] = drawPile.cards.splice(i, 1);
  drawPile.cards.splice(drawPile.cards.length - 14, 0, opening);
  await game.clock.advance(0);
  expect(game.table.pending.kind).toBe('color');
  const expected = game.table.pending.fallback;
  await game.clock.advance(15_000);
  expect(game.table.game.activeColor).toBe(expected);
  expect(game.table.pending.kind).toBe('turn');
  expect(game.table.pending.deadline).toBeNull();
});

test('committed Echo Bomb waits for detonation and auto-detonates exactly once', async () => {
  const game = await arrange(begin({ settings: off }), {
    hands: [
      ['bomb:red', 'bomb:yellow', 'bomb:blue', 'bomb:green', red],
      [blue],
    ],
    discard: [green],
  });
  act(game, 'echo-bomb', {
    cards: game.host.view.room.table.hand.slice(0, 4).map(card => card.id),
  });
  await game.clock.advance(0);
  expect(game.table.pending.kind).toBe('detonate');
  await game.clock.advance(14_999);
  expect(game.room.phase).toBe('playing');
  await game.clock.advance(1);
  expect(game.table.reason).toBe('echo-bomb');
  expect(game.table.game.echo.deck.discardPile.cards).toHaveLength(6);
});

test('miss review keeps and resets, then removes on timeout without pausing the match forever', async () => {
  const game = await arrange(
    begin({ guests: ['Lark', 'Nova'], settings: { ...quick, misses: 1 } }),
    {
      hands: [[blue], [yellow], [green]],
      discard: [red],
      seat: 1,
    }
  );
  const { clock, table, host, humans } = game;
  await clock.advance(30_000);
  expect(host.view.room.table.pending).toMatchObject({
    kind: 'review',
    name: 'Lark',
    misses: 1,
  });
  expect(humans[2].view.room.table.pending).toBeNull();
  await clock.advance(14_999);
  act(game, 'keep-player');
  expect(table.roster[1].misses).toBe(0);
  table.clearDecision();
  table.game.advanceTurn(table.game.roundController.signal, 1);
  table.advance();
  await clock.advance(45_000);
  expect(humans[1].session.room).toBeNull();
  expect(table.pending.seat).toBe(2);
});

test('repeated drops pause at most 30 seconds total and keep the original decision ID', async () => {
  const game = await arrange(begin({ settings: quick }), {
    hands: [[blue], [yellow]],
    discard: [red],
  });
  const { table, clock, host } = game;
  const { id } = table.pending;
  host.disconnect();
  await clock.advance(20_000);
  host.connect();
  host.disconnect();
  await clock.advance(15_000);
  expect(table.pending.frozen).toBe(30_000);
  expect(table.pending.deadline).toBe(60_000);
  host.connect();
  expect(table.pending.id).toBe(id);
  await clock.advance(25_000);
  expect(table.roster[0].misses).toBe(1);
  expect(table.pending.seat).toBe(1);
});

test.each([false, true])(
  'forfeit buries a hand for recycling and starts departed Surge when crossed in direction %s',
  async direction => {
    const game = await arrange(
      begin({ settings: quick, guests: ['Lark', 'Nova'] }),
      {
        hands: [[blue], ['draw2:green', green], [yellow]],
        discard: [red],
        direction,
        seat: direction ? 2 : 0,
      }
    );
    const { table, room, clock } = game;
    const engine = table.game;
    const { deck, players } = engine.echo;
    const departed = [...players[1].hand.cards];
    const top = deck.discardPile.cards.at(-1);
    engine.armedBomb = { player: players[1], penalty: 2 };
    engine.powerSurge = {
      owner: players[1],
      multiplier: 2,
      turnsRemaining: null,
    };
    game.humans[1].send('leave', {}, room.id, { match: table.version });
    expect(engine.pendingBomb).toBeNull();
    expect(engine.powerSurge.turnsRemaining).toBeNull();
    expect(deck.publicDiscards).toEqual([top]);
    expect(engine.getEchoSource()).toBeUndefined();
    expect(departed.every(card => deck.buried.has(card) && !card.faceUp)).toBe(
      true
    );
    await clock.advance(30_000);
    expect(engine.powerSurge.turnsRemaining).toBe(2);
    expect(engine.activeColor).toBe('red');
    await deck.refillDrawPile(engine.roundController.signal);
    expect(deck.buried.size).toBe(0);
    expect(deck.drawPile.cards).toEqual(expect.arrayContaining(departed));
    expect(deck.discardPile.cards).toEqual([top]);
    expect(
      new Set([
        ...deck.drawPile.cards,
        ...deck.discardPile.cards,
        ...players.flatMap(player => player.hand.cards),
      ]).size
    ).toBe(engine.startingCards.length);
  }
);

test('host forfeiture settles an open forced draw, then closes the lobby', async () => {
  const game = await arrange(begin({ settings: off }), {
    hands: [[blue], ['draw2:red', yellow]],
    discard: [red],
    seat: 1,
  });
  play(game, 0);
  await game.clock.advance(0);
  expect(game.table.pending.kind).toBe('forced-draw');
  game.host.send('leave', {}, game.room.id, { match: game.table.version });
  await game.clock.advance(0);
  expect(game.table.winner).toBe(1);
  expect(game.table.game.echo.deck.buried.size).toBe(3);
  expect(game.humans[1].view.room).toBeNull();
  expect(game.humans[1].messages).toContainEqual(
    expect.objectContaining({
      type: 'notice',
      message: expect.stringContaining('Lark wins!'),
    })
  );
  expect(game.room.phase).toBe('closed');
});

test('an invalid Mimic choice leaves the ordinary decision live until its original deadline', async () => {
  const game = await arrange(begin({ settings: quick }), {
    hands: [['mimic:red', blue], [yellow]],
    discard: [red],
  });
  const id = game.table.pending.id;
  await game.clock.advance(29_999);
  expect(() => play(game, 0, { rank: 15 })).toThrow(/Mimic rank/i);
  expect(game.table.pending.id).toBe(id);
  play(game, 0, { rank: 7 });
  await game.clock.advance(1);
  expect(game.table.game.mimicRank).toBe(7);
  expect(game.table.roster[0].misses).toBe(0);
});

test.each([
  [false, 165, 650],
  [true, 420, 1600],
])(
  'shared speed %s controls sequence and CPU pacing',
  async (slowPlay, interval, cpuMs) => {
    const game = begin({
      guests: [],
      cpus: ['ethical'],
      pacing: true,
      settings: { ...quick, slowPlay },
    });
    const { table, clock } = game;
    const pile = table.game.echo.deck.drawPile.cards;
    const [opening] = pile.splice(
      pile.findIndex(card => card.type === 'number'),
      1
    );
    pile.splice(pile.length - 14, 0, opening);
    table.game.echo.deck.random = () => 0.75;
    await clock.advance(1580 + 14 * 165 + 300);
    await arrange(game, {
      hands: [
        ['sequence:red', 'number:red:7', 'number:blue:8', green],
        [yellow],
      ],
      discard: [red],
    });
    play(game, 0, { companions: [1, 2] });
    await clock.advance(0);
    expect(table.presentation).toBe('discard');
    expect(table.game.echo.deck.discardPile.cards.at(-1).type).toBe('sequence');
    await clock.advance(interval - 1);
    expect(table.game.echo.deck.discardPile.cards.at(-1).type).toBe('sequence');
    await clock.advance(1);
    expect(table.game.echo.deck.discardPile.cards.at(-1).value).toBe(7);
    await clock.advance(2 * interval);
    expect(table.pending.kind).toBe('cpu');
    expect(table.pending.deadline - clock.now()).toBe(cpuMs);
  }
);
