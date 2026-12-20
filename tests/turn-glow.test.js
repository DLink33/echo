import { expect, test } from 'vitest';
import { TurnGlow } from '../src/display.js';

const bottom = { pos: { theta: 0 } };
const right = { pos: { theta: -90 } };
const left = { pos: { theta: 90 } };

test('travels through the corner and pulses after reaching the next seat', () => {
  const glow = new TurnGlow();
  glow.moveTo(bottom, 0);
  const beforePass = glow.frameAt(1200);
  expect(beforePass.opacity).toBeCloseTo(0.92);

  glow.moveTo(right, 1200);
  const arrival = 1200 + glow.transition.duration;
  expect(glow.frameAt(1200)).toEqual(beforePass);
  expect(glow.frameAt((1200 + arrival) / 2).angle).toBeCloseTo(Math.PI / 4);
  expect(glow.frameAt(arrival + 1).angle).toBe(0);
  expect(glow.frameAt(arrival + 1).opacity).toBeCloseTo(1);
  expect(glow.frameAt(arrival + 1200).opacity).toBeCloseTo(0.92);
});

test('keeps traveling in turn order when a new turn interrupts the glow', () => {
  const glow = new TurnGlow();
  glow.moveTo(left, 0);
  glow.moveTo(bottom, 1000);
  const midpoint = 1000 + glow.transition.duration / 2;
  expect(glow.frameAt(midpoint).angle).toBeCloseTo((Math.PI * 3) / 4);

  const beforePass = glow.frameAt(midpoint);
  glow.moveTo(right, midpoint);
  const arrival = midpoint + glow.transition.duration;
  expect(glow.frameAt(midpoint)).toEqual(beforePass);
  expect(glow.frameAt(arrival - 1).angle).toBeGreaterThan(0);
  expect(glow.frameAt(arrival + 1).angle).toBe(0);
});

test('travels clockwise when the turn order is reversed', () => {
  const glow = new TurnGlow();
  glow.moveTo(bottom, 0);
  glow.moveTo(left, 1200, true);
  const midpoint = 1200 + glow.transition.duration / 2;
  expect(glow.frameAt(midpoint).angle).toBeCloseTo((Math.PI * 3) / 4);
  expect(glow.frameAt(1200 + glow.transition.duration).angle).toBe(Math.PI);
});
