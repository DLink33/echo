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
  expect(glow.frameAt(1388).angle).toBeCloseTo(Math.PI / 4);
  expect(glow.frameAt(1576)).toEqual({ angle: 0, opacity: 1 });
  expect(glow.frameAt(2776).opacity).toBeCloseTo(0.84);
});

test('keeps traveling in turn order when a new turn interrupts the glow', () => {
  const glow = new TurnGlow();
  glow.moveTo(left, 0);
  glow.moveTo(bottom, 1000);
  expect(glow.frameAt(1188).angle).toBeCloseTo((Math.PI * 3) / 4);

  const beforePass = glow.frameAt(1188);
  glow.moveTo(right, 1188);
  expect(glow.frameAt(1188)).toEqual(beforePass);
  expect(glow.frameAt(1623).angle).toBeGreaterThan(0);
  expect(glow.frameAt(1624).angle).toBe(0);
});
