import { element } from './match-ui.js';

export function createMoveLog() {
  const node = element('details', undefined, 'move-log');
  const title = element('summary', 'Move log');
  title.setAttribute('data-focus-key', 'move-log-toggle');
  const list = element('ol', undefined, 'move-log-list');
  list.setAttribute('data-focus-key', 'move-log-list');
  list.tabIndex = 0;
  list.setAttribute('aria-label', 'Moves, newest first');
  const empty = element(
    'p',
    'Moves will appear here when play starts.',
    'move-log-empty'
  );
  node.append(title, list, empty);
  let lastId;
  return {
    node,
    list,
    update(moves) {
      const id = moves.at(-1)?.id ?? 0;
      if (id === lastId) return;
      lastId = id;
      const scrollTop = list.scrollTop;
      const height = list.scrollHeight;
      list.replaceChildren(...moves.toReversed().map(renderMove));
      list.hidden = moves.length === 0;
      empty.hidden = moves.length > 0;
      if (scrollTop > 0)
        list.scrollTop = scrollTop + list.scrollHeight - height;
    },
  };
}

function renderMove(move) {
  const row = element('li');
  const text = element('div');
  if (move.player) text.append(element('strong', move.player));
  text.append(
    element('span', (move.player ? ' ' : '') + move.action, 'move-action')
  );
  if (move.card) {
    const card = element('strong', ' ' + move.card, 'move-card');
    card.setAttribute('data-color', move.color ?? 'all');
    text.append(card);
  }
  row.append(element('span', 'Round ' + move.round, 'move-round'), text);
  if (move.detail) row.append(element('span', move.detail, 'move-detail'));
  return row;
}
