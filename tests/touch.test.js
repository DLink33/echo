import { afterEach, expect, test, vi } from 'vitest';
import { bindTouch, TouchHand } from '../src/components/touch.js';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each([12, 15, 30, 52])(
  'scrolls a crowded %i-card hand without changing order',
  count => {
    const hand = new TouchHand();
    const cards = Array.from({ length: count }, (_, id) => ({
      id,
      pos: {},
      transform: {},
    }));
    const order = cards.slice();
    hand.layout(count);
    expect(hand.limit).toBeGreaterThan(0);
    hand.reveal(cards.at(-1), cards);
    expect(hand.offset).toBe(hand.limit);
    expect(cards.at(-1).pos.x).toBeLessThan(465);
    hand.scrollTo(-500, cards);
    expect(hand.offset).toBe(0);
    expect(cards).toEqual(order);
    hand.layout(11);
    expect(hand.limit).toBe(0);
  }
);

test.each([0, 1, 7, 11])('keeps the normal layout for %i cards', count => {
  const hand = new TouchHand();
  hand.layout(count);
  expect(hand.limit).toBe(0);
});

test('only a short, uninterrupted tap reaches the board once', () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('window', new EventTarget());
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 344,
    clientHeight: 344,
    setPointerCapture: vi.fn(),
  });
  const player = { isUser: true, hand: { cards: [] } };
  const game = {
    canvas,
    echo: { players: [player] },
    handleBoardClick: vi.fn(),
    cardHelp: { inspect: vi.fn() },
    setHoveredCard: vi.fn(),
  };
  const stop = bindTouch(game);
  const nativeTouchStart = () => new Event('touchstart', { cancelable: true });
  expect(canvas.dispatchEvent(nativeTouchStart())).toBe(false);
  expect(globalThis.document.dispatchEvent(nativeTouchStart())).toBe(true);
  const send = (type, x = 80) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type), {
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
        clientX: x,
        clientY: 300,
        offsetY: 300,
      })
    );
  for (const interrupt of [
    () => send('pointercancel'),
    () => send('lostpointercapture'),
    () => globalThis.window.dispatchEvent(new Event('resize')),
    () => send('pointermove', 170),
    () => vi.advanceTimersByTime(500),
    () => {
      game.forcedDraw = {};
    },
  ]) {
    send('pointerdown');
    interrupt();
    send('pointerup');
  }
  expect(game.cardHelp.inspect).toHaveBeenCalledOnce();
  expect(game.handleBoardClick).not.toHaveBeenCalled();
  globalThis.document.addEventListener('click', game.handleBoardClick);
  send('pointerdown');
  send('pointerup');
  globalThis.document.dispatchEvent(
    Object.assign(new Event('click'), { detail: 1, pointerType: 'touch' })
  );
  expect(game.handleBoardClick).toHaveBeenCalledOnce();
  stop();
  expect(canvas.dispatchEvent(nativeTouchStart())).toBe(true);
  send('pointerdown');
  send('pointerup');
  expect(game.handleBoardClick).toHaveBeenCalledOnce();
});
