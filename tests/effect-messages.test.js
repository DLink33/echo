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
    messages.show('Next effect');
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
      text: 'Next effect',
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
