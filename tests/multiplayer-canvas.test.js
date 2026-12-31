import {
  afterEach,
  beforeEach,
  expect,
  onTestFinished,
  test,
  vi,
} from 'vitest';
import { CanvasGame } from '../src/multiplayer/canvas-game.js';
import * as display from '../src/display.js';
import { Card } from '../src/components/card.js';
import { Game } from '../src/components/game.js';
import { act, arrange, begin, play } from './multiplayer-fixture.js';

const canvas = { width: 500, height: 500, clientWidth: 500, clientHeight: 500 };
beforeEach(async () => {
  vi.stubGlobal('document', { getElementById: () => canvas });
  vi.stubGlobal(
    'Image',
    class {
      width = 19 * 71;
      height = 5 * 100;
      async decode() {}
    }
  );
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  await display.loadGameArt();
  log.mockRestore();
});
afterEach(() => vi.unstubAllGlobals());

function click(game, { x, y }, touch = false) {
  game.handleBoardClick(
    { currentTarget: canvas, offsetX: x, offsetY: y },
    touch
  );
}

function connect(player) {
  const send = vi.fn(() => 'request');
  const game = new CanvasGame(player.view.room, send);
  game.apply(player.view.room.table, true);
  return { game, send };
}

const red = 'number:red:1';
const blue = 'number:blue:2';
const discard = ['number:red:6'];

test.each([2, 3, 4])(
  'uses Solo positions at all %i viewpoints and only reveals the local hand',
  async count => {
    const testGame = begin({
      guests: ['Lark', 'Sky', 'Jade'].slice(0, count - 1),
    });
    await arrange(testGame, {
      hands: [[red, blue], [blue], [red], ['number:green:7']].slice(0, count),
      discard,
    });
    const solo = new Game(false, { numPlayers: 4, startingCards: [] });
    const views = testGame.humans.map(human => connect(human).game);
    for (const human of testGame.humans) {
      const game = views[testGame.humans.indexOf(human)];
      const { table, you } = human.view.room;
      const start = table.seats.findIndex(seat => seat.row === you);
      expect(game.local.pos).toEqual(solo.echo.players[0].pos);
      expect(new Set(game.echo.players.map(p => p.pos.theta)).size).toBe(count);
      expect(game.activePlayer.name).toBe('Rook');
      game.echo.players.forEach((player, i) => {
        const seat = table.seats[(start + i) % count];
        expect(player.name).toBe(seat.name);
        expect(solo.echo.players.map(p => p.pos)).toContainEqual(player.pos);
        const fromOpponent = views[(start + i) % count].playerAt(you);
        const angle = player.pos.theta;
        expect(fromOpponent.pos.theta).toBe(
          Math.abs(angle) === 90 ? -angle : angle
        );
        expect(player.hand.cards).toHaveLength(seat.count);
        expect(player.hand.cards.map(c => c.pos)).toEqual(
          player.calculateCardPositions()
        );
        for (const card of player.hand.cards) {
          expect(card.faceUp).toBe(i === 0);
          if (i) {
            expect(card.id).toBeUndefined();
            expect(card.type).toBeUndefined();
          }
        }
      });
    }
  }
);

test('the guest sees the host on the right when the host sees the guest on the left', async () => {
  const t = await arrange(begin({ cpus: ['ethical'] }), {
    hands: [[red, blue], [blue], [red]],
    discard,
  });
  const [host, guest] = t.humans.map(h => connect(h).game);
  expect(host.playerAt(1).pos.theta).toBe(90);
  expect(guest.playerAt(0).pos.theta).toBe(-90);
  expect(host.playerAt(3).pos.theta).toBe(-90);
  expect(guest.playerAt(3).pos.theta).toBe(90);
  expect(guest.playerAt(3).name).toBe('CPU · Ethical');
});

test('click plays immediately, touch selects first and stale touches cannot play on another turn', async () => {
  const t = await arrange(begin(), { hands: [[red, blue], [blue]], discard });
  const { game, send } = connect(t.host);
  const [card] = game.local.hand.cards;
  click(game, card.pos, true);
  expect(game.touchCard).toBe(card);
  game.apply(t.host.view.room.table, true);
  expect(game.touchCard).toBe(card);
  expect(send).not.toHaveBeenCalled();
  click(game, game.echo.deck.discardPile.pos, true);
  click(game, card.pos);
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'play',
    expect.objectContaining({ card: card.id }),
    t.table.pending.id
  );
  expect(game.local.hand.cards).toHaveLength(2);
  game.reject('request');
  click(game, card.pos);
  expect(send).toHaveBeenCalledTimes(2);
  await t.clock.advance(60_000);
  game.apply(t.host.view.room.table, true);
  expect(game.touchCard).toBeNull();
  click(game, card.pos, true);
  click(game, game.echo.deck.discardPile.pos, true);
  expect(send).toHaveBeenCalledTimes(2);
});

test('a run uses Solo companion selection and commits only on the discard pile', async () => {
  const t = await arrange(begin(), {
    hands: [[red, blue, 'sequence:red', 'number:green:4'], [blue]],
    discard,
  });
  const { game, send } = connect(t.host);
  const [one, lead, two] = game.local.hand.cards;
  for (const card of [lead, one, two]) click(game, card.pos);
  expect(game.comboReady).toBe(true);
  expect(send).not.toHaveBeenCalled();
  click(game, game.echo.deck.discardPile.pos);
  const [type, data, decision] = send.mock.calls[0];
  expect(data.companions).toEqual([one.id, two.id]);
  t.table.command(t.host.session, {
    type,
    data,
    decision,
    match: t.table.version,
  });
  await t.clock.advance(0);
  expect(t.host.view.room.table.hand).toHaveLength(1);
});

test('the Echo player can select the replayed Sequence and confirm a mixed-color run on the multiplayer canvas', async () => {
  const t = await arrange(begin(), {
    hands: [
      ['echo:red', 'number:red:6', 'number:blue:5', 'number:green:4'],
      [blue],
    ],
    discard: ['sequence:red', red],
  });
  const { game, send } = connect(t.host);
  play(t, 0);
  await t.clock.advance(0);
  game.apply(t.host.view.room.table, true);
  expect(game.echoSequencePending).toBe(true);
  const pile = game.echo.deck.discardPile;
  expect(pile.cards.at(-1).type).toBe('sequence');
  const run = [...game.local.hand.cards].sort((a, b) => b.value - a.value);
  click(game, pile.cards.at(-1).pos);
  for (const card of run) click(game, card.pos);
  expect(game.comboReady).toBe(true);
  expect(send).not.toHaveBeenCalled();
  click(game, pile.cards.at(-1).pos);
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'play',
    expect.objectContaining({
      discard: true,
      companions: run.map(card => card.id),
    }),
    t.table.pending.id
  );
});

test('the multiplayer touch selection prompts to tap the discard pile until confirmed', async () => {
  const t = await arrange(begin(), { hands: [[red, blue], [blue]], discard });
  const { game, send } = connect(t.host);
  const fillText = vi.fn();
  const mocks = [
    vi
      .spyOn(display, 'getCanvasCtx')
      .mockReturnValue({ save() {}, restore() {}, fillText }),
    vi.spyOn(display, 'clearCanvas').mockImplementation(() => {}),
    vi.spyOn(display, 'drawBg').mockImplementation(() => {}),
    vi.spyOn(game.turnGlow, 'draw').mockImplementation(() => {}),
    vi.spyOn(Card.prototype, 'draw').mockImplementation(() => {}),
  ];
  onTestFinished(() => mocks.forEach(mock => mock.mockRestore()));
  game.touchHand = { limit: 0 };
  const { x, y } = game.echo.deck.discardPile.pos;
  game.draw();
  expect(fillText).not.toHaveBeenCalledWith('Tap to Play', x, y + 68);

  const card = game.local.hand.cards.find(card => card.color === 'red');
  click(game, card.pos, true);
  game.draw();
  expect(fillText).toHaveBeenCalledWith('Tap to Play', x, y + 68);
  expect(send).not.toHaveBeenCalled();

  fillText.mockClear();
  click(game, { x, y }, true);
  expect(send).toHaveBeenCalledOnce();
  game.draw();
  expect(fillText).not.toHaveBeenCalledWith('Tap to Play', x, y + 68);
});

test('a playable draw lifts only the newly drawn card and the same pile passes', async () => {
  const t = await arrange(begin(), {
    hands: [[blue], [blue]],
    discard,
    stock: [red],
  });
  const { game, send } = connect(t.host);
  const pile = game.echo.deck.drawPile.pos;
  click(game, pile);
  expect(send.mock.calls[0][0]).toBe('draw');
  act(t, 'draw');
  await t.clock.advance(0);
  game.apply(t.host.view.room.table, true);
  expect(game.drawnCard).toMatchObject({ color: 'red', value: 1 });
  expect(game.cardLiftFor(game.drawnCard, 0)).toBeGreaterThan(0);
  expect(JSON.stringify(t.humans[1].view.room.table)).not.toContain(
    game.drawnCard.id
  );
  click(game, pile);
  expect(send.mock.calls[1]).toEqual(['draw', undefined, t.table.pending.id]);
});

test('a late Wild choice cannot send a command after turn expiry', async () => {
  const t = await arrange(begin(), {
    hands: [['wild', blue], [blue]],
    discard,
  });
  const { game, send } = connect(t.host);
  let finish;
  game.pickWildColor = vi.fn(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  const play = game.playCard(game.local, game.local.hand.cards[1]);
  await t.clock.advance(60_000);
  game.apply(t.host.view.room.table, true);
  finish('green');
  expect(await play).toBe(false);
  expect(send).not.toHaveBeenCalled();
});

test('sorting mid-deal still lands every card in the Solo hand', async () => {
  const t = await arrange(begin(), { hands: [[red, blue], [blue]], discard });
  const { game } = connect(t.host);
  const table = t.host.view.room.table;
  game.apply({ ...table, hand: [] }, true);
  game.apply(
    { ...table, animation: { type: 'dealing', id: 1, ms: 330 } },
    true
  );
  game.local.toggleHandSort();
  for (const card of game.local.hand.cards) {
    expect(card.transform.dest.y).toBe(game.local.pos.y);
  }
});

test('a remote Mimic uses the shared dissolve and retains its assigned rank', async () => {
  const t = await arrange(begin(), {
    hands: [['mimic:red', blue], [blue]],
    discard,
  });
  const { table, clock } = t;
  const viewer = t.humans[1];
  const { game } = connect(viewer);
  table.pacing = true;
  table.game.onPresentation = (...args) => table.present(...args);
  play(t, 0, { rank: 7 });
  await clock.advance(0);
  const discarding = viewer.view.room.table;
  expect(discarding.animation.type).toBe('discard');
  game.apply(discarding, true);
  const mimic = game.echo.deck.discardPile.cards.at(-1);
  expect(game.mimicFaces.get(mimic)).toBeUndefined();

  await clock.advance(discarding.animation.ms);
  const banner = viewer.view.room.table;
  expect(banner.animation.effect.text).toBe('MIMIC');
  game.apply(banner, true);
  await clock.advance(banner.animation.ms);
  const dissolving = viewer.view.room.table;
  expect(dissolving.animation).toMatchObject({ type: 'mimic', rank: 7 });
  game.apply(dissolving, true);
  expect(game.mimicTransform).toMatchObject({ card: mimic, rank: 7 });

  await clock.advance(dissolving.animation.ms);
  game.apply(viewer.view.room.table, true);
  expect(game.mimicFaces.get(mimic)).toBe(7);
});

test('the multiplayer canvas requires selecting the exposed Bomb and fuses it from the pile', async () => {
  const t = await arrange(begin(), {
    hands: [['bomb:yellow', 'bomb:blue', 'bomb:green', red], [blue]],
    discard: ['bomb:red'],
  });
  const { table, clock, host } = t;
  const { game, send } = connect(host);
  const guest = t.humans[1];
  const remote = connect(guest).game;
  const exposed = remote.exposedEchoBomb;
  const remoteStart = { ...exposed.pos };
  const discardCenter = game.echo.deck.discardPile.pos;
  const bombs = game.local.hand.cards.filter(card => card.type === 'bomb');
  game.handleBoardTarget(null, discardCenter, true);
  expect(game.comboSelection.bombs).toEqual([game.exposedEchoBomb]);
  game.handleBoardTarget(null, discardCenter, true);
  expect(game.comboSelection).toBeNull();

  for (const bomb of bombs) game.handleBoardTarget(bomb, null, true);
  game.handleBoardTarget(null, discardCenter, true);
  expect(send).not.toHaveBeenCalled();
  expect(game.comboSelection.bombs).toEqual([...bombs, game.exposedEchoBomb]);
  game.handleBoardTarget(null, discardCenter, true);
  const request = { cards: bombs.map(card => card.id), discard: true };
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'echo-bomb',
    request,
    table.pending.id
  );

  expect(() => act(t, 'echo-bomb', { cards: request.cards })).toThrow(
    /one Bomb of each color/
  );
  expect(() =>
    act(t, 'echo-bomb', {
      cards: [request.cards[0], request.cards[0], request.cards[2]],
      discard: true,
    })
  ).toThrow(/one legal Bomb of each color/);
  table.pacing = true;
  table.game.onPresentation = (...args) => table.present(...args);
  act(t, 'echo-bomb', request);
  await clock.advance(0);
  const fusion = guest.view.room.table;
  expect(fusion.animation).toMatchObject({ type: 'fusion', discardIndex: 3 });
  remote.apply(fusion, true);
  expect(remote.echoBombEffect.bombs[3]).toBe(exposed);
  expect(remote.echoBombEffect.starts[3]).toEqual(remoteStart);

  await clock.advance(fusion.animation.ms);
  expect(host.view.room.table.pending.kind).toBe('detonate');
  act(t, 'respond');
  await clock.advance(10_000);
  expect(table.reason).toBe('echo-bomb');
  expect(table.game.echo.deck.discardPile.cards.map(card => card.type)).toEqual(
    ['bomb', 'bomb', 'bomb', 'bomb', 'number']
  );
});

test('Hand Refresh returns face-down cards on both multiplayer canvases and shares no identities', async () => {
  const t = await arrange(begin(), {
    hands: [['refresh', red, blue], [blue]],
    discard,
  });
  const { table, clock } = t;
  const viewer = t.humans[1];
  const { game } = connect(viewer);
  const { game: hostGame } = connect(t.host);
  const apply = () => {
    game.apply(viewer.view.room.table, true);
    hostGame.apply(t.host.view.room.table, true);
  };
  table.pacing = true;
  table.game.onPresentation = (...args) => table.present(...args);
  const opponent = game.playerAt(0);

  play(t, 0);
  await clock.advance(0);
  apply();
  await clock.advance(table.animation.ms);
  expect(table.animation.effect.text).toBe('HAND REFRESH');
  apply();
  const oldHand = [...opponent.hand.cards];
  const oldHostHand = [...hostGame.local.hand.cards];
  expect(oldHostHand.every(card => card.faceUp)).toBe(true);
  await clock.advance(table.animation.ms);

  const returning = viewer.view.room.table;
  expect(returning.animation).toMatchObject({
    type: 'refresh-discard',
    row: 0,
  });
  expect(returning.animation.cards).toBeUndefined();
  apply();
  expect(opponent.hand.cards).toEqual([]);
  expect(hostGame.local.hand.cards).toEqual([]);
  for (const card of oldHand) {
    expect(game.actors).toContain(card);
    expect(card.faceUp).toBe(false);
    expect(card.transform.dest).toEqual(game.echo.deck.discardPile.pos);
  }
  for (const card of oldHostHand) {
    expect(hostGame.actors).toContain(card);
    expect(card.faceUp).toBe(false);
  }

  await clock.advance(returning.animation.ms);
  const drawing = viewer.view.room.table;
  expect(drawing.animation.type).toBe('draw');
  const refreshEvent = drawing.events.find(event => event.type === 'refresh');
  expect(refreshEvent).toEqual({
    id: expect.any(Number),
    type: 'refresh',
    row: 0,
    count: 2,
  });
  game.apply(drawing, true);
  expect(opponent.hand.cards).toHaveLength(2);
  const positions = opponent.calculateCardPositions();
  for (const [index, card] of opponent.hand.cards.entries()) {
    expect(card.faceUp).toBe(false);
    expect(card.pos).toEqual(game.echo.deck.drawPile.pos);
    expect(card.transform.dest).toEqual(positions[index]);
  }
});

test.each([
  [0.25, 150, [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1]],
  [0.75, 165, Array.from({ length: 14 }, (_, index) => index % 2)],
])(
  'multiplayer sends each arrival in the shared deal order for random value %s',
  async (roll, duration, order) => {
    const { host, table, clock } = begin({ pacing: true });
    table.game.echo.deck.random = () => roll;
    const { game } = connect(host);
    await clock.advance(1580);
    const counts = [0, 0];
    for (const row of order) {
      const view = host.view.room.table;
      const player = game.playerAt(row);
      const before = new Set(player.hand.cards);
      game.apply(view, true);
      counts[row]++;
      expect(view.animation).toMatchObject({ type: 'dealing', ms: duration });
      expect(view.seats.map(seat => seat.count)).toEqual(counts);
      expect(view.pending).toBeNull();

      const index = player.hand.cards.findIndex(card => !before.has(card));
      expect(index).toBeGreaterThanOrEqual(0);
      expect(player.hand.cards[index].transform.dest).toEqual(
        player.calculateCardPositions()[index]
      );
      expect(player.hand.cards[index].faceUp).toBe(row === host.view.room.you);
      await clock.advance(duration);
    }
    expect(host.view.room.table.animation.type).toBe('opening');
  }
);
