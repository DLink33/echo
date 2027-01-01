import {
  button,
  element,
  standingsRow,
  standingsTable,
} from '../components/match-ui.js';
import { clearCanvas, drawBg, drawCardPreview } from '../display.js';
import { currentTurnMessage, effectMessages } from '../turn-message.js';
import {
  help,
  plainHelpText,
  renderHelpBlocks,
} from '../components/help-content.js';
import { showSeatLabels } from '../components/seat-labels.js';
import { CanvasGame, seatName } from './canvas-game.js';
import { createMoveLog } from '../components/move-log.js';
import { colorblindToggle } from '../components/colorblind-mode.js';

export function createTableUI({
  open,
  leave,
  send,
  preference,
  confirm,
  liveMoves,
}) {
  let room;
  let connected;
  let game;
  let gameKey;
  let decisionKey;
  let tableRoot;
  let moveLog;
  let moveLogKey;
  const carry = new Set();
  let sort = preference('sort') === true;
  let showHelpTimer;

  function stop() {
    if (!game) return;
    game.stop();
    showSeatLabels();
    game = null;
    clearCanvas();
    drawBg();
  }

  function updateCanvas() {
    const key = [room.id, room.table.match, room.table.round].join('/');
    const newRound = !game || key !== gameKey;
    if (newRound) {
      stop();
      game = new CanvasGame(room, command);
      if (room.you === 0) game.endGame = endGame;
      gameKey = key;
      game.local.sortByValue = sort;
      game.onHandSortChange = value => {
        sort = value;
        preference('sort', value);
      };
      game.onTouchHint = text => {
        const hint = tableRoot?.querySelector('.online-hint');
        if (hint) hint.textContent = text;
      };
      game.onTurnChange = () =>
        game.onTouchHint(
          game.touchCard || game.comboSelection ? currentTurnMessage(game) : ''
        );
      game.run();
    }
    game.apply(room.table, connected);
    if (newRound) showSeatLabels(game.echo.players);
  }

  function command(type, data = {}, decision = room.table.pending?.id) {
    return send(type, data, room.id, room.table.match, decision);
  }

  function repaint() {
    if (!tableRoot?.isConnected) return;
    const focus =
      tableRoot.contains(document.activeElement) &&
      document.activeElement.dataset.focusKey;
    const scroll = tableRoot.querySelector('.online-hand')?.scrollLeft ?? 0;
    const logScroll = moveLog.list.scrollTop;
    tableRoot.replaceChildren(...board());
    if (logScroll) moveLog.list.scrollTop = logScroll;
    if (scroll) {
      const hand = tableRoot.querySelector('.online-hand');
      if (hand) hand.scrollLeft = scroll;
    }
    if (focus)
      [...tableRoot.querySelectorAll('[data-focus-key]')]
        .find(node => node.dataset.focusKey === focus)
        ?.focus();
  }

  function cardButton(card, run, { selected: raised, unavailable }) {
    const { name, blocks } = help.describeCard(card);
    const node = button(name, run);
    node.className = 'online-card';
    if (raised) node.classList.add('online-selected');
    if (unavailable) node.classList.add('online-unavailable');
    node.setAttribute('aria-label', node.textContent);
    node.dataset.focusKey = card.id;
    node.title = name + '\n' + plainHelpText(blocks);
    const showHelp = input => {
      const { blocks } = help.describeCard(card, { input });
      open(name, renderHelpBlocks(blocks), '', null);
    };
    const stop = () => clearTimeout(showHelpTimer);
    node.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch')
        showHelpTimer = setTimeout(() => {
          if (node.isConnected) showHelp('touch');
        }, 500);
    });
    for (const event of ['pointerup', 'pointercancel', 'pointerleave'])
      node.addEventListener(event, stop);
    node.addEventListener('contextmenu', event => {
      event.preventDefault();
      stop();
      showHelp(event.pointerType === 'touch' ? 'touch' : 'mouse');
    });
    node.addEventListener('keydown', event => {
      if (event.key === 'F1' || event.key.toLowerCase() === 'h') {
        event.preventDefault();
        showHelp('mouse');
      }
    });
    const canvas = element('canvas');
    canvas.width = 72;
    canvas.height = 100;
    canvas.setAttribute('aria-hidden', 'true');
    drawCardPreview(canvas.getContext('2d'), card);
    node.replaceChildren(canvas);
    return node;
  }

  function endGame() {
    const { id, table } = room;
    confirm(
      'End game for everyone?',
      'Everyone will return to this lobby. Tickets from completed rounds are kept. This ends the match without awarding a winner.',
      'End Game',
      () => send('end-game', {}, id, table.match)
    );
  }

  function menu() {
    const controls = element('div', undefined, 'online-actions');
    const sortButton = button(sort ? 'Sort by Color' : 'Sort by Value', () => {
      if (game) game.sortHand();
      else {
        sort = !sort;
        preference('sort', sort);
      }
      controls.closest('dialog').close();
    });
    sortButton.classList.add('touch-sort');
    controls.append(
      sortButton,
      colorblindToggle(() => {
        if (!game) repaint();
      }),
      ...(room.you === 0 ? [button('End Game', endGame, !connected)] : []),
      button('Leave Table', leave)
    );
    open(
      'Table menu',
      [controls],
      '',
      null,
      'The game and its timers continue while this menu is open.'
    );
    controls
      .closest('dialog')
      .querySelector('form > .online-actions:last-child button').textContent =
      'Resume';
  }

  function tableStatus(table) {
    if (!connected) return 'Waiting to reconnect…';
    if (table.pending?.kind === 'shield')
      return 'Respond to ' + table.pending.attack + '.';
    if (table.pending?.kind === 'forced-draw')
      return 'Draw ' + table.pending.count + ' cards.';
    if (table.pending?.kind === 'color') return 'Choose the active color.';
    if (table.pending?.kind === 'detonate')
      return 'Tap the Echo Bomb to detonate.';
    if (table.pending?.kind === 'review')
      return table.pending.name + ' missed ' + table.pending.misses + ' turns.';
    if (table.reviewing) return 'Waiting for the host to review missed turns.';
    if (table.pending?.kind === 'follow-up')
      return table.pending.echoSequence
        ? 'Build a run on the exposed Sequence or pass.'
        : 'Play a card or pass.';
    if (table.pending?.kind === 'bomb') return 'Counter the Bomb or concede.';
    if (table.pending?.kind === 'turn') return 'Your turn';
    if (table.presentation === 'dealing') return 'Dealing cards…';
    if (table.presentation === 'shuffle') return 'Shuffling…';
    if (table.presentation === 'refill') return 'Refilling the draw pile…';
    if (table.resolving)
      return table.animation?.effect?.text ?? 'Resolving play…';
    const active = table.seats.find(seat => seat.row === table.active);
    return active ? seatName(active) + '’s turn' : 'Preparing the round…';
  }

  function clock(deadline, paused) {
    const timer = element('span', undefined, 'online-clock');
    if (deadline != null) timer.dataset.deadline = deadline;
    if (paused != null) timer.dataset.paused = paused;
    return timer;
  }

  function board() {
    const table = room.table;
    const menuButton = button('Menu', menu);
    menuButton.dataset.focusKey = 'menu';
    const elimination = room.settings.mode === 'elimination';
    if (room.phase === 'intermission') {
      const header = element('header', undefined, 'online-table-head');
      header.append(
        element('h1', elimination ? 'Round ' + table.round : 'Quick Game'),
        menuButton
      );
      const winner = table.seats.find(seat => seat.row === table.roundWinner);
      const name = seatName(winner);
      const ready = table.pending?.kind === 'ready';
      const limit = table.pending?.limit ?? 0;
      const announcement = element(
        'p',
        ready
          ? limit
            ? 'Choose up to ' + limit + ' cards to keep.'
            : 'Confirm when you are ready for the next round.'
          : 'Waiting for the next round.'
      );
      announcement.append(clock(table.deadline));
      const hand = element('div', undefined, 'online-hand');
      if (ready && limit) {
        for (const card of table.hand) {
          const item = cardButton(
            card,
            () => {
              if (carry.has(card.id)) carry.delete(card.id);
              else if (carry.size < limit) carry.add(card.id);
              repaint();
            },
            {
              selected: carry.has(card.id),
              unavailable: carry.size >= limit && !carry.has(card.id),
            }
          );
          item.setAttribute('aria-pressed', String(carry.has(card.id)));
          hand.append(item);
        }
      }
      return [
        header,
        element('h2', name + ' wins the round'),
        standings(table),
        moveLog.node,
        announcement,
        ...(ready
          ? [
              hand,
              button(
                'Ready',
                () => command('ready', { cards: [...carry] }),
                !connected
              ),
            ]
          : []),
      ];
    }
    const current = element('p', tableStatus(table), 'online-turn');
    current.setAttribute('role', 'status');
    current.append(clock(table.deadline, table.pausedAt));
    const header = element('header', undefined, 'match-actions round-header');
    header.append(
      element('h2', elimination ? 'Round ' + table.round : 'Players')
    );
    if (table.hand.length) {
      const sortButton = button('Sort', () => game.sortHand());
      sortButton.classList.add('touch-sort');
      header.append(sortButton);
    }
    header.append(menuButton);
    const actions = element('div', undefined, 'match-actions');
    if (table.pending?.kind === 'review') {
      actions.classList.add('review-actions');
      actions.append(
        button('Keep Player', () => command('keep-player'), !connected),
        button('Remove Player', () => command('remove-player'), !connected)
      );
    }
    const labels = ['Player', 'Cards'];
    if (elimination) labels.push('Points');
    const players = standingsTable(
      labels,
      table.seats.map(seat => {
        const info = seat.departed
          ? 'Left'
          : seat.eliminated
            ? 'Out'
            : seat.count;
        const cells = [seatName(seat), info];
        if (elimination) cells.push(seat.points);
        const row = standingsRow(cells);
        if (seat.reconnectBy) {
          const recovery = element('small');
          recovery.dataset.recovery = seat.reconnectBy;
          row.firstElementChild.append(recovery);
        }
        return row;
      })
    );
    players.className = 'match-standings';
    return [
      header,
      players,
      actions,
      current,
      element(
        'p',
        game.touchCard || game.comboSelection ? currentTurnMessage(game) : '',
        'online-hint'
      ),
      ...effectMessages(game).map(message => element('p', message)),
    ];
  }

  function standings(table) {
    const list = element('ol', undefined, 'online-list');
    for (const seat of table.seats) {
      const name = seatName(seat);
      const line = element('li');
      const penalty = seat.penalty ? ' · −' + seat.penalty : '';
      line.append(
        element('strong', name + penalty),
        element(
          'span',
          seat.departed
            ? 'Left'
            : seat.eliminated
              ? 'Out'
              : seat.points + ' pts' + (seat.ready ? ' · Ready' : ' · Waiting')
        )
      );
      list.append(line);
    }
    return list;
  }

  return {
    render(next, online) {
      room = next;
      connected = online;
      const matchKey = room.id + '/' + room.table.match;
      if (matchKey !== moveLogKey) {
        moveLog = createMoveLog();
        moveLogKey = matchKey;
      }
      moveLog.update(room.table.moves ?? []);
      moveLog.setSurge(room.phase === 'playing' ? room.table.surge : null);
      const logScroll = moveLog.list.scrollTop;
      if (room.phase === 'playing') {
        if (liveMoves.firstElementChild !== moveLog.node)
          liveMoves.replaceChildren(moveLog.node);
        updateCanvas();
      } else stop();
      const key =
        room.id +
        '/' +
        room.table.match +
        '/' +
        room.table.round +
        '/' +
        room.table.pending?.id;
      if (key !== decisionKey) {
        carry.clear();
        decisionKey = key;
      }
      const priorScroll = tableRoot?.querySelector('.online-hand')?.scrollLeft;
      const oldFocus =
        tableRoot?.contains(document.activeElement) &&
        document.activeElement.dataset.focusKey;
      tableRoot = element('div', undefined, 'online-table');
      tableRoot.addEventListener('keydown', event => {
        if (
          !event.target.closest('.online-hand') ||
          !['ArrowLeft', 'ArrowRight'].includes(event.key)
        )
          return;
        event.preventDefault();
        const sibling =
          event.key === 'ArrowLeft'
            ? event.target.previousElementSibling
            : event.target.nextElementSibling;
        sibling?.focus();
      });
      tableRoot.append(...board());
      if (logScroll)
        requestAnimationFrame(() => {
          moveLog.list.scrollTop = logScroll;
        });
      if (oldFocus)
        requestAnimationFrame(() =>
          [...tableRoot.querySelectorAll('[data-focus-key]')]
            .find(node => node.dataset.focusKey === oldFocus)
            ?.focus()
        );

      if (priorScroll)
        requestAnimationFrame(() => {
          const hand = tableRoot.querySelector('.online-hand');
          if (hand) hand.scrollLeft = priorScroll;
        });
      return tableRoot;
    },
    stop,
    reject(id) {
      game?.reject(id);
    },
    back() {
      if (game?.comboSelection || game?.touchCard) game.clearSelection();
      else menu();
    },
  };
}
