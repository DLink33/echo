import { afterEach, expect, test, vi } from 'vitest';
import { chooseMimicRank } from '../src/components/mimic-number-pad.js';

afterEach(() => vi.unstubAllGlobals());

test('the Mimic number pad follows the canvas and accepts only legal digits', async () => {
  const viewport = new EventTarget();
  let bounds = { left: 120, top: 50, width: 508, height: 508 };
  const canvas = { getBoundingClientRect: vi.fn(() => bounds) };
  const properties = new Map();
  const dialog = Object.assign(new EventTarget(), {
    style: { setProperty: (name, value) => properties.set(name, value) },
    returnValue: '',
    setAttribute() {},
    showModal() {},
    append(title, form) {
      this.form = form;
    },
    close(value = '') {
      this.returnValue = value;
      this.dispatchEvent(new Event('close'));
    },
    remove: vi.fn(),
  });
  vi.stubGlobal('window', viewport);
  vi.stubGlobal('document', {
    getElementById: id => (id === 'display' ? canvas : null),
    body: { append() {} },
    createElement(tag) {
      if (tag === 'dialog') return dialog;
      return {
        children: [],
        append(...children) {
          this.children.push(...children);
        },
        click() {
          dialog.close(this.value);
        },
      };
    },
  });
  const press = key => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
      key,
    });
    return dialog.dispatchEvent(event);
  };

  const selection = chooseMimicRank([2, 0], new AbortController().signal);
  expect(properties.get('--canvas-center-x')).toBe('374px');
  expect(properties.get('--canvas-center-y')).toBe('304px');
  bounds = { left: 22, top: 180, width: 340, height: 340 };
  viewport.dispatchEvent(new Event('resize'));
  expect(properties.get('--canvas-center-x')).toBe('192px');
  expect(properties.get('--canvas-center-y')).toBe('350px');
  bounds.top -= 100;
  viewport.dispatchEvent(new Event('scroll'));
  expect(properties.get('--canvas-center-y')).toBe('250px');
  const [keys, cancel] = dialog.form.children;
  expect(keys.children.map(button => button.textContent)).toEqual(['2', '0']);
  expect(cancel.textContent).toBe('Cancel');
  expect(press('1')).toBe(true);
  expect(dialog.returnValue).toBe('');
  expect(press('0')).toBe(false);
  expect(await selection).toBe(0);
  expect(dialog.remove).toHaveBeenCalledOnce();
  canvas.getBoundingClientRect.mockClear();
  viewport.dispatchEvent(new Event('resize'));
  viewport.dispatchEvent(new Event('scroll'));
  expect(canvas.getBoundingClientRect).not.toHaveBeenCalled();
});
