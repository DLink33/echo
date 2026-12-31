import { afterEach, expect, test, vi } from 'vitest';
import { chooseWildColor } from '../src/components/wild-color-picker.js';
import { loadColorblindMode } from '../src/components/colorblind-mode.js';

afterEach(() => {
  vi.unstubAllGlobals();
  loadColorblindMode();
});

test.each([false, true])(
  'the color picker follows the canvas with colorblind art enabled: %s',
  async enabled => {
    let bounds = { left: 30, top: 60, width: 480, height: 480 };
    const canvas = { getBoundingClientRect: vi.fn(() => bounds) };
    const viewport = new EventTarget();
    const properties = new Map();
    const image = {};
    const dialog = Object.assign(new EventTarget(), {
      style: { setProperty: (name, value) => properties.set(name, value) },
      setAttribute() {},
      append() {},
      showModal: vi.fn(),
      close() {
        this.dispatchEvent(new Event('close'));
      },
      remove: vi.fn(),
    });
    vi.stubGlobal('window', viewport);
    vi.stubGlobal('localStorage', { getItem: () => String(enabled) });
    loadColorblindMode();
    vi.stubGlobal('document', {
      getElementById: () => canvas,
      createElement(tag) {
        if (tag === 'dialog') return dialog;
        return tag === 'img' ? image : { append() {}, setAttribute() {} };
      },
      body: { append() {} },
    });

    const selection = chooseWildColor(new AbortController().signal);
    expect(new URL(image.src).pathname.split('/').at(-1)).toBe(
      enabled ? 'echo-color-select-color-blind.png' : 'echo-color-select.png'
    );
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(properties.get('--canvas-center-x')).toBe('270px');
    expect(properties.get('--canvas-center-y')).toBe('300px');
    expect(properties.get('--canvas-width')).toBe('480px');

    bounds = { left: 12, top: 60, width: 300, height: 300 };
    viewport.dispatchEvent(new Event('resize'));
    expect(properties.get('--canvas-center-x')).toBe('162px');
    expect(properties.get('--canvas-center-y')).toBe('210px');
    expect(properties.get('--canvas-width')).toBe('300px');

    bounds = { ...bounds, top: 10 };
    viewport.dispatchEvent(new Event('scroll'));
    expect(properties.get('--canvas-center-y')).toBe('160px');

    dialog.returnValue = 'blue';
    dialog.close();
    expect(await selection).toBe('blue');
    expect(dialog.remove).toHaveBeenCalledOnce();
    canvas.getBoundingClientRect.mockClear();
    viewport.dispatchEvent(new Event('resize'));
    viewport.dispatchEvent(new Event('scroll'));
    expect(canvas.getBoundingClientRect).not.toHaveBeenCalled();
  }
);
