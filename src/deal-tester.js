import { PERSONALITIES, personalityIds } from './components/personalities.js';
import { Game } from './components/game.js';
import { CardHelp } from './components/card-help.js';
import { echoBombDemoDeck, ECHO_BOMB_DEMO_HAND_SIZE } from './components/echo-bomb-demo.js';
import { shieldDemoDeck, SHIELD_DEMO_HAND_SIZE } from './components/shield-demo.js';
import { loadGameArt } from './display.js';
import { turnMessage } from './turn-message.js';

const canvas = document.querySelector('#display');
const form = document.querySelector('#deal-form');
const deckType = document.querySelector('#deck-type');
const deckSize = document.querySelector('#deck-size');
const playerCount = document.querySelector('#player-count');
const handSize = document.querySelector('#hand-size');
const dealOrder = document.querySelector('#deal-order');
const showFaces = document.querySelector('#show-faces');
const turnDirection = document.querySelector('#turn-direction');
const autoOpponents = document.querySelector('#auto-opponents');
const stepOpponent = document.querySelector('#step-opponent');
const loadEchoBombDemo = document.querySelector('#load-echo-bomb-demo');
const undoAction = document.querySelector('#undo-action');
const redoAction = document.querySelector('#redo-action');
const playHistory = document.querySelector('#play-history');
const playHistoryEmpty = document.querySelector('#play-history-empty');
const status = document.querySelector('#deal-status');
const dealButtons = form.querySelectorAll('button[type="submit"]');
const shuffleButton = document.querySelector('#shuffle-deck');
const resetButton = document.querySelector('#reset-deck');
const profiles = ['human', 'ethical', 'ethical', 'ethical'];
const personalityControls = document.querySelector('#player-difficulties');
let game;
let pendingShuffle;
let showingDemo = false;
let startingDirection = turnDirection.value === 'cw';

function showSeatControls() {
  personalityControls.replaceChildren();
  for (let seat = 0; seat < Number(playerCount.value); seat++) {
    const label = document.createElement('label');
    label.textContent = `Player ${seat + 1}`;
    const select = document.createElement('select');
    const levels = seat === 0 ? ['human', ...personalityIds] : personalityIds;
    for (const level of levels) {
      select.add(new Option(PERSONALITIES[level] ?? 'Human', level));
    }
    select.value = profiles[seat];
    select.addEventListener('change', () => {
      profiles[seat] = select.value;
      if (!showingDemo) game?.setPlayerDifficulty(seat, select.value);
      if (game) refreshDebugState();
    });
    label.append(select);
    personalityControls.append(label);
  }
}
playerCount.addEventListener('change', showSeatControls);
showSeatControls();

deckType.addEventListener('change', () => {
  const { size } = deckType.selectedOptions[0].dataset;
  deckSize.max = size;
  deckSize.value = size;
  handSize.value = Math.floor(Number(size) / Number(playerCount.value));
});

showFaces.addEventListener('change', () => {
  if (game) game.showFaces = showFaces.checked;
});

turnDirection.addEventListener('change', () => {
  startingDirection = turnDirection.value === 'cw';
  if (!game || showingDemo) return;
  game.echo.direction = startingDirection;
  refreshDebugState();
});

autoOpponents.addEventListener('change', () => {
  if (!game || showingDemo) return;
  game.setOpponentAutoPlay(autoOpponents.checked);
  refreshDebugState();
});

stepOpponent.addEventListener('click', async () => {
  const table = game;
  stepOpponent.disabled = true;
  try {
    await table.playOpponentTurn();
  } catch (error) {
    console.error(error);
    if (game === table)
      status.textContent = 'The opponent turn could not finish.';
  } finally {
    if (game === table) refreshDebugState();
  }
});

undoAction.addEventListener('click', () => {
  if (game?.undoLastAction()) autoOpponents.checked = game.autoPlayOpponents;
});

redoAction.addEventListener('click', () => {
  if (game?.redoLastAction()) autoOpponents.checked = game.autoPlayOpponents;
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (!dealButtons[0].disabled) deal(event.submitter?.value === 'full');
});

document.addEventListener('keydown', event => {
  if (
    !game ||
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  ) {
    return;
  }

  if (event.key.toLowerCase() === 'r') {
    event.preventDefault();
    resetDeck();
    return;
  }

  if (
    event.key === 'Enter' &&
    !event.target?.closest?.('#deal-form, #play-history, dialog, button') &&
    !dealButtons[0].disabled
  ) {
    form.requestSubmit(dealButtons[0]);
  }
});

resetButton.addEventListener('click', resetDeck);
shuffleButton.addEventListener('click', shuffleDeck);
loadEchoBombDemo.addEventListener('click', dealEchoBombDemo);

function resetDeck() {
  pendingShuffle = null;
  if (showingDemo) prepareTable();
  game.resetDeck();
  game.echo.direction = startingDirection;
  showReadyDeck();
  if (document.activeElement === resetButton) {
    canvas.focus({ preventScroll: true });
  }
}

function prepareTable() {
  const test = deckType.value === 'test';
  const numPlayers = Number(playerCount.value);
  const cardCount = deckSize.valueAsNumber;
  if (
    !showingDemo &&
    game?.test === test &&
    game.echo.numPlayers === numPlayers &&
    game.startingCards.length === cardCount
  ) {
    return game;
  }

  const table = new Game(test, {
    numPlayers,
    deckSize: cardCount,
    showFaces: showFaces.checked,
    debug: true,
  });
  profiles.slice(0, numPlayers).forEach((level, seat) => table.setPlayerDifficulty(seat, level));
  table.echo.direction = startingDirection;
  table.setOpponentAutoPlay(autoOpponents.checked);
  return useTable(table);
}

function useTable(table, demo = false) {
  game?.stop();
  game = table;
  showingDemo = demo;
  game.onTurnChange = () => {
    status.textContent = turnMessage(game);
    refreshDebugState();
  };
  window.game = game;
  game.run(CardHelp);
  refreshDebugState();
  return game;
}

function dealEchoBombDemo() {
  return dealDemo('Echo Bomb', echoBombDemoDeck(), ECHO_BOMB_DEMO_HAND_SIZE);
}

async function dealDemo(name, startingCards, handSize, { playFirstOpponent = false } = {}) {
  pendingShuffle = null;
  const table = new Game(false, {
    numPlayers: 2,
    startingCards,
    showFaces: true,
    debug: true,
  });
  table.setOpponentAutoPlay(false);
  useTable(table, true);
  setDeckControlsBusy(true);
  status.textContent = `Dealing the ${name} demo…`;
  const pendingDeal = table.deal({
    handSize,
    dealMethod: 'batch',
    dealDuration: 65,
  });
  const isCurrent = () => game === table && table.dealFinished === pendingDeal;
  try {
    await pendingDeal;
    if (isCurrent()) {
      canvas.focus({ preventScroll: true });
      if (playFirstOpponent) await table.playOpponentTurn();
      if (isCurrent()) status.textContent = turnMessage(table);
    }
  } catch (error) {
    console.error(error);
    if (isCurrent()) status.textContent = `The ${name} demo could not start.`;
  } finally {
    if (isCurrent()) setDeckControlsBusy(false);
  }
}

function showReadyDeck() {
  status.textContent = `${game.startingCards.length} cards ready to deal.`;
  setDeckControlsBusy(false);
  refreshDebugState();
}

function refreshDebugState() {
  const { players, nextPlayer, deck, direction } = game.echo;
  if (!showingDemo) turnDirection.value = direction ? 'cw' : 'ccw';
  const active = game.activePlayer;
  for (const [seat, select] of Array.from(personalityControls.querySelectorAll('select')).entries()) {
    select.disabled = !showingDemo && Boolean(game.echoBombEffect) && players[seat] === active;
  }
  const topDiscard = deck.discardPile.cards.at(-1);
  const values = {
    'current-player': active?.name,
    'next-player': players[nextPlayer]?.name,
    'draw-pile-count': deck.drawPile.cards.length,
    'discard-pile-count': deck.discardPile.cards.length,
    'top-discard': game.echoBombWon ? 'Echo Bomb' : topDiscard && describeCard(topDiscard),
    'wild-color': game.wildColor,
    'draw-penalty': game.forcedDraw?.count || game.pendingDraw || null,
    'cards-in-hand': players
      .map((player, index) => `P${index + 1} ${player.hand.cards.length}`)
      .join(' · '),
  };
  for (const [id, value] of Object.entries(values)) {
    document.getElementById(id).textContent = value ?? '—';
  }
  stepOpponent.disabled =
    !active || active.isUser || game.autoPlayOpponents || game.playInProgress;
  undoAction.disabled = !game.canUndo;
  redoAction.disabled = !game.canRedo;
  const { scrollTop, scrollHeight, clientHeight } = playHistory;
  const followLatest =
    playHistory.hidden || scrollHeight - clientHeight - scrollTop <= 2;
  const entries = document.createDocumentFragment();
  const actions = game.debugHistory.actions;
  for (const action of actions) {
    const entry = document.createElement('li');
    const duration = document.createElement('span');
    duration.className = 'play-duration';
    const { durationMs } = action;
    duration.textContent =
      durationMs < 1000
        ? ` · ${Math.round(durationMs)} ms`
        : ` · ${(durationMs / 1000).toFixed(2)} s`;
    entry.append(describeAction(action), duration);
    entries.append(entry);
  }
  playHistory.replaceChildren(entries);
  playHistory.hidden = actions.length === 0;
  playHistoryEmpty.hidden = actions.length > 0;
  playHistory.scrollTop = followLatest ? playHistory.scrollHeight : scrollTop;
}

function describeCard(card) {
  if (card.type === 'wild4') return 'Wild +4';
  if (card.type === 'wild') return 'Wild';
  return card.color === 'all' ? card.symbol : card.toString();
}

function describeAction(action) {
  const {
    player,
    message,
    cards,
    wildColor,
    mimicRank,
    effect,
    target,
    won,
    powerSurgeExpired,
  } = action;
  if (message) return `${player} ${message}`;

  const played = cards.map(describeCard).join(' → ');
  return [
    `${player} played ${played}.`,
    wildColor && `Chose ${wildColor}.`,
    mimicRank !== null && `Mimic set the number to ${mimicRank}.`,
    effect,
    won && 'Won the round.',
    powerSurgeExpired &&
      `Power Surge expired at the start of ${target}’s turn.`,
  ]
    .filter(Boolean)
    .join(' ');
}

function setDeckControlsBusy(busy) {
  loadEchoBombDemo.disabled = busy;
  for (const button of dealButtons) button.disabled = busy;
  shuffleButton.disabled = busy || Boolean(game.dealFinished);
}

async function shuffleDeck() {
  if (!deckSize.reportValidity()) return;

  const table = prepareTable();
  if (table.startingCards.length < 2) {
    status.textContent = 'Choose at least two cards to shuffle.';
    return;
  }

  const shuffle = table.shuffleDeck();
  pendingShuffle = shuffle;
  setDeckControlsBusy(true);
  status.textContent = 'Shuffling the deck…';

  try {
    const completed = await shuffle;
    if (pendingShuffle === shuffle && completed) {
      status.textContent = `Shuffled ${table.startingCards.length} cards. Ready to deal.`;
    }
  } catch (error) {
    console.error(error);
    if (pendingShuffle === shuffle) {
      status.textContent =
        'The shuffle could not finish. Reset the deck to retry.';
    }
  } finally {
    if (pendingShuffle === shuffle) {
      pendingShuffle = null;
      setDeckControlsBusy(false);
    }
  }
}

async function deal(dealAll) {
  if (!deckSize.reportValidity()) return;

  const numPlayers = Number(playerCount.value);
  const cardCount = deckSize.valueAsNumber;
  const cardsPerPlayer = handSize.valueAsNumber;
  const total = dealAll ? cardCount : numPlayers * cardsPerPlayer;

  if (!dealAll && total > cardCount) {
    status.textContent = `This deal needs ${total} cards. The deck has ${cardCount}.`;
    return;
  }

  setDeckControlsBusy(true);
  status.textContent = `Dealing ${total} cards to ${numPlayers} ${numPlayers === 1 ? 'player' : 'players'}…`;

  const table = prepareTable();
  if (table.dealFinished) table.resetDeck();
  table.echo.direction = startingDirection;
  refreshDebugState();
  const pendingDeal = table.deal({
    handSize: cardsPerPlayer,
    dealAll,
    dealMethod: dealOrder.value,
    dealDuration: 80,
  });

  try {
    await pendingDeal;
  } catch (error) {
    console.error(error);
    if (game === table && table.dealFinished === pendingDeal) {
      status.textContent = 'The deal could not finish.';
    }
  } finally {
    if (game === table && table.dealFinished === pendingDeal) {
      setDeckControlsBusy(false);
    }
  }
}

try {
  await loadGameArt();
  prepareTable();
  showReadyDeck();
  resetButton.disabled = false;
  const demo = new URLSearchParams(window.location.search).get('demo');
  if (demo === 'echo-bomb') await dealEchoBombDemo();
  if (demo === 'shield')
    await dealDemo('Shield', shieldDemoDeck(), SHIELD_DEMO_HAND_SIZE, {
      playFirstOpponent: true,
    });
} catch (error) {
  console.error(error);
  status.textContent = 'The card art could not load.';
}
