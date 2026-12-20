import { Game } from './components/game.js';
import { loadGameArt } from './display.js';

try {
  await loadGameArt();
  const game = new Game();
  window.game = game;
  game.run();
  await game.dealFinished;
} catch (error) {
  console.error(error);
  const status = document.querySelector('#game-status');
  status.textContent = 'Echo could not start.';
  status.hidden = false;
}
