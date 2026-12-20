import { Game } from './components/game.js';
import { loadGameArt } from './display.js';

const canvas = document.querySelector('#display');
const form = document.querySelector('#deal-form');
const deckType = document.querySelector('#deck-type');
const deckSize = document.querySelector('#deck-size');
const playerCount = document.querySelector('#player-count');
const handSize = document.querySelector('#hand-size');
const dealOrder = document.querySelector('#deal-order');
const showFaces = document.querySelector('#show-faces');
const status = document.querySelector('#deal-status');
const dealButtons = form.querySelectorAll('button[type="submit"]');
const resetButton = document.querySelector('#reset-deck');
let game;

deckType.addEventListener('change', () => {
  const { size } = deckType.selectedOptions[0].dataset;
  deckSize.max = size;
  deckSize.value = size;
  handSize.value = Math.floor(Number(size) / Number(playerCount.value));
});

showFaces.addEventListener('change', () => {
  if (game) game.showFaces = showFaces.checked;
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
    !event.target?.closest?.('#deal-form') &&
    !dealButtons[0].disabled
  ) {
    form.requestSubmit(dealButtons[0]);
  }
});

resetButton.addEventListener('click', resetDeck);

function resetDeck() {
  game.resetDeck();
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
    game?.test === test &&
    game.echo.numPlayers === numPlayers &&
    game.startingCards.length === cardCount
  ) {
    return game;
  }

  game?.stop();
  game = new Game(test, {
    numPlayers,
    deckSize: cardCount,
    showFaces: showFaces.checked,
  });
  window.game = game;
  game.run();
  return game;
}

function showReadyDeck() {
  status.textContent = `${game.startingCards.length} cards ready to deal.`;
  for (const button of dealButtons) button.disabled = false;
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

  for (const button of dealButtons) button.disabled = true;
  status.textContent = `Dealing ${total} cards to ${numPlayers} ${numPlayers === 1 ? 'player' : 'players'}…`;

  const table = prepareTable();
  if (table.dealFinished) table.resetDeck();
  const pendingDeal = table.deal({
    handSize: cardsPerPlayer,
    dealAll,
    dealMethod: dealOrder.value,
    dealDuration: 80,
  });

  try {
    await pendingDeal;
    if (game !== table || table.dealFinished !== pendingDeal) return;

    const hands = table.echo.players.map(player => player.hand.cards.length);
    const remaining = table.echo.deck.drawPile.cards.length;
    status.textContent = `Dealt ${hands.join(' / ')} · ${remaining} in draw pile. Click a card on your turn.`;
  } catch (error) {
    console.error(error);
    if (game === table && table.dealFinished === pendingDeal) {
      status.textContent = 'The deal could not finish.';
    }
  } finally {
    if (game === table && table.dealFinished === pendingDeal) {
      for (const button of dealButtons) button.disabled = false;
    }
  }
}

try {
  await loadGameArt();
  prepareTable();
  showReadyDeck();
  resetButton.disabled = false;
} catch (error) {
  console.error(error);
  status.textContent = 'The card art could not load.';
}
