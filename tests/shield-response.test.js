import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { showShieldResponse } from '../src/components/shield-response.js';

function testDocument() {
  class Element extends EventTarget {
    children = [];
    style = {};
    attributes = new Map();
    isConnected = false;
    offsetWidth = 100;
    offsetHeight = 70;

    setAttribute(key, value) {
      this.attributes.set(key, value);
    }
    append(...children) {
      this.children.push(...children);
    }
    contains(child) {
      return child === this || this.children.some(node => node.contains(child));
    }
    remove() {
      page.body.children = page.body.children.filter(node => node !== this);
      this.isConnected = false;
    }
    focus() {
      page.activeElement = this;
    }
    click() {
      this.dispatchEvent(new Event('click'));
    }
  }
  const body = new Element();
  body.isConnected = true;
  const page = {
    body,
    activeElement: body,
    createElement: () => new Element(),
  };
  return page;
}

const canvas = {
  width: 500,
  height: 500,
  clientWidth: 500,
  clientHeight: 500,
  clientTop: 0,
  clientLeft: 0,
  getBoundingClientRect: () => ({ left: 0, top: 0 }),
};
const red = { color: 'red', pos: { x: 180, y: 420 } };
const echo = { color: 'all', pos: { x: 250, y: 420 } };
let dom;

beforeEach(() => {
  dom = testDocument();
  vi.stubGlobal('document', dom);
  vi.stubGlobal('window', { innerWidth: 600 });
});
afterEach(() => vi.unstubAllGlobals());

test('the inline controls can switch Shields and accept the selected one', async () => {
  const signal = new AbortController().signal;
  const response = showShieldResponse(canvas, [red, echo], 'Reverse', signal);
  const [group] = dom.body.children;
  const [accept, decline, alternate] = group.children;

  expect(group.attributes.get('role')).toBe('group');
  expect(accept.attributes.get('aria-label')).toBe(
    'Block Reverse with red Shield'
  );
  expect(decline.attributes.get('aria-label')).toBe('Accept Reverse');
  expect(response.card).toBe(red);
  expect(dom.activeElement).toBe(accept);

  alternate.click();
  expect(response.card).toBe(echo);
  expect(accept.attributes.get('aria-label')).toBe(
    'Block Reverse with Echo Shield'
  );
  response.position(68);
  expect(group.style.left).toBe('250px');
  expect(group.style.top).toBe('310px');
  accept.click();

  expect(await response.choice).toBe(echo);
  expect(dom.body.children).toHaveLength(0);
  expect(dom.activeElement).toBe(dom.body);
});

test('the Shield controls stay within an offset canvas near the edge', () => {
  const controller = new AbortController();
  const offsetCanvas = {
    ...canvas,
    getBoundingClientRect: () => ({ left: 80, top: 110 }),
  };
  const edge = { ...red, pos: { x: 490, y: 30 } };
  const response = showShieldResponse(
    offsetCanvas,
    [edge],
    'Skip',
    controller.signal
  );
  const [group] = dom.body.children;
  response.position(68);
  expect(group.style.left).toBe('526px');
  expect(group.style.top).toBe('114px');
  controller.abort();
});

test('the inline controls cycle through both Shields and a colored Echo', async () => {
  const coloredEcho = { ...red, type: 'echo' };
  const signal = new AbortController().signal;
  const response = showShieldResponse(
    canvas,
    [red, echo, coloredEcho],
    'Skip',
    signal
  );
  const [accept, , alternate] = dom.body.children[0].children;

  alternate.click();
  alternate.click();
  expect(response.card).toBe(coloredEcho);
  expect(accept.attributes.get('aria-label')).toBe(
    'Block Skip with red Echo (replay Shield)'
  );
  alternate.click();
  expect(response.card).toBe(red);
  alternate.click();
  alternate.click();
  accept.click();
  expect(await response.choice).toBe(coloredEcho);
});

test.each(['decline', 'next play', 'reset'])(
  'the shield controls clear on %s',
  async action => {
    const controller = new AbortController();
    const response = showShieldResponse(
      canvas,
      [red],
      'Skip',
      controller.signal
    );
    if (action === 'decline') dom.body.children[0].children[1].click();
    else if (action === 'next play') response.dismiss();
    else controller.abort();

    expect(await response.choice).toBeNull();
    expect(dom.body.children).toHaveLength(0);
  }
);
