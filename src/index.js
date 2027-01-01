import {
  button,
  element,
  scoreCells,
  standingsRow,
  standingsTable,
  ticketCount,
} from './components/match-ui.js';
import { Game, boardPoint } from './components/game.js';
import { showSeatLabels } from './components/seat-labels.js';
import {
  Match,
  DEFAULT_MATCH_SETTINGS,
  handCardPoints,
} from './components/match.js';
import {
  PERSONALITIES,
  resolvePersonality,
} from './components/personalities.js';
import { EchoPreferences } from './components/echo-preferences.js';
import { setupSettings } from './components/settings-menu.js';
import { playCardSound } from './components/card-sounds.js';
import { chooseCarryover } from './components/opponent-strategy.js';
import { CardHelp } from './components/card-help.js';
import { cardName } from './components/card-name.js';
import { populateCardGuide, populateHelpRules } from './components/help-menu.js';
import {
  cardContainsPoint,
  clearCanvas,
  drawBg,
  drawCardPreview,
  loadGameArt,
} from './display.js';
import { turnMessage } from './turn-message.js';
import { setupMultiplayer } from './multiplayer/lobby-ui.js';
import { createMoveLog } from './components/move-log.js';
import { recordMove } from './components/move-history.js';
import {
  colorblindToggle,
  loadColorblindMode,
} from './components/colorblind-mode.js';

const canvas = document.querySelector('#display');
const menu = document.querySelector('#game-menu');
const startButton = document.querySelector('#start-button');
const menuOptions = document.querySelector('#menu-options');
const playOptions = document.querySelector('#play-options');
const soloPlay = document.querySelector('#solo-play');
const multiplayerPlay = document.querySelector('#multiplayer-play');
const onlineRoot = document.querySelector('#multiplayer-screen');
const newGameButton = document.querySelector('#new-game');
const winActions = document.querySelector('#win-actions');
const winnerMessage = document.querySelector('#winner-message');
const personalityControls = [];
const opponents = document.querySelector('#opponent-count');
const helpButton = document.querySelector('#help-button');
const helpDialog = document.querySelector('#help-dialog');
const ticketResetDialog = document.querySelector('#ticket-reset-dialog');
const statusText = document.querySelector('#game-status-text');
const wildColorStatus = document.querySelector('#wild-color-status');

function announce(text) {
  statusText.textContent = text;
}

const query = id => document.querySelector('#' + id);
const gameMode = query('game-mode');
const startingPoints = query('starting-points');
const carryoverMode = query('carryover-mode');
const carryoverLimit = query('carryover-limit');
const hud = query('match-hud');
const liveMoves = query('match-moves');
const panelToggle = query('panel-toggle');
const lifetimeTickets = query('lifetime-tickets');
const moveLog = createMoveLog();
const moveHistory = [];
const results = query('match-results');
const pause = query('pause-dialog');
const pauseButton = query('pause-button');
const showHands = query('show-hands');
const skipButton = query('skip-match');

function action(label, run, style) {
  const node = button(label, run);
  if (style) node.className = style;
  return node;
}

function frame() {
  return new Promise(resolve => requestAnimationFrame(resolve));
}

try {
  loadColorblindMode();
  await loadGameArt();
  await drawBg();
  const profile = new EchoPreferences(() => {
    const warning = query('storage-warning');
    warning.hidden = false;
    warning.textContent =
      'Local storage is unavailable. Settings or tickets may only last until you close this page.';
  });
  let game = null;
  let match = null;
  let matchId;
  let roundAttempt = 0;
  let busy = false;
  let spectating = false;
  let skipping = false;
  let cardGuide;
  let previewTimer;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  for (
    let index = 0;
    index < DEFAULT_MATCH_SETTINGS.personalities.length;
    index++
  ) {
    const label = element('label');
    label.className = 'menu-setting';
    const select = element('select');
    for (const [id, name] of Object.entries({
      ...PERSONALITIES,
      random: 'Random',
    })) {
      const option = element('option', name);
      option.value = id;
      select.append(option);
    }
    label.append(element('span', 'Player ' + (index + 2)), select);
    query('opponent-personalities').append(label);
    personalityControls.push(select);
  }

  function updateSettingsVisibility() {
    personalityControls.forEach((select, index) => {
      select.parentElement.hidden = index >= Number(opponents.value);
    });
    query('elimination-settings').hidden = gameMode.value !== 'elimination';
    query('carryover-setting').hidden = carryoverMode.value !== 'limited';
  }

  function displayPreferences() {
    const settings = profile.preferences;
    gameMode.value = settings.mode;
    opponents.value = String(settings.opponents);
    personalityControls.forEach((select, index) => {
      select.value = settings.personalities[index];
    });
    startingPoints.value = String(settings.startingPoints);
    carryoverMode.value =
      settings.carryover === 'all'
        ? 'all'
        : settings.carryover > 0
          ? 'limited'
          : 'none';
    carryoverLimit.value = String(Number(settings.carryover) || 1);
    showHands.checked = settings.showHands;
    updateSettingsVisibility();
  }

  function readSettings() {
    return {
      ...profile.preferences,
      mode: gameMode.value,
      opponents: Number(opponents.value),
      personalities: personalityControls.map(select => select.value),
      startingPoints: Number(startingPoints.value),
      carryover:
        carryoverMode.value === 'all'
          ? 'all'
          : carryoverMode.value === 'limited'
            ? Number(carryoverLimit.value)
            : 0,
    };
  }

  function validateSettings() {
    if (gameMode.value !== 'elimination') return true;
    return (
      startingPoints.reportValidity() &&
      (carryoverMode.value !== 'limited' || carryoverLimit.reportValidity())
    );
  }

  for (const control of [
    gameMode,
    opponents,
    ...personalityControls,
    startingPoints,
    carryoverMode,
    carryoverLimit,
  ]) {
    control.addEventListener('change', () => {
      updateSettingsVisibility();
      if (validateSettings()) profile.save(readSettings());
    });
  }
  query('restore-defaults').addEventListener('click', () => {
    profile.save({ ...profile.preferences, ...DEFAULT_MATCH_SETTINGS });
    displayPreferences();
  });
  displayPreferences();

  function updateLifetimeTickets() {
    const total = profile.lifetimeTickets;
    lifetimeTickets.hidden = total <= 0 || Boolean(game || menu.hidden);
    lifetimeTickets.textContent = String(total);
    lifetimeTickets.setAttribute('aria-label', 'Lifetime tickets: ' + total);
    lifetimeTickets.title = 'Lifetime tickets: ' + total;
  }
  updateLifetimeTickets();

  function showPanels(visible) {
    const label = (visible ? 'Hide' : 'Show') + ' round summary and move log';
    panelToggle.setAttribute('aria-expanded', String(visible));
    panelToggle.setAttribute('aria-label', label);
    panelToggle.title = label + ' (B)';
  }
  showPanels(true);
  panelToggle.addEventListener('click', () =>
    showPanels(panelToggle.getAttribute('aria-expanded') !== 'true')
  );

  function updateHud() {
    hud.hidden = !match;
    liveMoves.hidden = hud.hidden;
    if (hud.hidden) return;
    query('round-label').textContent = match.elimination
      ? 'Round ' + match.round
      : 'Players';
    query('standings-head').hidden = !match.elimination;
    query('match-standings').replaceChildren(
      ...match
        .standings()
        .map(player =>
          match.elimination
            ? standingsRow(scoreCells(player))
            : standingsRow([player.name])
        )
    );
    query('spectator-visibility').hidden = !spectating || skipping;
    query('sort-button').hidden = spectating || skipping;
    skipButton.hidden = !spectating || skipping;
  }

  function renderStandings(result) {
    const rows = result.rows.map(row => {
      const player = result.standings[row.seat];
      const name =
        player.name + (row.seat === result.winnerSeat ? ' · Won' : '');
      const cells = [
        name,
        row.cardCount,
        row.penalty ? '−' + row.penalty : '—',
        player.eliminated ? 'Out' : player.points,
        result.finished || player.eliminated
          ? '—'
          : match.kept[row.seat].length,
        player.tickets,
      ];
      return standingsRow(cells);
    });
    return standingsTable(
      ['Player', 'Cards', 'Penalty', 'Points', 'Kept', 'Tickets'],
      rows
    );
  }

  function pickBotCards() {
    for (const seat of match.activeSeats) {
      if (seat === 0) continue;
      const hand = match.lastResult.hands[seat];
      match.selectCarryover(
        seat,
        chooseCarryover(
          hand,
          match.carryoverLimit(seat),
          match.settings.personalities[seat - 1],
          match.standings(),
          seat,
          match.rules
        )
      );
    }
  }

  function showResults(table, result) {
    if (
      game !== table ||
      match.lastResult !== result ||
      skipping ||
      table.isPaused
    )
      return;
    if (table.effectMessages?.isPlaying) {
      requestAnimationFrame(() => showResults(table, result));
      return;
    }

    const name = result.standings[result.winnerSeat].name;
    if (!match.elimination && result.reason !== 'echo-bomb') {
      const message = name.toUpperCase() + ' WINS!';
      winnerMessage.textContent = message;
      winnerMessage.hidden = false;
      startButton.hidden = true;
      winActions.hidden = false;
      menu.hidden = false;
      hud.hidden = true;
      showSeatLabels();
      announce(message);
      newGameButton.focus();
      return;
    }

    if (!result.finished) pickBotCards();
    renderResults(result, name);
  }

  function renderResults(
    result,
    name = result.standings[result.winnerSeat].name
  ) {
    const title = query('results-title');
    const content = query('results-body');
    const actions = query('results-actions');
    const echoBomb = result.reason === 'echo-bomb';
    title.textContent = echoBomb
      ? 'Echo Bomb Victory · ' + name
      : result.finished
        ? name + ' wins the match'
        : 'Round ' + result.roundId + ' · ' + name + ' wins';
    const standings = match.elimination
      ? renderStandings(result)
      : element('p', ticketCount(result.award) + ' earned by ' + name + '.');
    const resultLog = createMoveLog();
    resultLog.update(moveHistory);
    content.replaceChildren(
      standings,
      ...(moveHistory.length ? [resultLog.node] : [])
    );
    actions.replaceChildren();

    if (result.finished) {
      actions.append(
        action('New Game', () => startGame()),
        action('Leave Table', exitGame, 'action-danger')
      );
    } else {
      const human = result.standings[0];
      const limit = match.carryoverLimit(0);
      const cards = result.hands[0];
      if (!spectating && cards.length) {
        content.append(
          element(
            'p',
            limit
              ? 'Choose up to ' + limit + ' cards to keep.'
              : 'Your remaining cards'
          )
        );
        const cardList = element('div');
        cardList.className = 'carryover-cards';
        const buttons = [];
        function refreshSelection() {
          const kept = match.kept[0];
          for (const { button, card } of buttons) {
            const selected = kept.includes(card.id);
            button.setAttribute('aria-pressed', String(selected));
            button.disabled = !selected && kept.length >= limit;
          }
          content.replaceChild(renderStandings(result), content.firstChild);
        }
        for (const card of cards) {
          const label = handCardPoints(card, match.rules) + ' pts';
          const item = limit
            ? action(label, () => {
                const kept = match.kept[0];
                match.selectCarryover(
                  0,
                  kept.includes(card.id)
                    ? kept.filter(id => id !== card.id)
                    : [...kept, card.id]
                );
                refreshSelection();
              })
            : element('span', label);
          item.className = 'carryover-card';
          item.setAttribute(
            'aria-label',
            cardName(card) + ', ' + label
          );
          const preview = element('canvas');
          preview.width = 72;
          preview.height = 100;
          preview.setAttribute('aria-hidden', 'true');
          drawCardPreview(preview.getContext('2d'), card);
          item.prepend(preview);
          cardList.append(item);
          if (limit) buttons.push({ button: item, card });
        }
        content.append(cardList);
        if (limit) refreshSelection();
      }
      if (human.eliminated && !spectating) {
        actions.append(
          action('Spectate', () => {
            spectating = true;
            game.spectatorHands = profile.preferences.showHands;
            advance();
          }),
          action('Skip to Results', startSkip)
        );
      } else if (!spectating) {
        actions.append(action('Next Round', advance, 'action-primary'));
      }
      actions.append(
        action('Leave Table', () => openPause('leave'), 'action-danger')
      );
    }
    if (!results.open) results.showModal();
    announce(title.textContent);

    if (!result.finished && spectating && !skipping) {
      actions.prepend(
        action('Next Round', advance, 'action-primary'),
        action('Skip to Results', startSkip)
      );
      const table = game;
      const currentMatch = match;
      setTimeout(() => {
        if (
          game === table &&
          currentMatch.phase === 'intermission' &&
          currentMatch.lastResult === result &&
          !table.isPaused &&
          !skipping
        )
          advance();
      }, 2400);
    }
  }

  function settleRound(table, outcome) {
    if (table !== game) return;
    const result = match.settle(outcome);
    if (!result) return;
    if (result.winnerSeat === 0) {
      profile.award(matchId, result.standings[0].tickets);
      updateLifetimeTickets();
    }
    updateHud();
    if (!skipping) {
      const winner =
        result.winnerSeat === 0
          ? result.standings[0].name
          : 'Player ' + (result.winnerSeat + 1);
      table.announceRoundWinner(winner);
      announce(winner + ' wins the round!');
    }
    showResults(table, result);
  }

  function handleRoundError(table, attempt, error) {
    if (table !== game || attempt !== roundAttempt) return;
    console.error(error);
    announce('The deal could not finish.');
    openPause('retry');
  }

  function setRoundBusy(value) {
    busy = value;
    pauseButton.disabled = value;
    query('sort-button').disabled = value;
  }

  async function prepareRound(table, { returnedCards = 0 } = {}) {
    const attempt = ++roundAttempt;
    setRoundBusy(true);
    table.readyToDeal = false;
    canvas.style.cursor = '';
    wildColorStatus.textContent = '';
    announce('Shuffling…');
    try {
      table.resetDeck(match.roundSetup);
      moveLog.setSurge(null);
      table.draw();
      await new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );
      if (attempt !== roundAttempt) return;
      if (!(await table.shuffleDeck())) return;
      if (attempt !== roundAttempt) return;
      table.readyToDeal = true;
      const returned =
        returnedCards === 1
          ? '1 selected card was'
          : returnedCards + ' selected cards were';
      announce(
        returnedCards
          ? returned +
              ' returned to the deck to make room for the next deal. Click the draw pile to deal.'
          : 'Click the draw pile to deal.'
      );
      if (spectating && !table.isPaused && !skipping) await dealRound(table);
    } catch (error) {
      handleRoundError(table, attempt, error);
    } finally {
      if (attempt === roundAttempt) setRoundBusy(false);
    }
  }

  async function dealRound(table) {
    const attempt = roundAttempt;
    setRoundBusy(true);
    table.readyToDeal = false;
    canvas.style.cursor = '';
    announce('Dealing…');
    try {
      await table.deal();
    } catch (error) {
      handleRoundError(table, attempt, error);
    } finally {
      if (attempt === roundAttempt) setRoundBusy(false);
    }
  }

  function advance() {
    const selected = match.kept[0].length;
    if (!match.nextRound(game.startingCards)) return;
    results.close();
    updateHud();
    prepareRound(game, {
      returnedCards: selected - match.kept[0].length,
    });
  }

  async function startSkip() {
    const table = game;
    const currentMatch = match;
    if (skipping || !table || currentMatch.phase === 'finished') return;
    spectating = true;
    skipping = true;
    table.autoPlayOpponents = false;
    table.cancelOpponentTurn();
    if (results.open) results.close();
    updateHud();
    announce('Playing the remaining rounds…');
    try {
      while (game === table && (busy || table.playInProgress)) await frame();
      if (game !== table) return;
      table.disablePresentation();
      let actionsInRound = 0;
      while (game === table && currentMatch.phase !== 'finished') {
        if (table.isPaused) {
          await frame();
          continue;
        }
        if (currentMatch.phase === 'intermission') {
          pickBotCards();
          currentMatch.nextRound(table.startingCards);
          table.resetDeck(currentMatch.roundSetup);
          actionsInRound = 0;
        }
        if (!table.dealFinished) {
          if (!table.readyToDeal) await table.shuffleDeck();
          await table.deal();
        }
        if (game !== table || currentMatch.phase !== 'round') continue;
        if (!(await table.playOpponentTurn()))
          throw new Error('The next opponent could not move.');
        actionsInRound++;
        if (actionsInRound % 40 === 0) await frame();
        if (actionsInRound >= 6000)
          throw new Error('The remaining round exceeded the simulation limit.');
      }
      if (game !== table) return;
      skipping = false;
      updateHud();
      renderResults(currentMatch.lastResult);
    } catch (error) {
      if (game !== table) return;
      console.error(error);
      skipping = false;
      openPause('simulation');
    }
  }

  function startGame(settings) {
    if (!settings?.mode && !validateSettings()) return;
    if (!settings?.mode) {
      profile.save(readSettings());
      settings = profile.preferences;
    }
    ++roundAttempt;
    game?.stop();
    if (results.open) results.close();
    if (pause.open) pause.close();
    const personalities = settings.personalities
      .slice(0, settings.opponents)
      .map(choice => resolvePersonality(choice));
    match = new Match({ ...settings, personalities });
    matchId =
      globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random();
    spectating = false;
    skipping = false;
    showHands.checked = profile.preferences.showHands;
    const table = new Game(false, {
      numPlayers: match.participants.length,
      random: match.random,
      slowPlay: profile.preferences.slowPlay,
    });
    game = table;
    window.game = table;
    updateLifetimeTickets();
    moveHistory.length = 0;
    moveLog.node.open = false;
    moveLog.update(moveHistory);
    moveLog.setSurge(null);
    liveMoves.replaceChildren(moveLog.node);
    table.onEvent = event => {
      if (game !== table) return;
      if (!skipping) playCardSound(event.type);
      if (event.type === 'surge')
        moveLog.setSurge(
          ['started', 'stacked'].includes(event.outcome)
            ? event.multiplier
            : null
        );
      if (recordMove(moveHistory, event, match.round))
        moveLog.update(moveHistory);
    };
    if (profile.preferences.preferredName) {
      table.echo.players[0].name = profile.preferences.preferredName;
      match.participants[0].name = profile.preferences.preferredName;
    }
    for (let seat = 1; seat < table.echo.players.length; seat++) {
      const id = personalities[seat - 1];
      table.setPlayerDifficulty(seat, id);
      const name = 'P' + (seat + 1) + ' · ' + PERSONALITIES[id];
      table.echo.players[seat].name = name;
      match.participants[seat].name = name;
    }
    table.echo.players[0].sortByValue = profile.preferences.sortByValue;
    table.onHandSortChange = sortByValue =>
      profile.save({ ...profile.preferences, sortByValue });
    table.onRoundEnd = outcome => settleRound(table, outcome);
    table.onDealTap = handleDeal;
    table.onTouchHint = announce;
    table.onTurnChange = () => {
      if (game !== table) return;
      moveLog.setSurge(table.powerSurge?.multiplier);
      if (!table.echo.winner && !skipping) announce(turnMessage(table));
      wildColorStatus.textContent =
        table.activePlayer && table.wildColor
          ? `Wild color is ${table.wildColor}.`
          : '';
    };

    winnerMessage.hidden = true;
    winActions.hidden = true;
    startButton.hidden = false;
    menu.hidden = true;
    showSeatLabels(table.echo.players.slice(1));
    updateHud();
    table.run(CardHelp);
    prepareRound(table);
  }

  function chooseMode() {
    setSetupOpen(false);
    playOptions.hidden = false;
    startButton.hidden = true;
    announce('Choose Solo Play, Multiplayer, or Settings.');
    soloPlay.focus();
  }

  function title() {
    playOptions.hidden = true;
    startButton.hidden = false;
    setSetupOpen(false);
  }

  function setSetupOpen(open) {
    menuOptions.inert = !open;
    updateLifetimeTickets();
    startButton.setAttribute('aria-expanded', String(open));
    announce(
      open
        ? 'Choose your settings. Press Enter or choose Start to begin. Press Escape to close setup.'
        : 'Press Enter or choose Start to choose a play mode.'
    );
    startButton.focus();
  }

  function activateStart() {
    if (startButton.disabled) return;
    if (menuOptions.inert) chooseMode();
    else startGame();
  }

  function exitGame() {
    if (!game) return;
    ++roundAttempt;
    game.stop();
    showSeatLabels();
    game = null;
    match = null;
    window.game = null;
    if (results.open) results.close();
    if (pause.open) pause.close();
    updateLifetimeTickets();
    updateHud();
    clearCanvas();
    drawBg();
    winnerMessage.hidden = true;
    startButton.hidden = false;
    winActions.hidden = true;
    menu.hidden = false;
    setSetupOpen(false);
  }

  function resumeGame() {
    if (!game?.isPaused) return;
    game.setPaused(false);
    if (match.lastResult && game.echo.gameOver)
      showResults(game, match.lastResult);
    else if (spectating && !skipping && game.readyToDeal) dealRound(game);
  }

  function openPause(intent) {
    if (!game || (busy && intent !== 'retry')) return;
    const table = game;
    table.setPaused(true);
    const actions = query('pause-actions');
    const message = query('pause-message');
    const restart = match.elimination ? 'Restart Match' : 'Restart Game';
    const restartAction = () => startGame(match.settings);
    const close = () => {
      pause.close();
      resumeGame();
    };
    message.hidden = !intent;
    actions.replaceChildren();
    if (intent === 'restart' || intent === 'leave') {
      message.textContent =
        intent === 'restart'
          ? 'Start over with the same settings? Your earned tickets are saved.'
          : 'Leave this match? Your earned tickets are saved.';
      actions.append(
        action('Cancel', close),
        action(
          intent === 'restart' ? restart : 'Leave Table',
          intent === 'restart' ? restartAction : exitGame,
          intent === 'leave' ? 'action-danger-filled' : undefined
        )
      );
    } else if (intent === 'retry') {
      message.textContent =
        'The round could not be dealt. Try the deal again or leave the table.';
      actions.append(
        action('Retry Deal', () => {
          pause.close();
          table.setPaused(false);
          prepareRound(table);
        }),
        action('Leave Table', () => openPause('leave'), 'action-danger')
      );
    } else if (intent === 'simulation') {
      message.textContent =
        'The remaining rounds could not be completed. Your earned tickets are saved.';
      actions.append(action('Leave Table', exitGame, 'action-danger'));
    } else {
      const speedToggle = action('Slow play speed', () => {
        table.slowPlay = !table.slowPlay;
        speedToggle.setAttribute('aria-pressed', String(table.slowPlay));
        profile.save({ ...profile.preferences, slowPlay: table.slowPlay });
      });
      speedToggle.setAttribute('aria-pressed', String(table.slowPlay));
      actions.append(
        action('Resume', close, 'action-primary'),
        speedToggle,
        colorblindToggle(() => table.draw()),
        action(restart, () => openPause('restart')),
        action('Leave Table', () => openPause('leave'), 'action-danger')
      );
    }
    if (!pause.open) pause.showModal();
  }

  results.addEventListener('cancel', event => {
    event.preventDefault();
    if (match?.phase === 'intermission') openPause();
  });
  pause.addEventListener('cancel', event => {
    event.preventDefault();
    if (match?.phase === 'round' && game?.headless && !skipping) return;
    pause.close();
    resumeGame();
  });
  query('sort-button').addEventListener('click', () => game?.sortHand());
  pauseButton.addEventListener('click', () => openPause());
  skipButton.addEventListener('click', startSkip);
  showHands.addEventListener('change', () => {
    game.spectatorHands = showHands.checked;
    profile.save({ ...profile.preferences, showHands: showHands.checked });
  });
  const multiplayerEnabled = Boolean(
    document.querySelector('meta[name="echo-multiplayer"]')
  );
  const online = multiplayerEnabled
    ? setupMultiplayer(onlineRoot, liveMoves, () => {
        menu.hidden = false;
        chooseMode();
        multiplayerPlay.focus();
      })
    : null;
  multiplayerPlay.disabled = !online;
  query('multiplayer-availability').hidden = Boolean(online);
  function openMultiplayer() {
    announce('');
    menu.hidden = true;
    updateLifetimeTickets();
    online.open(profile.preferences.preferredName);
  }
  if (online?.resume()) openMultiplayer();
  multiplayerPlay.addEventListener('click', openMultiplayer);
  soloPlay.addEventListener('click', () => {
    playOptions.hidden = true;
    startButton.hidden = false;
    setSetupOpen(true);
  });
  query('play-back').addEventListener('click', title);
  query('solo-back').addEventListener('click', chooseMode);
  startButton.addEventListener('click', activateStart);
  newGameButton.addEventListener('click', () => startGame());
  query('exit-game').addEventListener('click', exitGame);
  function showHelp() {
    if (helpDialog.open) return;
    const touch = navigator.maxTouchPoints > 0;
    populateHelpRules(query('help-title'), query('help-rules'), touch);
    if (cardGuide) cardGuide.redraw();
    else cardGuide = populateCardGuide(query('help-cards'));
    helpDialog.showModal();
    previewTimer = setInterval(() => {
      if (!reducedMotion?.matches) cardGuide.advance();
    }, 1400);
  }
  setupSettings(profile, showHelp);
  helpButton.addEventListener('click', showHelp);
  helpDialog.addEventListener('close', () => {
    clearInterval(previewTimer);
  });
  const resetError = query('ticket-reset-error');
  query('reset-tickets').addEventListener('click', () => {
    resetError.hidden = true;
    ticketResetDialog.showModal();
  });
  query('cancel-ticket-reset').addEventListener('click', () =>
    ticketResetDialog.close()
  );
  query('confirm-ticket-reset').addEventListener('click', () => {
    if (!profile.resetLifetimeTickets()) {
      resetError.hidden = false;
      return;
    }
    updateLifetimeTickets();
    ticketResetDialog.close();
  });
  startButton.disabled = false;
  helpButton.disabled = false;
  announce('Press Enter or choose Start to choose a play mode.');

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
  function handleDeal(event) {
    if (!game?.readyToDeal || game.isPaused || !overDrawPile(event)) return;
    dealRound(game);
  }
  canvas.addEventListener('click', handleDeal);

  document.addEventListener('keydown', event => {
    if (
      helpDialog.open ||
      event.defaultPrevented ||
      event.target?.closest?.('dialog') ||
      event.isComposing ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;

    if (
      event.key.toLowerCase() === 'b' &&
      !event.repeat &&
      menu.hidden &&
      !liveMoves.hidden &&
      !event.target?.isContentEditable &&
      !event.target?.closest?.('input, select, textarea')
    ) {
      event.preventDefault();
      panelToggle.click();
      return;
    }

    if (online && !onlineRoot.hidden) {
      if (event.key === 'Escape' && !event.repeat) {
        event.preventDefault();
        online.back();
      }
      return;
    }

    if (
      !game &&
      event.key === 'Escape' &&
      (!menuOptions.inert || !playOptions.hidden)
    ) {
      event.preventDefault();
      if (!event.repeat) {
        if (menuOptions.inert) title();
        else chooseMode();
      }
      return;
    }
    if (
      event.target?.isContentEditable ||
      event.target?.closest?.('input, select, textarea')
    )
      return;

    if (
      !game &&
      playOptions.hidden &&
      event.key === 'Enter' &&
      (event.target === startButton || !event.target?.closest?.('button'))
    ) {
      event.preventDefault();
      if (!event.repeat) activateStart();
      return;
    }

    if (
      game &&
      !event.repeat &&
      !busy &&
      !pause.open &&
      !results.open &&
      match.phase !== 'finished'
    ) {
      if (event.key === 'Escape' || event.key.toLowerCase() === 'r') {
        event.preventDefault();
        openPause(event.key.toLowerCase() === 'r' ? 'restart' : undefined);
      }
    }
  });
} catch (error) {
  console.error(error);
  announce('Echo could not start.');
}
