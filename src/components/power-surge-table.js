import { STANDARD_RULES } from './game-rules.js';
import { element } from './match-ui.js';

const MULTIPLIERS = [2, 4, 8, 16, 32];

export function powerSurgeTable() {
  const rules = STANDARD_RULES;
  const scroll = element('div', undefined, 'surge-table-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', 'Power Surge effects by multiplier');

  const table = element('table', undefined, 'surge-table');
  const header = element('tr');
  for (const label of ['Action', ...MULTIPLIERS.map(n => '×' + n)]) {
    const cell = element('th', label);
    cell.scope = 'col';
    header.append(cell);
  }
  const head = element('thead');
  head.append(header);
  const body = element('tbody');

  const rows = [
    ['Skip (opponents)', n => (n === 2 ? 'Up to 2' : 'All')],
    ['Reverse', 'Reverse direction and take one extra turn'],
    ['Draw Two', n => rules.draw2 * n],
    ['Echo Draw Four', n => rules.wild4 * n],
    ['Draw to Seven', n => n + ' × d'],
    ['Echo Battle', n => rules.battlePenalty * n],
    [
      'Bomb detonation',
      n => [1, 2, 3].map(fuel => fuel * rules.bombPerFuel * n).join(' / '),
    ],
    ['Trap triggers', n => '+' + rules.trapPenalty * n],
    ['Another Power Surge', n => '×' + n * 2],
    ['Colored Echo', 'Follows the replayed action'],
    ['Standard Echo, Mimic, Hand Refresh', 'Usual effect'],
    [
      'Color Sequence / Echo Sequence',
      'Usual effect. Full run draws ' +
        rules.fullSequencePenalty +
        ' per opponent.',
    ],
    [
      'Shield / Echo Shield',
      'Redirects the boosted draw. Blocking Skip or Reverse sends 1 card back.',
    ],
    ['Echo Bomb', 'Wins immediately'],
  ];
  for (const [action, effect] of rows) {
    const row = element('tr');
    const label = element('th', action);
    label.scope = 'row';
    row.append(label);
    if (typeof effect === 'function') {
      row.append(...MULTIPLIERS.map(n => element('td', String(effect(n)))));
    } else {
      const cell = element('td', effect);
      cell.colSpan = MULTIPLIERS.length;
      row.append(cell);
    }
    body.append(row);
  }
  table.append(element('caption', 'Power Surge effects'), head, body);
  scroll.append(table);

  const notes = [
    'Skip counts each opponent at most once. If everyone is skipped, you take the next turn.',
    'For Draw to Seven, d is the number of cards the target is short of seven. Draw Two, Echo Draw Four, and Draw to Seven skip one player, even if they draw zero. The Battle loser takes the listed draw.',
    'Bomb numbers are for 1, 2, or 3 fuel cards on the Bomb being detonated. An unfueled Bomb uses the 1-fuel amount. Arming a Bomb or setting a Trap leaves the boost available.',
    'Draw amounts depend on the cards available. If the draw that trips a Trap already spent the boost, the Trap adds the usual ' +
      rules.trapPenalty +
      ' cards.',
  ];
  const details = element('div', undefined, 'surge-table-notes');
  details.append(...notes.map(text => element('p', text)));
  return [scroll, details];
}
