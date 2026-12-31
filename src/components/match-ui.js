export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function button(text, run, disabled = false) {
  const node = element('button', text);
  node.type = 'button';
  node.disabled = disabled;
  node.addEventListener('click', run);
  return node;
}

export function standingsRow([name, ...values]) {
    const row = element('tr');
    const player = element('th', name);
    player.scope = 'row';
    row.append(player, ...values.map(value => element('td', String(value))));
    return row;
  }

export function standingsTable(labels, rows) {
  const table = element('table');
  const heading = element('tr');
  for (const label of labels) {
    const cell = element('th', label);
    cell.scope = 'col';
    heading.append(cell);
  }
  const head = element('thead');
  const body = element('tbody');
  head.append(heading);
  body.append(...rows);
  table.append(head, body);
  return table;
}

export function scoreCells(player) {
  const cells = [player.name];
  if (player.points != null)
    cells.push(player.eliminated ? 'Out' : player.points);
  cells.push(player.tickets);
  return cells;
}

export function ticketCount(count) {
  return count + (count === 1 ? ' ticket' : ' tickets');
}
