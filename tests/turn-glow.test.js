import { expect, test } from 'vitest';
import { TurnGlow } from '../src/display.js';

const bottom = { pos: { theta: 0 } };
const right = { pos: { theta: -90 } };
const left = { pos: { theta: 90 } };

test('travels through the corner and pulses after reaching the next seat', () => {
  const glow = new TurnGlow();
  glow.moveTo(bottom, 0);
  const beforePass = glow.frameAt(1200);
  expect(beforePass.opacity).toBeCloseTo(0.84);

  glow.moveTo(right, 1200);
  expect(glow.frameAt(1200)).toEqual(beforePass);
  expect(glow.frameAt(1435).angle).toBeCloseTo(Math.PI / 4);
  expect(glow.frameAt(1670)).toEqual({ angle: 0, opacity: 1 });
  expect(glow.frameAt(2870).opacity).toBeCloseTo(0.84);
});

test('keeps traveling in turn order when a new turn interrupts the glow', () => {
  const glow = new TurnGlow();
  glow.moveTo(left, 0);
  glow.moveTo(bottom, 1000);
  expect(glow.frameAt(1235).angle).toBeCloseTo((Math.PI * 3) / 4);

  const beforePass = glow.frameAt(1235);
  glow.moveTo(right, 1235);
  expect(glow.frameAt(1235)).toEqual(beforePass);
  expect(glow.frameAt(2000).angle).toBeCloseTo(0);
});
