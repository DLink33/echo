import { afterEach, expect, test, vi } from 'vitest';

const setup = vi.hoisted(() => ({
  drawBg: vi.fn(),
  clearCanvas: vi.fn(),
  loadGameArt: vi.fn(),
  drawCardPreview: vi.fn(),
  hitTest: vi.fn((_card, x, y) => x === 190 && y === 250),
  run: vi.fn(),
  stop: vi.fn(),
  draw: vi.fn(),
  shuffle: vi.fn(),
  deal: vi.fn(),
  setDifficulty: vi.fn(),
}));

vi.mock('../src/display.js', async importOriginal => ({
  ...(await importOriginal()),
  drawBg: setup.drawBg,
  clearCanvas: setup.clearCanvas,
  loadGameArt: setup.loadGameArt,
  drawCardPreview: setup.drawCardPreview,
  cardContainsPoint: setup.hitTest,
}));

vi.mock('../src/components/game.js', async importOriginal => {
  const { boardPoint } = await importOriginal();
  return {
    boardPoint,
    Game: class {
      constructor(_test, { numPlayers }) {
        this.echo = {
          players: Array.from({ length: numPlayers }, (_, index) => ({
            name: `Player ${index + 1}`,
          })),
          deck: { drawPile: { cards: [{}] } },
        };
      }
      effectMessages = { isPlaying: false };
      run = setup.run;
      stop = setup.stop;
      draw = setup.draw;
      shuffleDeck = setup.shuffle;
      deal = setup.deal;
      setPlayerDifficulty = setup.setDifficulty;
    },
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.resetModules();
  vi.unstubAllGlobals();
});

function element(properties = {}) {
  const node = Object.assign(new EventTarget(), {
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
    focus: vi.fn(),
    setAttribute() {},
    click() {
      this.dispatchEvent(new Event('click'));
    },
    ...properties,
  });
  Object.defineProperty(node, 'childElementCount', {
    get: () => node.children.length,
  });
  return node;
}

async function loadMenu() {
  const canvas = element({
    width: 500,
    height: 500,
    clientWidth: 250,
    clientHeight: 250,
    style: {},
  });
  const button = element({ disabled: true, focus: vi.fn() });
  const status = {};
  const menu = element();
  const winActions = element({ hidden: true });
  const winner = element({ hidden: true });
  const newGame = element();
  const exit = element();
  const opponents = element({ value: '2' });
  const difficulty = element({ value: 'hard' });
  const helpButton = element();
  const dialog = element({
    showModal: vi.fn(function () {
      this.open = true;
    }),
    close() {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
    open: false,
  });
  const guide = element();
  const elements = {
    '#display': canvas,
    '#game-menu': menu,
    '#start-button': button,
    '#new-game': newGame,
    '#exit-game': exit,
    '#win-actions': winActions,
    '#winner-message': winner,
    '#opponent-difficulty': difficulty,
    '#opponent-count': opponents,
    '#help-button': helpButton,
    '#help-dialog': dialog,
    '#help-cards': guide,
    '#game-status-text': status,
    '#wild-color-status': {},
  };
  const ctx = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    fillRect() {},
    fillText() {},
  };
  const document = element({
    querySelector: selector => elements[selector],
    createElement: () => element({ getContext: () => ctx }),
  });
  const frames = [];
  const window = {};
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  vi.stubGlobal('requestAnimationFrame', callback => frames.push(callback));
  let finishShuffle;
  setup.shuffle.mockImplementation(
    () => new Promise(resolve => (finishShuffle = resolve))
  );
  const click = (offsetX, offsetY) =>
    canvas.dispatchEvent(
      Object.assign(new Event('click'), { offsetX, offsetY })
    );
  const enter = () =>
    document.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), {
        key: 'Enter',
      })
    );

  await import('../src/index.js');
  return {
    button,
    status,
    menu,
    winActions,
    winner,
    newGame,
    exit,
    opponents,
    difficulty,
    helpButton,
    dialog,
    guide,
    window,
    frames,
    click,
    enter,
    finishShuffle: () => finishShuffle(true),
  };
}

test.each(['Start', 'Enter'])(
  '%s uses the menu settings, reveals the stack, and waits for a draw-pile click',
  async input => {
    const {
      button,
      menu,
      status,
      window,
      frames,
      click,
      enter,
      finishShuffle,
    } = await loadMenu();
    expect(setup.drawBg).toHaveBeenCalledOnce();
    expect(setup.run).not.toHaveBeenCalled();
    expect(button.disabled).toBe(false);
    click(95, 125);
    expect(setup.deal).not.toHaveBeenCalled();

    if (input === 'Start') button.click();
    else enter();
    expect(menu.hidden).toBe(true);
    expect(window.game.echo.players).toHaveLength(3);
    expect(setup.setDifficulty.mock.calls).toEqual([
      [1, 'hard'],
      [2, 'hard'],
    ]);
    expect(setup.run).toHaveBeenCalledOnce();
    expect(setup.draw).toHaveBeenCalledOnce();
    expect(setup.shuffle).not.toHaveBeenCalled();
    frames.shift()();
    expect(setup.shuffle).not.toHaveBeenCalled();
    frames.shift()();
    await Promise.resolve();
    expect(setup.shuffle).toHaveBeenCalledOnce();

    click(95, 125);
    expect(window.game.readyToDeal).toBe(false);
    expect(setup.deal).not.toHaveBeenCalled();
    finishShuffle();
    await Promise.resolve();
    expect(window.game.readyToDeal).toBe(true);
    expect(status.textContent).toBe('Click the draw pile to deal.');

    enter();
    click(200, 125);
    expect(setup.deal).not.toHaveBeenCalled();
    click(95, 125);
    click(95, 125);
    expect(window.game.readyToDeal).toBe(false);
    expect(setup.deal).toHaveBeenCalledOnce();
  }
);

test('the winner menu starts a fresh configured game or returns to Start', async () => {
  const {
    button,
    menu,
    winActions,
    winner,
    newGame,
    exit,
    opponents,
    difficulty,
    window,
    frames,
  } = await loadMenu();
  button.click();
  const firstGame = window.game;
  firstGame.echo.winner = firstGame.echo.players[0];
  firstGame.effectMessages.isPlaying = true;
  firstGame.onTurnChange();
  expect(menu.hidden).toBe(true);
  firstGame.effectMessages.isPlaying = false;
  frames.pop()();
  expect(winner.textContent).toBe('PLAYER 1 WINS!');
  expect(menu.hidden).toBe(false);
  expect(winActions.hidden).toBe(false);
  expect(button.hidden).toBe(true);

  opponents.value = '1';
  difficulty.value = 'medium';
  newGame.click();
  const secondGame = window.game;
  expect(secondGame).not.toBe(firstGame);
  expect(secondGame.echo.players).toHaveLength(2);
  expect(setup.setDifficulty).toHaveBeenLastCalledWith(1, 'medium');
  expect(setup.stop).toHaveBeenCalledOnce();
  expect(menu.hidden).toBe(true);

  secondGame.echo.winner = secondGame.echo.players[1];
  secondGame.onTurnChange();
  expect(winner.textContent).toBe('PLAYER 2 WINS!');
  exit.click();
  expect(window.game).toBeNull();
  expect(winner.hidden).toBe(true);
  expect(winActions.hidden).toBe(true);
  expect(button.hidden).toBe(false);
  expect(menu.hidden).toBe(false);
  expect(setup.clearCanvas).toHaveBeenCalledOnce();
  expect(setup.drawBg).toHaveBeenCalledTimes(2);
});

test('Help uses color-neutral rules and cycles each colored card preview while open', async () => {
  vi.useFakeTimers();
  const { helpButton, dialog, guide } = await loadMenu();
  helpButton.click();
  expect(dialog.showModal).toHaveBeenCalledOnce();
  const names = guide.children.map(
    row => row.children[1].children[0].textContent
  );
  expect(names).toHaveLength(19);
  expect(new Set(names).size).toBe(19);
  expect(names).toEqual(
    expect.arrayContaining([
      'Number cards (0–9)',
      'Color Sequence',
      'Echo Sequence',
      'Shield',
      'Echo Shield',
      'Trap',
      'Echo Bomb',
    ])
  );
  expect(setup.drawCardPreview).toHaveBeenCalledTimes(19);
  expect(
    guide.children.every(row => row.children[1].children[1].textContent)
  ).toBe(true);
  for (const row of guide.children) {
    for (const text of row.children[1].children)
      expect(text.textContent).not.toMatch(/\b(red|blue|green|yellow)\b/i);
  }

  const previews = () =>
    setup.drawCardPreview.mock.calls.map(([, card]) => card);
  const initialColors = previews()
    .filter(card => card.color !== 'all')
    .map(card => card.color);
  expect(new Set(initialColors)).toEqual(
    new Set(['red', 'blue', 'green', 'yellow'])
  );
  vi.advanceTimersByTime(4200);
  for (const type of ['number', 'skip', 'sequence', 'shield', 'mimic']) {
    const colors = previews()
      .filter(card => card.type === type && card.color !== 'all')
      .map(card => card.color);
    expect(colors).toHaveLength(4);
    expect(new Set(colors)).toEqual(
      new Set(['red', 'blue', 'green', 'yellow'])
    );
  }
  expect(previews().filter(card => card.type === 'wild4')).toHaveLength(1);
  expect(previews().filter(card => card.type === 'echoBomb')).toHaveLength(1);
  dialog.close();
  const closedCount = previews().length;
  vi.advanceTimersByTime(2800);
  expect(previews()).toHaveLength(closedCount);
  helpButton.click();
  expect(guide.children).toHaveLength(19);
  dialog.close();
});
