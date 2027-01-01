import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { Card } from '../src/components/card.js';
import { CardHelp } from '../src/components/card-help.js';
import { Deck } from '../src/components/deck.js';
import { EchoBombEffect } from '../src/components/echo-bomb-effect.js';
import { Game } from '../src/components/game.js';
import { loadColorblindMode } from '../src/components/colorblind-mode.js';
import { drawCardPreview, loadGameArt } from '../src/display.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('holding H shows help for the top visible card and releases it on keyup', async () => {
  const canvas = Object.assign(new EventTarget(), {
    width: 500,
    height: 500,
    clientWidth: 250,
    clientHeight: 250,
    clientLeft: 4,
    clientTop: 4,
    getBoundingClientRect: () => ({ left: 20, top: 30 }),
    getContext: () => ({
      clearRect() {},
      save() {},
      drawImage() {},
      restore() {},
    }),
  });
  const createElement = () => ({
    children: [],
    style: {},
    offsetWidth: 170,
    offsetHeight: 100,
    setAttribute() {},
    append(...children) {
      this.children.push(...children);
    },
    replaceChildren(...children) {
      this.children = children;
    },
    get textContent() {
      return this.children.map(node => node.textContent).join('');
    },
    set textContent(textContent) {
      this.replaceChildren({ textContent });
    },
    remove: vi.fn(),
  });
  const body = createElement();
  const document = Object.assign(new EventTarget(), {
    body,
    createElement,
    createTextNode: textContent => ({ textContent }),
    getElementById: () => canvas,
    querySelector: () => null,
  });
  const window = Object.assign(new EventTarget(), {
    innerWidth: 300,
    innerHeight: 300,
  });
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  vi.stubGlobal(
    'Image',
    class {
      width = 1207;
      height = 500;
      async decode() {}
    }
  );
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(Card.prototype, 'draw').mockImplementation(() => {});
  await loadGameArt();

  const game = new Game(false, { showFaces: false });
  vi.spyOn(game, 'loop').mockImplementation(() => {});
  game.run(CardHelp);
  const [tooltip] = body.children;
  const [name, description] = tooltip.children;
  const discard = game.startingCards.find(card => card.type === 'trap');
  const opponentCard = game.startingCards.find(
    card => card.type === 'shield' && card.color === 'blue'
  );
  const { deck, players } = game.echo;
  deck.discardPile.cards.push(discard);
  players[1].hand.cards.push(opponentCard);
  game.actors = [discard, opponentCard];
  const position = { x: 420, y: 440, theta: 0 };
  discard.setPosition(position);
  opponentCard.setPosition(position);

  const dispatch = (target, type, properties) =>
    target.dispatchEvent(Object.assign(new Event(type), properties));
  dispatch(canvas, 'mousemove', { clientX: 234, clientY: 254 });
  dispatch(document, 'keydown', { key: 'h' });
  game.draw();
  expect(tooltip.hidden).toBe(true);

  game.showFaces = true;
  game.draw();
  expect(tooltip.hidden).toBe(false);
  expect(name.textContent).toBe('Blue Shield');
  expect(description.textContent).toContain('Trap');
  expect(Number.parseInt(tooltip.style.top, 10)).toBeLessThan(254);
  expect(
    Number.parseInt(tooltip.style.left, 10) + tooltip.offsetWidth
  ).toBeLessThanOrEqual(20 + canvas.clientLeft + canvas.clientWidth);
  expect(Number.parseInt(tooltip.style.top, 10)).toBeGreaterThanOrEqual(
    30 + canvas.clientTop
  );
  tooltip.scrollHeight = 240;
  tooltip.clientHeight = 100;
  const scroll = Object.assign(new Event('wheel', { cancelable: true }), {
    deltaY: 40,
    deltaMode: 0,
  });
  expect(canvas.dispatchEvent(scroll)).toBe(false);
  expect(tooltip.scrollTop).toBe(40);

  game.showFaces = false;
  opponentCard.setPosition({ ...position, x: 300 });
  game.draw();
  expect(name.textContent).toBe('Trap');
  expect(description.textContent).toContain('countdown to five');
  expect(tooltip.scrollTop).toBe(0);
  for (const card of game.startingCards) {
    game.cardHelp.show(card);
    expect(name.textContent).toBeTruthy();
    expect(description.textContent).not.toMatch(/undefined/);
  }
  dispatch(document, 'keyup', { key: 'h' });
  expect(tooltip.hidden).toBe(true);
  game.stop();
  expect(tooltip.remove).toHaveBeenCalledOnce();
});

test('creates a card with the supplied properties', () => {
  const properties = { type: 'number', color: 'blue', symbol: '3', value: 3 };
  const card = new Card(properties);

  expect(card).toMatchObject(properties);
});

test('a card starts face down and flips in both directions', () => {
  const card = new Card();
  expect(card.faceUp).toBe(false);
  card.flip();
  expect(card.faceUp).toBe(true);
  card.flip();
  expect(card.faceUp).toBe(false);
});

test('draws cards from the shipped sheet and tiles Mimic into a numbered face', async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.stubGlobal(
    'Image',
    class {
      async decode() {
        const png = readFileSync(new URL(this.src));
        this.width = png.readUInt32BE(16);
        this.height = png.readUInt32BE(20);
      }
    }
  );
  const ctx = {
    canvas: { width: 71, height: 100 },
    save: vi.fn(),
    clearRect: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    drawImage: vi.fn(),
    globalAlpha: 1,
    fillRect: vi.fn(),
    createRadialGradient: () => ({ addColorStop() {} }),
    restore: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
  };
  vi.stubGlobal('document', {
    getElementById: () => ({ getContext: () => ctx }),
  });
  await loadGameArt();
  const cards = new Deck().drawPile.cards;

  function expectCell(type, color, column, row) {
    const card = cards.find(next => next.type === type && next.color === color);
    ctx.drawImage.mockClear();
    card.draw(true);
    expect(ctx.drawImage).toHaveBeenCalledOnce();
    expect(ctx.drawImage.mock.lastCall.slice(1, 5)).toEqual([
      column * 71,
      row * 100,
      71,
      100,
    ]);
  }

  for (const [index, color] of ['red', 'blue', 'green', 'yellow'].entries()) {
    expectCell('draw2', color, 10, index + 1);
    expectCell('bomb', color, 13, index + 1);
    expectCell('sequence', color, 14, index + 1);
    expectCell('shield', color, 15, index + 1);
    expectCell('powerSurge', color, 16, index + 1);
  }
  for (const [index, type] of [
    'sequence',
    'battle',
    'refresh',
    'draw7',
    'shield',
    'trap',
  ].entries()) {
    expectCell(type, 'all', index + 4, 0);
  }

  const bombs = ['red', 'blue', 'green', 'yellow'].map(color =>
    cards.find(card => card.type === 'bomb' && card.color === color)
  );
  const effect = new EchoBombEffect(
    bombs,
    bombs.map((_, i) => ({ x: 80 + i * 70, y: 400, theta: 0 })),
    { x: 250, y: 250, theta: 0 }
  );
  ctx.drawImage.mockClear();
  effect.draw(ctx, effect.startedAt + 970);
  expect(ctx.drawImage.mock.calls.map(([, x, y]) => [x, y])).toEqual([
    [923, 100],
    [923, 200],
    [923, 300],
    [923, 400],
  ]);

  function expectFusedSprite(now) {
    ctx.drawImage.mockClear();
    effect.draw(ctx, now);
    expect(ctx.drawImage).toHaveBeenCalledOnce();
    expect(ctx.drawImage.mock.lastCall.slice(1, 5)).toEqual([710, 0, 71, 100]);
  }

  ctx.fillRect.mockClear();
  expectFusedSprite(effect.startedAt + 976);
  expect(ctx.fillRect).toHaveBeenCalledBefore(ctx.drawImage);
  for (const phase of ['hover', 'discard', 'slam']) {
    effect.setPhase(phase);
    expectFusedSprite(effect.startedAt);
  }

  const mimic = cards.find(
    card => card.type === 'mimic' && card.color === 'blue'
  );
  mimic.draw(true, 0, 0, { rank: 7, progress: 0.5 });
  expect(ctx.rect).toHaveBeenCalledTimes(281);
  const revealedTiles = ctx.rect.mock.calls.slice(141);
  expect(revealedTiles).toHaveLength(140);
  expect(
    revealedTiles.every(
      ([, , width, height]) => (width === 5 || width === 6) && height === 5
    )
  ).toBe(true);
  expect(ctx.drawImage.mock.lastCall.slice(1, 5)).toEqual([
    7 * 71,
    200,
    71,
    100,
  ]);

  ctx.rect.mockClear();
  mimic.draw(true, 0, 0, { rank: 7, progress: 1 });
  expect(ctx.rect).not.toHaveBeenCalled();
  expect(ctx.drawImage.mock.lastCall.slice(1, 5)).toEqual([
    7 * 71,
    200,
    71,
    100,
  ]);

  vi.stubGlobal('localStorage', { getItem: () => 'true' });
  loadColorblindMode();
  try {
    ctx.drawImage.mockClear();
    ctx.fillText.mockClear();
    mimic.draw(false);
    mimic.draw(true, 0, 0, { rank: 7, progress: 0.5 });
    drawCardPreview(
      ctx,
      cards.find(card => card.color === 'red')
    );
    effect.draw(ctx, effect.startedAt);
    expect(ctx.drawImage).toHaveBeenCalledTimes(5);
    for (const [image] of ctx.drawImage.mock.calls)
      expect(image.src).toMatch(/\/echo-cards-color-blind\.png$/);
    expect(ctx.fillText).not.toHaveBeenCalled();
  } finally {
    vi.stubGlobal('localStorage', undefined);
    loadColorblindMode();
  }
  mimic.draw(true);
  expect(ctx.drawImage.mock.lastCall[0].src).toMatch(/\/echo-cards\.png$/);
});
