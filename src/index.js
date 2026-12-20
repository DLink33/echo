import { Game } from './components/game.js';
import { loadGameArt } from './display.js';

const status = document.querySelector('#game-status');
const readyMessage = 'Press Enter to deal.';

try {
  await loadGameArt();
  const game = new Game();
  window.game = game;
  game.run();
  status.textContent = readyMessage;

  document.addEventListener('keydown', async event => {
    if (
      event.repeat ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    if (event.key.toLowerCase() === 'r') {
      game.resetDeck();
      status.textContent = readyMessage;
      return;
    }
    if (event.key !== 'Enter' || game.dealFinished) return;

    status.textContent = 'Dealing… Press R to reset.';
    const deal = game.deal();
    try {
      await deal;
      if (game.dealFinished === deal) {
        status.textContent = 'Click a card on your turn. Press R to reset.';
      }
    } catch (error) {
      console.error(error);
      if (game.dealFinished === deal) {
        status.textContent = 'The deal could not finish. Press R to reset.';
      }
    }
  });
} catch (error) {
  console.error(error);
  status.textContent = 'Echo could not start.';
}
