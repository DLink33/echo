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
const dealButtons = form.querySelectorAll('button');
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

canvas.addEventListener('mousemove', event => {
  const x = (event.offsetX * canvas.width) / canvas.clientWidth;
  const y = (event.offsetY * canvas.height) / canvas.clientHeight;
  game?.hoverUserCardAt(x, y);
});

canvas.addEventListener('mouseleave', () => {
  game?.setHoveredCard(null);
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (!dealButtons[0].disabled) deal(event.submitter?.value === 'full');
});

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

  try {
    game?.stop();
    game = new Game(deckType.value === 'test', {
      numPlayers,
      handSize: cardsPerPlayer,
      deckSize: cardCount,
      dealAll,
      dealMethod: dealOrder.value,
      dealDuration: 80,
      showFaces: showFaces.checked,
    });
    window.game = game;
    game.run();
    await game.dealFinished;

    const hands = game.echo.players.map(player => player.hand.cards.length);
    const remaining = game.echo.deck.drawPile.cards.length;
    status.textContent = `Hand sizes ${hands.join(' / ')} · ${remaining} in draw pile`;
  } catch (error) {
    console.error(error);
    status.textContent = 'The deal could not finish.';
  } finally {
    for (const button of dealButtons) button.disabled = false;
  }
}

try {
  await loadGameArt();
  await deal(true);
} catch (error) {
  console.error(error);
  status.textContent = 'The card art could not load.';
}
