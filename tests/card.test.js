import { expect, test } from 'vitest';
import { Card } from '../src/components/card.js';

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
