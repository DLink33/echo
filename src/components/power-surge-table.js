import { BOMB_FUEL_LIMIT, bombDrawPenalty } from './expansion-cards.js';
import { STANDARD_RULES, nextSurgeMultiplier } from './game-rules.js';
import {
  appendHelpText,
  help,
  plainHelpText,
  renderHelpBlocks,
} from './help-content.js';
import { element } from './match-ui.js';

// Show the first five levels of a Surge stack.
const MULTIPLIERS = [];
for (let multiplier = 1; MULTIPLIERS.length < 5;) {
  multiplier = nextSurgeMultiplier(multiplier);
  MULTIPLIERS.push(multiplier);
}

function tableText(section, values = {}, paragraph = 0) {
  const path = 'Power Surge / ' + section;
  const text = help.blocks(path, { values })[paragraph]?.text;
  if (!text)
    throw new Error(`HELP.md: "${path}" needs paragraph ${paragraph + 1}`);
  return text;
}

function tableCell(tag, text) {
  const cell = element(tag);
  appendHelpText(cell, text);
  return cell;
}

export function powerSurgeTable() {
  const rules = STANDARD_RULES;
  const values = {
    fullSequencePenalty: rules.fullSequencePenalty,
    trapPenalty: rules.trapPenalty,
  };
  const scroll = element('div', undefined, 'surge-table-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute(
    'aria-label',
    plainHelpText(help.blocks('Power Surge / Scroll label'))
  );

  const table = element('table', undefined, 'surge-table');
  const header = element('tr');
  for (const label of [
    tableText('Column label'),
    ...MULTIPLIERS.map(n => '×' + n),
  ]) {
    const cell = tableCell('th', label);
    cell.scope = 'col';
    header.append(cell);
  }
  const head = element('thead');
  head.append(header);
  const body = element('tbody');

  const rows = [
    ['Skip', n => tableText('Skip', { multiplier: n }, n < 3 ? 1 : 2)],
    ['Reverse'],
    ['Draw Two', n => rules.draw2 * n],
    ['Echo Draw Four', n => rules.wild4 * n],
    ['Draw to Seven', n => tableText('Draw to Seven', { multiplier: n }, 1)],
    ['Echo Battle', n => rules.battlePenalty * n],
    [
      'Bomb',
      n =>
        Array.from(
          { length: BOMB_FUEL_LIMIT },
          (_, index) => bombDrawPenalty(index + 1, rules.bombPerFuel) * n
        ).join(' / '),
    ],
    ['Trap', n => '+' + rules.trapPenalty * n],
    ['Power Surge', n => '×' + nextSurgeMultiplier(n)],
    ['Colored Echo'],
    ['Other wilds'],
    ['Sequence'],
    ['Shield'],
    ['Echo Bomb'],
  ];
  for (const [action, effect] of rows) {
    const row = element('tr');
    const label = tableCell(
      'th',
      tableText(action, { ...values, multiplier: MULTIPLIERS[0] })
    );
    label.scope = 'row';
    row.append(label);
    if (effect) {
      row.append(...MULTIPLIERS.map(n => tableCell('td', String(effect(n)))));
    } else {
      const cell = tableCell('td', tableText(action, values, 1));
      cell.colSpan = MULTIPLIERS.length;
      row.append(cell);
    }
    body.append(row);
  }
  table.append(tableCell('caption', tableText('Caption')), head, body);
  scroll.append(table);

  const details = element('div', undefined, 'surge-table-notes');
  details.append(
    ...renderHelpBlocks(help.blocks('Power Surge / Notes', { values }))
  );
  return [scroll, details];
}
