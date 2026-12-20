import { afterEach, expect, test, vi } from 'vitest';
import { Game } from '../src/components/game.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each(['batch', 'round-robin'])(
  'draws arrivals in front and layers the sorted hand by slot after a %s deal',
  async dealMethod => {
    vi.useFakeTimers();
    vi.stubGlobal('document', {
      getElementById: () => ({ width: 500, height: 500 }),
    });

    const game = new Game(true, {
      numPlayers: 1,
      handSize: 10,
      dealMethod,
      dealDuration: 80,
    });
    const { cards } = game.echo.players[0].hand;

    await vi.advanceTimersByTimeAsync(80);
    expect(cards).toHaveLength(2);
    expect(String(game.actors.at(-1))).toBe('green 2');

    await vi.runAllTimersAsync();
    await game.dealFinished;

    const paintedHand = game.actors.filter(card => cards.includes(card));
    expect(cards).toHaveLength(10);
    expect(String(cards.at(-1))).toBe('green 3');
    expect(paintedHand.map(String)).toEqual(cards.map(String));
  }
);
