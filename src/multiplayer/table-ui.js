import { clearCanvas, drawBg, drawCardPreview } from '../display.js';
import { currentTurnMessage } from '../turn-message.js';
import { describeCard } from '../components/card-help.js';
import { showSeatLabels } from '../components/seat-labels.js';
import { CanvasGame, seatName } from './canvas-game.js';

export function createTableUI({
  element,
  button,
  open,
  leave,
  send,
  preference,
}) {
  let room;
  let connected;
  let game;
  let gameKey;
  let decisionKey;
  let tableRoot;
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
    tableRoot.replaceChildren(...board());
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
    const help = describeCard(card);
    const node = button(help.name, run);
    node.className = 'online-card';
    if (raised) node.classList.add('online-selected');
    if (unavailable) node.classList.add('online-unavailable');
    node.setAttribute('aria-label', node.textContent);
    node.dataset.focusKey = card.id;
    if (help) {
      node.title = help.name + '\n' + help.description;
      const stop = () => clearTimeout(showHelpTimer);
      node.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch')
          showHelpTimer = setTimeout(() => {
            if (!node.isConnected) return;
            open(help.name, [], '', null, help.description);
          }, 500);
      });
      for (const event of ['pointerup', 'pointercancel', 'pointerleave'])
        node.addEventListener(event, stop);
      node.addEventListener('contextmenu', event => {
        event.preventDefault();
        stop();
        open(help.name, [], '', null, help.description);
      });
      node.addEventListener('keydown', event => {
        if (event.key === 'F1' || event.key.toLowerCase() === 'h') {
          event.preventDefault();
          open(help.name, [], '', null, help.description);
        }
      });
    }
    const canvas = element('canvas');
    canvas.width = 72;
    canvas.height = 100;
    canvas.setAttribute('aria-hidden', 'true');
    drawCardPreview(canvas.getContext('2d'), card);
    node.replaceChildren(canvas);
    return node;
  }

  function menu() {
    const controls = element('div', undefined, 'online-actions');
    controls.append(
      button(sort ? 'Sort by Color' : 'Sort by Value', () => {
        if (game) game.sortHand();
        else {
          sort = !sort;
          preference('sort', sort);
        }
        controls.closest('dialog').close();
      }),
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
    if (table.pending?.kind === 'follow-up') return 'Play a card or pass.';
    if (table.pending?.kind === 'bomb') return 'Counter the Bomb or concede.';
    if (table.pending?.kind === 'turn') return 'Your turn';
    if (table.presentation === 'dealing') return 'Dealing cards…';
    const banners = {
      'draw-banner': 'Forced draw',
      fusion: 'Echo Bomb fusion',
      reversed: 'Reversed',
      skipped: 'Skipped',
      'echo-reveal': 'Echo replay',
      battle: 'Battle',
      shield: 'Blocked',
    };
    if (table.resolving)
      return banners[table.presentation] ?? 'Resolving play…';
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
    const header = element('header', undefined, 'online-table-head');
    const menuButton = button('Menu', menu);
    menuButton.dataset.focusKey = 'menu';
    header.append(
      element(
        'h1',
        room.settings.mode === 'quick' ? 'Quick Game' : 'Round ' + table.round
      ),
      menuButton
    );
    if (room.phase === 'intermission') {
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
    if (room.phase === 'results') {
      const winner = table.seats.find(seat => seat.row === table.winner);
      const title = seatName(winner);
      const actions = element('div', undefined, 'online-actions');
      actions.append(
        button(
          table.returned ? 'Waiting for players…' : 'Return to Lobby',
          () => command('return'),
          !connected || table.returned
        ),
        button('Leave Table', leave, !connected)
      );
      return [
        header,
        element('h2', title + ' wins!'),
        clock(table.returnBy),
        standings(table),
        actions,
      ];
    }

    const current = element('p', tableStatus(table), 'online-turn');
    current.setAttribute('role', 'status');
    current.append(clock(table.deadline, table.pausedAt));
    const actions = element('div', undefined, 'match-actions');
    actions.append(menuButton);
    if (room.table.hand.length)
      actions.append(button('Sort', () => game.sortHand()));
    if (table.pending?.kind === 'review')
      actions.append(
        button('Keep Player', () => command('keep-player'), !connected),
        button('Remove Player', () => command('remove-player'), !connected)
      );
    const players = element('table', undefined, 'match-standings');
    const heading = element('tr');
    const labels = ['Player', 'Cards'];
    if (room.settings.mode === 'elimination') labels.push('Points');
    for (const label of labels) {
      const cell = element('th', label);
      cell.scope = 'col';
      heading.append(cell);
    }
    players.createTHead().append(heading);
    const body = element('tbody');
    for (const seat of table.seats) {
      const row = element('tr');
      const name = element('th', seatName(seat));
      name.scope = 'row';
      if (seat.reconnectBy) {
        const recovery = element('small');
        recovery.dataset.recovery = seat.reconnectBy;
        name.append(recovery);
      }
      const info = seat.departed
        ? 'Left'
        : seat.eliminated
          ? 'Out'
          : String(seat.count);
      row.append(name, element('td', info));
      if (room.settings.mode === 'elimination')
        row.append(element('td', String(seat.points)));
      body.append(row);
    }
    players.append(body);
    return [
      element(
        'h2',
        room.settings.mode === 'quick' ? 'Players' : 'Round ' + table.round
      ),
      players,
      actions,
      current,
      element(
        'p',
        game.touchCard || game.comboSelection ? currentTurnMessage(game) : '',
        'online-hint'
      ),
      ...(table.effect ? [element('p', table.effect)] : []),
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
            : seat.points == null
              ? seat.count + ' cards'
              : seat.eliminated
                ? 'Out'
                : seat.points +
                  ' pts' +
                  (room.phase === 'intermission'
                    ? seat.ready
                      ? ' · Ready'
                      : ' · Waiting'
                    : '')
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
      if (room.phase === 'playing') updateCanvas();
      else stop();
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
