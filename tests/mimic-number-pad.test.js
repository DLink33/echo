import { afterEach, expect, test, vi } from 'vitest';
import { chooseMimicRank } from '../src/components/mimic-number-pad.js';

afterEach(() => vi.unstubAllGlobals());

test('the Mimic number pad renders only legal ranks and accepts a legal digit', async () => {
  const dialog = Object.assign(new EventTarget(), {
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
  vi.stubGlobal('document', {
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
  const [keys, cancel] = dialog.form.children;
  expect(keys.children.map(button => button.textContent)).toEqual(['2', '0']);
  expect(cancel.textContent).toBe('Cancel');
  expect(press('1')).toBe(true);
  expect(dialog.returnValue).toBe('');
  expect(press('0')).toBe(false);
  expect(await selection).toBe(0);
  expect(dialog.remove).toHaveBeenCalledOnce();
});
