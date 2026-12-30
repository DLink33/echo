import { drawCardPreview, WILD_COLOR_SWATCHES } from '../display.js';
import { describeCard } from '../components/card-help.js';
import { COLORS } from '../components/deck.js';
import { ECHO_BOMB_FACE } from '../components/echo-bomb-effect.js';
import { TableEffects } from './table-effects.js';
import { PERSONALITIES } from '../components/personalities.js';
import {
  canAddCompanion,
  hasEnoughCompanions,
  sequenceAssignments,
  NUMBER_RANKS,
} from '../components/expansion-cards.js';

const colorOrder = ['red', 'blue', 'yellow', 'green', 'all'];
const handOrder = (a, b) =>
  colorOrder.indexOf(a.color) - colorOrder.indexOf(b.color);
const turnKinds = ['turn', 'follow-up', 'bomb'];
const capitalize = name => name[0].toUpperCase() + name.slice(1);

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
  let selected;
  let decisionKey;
  let eventId;
  let stream;
  let newStream;
  const effectsLayer = new TableEffects();
  let previousCards = new Set();
  let tableRoot;
  let hint;
  const carry = new Set();
  let sort = preference('sort') === true;
  let showHelpTimer;

  function clear() {
    selected = null;
    hint = '';
  }

  function command(type, data = {}, decision = room.table.pending?.id) {
    return send(type, data, room.id, room.table.match, decision);
  }

  function cardArt(card, rank) {
    const canvas = element('canvas');
    canvas.width = 72;
    canvas.height = 100;
    canvas.setAttribute('aria-hidden', 'true');
    if (card)
      drawCardPreview(
        canvas.getContext('2d'),
        rank != null && card.type === 'mimic'
          ? { ...card, type: 'number', symbol: String(rank) }
          : card
      );
    return canvas;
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

  function cardButton(
    card,
    run,
    { rank, label, selected: raised, unavailable } = {}
  ) {
    const help =
      card?.type && card.type !== 'back2' ? describeCard(card) : null;
    const node = button(label ?? help?.name ?? 'Card', run);
    node.className = 'online-card';
    if (raised) node.classList.add('online-selected');
    if (unavailable) node.classList.add('online-unavailable');
    node.setAttribute('aria-label', node.textContent);
    node.dataset.focusKey = card?.id ?? label;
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
    node.replaceChildren(cardArt(card, rank));
    return node;
  }

  function choose(heading, choices, run) {
    const list = element('div', undefined, 'online-actions');
    const decision = room.table.pending?.id;
    for (const value of choices)
      list.append(
        button(capitalize(String(value)), () => {
          list.closest('dialog').close();
          if (decision === room.table.pending?.id) run(value);
        })
      );
    open(heading, [list], '', null, undefined, decision);
  }

  function play(selection) {
    const { card, companions, discard, bombs } = selection;
    if (bombs?.length === COLORS.length) {
      return command('echo-bomb', { cards: bombs.map(card => card.id) });
    }
    const table = room.table;
    const single = table.hand.length === 1 && !discard;
    let ranks = [];
    if (!single && card.type === 'mimic') {
      if (!table.color || card.color === table.color) ranks = NUMBER_RANKS;
      else if (table.top?.type === 'mimic') ranks = [table.rank];
      else if (table.top?.type === 'number') ranks = [table.top.value];
    } else if (card.type === 'sequence' && companions.at(-1)?.type === 'mimic')
      ranks = [
        ...new Set(
          [...sequenceAssignments(companions)].map(ranks => ranks.at(-1))
        ),
      ];
    const data = {
      card: card.id,
      discard,
      companions: companions.map(card => card.id),
    };
    const submit = () => command('play', data);
    const color = () => {
      if (
        !single &&
        card.color === 'all' &&
        card.type !== 'refresh' &&
        (card.type !== 'sequence' || !companions.length)
      )
        choose('Choose an active color', COLORS, value => {
          data.color = value;
          submit();
        });
      else submit();
    };
    if (ranks.length > 1)
      choose('Choose a number for Mimic', ranks, value => {
        data.rank = value;
        color();
      });
    else color();
  }

  function canCommit() {
    const pending = room.table.pending;
    if (!selected || !pending) return false;
    if (selected.bombs)
      return (
        selected.bombs.length === COLORS.length ||
        (!room.table.armed ? false : selected.bombs.length === 1)
      );
    const { card, companions, discard } = selected;
    return (
      (card.type === 'bomb' && room.table.armed) ||
      (hasEnoughCompanions(card, companions, discard) &&
        companions.every((next, index) =>
          canAddCompanion(card, companions.slice(0, index), next, discard)
        ))
    );
  }

  function selectCard(card, event) {
    const table = room.table;
    const pending = table.pending;
    if (!connected || !pending || !turnKinds.includes(pending.kind)) return;
    const playable = pending.playable.includes(card.id);
    const bomb =
      pending.echoBomb &&
      card.type === 'bomb' &&
      pending.companionCandidates.includes(card.id);
    if (selected?.bombs) {
      const { bombs } = selected;
      const same = bombs.findIndex(item => item.id === card.id);
      if (same >= 0) {
        bombs.splice(same, 1);
        if (!bombs.length) clear();
        else selected.card = bombs[0];
      } else if (bomb && !bombs.some(item => item.color === card.color)) {
        bombs.push(card);
      } else if (
        bombs.length === 1 &&
        !table.armed &&
        pending.playable.includes(bombs[0].id) &&
        canAddCompanion(bombs[0], [], card)
      ) {
        selected = { card: bombs[0], companions: [card] };
      } else hint = 'Select one Bomb from each color.';
    } else if (selected?.card.id === card.id && !selected.discard) {
      clear();
    } else if (selected && ['sequence', 'bomb'].includes(selected.card.type)) {
      const { card: lead, companions, discard } = selected;
      const touch = event.pointerType === 'touch';
      const index = companions.findIndex(item => item.id === card.id);
      if (index >= 0)
        companions.splice(
          index,
          touch || lead.type === 'bomb' ? 1 : companions.length - index
        );
      else if (discard && !pending.companionCandidates.includes(card.id))
        hint = 'That card cannot join this combination.';
      else if (canAddCompanion(lead, companions, card, discard))
        companions.push(card);
      else if (touch && lead.type === 'sequence') {
        const insert = companions.findIndex((_, position) => {
          const run = companions.toSpliced(position, 0, card);
          return run.every((next, rank) =>
            canAddCompanion(lead, run.slice(0, rank), next, discard)
          );
        });
        if (insert >= 0) companions.splice(insert, 0, card);
        else hint = 'That card cannot join this combination.';
      } else hint = 'That card cannot join this combination.';
    } else if (bomb) {
      selected = { card, companions: [], bombs: [card] };
    } else if (playable) {
      const candidate = { card, companions: [] };
      if (
        event.pointerType === 'touch' ||
        event.detail === 0 ||
        card.type === 'sequence' ||
        (card.type === 'bomb' && !table.armed)
      )
        selected = candidate;
      else play(candidate);
    } else hint = 'That card cannot be played now.';
    repaint();
  }

  function menu() {
    const controls = element('div', undefined, 'online-actions');
    controls.append(
      button(sort ? 'Sort by Color' : 'Sort by Value', () => {
        sort = !sort;
        preference('sort', sort);
        controls.closest('dialog').close();
        repaint();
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
    if (table.presentation)
      return banners[table.presentation] ?? 'Resolving play…';
    const active = table.seats.find(seat => seat.row === table.active);
    return active ? active.name + '’s turn' : 'Preparing the round…';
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
      const name = winner?.cpu
        ? 'CPU · ' + PERSONALITIES[winner.cpu]
        : winner?.name;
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
      const title = winner?.cpu
        ? 'CPU · ' + PERSONALITIES[winner.cpu]
        : winner?.name;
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

    const board = element('div', undefined, 'online-board');
    board.addEventListener('click', event => {
      if (event.target === board && selected) {
        clear();
        repaint();
      }
    });
    for (const seat of table.seats) {
      const position = (seat.row - room.you + 4) % 4;
      const badge = element(
        'div',
        undefined,
        'online-player position-' + position
      );
      badge.classList.toggle('online-active', seat.row === table.active);
      const name = seat.cpu ? 'CPU · ' + PERSONALITIES[seat.cpu] : seat.name;
      badge.append(
        element('strong', name),
        element(
          'small',
          [
            seat.row === room.you && 'You',
            seat.host && 'Host',
            seat.departed
              ? 'Left'
              : seat.eliminated
                ? 'Out'
                : seat.count + ' cards',
          ]
            .filter(Boolean)
            .join(' · ')
        )
      );
      if (seat.reconnectBy) {
        const recovery = element('small');
        recovery.dataset.recovery = seat.reconnectBy;
        badge.append(recovery);
      }
      board.append(badge);
    }
    const piles = element('div', undefined, 'online-piles');
    const force = table.pending?.kind === 'forced-draw';
    const detonate = table.pending?.kind === 'detonate';
    const draw = cardButton(
      { type: 'back2', color: 'all' },
      () => {
        if (connected && force) command('respond');
        else if (selected) {
          clear();
          repaint();
        } else if (connected && table.pending?.draw) command('draw');
      },
      {
        label:
          table.pending?.kind === 'follow-up'
            ? 'Pass'
            : table.pending?.kind === 'bomb'
              ? 'Concede'
              : 'Draw',
        unavailable: !table.pending?.draw && !force,
      }
    );
    const discard = cardButton(
      detonate ? ECHO_BOMB_FACE : table.top,
      () => {
        if (connected && detonate) command('respond');
        else if (connected && canCommit()) play(selected);
        else if (connected && table.pending?.discardRun && !selected) {
          selected = { card: table.top, companions: [], discard: true };
          repaint();
        }
      },
      {
        rank: table.rank,
        label: detonate
          ? 'Detonate Echo Bomb'
          : canCommit()
            ? 'Play selected cards'
            : 'Discard pile',
      }
    );
    const drawPile = element('div');
    drawPile.append(
      draw,
      element(
        'small',
        table.pending?.kind === 'follow-up'
          ? 'Pass'
          : table.pending?.kind === 'bomb'
            ? 'Concede'
            : 'Draw'
      )
    );
    const activeColor = element(
      'small',
      table.color ? capitalize(table.color) : 'Discard'
    );
    if (table.color) activeColor.style.color = WILD_COLOR_SWATCHES[table.color];
    const discardPile = element('div');
    discardPile.append(discard, activeColor);
    const event = table.events.at(-1);
    if (
      !newStream &&
      event?.id === eventId + 1 &&
      ['opening', 'discard', 'shield'].includes(event.type)
    )
      discard.classList.add('online-landed');
    if (detonate) discard.classList.add('online-detonate');
    piles.append(drawPile, discardPile);
    board.append(
      piles,
      element('span', table.direction ? '↻' : '↺', 'online-direction')
    );
    effectsLayer.attach(board, table.animation, newStream, room.you);
    const current = element('p', tableStatus(table), 'online-turn');
    current.setAttribute('role', 'status');
    current.append(clock(table.deadline, table.pausedAt));
    const effects = element(
      'p',
      [
        table.effect,
        table.trap && 'Trap ' + table.trap,
        table.surge && 'Surge ×' + table.surge,
      ]
        .filter(Boolean)
        .join(' · '),
      'online-effects'
    );

    const hand = element('div', undefined, 'online-hand');
    hand.setAttribute('aria-label', 'Your cards');
    const picked = [
      selected?.card,
      ...(selected?.bombs ?? []),
      ...(selected?.companions ?? []),
    ];
    const cards = [...table.hand].sort((a, b) =>
      sort
        ? Number(a.color === 'all') - Number(b.color === 'all') ||
          a.value - b.value ||
          handOrder(a, b)
        : handOrder(a, b) || a.value - b.value
    );
    for (const card of cards) {
      let pointerType;
      const shield =
        table.pending?.kind === 'shield' &&
        table.pending.cards.includes(card.id);
      const node = cardButton(
        card,
        event => {
          if (connected && shield) command('respond', { card: card.id });
          else selectCard(card, { detail: event.detail, pointerType });
        },
        {
          selected: shield || picked.some(item => item?.id === card.id),
          unavailable:
            !shield &&
            Boolean(
              table.pending &&
              !table.pending.playable.includes(card.id) &&
              !selected &&
              !table.pending.echoBomb
            ),
        }
      );
      node.addEventListener('pointerdown', event => {
        pointerType = event.pointerType;
      });
      if (
        !newStream &&
        (table.presentation === 'dealing' ||
          (['draw', 'refresh'].includes(event?.type) &&
            event.row === room.you &&
            !previousCards.has(card.id)))
      )
        node.classList.add('online-arrived');
      hand.append(node);
    }
    previousCards = new Set(table.hand.map(card => card.id));
    const selection = element(
      'div',
      undefined,
      'online-actions online-selection'
    );
    if (selected) {
      selection.append(
        button(
          selected.bombs?.length === COLORS.length ? 'Fuse Echo Bomb' : 'Play',
          () => play(selected),
          !canCommit()
        ),
        button('Clear Selection', () => {
          clear();
          repaint();
        })
      );
    }
    if (table.pending?.kind === 'shield')
      selection.append(
        button('Take Effect', () => command('respond'), !connected)
      );
    if (table.pending?.kind === 'color')
      for (const color of COLORS) {
        const choice = button(
          capitalize(color),
          () => command('respond', { color }),
          !connected
        );
        choice.style.color = WILD_COLOR_SWATCHES[color];
        selection.append(choice);
      }
    if (table.pending?.kind === 'review')
      selection.append(
        button('Keep Player', () => command('keep-player'), !connected),
        button('Remove Player', () => command('remove-player'), !connected)
      );
    if (hint) selection.append(element('span', hint));
    eventId = table.events.at(-1)?.id ?? eventId;
    return [header, board, current, effects, hand, selection];
  }

  function standings(table) {
    const list = element('ol', undefined, 'online-list');
    for (const seat of table.seats) {
      const name = seat.cpu ? 'CPU · ' + PERSONALITIES[seat.cpu] : seat.name;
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
      const nextStream = room.id + '/' + room.table.match;
      newStream = stream !== nextStream || !connected;
      stream = nextStream;
      connected = online;
      const key =
        room.id +
        '/' +
        room.table.match +
        '/' +
        room.table.round +
        '/' +
        room.table.pending?.id;
      if (key !== decisionKey) {
        clear();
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
    shortcut(event) {
      if (event.key.toLowerCase() !== 's' || event.repeat) return;
      event.preventDefault();
      sort = !sort;
      preference('sort', sort);
      repaint();
    },
    back() {
      if (selected) {
        clear();
        repaint();
      } else menu();
    },
  };
}
