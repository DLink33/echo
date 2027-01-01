import { afterEach, expect, test, vi } from 'vitest';
import { EffectMessages } from '../src/components/effect-messages.js';
import {
  EchoPreferences,
  normalizePreferences,
} from '../src/components/echo-preferences.js';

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
  const { Game, boardPoint } = await importOriginal();
  return {
    boardPoint,
    Game: class {
      constructor(_test, { numPlayers, slowPlay }) {
        this.slowPlay = slowPlay;
        const angles = { 2: [0, 180], 3: [0, -90, 90], 4: [0, -90, 180, 90] };
        this.echo = {
          players: Array.from({ length: numPlayers }, (_, index) => ({
            name: `Player ${index + 1}`,
            pos: { theta: angles[numPlayers][index] },
          })),
          deck: { drawPile: { cards: [{}] } },
        };
      }
      effectMessages = new EffectMessages();
      announceRoundWinner = Game.prototype.announceRoundWinner;
      showEffect = Game.prototype.showEffect;
      isPaused = false;
      run = setup.run;
      stop = setup.stop;
      draw = setup.draw;
      shuffleDeck = setup.shuffle;
      deal = setup.deal;
      setPlayerDifficulty = setup.setDifficulty;
      resetDeck(options) {
        this.roundId = options.roundId;
      }
      setPaused(paused) {
        this.isPaused = paused;
      }
      win(
        winnerSeat,
        reason = 'empty-hand',
        hands = this.echo.players.map(() => [])
      ) {
        this.echo.winner = this.echo.players[winnerSeat];
        this.onRoundEnd({
          roundId: this.roundId,
          winnerSeat,
          reason,
          hands,
        });
      }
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
  let ownText = '';
  const attributes = new Map();
  const node = Object.assign(new EventTarget(), {
    children: [],
    append(...nodes) {
      for (const node of nodes) node.parentElement = this;
      this.children.push(...nodes);
    },
    focus: vi.fn(),
    reportValidity: () => true,
    replaceChildren(...nodes) {
      ownText = '';
      this.children = nodes;
    },
    setAttribute(name, value) {
      attributes.set(name, String(value));
    },
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
    click() {
      this.dispatchEvent(new Event('click'));
    },
  });
  Object.defineProperty(node, 'textContent', {
    get() {
      return ownText + this.children.map(node => node.textContent).join('');
    },
    set(text) {
      this.children = [];
      ownText = text;
    },
  });
  Object.assign(node, properties);
  Object.defineProperty(node, 'childElementCount', {
    get: () => node.children.length,
  });
  return node;
}

async function loadMenu(mode = 'quick') {
  const canvas = element({
    width: 500,
    height: 500,
    clientWidth: 250,
    clientHeight: 250,
    style: {},
  });
  const button = element({ disabled: true, setAttribute: vi.fn() });
  const options = element({ inert: true });
  const playOptions = element({ hidden: true });
  const soloPlay = element();
  const multiplayer = element();
  const status = {};
  const menu = element();
  const winActions = element({ hidden: true });
  const winner = element({ hidden: true });
  const newGame = element();
  const exit = element();
  const opponents = element({ value: '2' });
  const controls = element();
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
    '#seat-labels': element(),
    '#game-menu': menu,
    '#start-button': button,
    '#menu-options': options,
    '#play-options': playOptions,
    '#solo-play': soloPlay,
    '#multiplayer-play': multiplayer,
    '#multiplayer-screen': element({ hidden: true }),
    '#new-game': newGame,
    '#exit-game': exit,
    '#win-actions': winActions,
    '#winner-message': winner,
    '#opponent-personalities': controls,
    '#opponent-count': opponents,
    '#help-button': helpButton,
    '#help-dialog': dialog,
    '#help-rules': element(),
    '#help-title': element(),
    '#help-cards': guide,
    '#game-status-text': status,
    '#wild-color-status': {},
  };
  for (const id of [
    'game-mode',
    'settings-button',
    'settings-dialog',
    'how-to-play',
    'player-name-form',
    'preferred-name',
    'name-status',
    'sound-effects',
    'solo-slow-play',
    'settings-colorblind',
    'starting-points',
    'carryover-mode',
    'carryover-limit',
    'match-hud',
    'match-moves',
    'panel-toggle',
    'match-results',
    'pause-dialog',
    'pause-actions',
    'pause-message',
    'show-hands',
    'skip-match',
    'storage-warning',
    'elimination-settings',
    'carryover-setting',
    'restore-defaults',
    'lifetime-tickets',
    'ticket-reset-dialog',
    'ticket-reset-error',
    'reset-tickets',
    'cancel-ticket-reset',
    'confirm-ticket-reset',
    'round-label',
    'match-standings',
    'standings-head',
    'spectator-visibility',
    'results-title',
    'results-body',
    'results-actions',
    'pause-button',
    'sort-button',
    'play-back',
    'solo-back',
    'multiplayer-availability',
  ]) {
    elements['#' + id] = element({
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    });
  }
  const ctx = {
    canvas,
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    fillRect() {},
    fillText() {},
    strokeText() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  const document = element({
    querySelector: selector => elements[selector],
    createElement: tag => element({ tag, getContext: () => ctx }),
    createTextNode: textContent => ({ textContent }),
  });
  const frames = [];
  const window = {};
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  const storage = new Map([
    [
      'echo.preferences',
      JSON.stringify({
        mode,
        opponents: 2,
        difficulty: 'hard',
      }),
    ],
  ]);
  vi.stubGlobal('localStorage', {
    get length() {
      return storage.size;
    },
    key: index => [...storage.keys()][index],
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  });
  vi.stubGlobal('requestAnimationFrame', callback => frames.push(callback));
  let finishShuffle;
  setup.shuffle.mockImplementation(
    () => new Promise(resolve => (finishShuffle = resolve))
  );
  const click = (offsetX, offsetY) =>
    canvas.dispatchEvent(
      Object.assign(new Event('click'), { offsetX, offsetY })
    );
  const pressKey = (key, { target, repeat = false } = {}) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
      key,
      repeat,
    });
    if (target) Object.defineProperty(event, 'target', { value: target });
    return document.dispatchEvent(event);
  };
  const drawEffectFrame = time => {
    ctx.globalAlpha = 1;
    window.game.effectMessages.draw(ctx, time);
    frames.pop()();
  };

  await import('../src/index.js');
  return {
    button,
    options,
    playOptions,
    multiplayer,
    soloPlay,
    start() {
      if (options.inert) {
        button.click();
        soloPlay.click();
      }
      button.click();
    },
    status,
    menu,
    winActions,
    winner,
    newGame,
    exit,
    opponents,
    selectors: controls.children.map(label => label.children[1]),
    helpButton,
    dialog,
    guide,
    window,
    frames,
    click,
    enter: () => pressKey('Enter'),
    pressKey,
    drawEffectFrame,
    finishReveal() {
      drawEffectFrame(0);
      drawEffectFrame(2750);
    },
    finishShuffle: () => finishShuffle(true),
    elements,
    storage,
  };
}

test.each([
  ['easy', 'ethical'],
  ['medium', 'ethical'],
  ['hard', 'strategist'],
  ['bomb-hunter', 'demolition'],
  ['unknown', 'ethical'],
])('migrates saved %s opponents to %s', (difficulty, personality) => {
  expect(normalizePreferences({ difficulty }).personalities).toEqual(
    Array(3).fill(personality)
  );
});

test('Settings connects How to Play, saved switches and the Solo player name', async () => {
  vi.useFakeTimers();
  const {
    button,
    soloPlay,
    dialog,
    elements,
    storage,
    window,
    status,
    winner,
    finishReveal,
  } = await loadMenu();
  button.click();
  elements['#settings-button'].click();
  const settings = elements['#settings-dialog'];
  expect(settings.open).toBe(true);
  expect(elements['#sound-effects'].checked).toBe(false);
  const input = elements['#preferred-name'];
  const submit = () =>
    elements['#player-name-form'].dispatchEvent(
      new Event('submit', { cancelable: true })
    );
  input.value = 'CPU';
  expect(submit()).toBe(false);
  expect(elements['#name-status'].textContent).toMatch(/reserved/);
  input.value = '  River   9  ';
  submit();
  expect(input.value).toBe('River 9');
  expect(elements['#name-status'].textContent).toBe('Name saved.');
  for (const id of [
    '#sound-effects',
    '#solo-slow-play',
    '#settings-colorblind',
  ]) {
    const control = elements[id];
    control.checked = true;
    control.dispatchEvent(new Event('change'));
  }
  expect(storage.get('echo.colorblind')).toBe('true');
  elements['#how-to-play'].click();
  expect(dialog.open).toBe(true);
  dialog.close();
  expect(settings.open).toBe(true);
  expect(elements['#settings-colorblind'].checked).toBe(true);
  input.value = 'Unsaved';
  settings.close();
  elements['#settings-button'].click();
  expect(input.value).toBe('River 9');
  settings.close();
  soloPlay.click();
  button.click();
  expect(window.game.slowPlay).toBe(true);
  expect(window.game.echo.players[0].name).toBe('River 9');
  expect(elements['#match-standings'].children[0].children[0].textContent).toBe(
    'River 9'
  );
  expect(new EchoPreferences(vi.fn()).preferences).toMatchObject({
    preferredName: 'River 9',
    soundEffects: true,
    slowPlay: true,
  });
  window.game.win(0);
  expect(status.textContent).toBe('River 9 wins the round!');
  expect(window.game.effectMessages.has('RIVER 9 WINS!')).toBe(true);
  finishReveal();
  expect(winner.textContent).toBe('RIVER 9 WINS!');
});

test('Settings resets lifetime tickets only after confirmation', async () => {
  const { button, soloPlay, elements, storage } = await loadMenu();
  const badge = elements['#lifetime-tickets'];
  const settings = elements['#settings-dialog'];
  const dialog = elements['#ticket-reset-dialog'];
  const preference = storage.get('echo.preferences');
  expect(badge.hidden).toBe(true);
  storage.set('echo.tickets.previous-match', '12');
  storage.set('echo.online.name', 'Rook');

  button.click();
  expect(badge.hidden).toBe(false);
  expect(badge.textContent).toBe('12');
  soloPlay.click();
  expect(badge.hidden).toBe(false);
  expect(badge.textContent).toBe('12');
  elements['#solo-back'].click();
  elements['#settings-button'].click();
  elements['#reset-tickets'].click();
  expect(dialog.open).toBe(true);
  elements['#cancel-ticket-reset'].click();
  expect(dialog.open).toBe(false);
  expect(settings.open).toBe(true);
  expect(badge.textContent).toBe('12');
  expect(storage.get('echo.tickets.previous-match')).toBe('12');

  elements['#reset-tickets'].click();
  elements['#confirm-ticket-reset'].click();
  expect(dialog.open).toBe(false);
  expect(settings.open).toBe(true);
  expect(badge.textContent).toBe('0');
  expect(badge.hidden).toBe(true);
  expect(storage.has('echo.tickets.previous-match')).toBe(false);
  expect(storage.get('echo.preferences')).toBe(preference);
  expect(storage.get('echo.online.name')).toBe('Rook');
  settings.close();
  soloPlay.click();
  expect(badge.hidden).toBe(true);
});

test('an open Solo match credits only newly earned tickets after a reset', async () => {
  await loadMenu();
  const firstTab = new EchoPreferences(vi.fn());
  const otherTab = new EchoPreferences(vi.fn());
  firstTab.award('existing-match', 3);
  expect(otherTab.lifetimeTickets).toBe(3);
  expect(otherTab.resetLifetimeTickets()).toBe(true);
  expect(firstTab.lifetimeTickets).toBe(0);
  firstTab.award('existing-match', 4);
  expect(new EchoPreferences(vi.fn()).lifetimeTickets).toBe(1);
});

test('the panels button and B toggle the view without interrupting the match or log', async () => {
  const { start, elements, pressKey, window } = await loadMenu();
  const toggle = elements['#panel-toggle'];
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(pressKey('b')).toBe(true);
  start();
  const game = window.game;
  const [log] = elements['#match-moves'].children;
  log.open = true;
  toggle.click();
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(toggle.getAttribute('aria-label')).toBe(
    'Show round summary and move log'
  );
  expect(pressKey('b', { repeat: true })).toBe(true);
  expect(pressKey('b', { target: { closest: () => true } })).toBe(true);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  game.onEvent({ type: 'pass', player: game.echo.players[0] });
  expect(pressKey('B')).toBe(false);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(toggle.getAttribute('aria-label')).toBe(
    'Hide round summary and move log'
  );
  expect(window.game).toBe(game);
  expect(game.isPaused).toBe(false);
  expect(log.open).toBe(true);
  expect(log.textContent).toContain('Passed');
});

test('Solo move log shows recent moves first and resets for a new match', async () => {
  const setup = await loadMenu();
  setup.start();
  const game = setup.window.game;
  const [player] = game.echo.players;
  const [log] = setup.elements['#match-moves'].children;
  const [summary, entries] = log.children;
  expect(summary.textContent).toBe('Move log');
  game.onEvent({
    type: 'play',
    player,
    card: { type: 'number', color: 'blue', value: 5, symbol: '5' },
    companions: [],
  });
  game.onEvent({ type: 'pass', player });
  expect(entries.children[0].children[1].children[1].textContent).toBe(
    ' Passed'
  );
  expect(entries.children[1].children[1].children.at(-1).textContent).toBe(
    ' Blue 5'
  );
  const [surgeBadge] = summary.children;
  game.onEvent({ type: 'surge', outcome: 'started', multiplier: 2, player });
  expect(surgeBadge.textContent).toBe('Power Surge ×2');
  game.onEvent({ type: 'surge', outcome: 'stacked', multiplier: 4, player });
  expect(surgeBadge.textContent).toBe('Power Surge ×4');
  game.onEvent({ type: 'surge', outcome: 'spent', multiplier: 4 });
  expect(surgeBadge.hidden).toBe(true);
  expect(entries.children[0].children.at(-1).textContent).toBe('Multiplier ×4');
  log.open = true;
  setup.start();
  expect(log.open).toBe(false);
  expect(entries.children).toHaveLength(0);
});

test('seat choices persist and Random stays fixed across rounds', async () => {
  const {
    start,
    selectors,
    storage,
    elements,
    window,
    opponents,
    finishReveal,
  } = await loadMenu('elimination');
  expect(selectors[2].parentElement.hidden).toBe(true);
  opponents.value = '3';
  opponents.dispatchEvent(new Event('change'));
  expect(selectors[2].parentElement.hidden).toBe(false);
  selectors[0].value = 'random';
  selectors[1].value = 'demolition';
  selectors[2].value = 'bully';
  start();
  expect(JSON.parse(storage.get('echo.preferences')).personalities).toEqual([
    'random',
    'demolition',
    'bully',
  ]);
  const calls = setup.setDifficulty.mock.calls;
  expect(calls).toEqual([
    [1, expect.any(String)],
    [2, 'demolition'],
    [3, 'bully'],
  ]);
  expect(calls[0][1]).not.toBe('random');
  const names = window.game.echo.players.map(player => player.name);
  expect(
    elements['#seat-labels'].children.map(label => label.textContent)
  ).toEqual(names.slice(1));
  expect(
    elements['#seat-labels'].children.map(label => label.className)
  ).toEqual(['seat-right', 'seat-top', 'seat-left']);
  window.game.win(0);
  finishReveal();
  const nextRound = elements['#results-actions'].children.find(
    node => node.textContent === 'Next Round'
  );
  expect(nextRound.className).toBe('action-primary');
  nextRound.click();
  expect(window.game.echo.players.map(player => player.name)).toEqual(names);
  expect(setup.setDifficulty).toHaveBeenCalledTimes(3);
});

test.each(['Start', 'Enter'])(
  '%s opens setup first and then begins the game configured in the menu',
  async input => {
    const {
      button,
      options,
      playOptions,
      multiplayer,
      soloPlay,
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

    const activate = input === 'Start' ? () => button.click() : enter;
    expect(options.inert).toBe(true);
    activate();
    expect(options.inert).toBe(true);
    expect(playOptions.hidden).toBe(false);
    expect(multiplayer.disabled).toBe(true);
    soloPlay.click();
    expect(options.inert).toBe(false);
    expect(button.setAttribute).toHaveBeenLastCalledWith(
      'aria-expanded',
      'true'
    );
    expect(setup.run).not.toHaveBeenCalled();

    activate();
    expect(menu.hidden).toBe(true);
    expect(window.game.echo.players).toHaveLength(3);
    expect(setup.setDifficulty.mock.calls).toEqual([
      [1, 'strategist'],
      [2, 'strategist'],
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

test('Escape backs through Solo setup and mode selection while preserving edited settings', async () => {
  const {
    button,
    options,
    playOptions,
    soloPlay,
    pressKey,
    opponents,
    dialog,
    helpButton,
  } = await loadMenu('elimination');
  button.click();
  soloPlay.click();
  opponents.value = '1';

  expect(pressKey('Enter', { target: button, repeat: true })).toBe(false);
  expect(setup.run).not.toHaveBeenCalled();
  helpButton.click();
  expect(pressKey('Escape')).toBe(true);
  expect(options.inert).toBe(false);
  dialog.close();

  expect(pressKey('Escape', { target: opponents })).toBe(false);
  expect(options.inert).toBe(true);
  expect(button.setAttribute).toHaveBeenLastCalledWith(
    'aria-expanded',
    'false'
  );
  expect(playOptions.hidden).toBe(false);
  expect(soloPlay.focus).toHaveBeenCalledTimes(2);
  expect(pressKey('Escape')).toBe(false);
  expect(playOptions.hidden).toBe(true);
  button.click();
  soloPlay.click();
  expect(options.inert).toBe(false);
  expect(opponents.value).toBe('1');
});

test('pause and restart inputs wait for the opening animations', async () => {
  const {
    start,
    window,
    frames,
    click,
    pressKey,
    finishShuffle,
    elements,
    storage,
  } = await loadMenu('elimination');
  const pauseButton = elements['#pause-button'];
  const pauseDialog = elements['#pause-dialog'];
  let finishDeal;
  setup.deal.mockImplementationOnce(
    () => new Promise(resolve => (finishDeal = resolve))
  );

  function expectPauseBlocked() {
    expect(pauseButton.disabled).toBe(true);
    pauseButton.click();
    expect(pressKey('Escape')).toBe(true);
    expect(pressKey('r')).toBe(true);
    expect(pauseDialog.open).toBeFalsy();
    expect(window.game.isPaused).toBe(false);
  }

  start();
  frames.shift()();
  frames.shift()();
  await Promise.resolve();
  expectPauseBlocked();

  finishShuffle();
  await Promise.resolve();
  expect(pauseButton.disabled).toBe(false);
  click(95, 125);
  expectPauseBlocked();

  finishDeal();
  await Promise.resolve();
  expect(pauseButton.disabled).toBe(false);
  for (const open of [
    () => pauseButton.click(),
    () => pressKey('Escape'),
    () => pressKey('r'),
  ]) {
    open();
    expect(pauseDialog.open).toBe(true);
    expect(window.game.isPaused).toBe(true);
    elements['#pause-actions'].children[0].click();
    expect(window.game.isPaused).toBe(false);
  }
  pauseButton.click();
  const speedToggle = elements['#pause-actions'].children.find(
    node => node.textContent === 'Slow play speed'
  );
  expect(window.game.slowPlay).toBe(false);
  speedToggle.click();
  expect(window.game.slowPlay).toBe(true);
  expect(JSON.parse(storage.get('echo.preferences')).slowPlay).toBe(true);
  speedToggle.click();
  expect(window.game.slowPlay).toBe(false);
  const colorblind = elements['#pause-actions'].children.find(
    node => node.textContent === 'Colorblind Mode'
  );
  colorblind.click();
  expect(storage.get('echo.colorblind')).toBe('true');
  expect(pauseDialog.open).toBe(true);
  colorblind.click();
  expect(storage.get('echo.colorblind')).toBe('false');
  const leaveButton = elements['#pause-actions'].children.find(
    node => node.textContent === 'Leave Table'
  );
  expect(leaveButton.className).toBe('action-danger');
  leaveButton.click();
  const confirmLeave = elements['#pause-actions'].children.find(
    node => node.textContent === 'Leave Table'
  );
  expect(confirmLeave.className).toBe('action-danger-filled');
  confirmLeave.click();
  expect(window.game).toBeNull();
});

test('the winner menu starts a fresh configured game or returns to Start', async () => {
  const {
    elements,
    button,
    options,
    start,
    menu,
    winActions,
    winner,
    newGame,
    exit,
    opponents,
    selectors,
    window,
    drawEffectFrame,
    finishReveal,
  } = await loadMenu();
  start();
  const firstGame = window.game;
  firstGame.effectMessages.show('FINISHING EFFECT');
  firstGame.win(0);
  drawEffectFrame(0);
  drawEffectFrame(1200);
  expect(menu.hidden).toBe(true);
  const revealStart = 1216;
  drawEffectFrame(revealStart);
  drawEffectFrame(revealStart + 2749);
  expect(menu.hidden).toBe(true);
  drawEffectFrame(revealStart + 2750);
  expect(winner.textContent).toBe('PLAYER 1 WINS!');
  expect(menu.hidden).toBe(false);
  expect(winActions.hidden).toBe(false);
  expect(elements['#seat-labels'].children).toHaveLength(0);
  expect(button.hidden).toBe(true);

  opponents.value = '1';
  selectors[0].value = 'collector';
  newGame.click();
  const secondGame = window.game;
  expect(secondGame).not.toBe(firstGame);
  expect(secondGame.echo.players).toHaveLength(2);
  expect(elements['#seat-labels'].children).toMatchObject([
    { textContent: 'P2 · Collector', className: 'seat-top' },
  ]);
  expect(setup.setDifficulty).toHaveBeenLastCalledWith(1, 'collector');
  expect(setup.stop).toHaveBeenCalledOnce();
  expect(menu.hidden).toBe(true);

  secondGame.win(1);
  expect(secondGame.effectMessages.has('PLAYER 2 WINS!')).toBe(true);
  finishReveal();
  expect(winner.textContent).toBe('P2 · COLLECTOR WINS!');
  exit.click();
  expect(window.game).toBeNull();
  expect(elements['#seat-labels'].children).toHaveLength(0);
  expect(winner.hidden).toBe(true);
  expect(winActions.hidden).toBe(true);
  expect(button.hidden).toBe(false);
  expect(options.inert).toBe(true);
  expect(menu.hidden).toBe(false);
  expect(setup.clearCanvas).toHaveBeenCalledOnce();
  expect(setup.drawBg).toHaveBeenCalledTimes(2);
});

test('Help uses color-neutral rules and cycles each colored card preview while open', async () => {
  vi.useFakeTimers();
  const { button, soloPlay, helpButton, dialog, guide, elements, storage } =
    await loadMenu();
  button.click();
  soloPlay.click();
  helpButton.click();
  expect(dialog.showModal).toHaveBeenCalledOnce();
  expect(elements['#help-title'].textContent).toBe('How to play Echo');
  const rules = elements['#help-rules'];
  expect(
    rules.children
      .filter(node => /^h[345]$/.test(node.tag))
      .map(node => [node.tag, node.textContent])
  ).toEqual([
    ['h3', 'Modes'],
    ['h4', 'Elimination'],
    ['h5', 'Options'],
    ['h4', 'Quick Game'],
    ['h3', 'Objective and Game Start'],
    ['h3', 'A Turn'],
    ['h3', 'Computer Personalities'],
    ['h3', 'Card Guide'],
  ]);
  expect(
    rules.children
      .filter(node => node.tag === 'ol')
      .map(list => list.children.map(item => item.tag))
  ).toEqual([
    ['li', 'li'],
    ['li', 'li'],
  ]);
  expect(rules.children.find(node => node.tag === 'ul').children).toHaveLength(
    3
  );
  expect(rules.textContent).not.toContain('Editing Help');
  expect(rules.textContent).not.toContain('Touch Controls');
  expect(rules.textContent).not.toContain('Shared card wording');
  expect(
    rules.children.some(node =>
      node.children.some(child => child.textContent === 'DRAW X')
    )
  ).toBe(true);
  const names = guide.children.map(
    row => row.children[1].children[0].textContent
  );
  expect(names).toEqual([
    'Number cards (0–9)',
    'Reverse',
    'Skip',
    'Draw Two',
    'Bomb',
    'Color Sequence',
    'Echo',
    'Mimic',
    'Power Surge',
    'Shield',
    'Standard Echo',
    'Echo Draw Four',
    'Echo Sequence',
    'Echo Battle',
    'Hand Refresh',
    'Draw to Seven',
    'Trap',
    'Echo Shield',
    'Echo Bomb',
  ]);
  expect(setup.drawCardPreview).toHaveBeenCalledTimes(19);
  expect(
    guide.children.every(row => row.children[1].children[1].textContent)
  ).toBe(true);
  for (const row of guide.children) {
    for (const text of row.children[1].children)
      expect(text.textContent ?? '').not.toMatch(
        /\b(red|blue|green|yellow)\b/i
      );
  }
  const surgeHelp = guide.children[names.indexOf('Power Surge')].children[1];
  const [surgeTable] = surgeHelp.children.at(-2).children;
  const [caption, head, body] = surgeTable.children;
  expect(caption.textContent).toBe('Power Surge effects');
  expect(head.children[0].children.map(cell => cell.textContent)).toEqual([
    'Action',
    '×2',
    '×4',
    '×8',
    '×16',
    '×32',
  ]);
  const valuesFor = label =>
    body.children
      .find(row => row.children[0].textContent === label)
      .children.slice(1)
      .map(cell => cell.textContent);
  expect(valuesFor('Skip (opponents)')).toEqual([
    'Up to 2',
    'All',
    'All',
    'All',
    'All',
  ]);
  expect(valuesFor('Reverse')).toEqual([
    'Reverse direction and take one extra turn',
  ]);
  expect(valuesFor('Draw Two')).toEqual(['4', '8', '16', '32', '64']);
  expect(valuesFor('Bomb detonation').at(-1)).toBe('64 / 128 / 192');
  expect(surgeHelp.children[2].textContent).toContain('expires');
  expect(surgeHelp.children[2].textContent).not.toContain('Multiply');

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
  vi.stubGlobal('navigator', { maxTouchPoints: 1 });
  helpButton.click();
  expect(rules.textContent).toContain('Touch Controls');
  expect(guide.children).toHaveLength(19);
  const currentCards = previews().slice(-19);
  dialog.close();
  elements['#solo-back'].click();
  elements['#settings-button'].click();
  const toggle = elements['#settings-colorblind'];
  toggle.checked = true;
  toggle.dispatchEvent(new Event('change'));
  expect(storage.get('echo.colorblind')).toBe('true');
  elements['#how-to-play'].click();
  expect(previews()).toHaveLength(closedCount + 38);
  expect(previews().slice(-19)).toEqual(currentCards);
  expect(dialog.open).toBe(true);
  dialog.close();
});

test('Elimination shows intermission and deposits the round ticket before continuing', async () => {
  const {
    start,
    window,
    elements,
    storage,
    status,
    drawEffectFrame,
    finishReveal,
  } = await loadMenu('elimination');
  start();
  const rows = () =>
    elements['#match-standings'].children.map(row =>
      row.children.map(cell => cell.textContent)
    );
  expect(elements['#round-label'].textContent).toBe('Round 1');
  expect(rows()).toEqual([
    ['Player 1', '100', '0'],
    ['P2 · Strategist', '100', '0'],
    ['P3 · Strategist', '100', '0'],
  ]);
  window.game.win(0, 'empty-hand', [
    [],
    [{ type: 'number', value: 5 }],
    [{ type: 'number', value: 9 }],
  ]);
  expect(rows()).toEqual([
    ['Player 1', '100', '1'],
    ['P2 · Strategist', '95', '0'],
    ['P3 · Strategist', '91', '0'],
  ]);
  expect(status.textContent).toBe('Player 1 wins the round!');
  expect(window.game.effectMessages.has('PLAYER 1 WINS!')).toBe(true);
  drawEffectFrame(0);
  drawEffectFrame(2749);
  expect(elements['#match-results'].open).toBeFalsy();
  drawEffectFrame(2750);
  expect(elements['#match-results'].open).toBe(true);
  expect(elements['#results-title'].textContent).toBe(
    'Round 1 · Player 1 wins'
  );
  expect(elements['#lifetime-tickets'].textContent).toBe('1');
  expect(elements['#lifetime-tickets'].hidden).toBe(true);
  expect(
    [...storage]
      .filter(([key]) => key.startsWith('echo.tickets.'))
      .map(([, amount]) => amount)
  ).toEqual(['1']);
  const advance = elements['#results-actions'].children.find(
    node => node.textContent === 'Next Round'
  );
  advance.click();
  expect(elements['#match-results'].open).toBe(false);
  expect(window.game.roundId).toBe(2);
  expect(elements['#round-label'].textContent).toBe('Round 2');
  window.game.win(0, 'echo-bomb');
  finishReveal();
  expect(rows()[0]).toEqual(['Player 1', '100', '7']);
  expect(elements['#results-title'].textContent).toBe(
    'Echo Bomb Victory · Player 1'
  );
  expect(elements['#lifetime-tickets'].textContent).toBe('7');
});
