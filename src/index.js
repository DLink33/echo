import { Game, boardPoint } from './components/game.js';
import { populateCardGuide } from './components/help-menu.js';
import {
  cardContainsPoint,
  clearCanvas,
  drawBg,
  loadGameArt,
} from './display.js';
import { turnMessage } from './turn-message.js';

const canvas = document.querySelector('#display');
const menu = document.querySelector('#game-menu');
const startButton = document.querySelector('#start-button');
const newGameButton = document.querySelector('#new-game');
const winActions = document.querySelector('#win-actions');
const winnerMessage = document.querySelector('#winner-message');
const difficulty = document.querySelector('#opponent-difficulty');
const opponents = document.querySelector('#opponent-count');
const helpButton = document.querySelector('#help-button');
const helpDialog = document.querySelector('#help-dialog');
const statusText = document.querySelector('#game-status-text');
const wildColorStatus = document.querySelector('#wild-color-status');

function announce(text) {
  statusText.textContent = text;
}

try {
  await loadGameArt();
  await drawBg();
  let game = null;
  let shuffleAttempt = 0;
  let advanceCardPreviews;
  let previewTimer;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  function showWinner(table) {
    if (game !== table) return;
    if (table.effectMessages.isPlaying) {
      requestAnimationFrame(() => showWinner(table));
      return;
    }
    const message = `${table.echo.winner.name.toUpperCase()} WINS!`;
    winnerMessage.textContent = message;
    winnerMessage.hidden = false;
    startButton.hidden = true;
    winActions.hidden = false;
    menu.hidden = false;
    announce(message);
    newGameButton.focus();
  }

  async function shuffleForDeal(table) {
    const attempt = ++shuffleAttempt;
    table.readyToDeal = false;
    canvas.style.cursor = '';
    wildColorStatus.textContent = '';
    announce('Shuffling…');
    try {
      table.draw();
      // Paint the stacked deck before the shuffle starts moving it.
      await new Promise(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      if (attempt !== shuffleAttempt) return;
      const shuffled = await table.shuffleDeck();
      if (attempt !== shuffleAttempt || !shuffled) return;
      table.readyToDeal = true;
      announce('Click the draw pile to deal.');
    } catch (error) {
      console.error(error);
      if (attempt === shuffleAttempt)
        announce('The shuffle could not finish. Press R to reset.');
    }
  }

  function startGame() {
    if (game && !game.echo.winner) return;
    game?.stop();
    const table = new Game(false, { numPlayers: Number(opponents.value) + 1 });
    game = table;
    window.game = table;
    for (let seat = 1; seat < table.echo.players.length; seat++) {
      table.setPlayerDifficulty(seat, difficulty.value);
    }
    table.onTurnChange = () => {
      if (table.echo.winner) showWinner(table);
      else announce(turnMessage(table));
      wildColorStatus.textContent =
        table.activePlayer && table.wildColor
          ? `Wild color is ${table.wildColor}.`
          : '';
    };

    menu.hidden = true;
    table.run();
    shuffleForDeal(table);
  }

  function exitGame() {
    if (!game) return;
    shuffleAttempt++;
    game.stop();
    game = null;
    window.game = null;
    clearCanvas();
    drawBg();
    winnerMessage.hidden = true;
    startButton.hidden = false;
    winActions.hidden = true;
    menu.hidden = false;
    announce('Press Enter or choose Start.');
    startButton.focus();
  }

  startButton.addEventListener('click', startGame);
  newGameButton.addEventListener('click', startGame);
  document.querySelector('#exit-game').addEventListener('click', exitGame);
  helpButton.addEventListener('click', () => {
    if (helpDialog.open) return;
    advanceCardPreviews ??= populateCardGuide(
      document.querySelector('#help-cards')
    );
    helpDialog.showModal();
    previewTimer = setInterval(() => {
      if (!reducedMotion?.matches) advanceCardPreviews();
    }, 1400);
  });
  helpDialog.addEventListener('close', () => {
    clearInterval(previewTimer);
  });
  startButton.disabled = false;
  helpButton.disabled = false;
  announce('Press Enter or choose Start.');

  function overDrawPile(event) {
    const { x, y } = boardPoint(event);
    const { drawPile } = game.echo.deck;
    return cardContainsPoint(drawPile.cards.at(-1) ?? drawPile, x, y);
  }

  canvas.addEventListener('mousemove', event => {
    canvas.style.cursor =
      (game?.readyToDeal || game?.forcedDraw) && overDrawPile(event)
        ? 'pointer'
        : '';
  });
  canvas.addEventListener('click', async event => {
    if (!game?.readyToDeal || !overDrawPile(event)) return;
    game.readyToDeal = false;
    canvas.style.cursor = '';
    announce('Dealing…');
    const table = game;
    const deal = table.deal();
    try {
      await deal;
    } catch (error) {
      console.error(error);
      if (game === table && table.dealFinished === deal)
        announce('The deal could not finish. Press R to reset.');
    }
  });

  document.addEventListener('keydown', event => {
    if (
      helpDialog.open ||
      event.defaultPrevented ||
      event.repeat ||
      event.target?.isContentEditable ||
      event.target?.closest?.('input, select, textarea, dialog') ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;

    if (!game && event.key === 'Enter' && !event.target?.closest?.('button')) {
      event.preventDefault();
      startGame();
    } else if (game && !game.echo.winner && event.key.toLowerCase() === 'r') {
      game.resetDeck();
      shuffleForDeal(game);
    }
  });
} catch (error) {
  console.error(error);
  announce('Echo could not start.');
}
