import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { Card } from '../src/components/card.js';
import { Deck } from '../src/components/deck.js';
import { loadGameArt } from '../src/display.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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

test('draws the new card faces from the matching cells of the shipped sheet', async () => {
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
    save: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
    restore: vi.fn(),
  };
  vi.stubGlobal('document', {
    getElementById: () => ({ getContext: () => ctx }),
  });
  await loadGameArt();
  const cards = new Deck().drawPile.cards;

  function expectCell(type, color, column, row) {
    const card = cards.find(next => next.type === type && next.color === color);
    card.draw(true);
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
  }
  for (const [index, type] of [
    'sequence',
    'battle',
    'refresh',
    'draw7',
  ].entries()) {
    expectCell(type, 'all', index + 4, 0);
  }
});
