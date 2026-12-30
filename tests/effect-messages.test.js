import { afterEach, expect, test, vi } from 'vitest';
import { EffectMessages } from '../src/components/effect-messages.js';

afterEach(() => vi.unstubAllGlobals());

test.each([false, true])(
  'messages start at center, fade, and play in order with reduced motion = %s',
  reduced => {
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    const messages = new EffectMessages();
    const frames = [];
    const ctx = {
      canvas: { width: 600, height: 400 },
      globalAlpha: 1,
      save() {},
      restore() {
        this.globalAlpha = 1;
      },
      strokeText() {},
      fillText(text, x, y) {
        frames.push({ text, x, y, alpha: this.globalAlpha });
      },
    };

    messages.show('BLOCKED');
    messages.show('DRAW 4');
    messages.draw(ctx, 0);
    messages.draw(ctx, 800);
    expect(frames[0]).toEqual({ text: 'BLOCKED', x: 300, y: 200, alpha: 1 });
    expect(frames[1].text).toBe('BLOCKED');
    if (reduced) expect(frames[1].y).toBe(200);
    else expect(frames[1].y).toBeLessThan(200);
    expect(frames[1].alpha).toBeGreaterThan(0);
    expect(frames[1].alpha).toBeLessThan(1);

    messages.draw(ctx, 1500);
    messages.draw(ctx, 1516);
    expect(frames.at(-1)).toEqual({
      text: 'DRAW 4',
      x: 300,
      y: 200,
      alpha: 1,
    });
    messages.clear();
    const count = frames.length;
    messages.draw(ctx, 1532);
    expect(frames).toHaveLength(count);
  }
);

function recordingContext() {
  return {
    canvas: { width: 600, height: 400 },
    globalAlpha: 1,
    save() {},
    restore() {},
    translate: vi.fn(),
    scale: vi.fn(),
    strokeText() {},
    fillText: vi.fn(),
    fillRect() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: () => ({ width: 24 }),
  };
}

test('Reverse mirrors every letter and flips them upright in reading order', () => {
  const ctx = recordingContext();
  const messages = new EffectMessages();
  messages.show('REVERSED', { motion: 'reverse' });

  const sample = now => {
    ctx.scale.mockClear();
    messages.draw(ctx, now);
    return ctx.scale.mock.calls.slice(1).map(([horizontal]) => horizontal);
  };
  expect(sample(0)).toEqual(Array(8).fill(-1));
  const halfway = sample(375);
  expect(halfway[0]).toBe(1);
  expect(halfway[3]).toBeGreaterThan(0);
  expect(halfway[5]).toBeLessThan(0);
  expect(halfway[7]).toBe(-1);
  expect(sample(800)).toEqual(Array(8).fill(1));
});

test.each([false, true])(
  'victory holds at center with reduced motion = %s',
  reduced => {
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    const ctx = recordingContext();
    const messages = new EffectMessages();
    const text = 'PLAYER 2 WINS!';
    messages.show(text, { motion: 'victory', duration: 3500 });

    messages.draw(ctx, 0);
    const startingFont = ctx.font;
    messages.draw(ctx, 500);
    if (reduced) expect(ctx.font).toBe(startingFont);
    else expect(ctx.font).not.toBe(startingFont);
    const settledFont = ctx.font;
    messages.draw(ctx, 3000);
    expect(ctx.font).toBe(settledFont);
    expect(ctx.fillText.mock.calls).toEqual(
      Array(3).fill([text, 300, 200, 504])
    );
    expect(messages.isPlaying).toBe(true);
    messages.draw(ctx, 3500);
    expect(messages.isPlaying).toBe(false);
  }
);

test('Skip travels right across three contacts with smaller bounces each time', () => {
  const ctx = recordingContext();
  const messages = new EffectMessages();
  messages.show('SKIPPED', { motion: 'skip' });

  const positions = [0, 0.33, 0.455, 0.58, 0.67, 0.76, 0.99].map(progress => {
    messages.draw(ctx, 1200 * progress);
    const [, x, y] = ctx.fillText.mock.calls.at(-1);
    return { x, y };
  });
  const [entry, first, firstBounce, second, secondBounce, third, exit] =
    positions;
  expect(positions.map(({ x }) => x)).toEqual(
    positions.map(({ x }) => x).sort((a, b) => a - b)
  );
  expect(entry.x).toBeLessThan(0);
  expect(exit.x).toBeGreaterThan(ctx.canvas.width);
  expect([first.y, second.y, third.y]).toEqual([200, 200, 200]);
  expect(firstBounce.y).toBeLessThan(secondBounce.y);
  expect(secondBounce.y).toBeLessThan(third.y);
  expect(exit.y).toBeLessThan(third.y);
});

test.each([
  'reverse',
  'skip',
  'echo',
  'sequence',
  'impact',
  'pulse',
  'refresh',
  'battle',
  'hop',
])('reduced motion presents %s as stationary, untransformed text', motion => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const ctx = recordingContext();
  const messages = new EffectMessages();
  messages.show('ACTION', { motion });
  messages.draw(ctx, 0);
  messages.draw(ctx, 600);
  expect(ctx.fillText.mock.calls).toEqual([
    ['ACTION', 300, 200, 540],
    ['ACTION', 300, 200, 540],
  ]);
  expect(ctx.translate).not.toHaveBeenCalled();
  expect(ctx.scale).not.toHaveBeenCalled();
});
