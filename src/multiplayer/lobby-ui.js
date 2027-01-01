import {
  button,
  element,
  scoreCells,
  standingsRow,
  standingsTable,
  ticketCount,
} from '../components/match-ui.js';
import { MultiplayerClient } from './client.js';
import { createTableUI } from './table-ui.js';
import { createMoveLog } from '../components/move-log.js';
import {
  CPUs,
  DEFAULT_SETTINGS,
  checkName,
  validSettings,
} from './settings.js';
import { IDLE_WARNING_MS, modeName } from './protocol.js';

export function preference(key, value) {
  try {
    if (value !== undefined)
      localStorage.setItem('echo.online.' + key, JSON.stringify(value));
    return JSON.parse(localStorage.getItem('echo.online.' + key));
  } catch {
    return value ?? null;
  }
}

function rememberedRoom(value) {
  try {
    if (value !== undefined) {
      if (value) sessionStorage.setItem('echo.online.room', value);
      else sessionStorage.removeItem('echo.online.room');
    }
    return sessionStorage.getItem('echo.online.room');
  } catch {
    return null;
  }
}

function options(entries, value) {
  const select = element('select');
  for (const [key, label] of entries) {
    const item = element('option', label);
    item.value = key;
    select.append(item);
  }
  select.value = String(value);
  return select;
}

function inputNumber(min, max, value) {
  const input = element('input');
  Object.assign(input, { type: 'number', min, max, value, required: true });
  return input;
}

let fieldId = 0;

function field(label, control) {
  const node = element('label', undefined, 'online-field');
  const caption = element('span', label);
  caption.id = 'online-field-' + ++fieldId;
  control.setAttribute('aria-labelledby', caption.id);
  node.append(caption, control);
  return node;
}

function settingsText(settings) {
  const carryover =
    settings.carryover === 'all'
      ? 'Entire hand'
      : settings.carryover
        ? 'Keep up to ' + settings.carryover
        : 'No carryover';
  return [
    modeName(settings.mode),
    ...(settings.mode === 'elimination'
      ? [settings.startingPoints + ' pts', carryover]
      : []),
    settings.slowPlay ? 'Slow' : 'Normal',
    settings.timer
      ? settings.timer + 's · ' + settings.misses + ' missed turns'
      : 'Timer off',
  ].join(' · ');
}

export function setupMultiplayer(root, liveMoves, exit) {
  let packet;
  let connected = false;
  let status = '';
  let notice = '';
  let form;
  let priorRoom;
  let leaving = false;
  let name = preference('name');
  let directoryDefault;
  let settings = validSettings(preference('settings')) ?? DEFAULT_SETTINGS;
  const client = new MultiplayerClient(receive, message, connection);
  const content = element('div');
  const statusLine = element('p', '', 'online-status');
  statusLine.setAttribute('role', 'status');
  const modal = element('dialog', undefined, 'online-modal');
  root.append(statusLine, content, modal);
  const table = createTableUI({
    open,
    leave,
    send,
    preference,
    confirm,
    liveMoves,
  });

  function connection(text, ready) {
    const changed = connected !== ready || status !== text;
    connected = ready;
    status = text;
    if (changed && !ready) render();
  }

  function receive(state) {
    // An existing room owns its roster, including when reconnecting.
    if (state.room) directoryDefault = '';
    if (state.name) {
      name = state.name;
      preference('name', name);
    }
    if (priorRoom && !state.room && !notice && !leaving)
      notice =
        'Your previous room is unavailable. The server may have restarted. Join or create a lobby to continue.';
    const phaseChanged =
      packet?.room?.phase !== state.room?.phase ||
      packet?.room?.id !== state.room?.id;
    packet = state;
    packet.receivedAt = performance.now();
    priorRoom = state.room?.id;
    if (!state.room) leaving = false;
    rememberedRoom(priorRoom ?? '');
    if (state.room?.phase === 'waiting' && state.room.you === 0) {
      settings = state.room.settings;
      preference('settings', settings);
    }
    if (
      modal.open &&
      (phaseChanged ||
        (form?.decision && form.decision !== state.room?.table?.pending?.id))
    )
      modal.close();
    render();
  }

  function message(event) {
    if (event.type === 'error') {
      notice = event.message;
      table.reject(event.id);
    }
    if (event.type === 'notice') notice = event.message;
    if (event.id && form?.action === event.id) {
      if (event.type === 'ack') modal.close();
      else if (event.type === 'error') {
        form.error.textContent = event.message;
        form.submit.disabled = false;
      }
    }
    if (event.type !== 'ack') updateStatus();
  }

  function send(type, data, room = packet?.room?.id, match, decision) {
    if (!connected) return;
    notice = '';
    updateStatus();
    if (type === 'leave') leaving = true;
    return client.send(type, data, room, match, decision);
  }

  function updateStatus() {
    statusLine.textContent = [status, notice].filter(Boolean).join(' ');
    statusLine.hidden = !statusLine.textContent;
  }

  function back() {
    const picker = content.querySelector('.cpu-options:popover-open');
    if (picker) return picker.hidePopover();
    if (packet?.room?.table && connected) return table.back();
    if (packet?.room && connected) return leave();
    client.close();
    table.stop();
    root.hidden = true;
    liveMoves.hidden = true;
    exit();
  }

  function open(title, fields, submitLabel, submit, detail, decision) {
    const heading = element('h2', title);
    modal.setAttribute('aria-label', title);
    const body = element('form');
    const error = element('p', '', 'online-error');
    error.setAttribute('role', 'alert');
    const save = element('button', submitLabel);
    save.type = 'submit';
    const actions = element('div', undefined, 'online-actions');
    actions.append(button(submit ? 'Cancel' : 'Back', () => modal.close()));
    if (submit) actions.append(save);
    body.append(
      ...(detail ? [element('p', detail)] : []),
      ...fields,
      error,
      actions
    );
    body.addEventListener('submit', event => {
      event.preventDefault();
      const id = submit?.();
      if (id) {
        form.action = id;
        save.disabled = true;
      }
    });
    form = { error, submit: save, action: null, decision };
    modal.replaceChildren(heading, body);
    if (!modal.open) modal.showModal();
    fields[0]?.querySelector('input, select')?.focus();
  }

  function editName(type = 'name', id) {
    const input = element('input');
    input.value = directoryDefault || name || '';
    input.required = true;
    input.maxLength = 40;
    input.autocomplete = 'nickname';
    open(
      'Display name',
      [field('Name', input)],
      type === 'create' ? 'Create Lobby' : type === 'join' ? 'Join' : 'Save',
      () => {
        const result = checkName(input.value);
        if (result.error) {
          form.error.textContent = result.error;
          return;
        }
        directoryDefault = '';
        return send(
          type,
          { name: result.name, ...(type === 'create' ? { settings } : {}) },
          id
        );
      },
      'Use 1–12 letters, digits, spaces, underscores or hyphens.'
    );
  }

  function enterRoom(type, id) {
    const displayName = directoryDefault || name;
    if (displayName)
      send(
        type,
        { name: displayName, ...(type === 'create' ? { settings } : {}) },
        id
      );
    else editName(type, id);
  }

  function editSettings(room) {
    const current = room.settings;
    const mode = options(
      [
        ['elimination', 'Elimination'],
        ['quick', 'Quick Game'],
      ],
      current.mode
    );
    const points = inputNumber(
      1,
      Number.MAX_SAFE_INTEGER,
      current.startingPoints
    );
    const carry = options(
      [
        ['none', 'None'],
        ['limit', 'Limit'],
        ['all', 'Entire Hand'],
      ],
      current.carryover === 'all' ? 'all' : current.carryover ? 'limit' : 'none'
    );
    const limit = inputNumber(1, 178, Number(current.carryover) || 1);
    const speed = options(
      [
        ['normal', 'Normal'],
        ['slow', 'Slow'],
      ],
      current.slowPlay ? 'slow' : 'normal'
    );
    const timer = options(
      [
        [0, 'Off'],
        [30, '30 seconds'],
        [60, '60 seconds'],
        [90, '90 seconds'],
      ],
      current.timer
    );
    const misses = inputNumber(1, 5, current.misses);
    const limits = field('Card limit', limit);
    const elimination = element('fieldset');
    elimination.append(
      element('legend', 'Elimination'),
      field('Starting points', points),
      field('Carryover', carry),
      limits
    );
    const fields = [
      field('Mode', mode),
      elimination,
      field('Play speed', speed),
      field('Turn timer', timer),
      field('Missed turns before review', misses),
    ];
    const host = room.you === 0;
    function update() {
      elimination.hidden = mode.value !== 'elimination';
      points.disabled = elimination.hidden || !host;
      limits.hidden = carry.value !== 'limit';
      limit.disabled = limits.hidden || elimination.hidden || !host;
      misses.disabled = timer.value === '0' || !host;
    }
    mode.addEventListener('change', update);
    carry.addEventListener('change', update);
    timer.addEventListener('change', update);
    if (!host)
      for (const control of [mode, points, carry, limit, speed, timer, misses])
        control.disabled = true;
    update();
    open(
      'Lobby settings',
      fields,
      'Apply',
      host
        ? () =>
            send('settings', {
              settings: {
                mode: mode.value,
                startingPoints: points.disabled
                  ? current.startingPoints
                  : Number(points.value),
                carryover: elimination.hidden
                  ? current.carryover
                  : carry.value === 'all'
                    ? 'all'
                    : carry.value === 'limit'
                      ? Number(limit.value)
                      : 0,
                slowPlay: speed.value === 'slow',
                timer: Number(timer.value),
                misses: Number(misses.value),
              },
            })
        : null
    );
  }

  function addCpu(seat) {
    const menu = element('div', undefined, 'cpu-options');
    menu.popover = 'auto';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'CPU personality');
    const trigger = button(
      'Add CPU',
      () => {
        const bounds = trigger.getBoundingClientRect();
        const below = innerHeight - bounds.bottom;
        const menuHeight = menu.childElementCount * bounds.height + 10;
        const above = below < menuHeight + 12 && bounds.top > below;
        const space = above ? bounds.top : below;
        menu.style.right = innerWidth - bounds.right + 'px';
        menu.style.top = (above ? bounds.top - 4 : bounds.bottom + 4) + 'px';
        menu.style.transform = above ? 'translateY(-100%)' : '';
        menu.style.maxHeight = space - 12 + 'px';
      },
      !connected
    );
    trigger.popoverTargetElement = menu;
    trigger.setAttribute('aria-haspopup', 'menu');
    buttonKey(trigger, 'seat-' + seat);
    for (const [cpu, label] of Object.entries(CPUs)) {
      const choice = button(label, () => {
        menu.hidePopover();
        trigger.focus();
        send('cpu', { seat, cpu });
      });
      choice.setAttribute('role', 'menuitem');
      choice.tabIndex = -1;
      choice.autofocus = cpu === 'random';
      menu.append(choice);
    }
    menu.addEventListener('keydown', event => {
      if (event.key === 'Tab') return menu.hidePopover();
      const item = event.target;
      const next = {
        ArrowDown: item.nextElementSibling ?? menu.firstElementChild,
        ArrowUp: item.previousElementSibling ?? menu.lastElementChild,
        Home: menu.firstElementChild,
        End: menu.lastElementChild,
      }[event.key];
      if (next) {
        event.preventDefault();
        next.focus();
      }
    });
    return [trigger, menu];
  }

  function editCpu(entry, seat) {
    const select = options(Object.entries(CPUs), entry.cpu);
    open('Edit CPU', [field('Personality', select)], 'Save', () =>
      send('cpu', { seat, cpu: select.value, key: entry.key })
    );
    modal.querySelector('.online-actions').prepend(
      button('Remove CPU', () => {
        const id = send('remove', { seat, key: entry.key });
        if (id) form.action = id;
      })
    );
  }

  function confirm(title, text, label, run) {
    open(title, [], label, run, text);
  }

  function leave() {
    const room = packet?.room;
    if (!room) return back();
    if (
      room.phase === 'waiting' &&
      (room.you !== 0 || room.seats.filter(entry => entry?.name).length < 2)
    )
      return send('leave', {});
    const waiting = room.phase === 'waiting';
    confirm(
      waiting ? 'Close lobby?' : 'Leave table?',
      waiting
        ? 'Everyone will be returned to the directory.'
        : 'Leaving forfeits your seat in this match.',
      waiting ? 'Close Lobby' : 'Leave Table',
      () => send('leave', { confirm: true }, room.id, room.table?.match)
    );
  }

  function directory() {
    const displayName = directoryDefault || name;
    const heading = element('h1', 'Multiplayer');
    const actions = element('div', undefined, 'online-actions');
    actions.append(
      button('Back', back),
      button('Edit Name', () => editName(), !connected),
      button('Create Lobby', () => enterRoom('create'), !connected)
    );
    if (!client.enabled && !connected)
      actions.append(button('Reconnect', () => client.open()));
    const rows = (packet?.directory ?? []).map(lobby => {
      const { status, humans, cpus, capacity } = lobby;
      const label =
        status === 'in-match'
          ? 'In match'
          : status === 'full'
            ? 'Full'
            : 'Waiting';
      const row = standingsRow([
        lobby.title,
        `${humans + cpus} / ${capacity}`,
        label,
      ]);
      const [title, players, availability] = row.children;
      title.append(
        element(
          'small',
          [
            modeName(lobby.mode),
            lobby.timer ? lobby.timer + 's' : 'Timer off',
          ].join(' · ')
        )
      );
      if (cpus) players.append(element('small', cpus + ' CPU'));
      if (status === 'waiting') {
        const join = button(
          'Join',
          () => enterRoom('join', lobby.id),
          !connected
        );
        join.setAttribute('aria-label', 'Join ' + lobby.title);
        buttonKey(join, lobby.id);
        availability.append(join);
      }
      return row;
    });
    const table = standingsTable(['Lobby', 'Players', 'Status'], rows);
    table.className = 'lobby-directory';
    table.setAttribute('aria-labelledby', 'lobbies-heading');
    const directoryHeading = element('h2', 'Lobbies');
    directoryHeading.id = 'lobbies-heading';
    return [
      heading,
      element(
        'p',
        displayName ? 'Playing as ' + displayName : 'Browsing as a guest'
      ),
      actions,
      directoryHeading,
      rows.length ? table : element('p', 'No lobbies yet.'),
    ];
  }

  function lastGame(result) {
    const summary = element('details', undefined, 'online-last-game');
    const heading = element('summary');
    heading.append(
      element(
        'strong',
        result.winner === null
          ? 'The host ended the game.'
          : result.name +
              ' wins' +
              (result.reason === 'forfeit' ? ' by forfeit!' : '!')
      ),
      element('span', 'Last game')
    );
    const labels = ['Player'];
    if (result.standings[0].points != null) labels.push('Points');
    labels.push('Tickets');
    const scores = standingsTable(
      labels,
      result.standings.map(player => {
        const cells = scoreCells(player);
        if (player.departed) cells[0] += ' · Left';
        return standingsRow(cells);
      })
    );
    scores.className = 'match-standings';
    summary.append(heading, scores);
    if (result.moves?.length) {
      const log = createMoveLog();
      log.update(result.moves);
      summary.append(log.node);
    }
    return summary;
  }

  function waiting(room) {
    const host = room.you === 0;
    const actions = element('div', undefined, 'online-actions');
    actions.append(button('Leave Lobby', leave, !connected));
    if (host)
      actions.append(
        button(
          'Start Game',
          () => send('start'),
          !connected || room.seats.filter(Boolean).length < 2
        )
      );
    else actions.append(element('span', 'Waiting for host to start'));
    const time = element('p', undefined, 'online-lobby-clock');
    time.dataset.expiry = room.expires;
    const seats = element('ol', undefined, 'online-list online-seats');
    room.seats.forEach((entry, seat) => {
      const row = element('li');
      const text = element('div');
      text.append(
        element('strong', entry?.name ?? (entry?.cpu ? 'CPU' : 'Open'))
      );
      const roles = [
        entry?.host && 'Host',
        seat === room.you && 'You',
        CPUs[entry?.cpu],
        entry && ticketCount(entry.tickets),
      ].filter(Boolean);
      if (roles.length) text.append(element('small', roles.join(' · ')));
      if (entry?.reconnectBy) {
        const disconnected = element('small');
        disconnected.dataset.recovery = entry.reconnectBy;
        text.append(disconnected);
      }
      row.append(element('span', String(seat + 1), 'online-seat-number'), text);
      const own = seat === room.you;
      if (own) row.append(button('Edit Name', () => editName(), !connected));
      else if (host && !entry) row.append(...addCpu(seat));
      else if (host && entry.cpu)
        row.append(button('Edit CPU', () => editCpu(entry, seat), !connected));
      else if (host && entry?.name)
        row.append(
          button(
            'Remove',
            () =>
              confirm(
                'Remove ' + entry.name + '?',
                'This player can rejoin after 10 seconds.',
                'Remove Player',
                () => send('remove', { seat, key: entry.key })
              ),
            !connected
          )
        );
      if (row.lastChild.tagName === 'BUTTON')
        buttonKey(row.lastChild, 'seat-' + seat);
      seats.append(row);
    });
    const remaining = room.expires - serverNow();
    return [
      element('h1', room.title),
      ...(room.lastGame ? [lastGame(room.lastGame)] : []),
      element('p', settingsText(room.settings)),
      button('Settings', () => editSettings(room)),
      seats,
      time,
      ...(host && remaining <= IDLE_WARNING_MS
        ? [button('Keep Lobby Open', () => send('renew'), !connected)]
        : []),
      actions,
    ];
  }

  function buttonKey(node, key) {
    node.dataset.focusKey = key;
  }

  function render() {
    updateStatus();
    if (root.hidden) return;
    const focus = document.activeElement;
    const focusKey =
      content.contains(focus) && (focus.dataset.focusKey ?? focus.textContent);
    const room = packet?.room;
    const playing = room?.phase === 'playing';
    liveMoves.hidden = !playing;
    root.classList.toggle('match-hud', playing);
    root.classList.toggle('online-screen', !playing);
    if (!room?.table) table.stop();
    content.replaceChildren(
      ...(room?.table
        ? [table.render(room, connected)]
        : room
          ? waiting(room)
          : directory())
    );
    if (focusKey)
      [...content.querySelectorAll('button')]
        .find(node => (node.dataset.focusKey ?? node.textContent) === focusKey)
        ?.focus();
    tick();
  }

  function serverNow() {
    return packet ? packet.now + (performance.now() - packet.receivedAt) : 0;
  }

  function tick() {
    if (root.hidden) return;
    const now = serverNow();
    for (const node of root.querySelectorAll('[data-expiry]')) {
      const remaining = Number(node.dataset.expiry) - now;
      node.textContent =
        remaining <= IDLE_WARNING_MS
          ? 'Lobby closes in ' + Math.max(0, Math.ceil(remaining / 1000)) + 's'
          : '';
      node.hidden = !node.textContent;
    }
    for (const node of root.querySelectorAll('[data-deadline]')) {
      const remaining =
        Number(node.dataset.deadline) -
        (node.dataset.paused === undefined ? now : Number(node.dataset.paused));
      node.textContent =
        ' · ' +
        Math.max(0, Math.ceil(remaining / 1000)) +
        's' +
        (node.dataset.paused === undefined ? '' : ' · paused for reconnect');
    }
    for (const node of root.querySelectorAll('[data-recovery]'))
      node.textContent =
        'Disconnected · ' +
        Math.max(0, Math.ceil((Number(node.dataset.recovery) - now) / 1000)) +
        's';
  }
  setInterval(tick, 250);
  return {
    resume: () => rememberedRoom(),
    back,
    open(preferredName) {
      directoryDefault = preferredName;
      priorRoom = rememberedRoom();
      if (!priorRoom) packet = null;
      notice = '';
      root.hidden = false;
      client.open();
      content.querySelector('button')?.focus();
    },
  };
}
