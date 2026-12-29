import { PERSONALITIES } from '../components/personalities.js';
import { deckGroups } from './config.js';

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

const number = value =>
  value.toLocaleString(undefined, { maximumFractionDigits: 1 });
const rate = (hits, total) =>
  total ? number((100 * hits) / total) + '%' : '—';
const mean = (sum, count) => (count ? number(sum / count) : '—');

function table(title, headings, rows, note) {
  const wrap = element('div');
  wrap.className = 'table-scroll';
  const grid = element('table');
  grid.setAttribute('aria-label', title);
  const head = grid.createTHead().insertRow();
  for (const name of headings) {
    const cell = element('th', name);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = grid.createTBody();
  for (const [label, ...values] of rows) {
    const row = body.insertRow();
    const heading = element('th', label);
    heading.scope = 'row';
    row.append(heading);
    for (const value of values) row.insertCell().textContent = value;
  }
  wrap.append(grid);
  if (note) {
    const caption = element('p', note);
    caption.className = 'detail-note';
    wrap.append(caption);
  }
  return wrap;
}

export function summaryTable(report, baseline) {
  const { summary } = report;
  const ratio =
    (key, denominator = 'rounds') =>
    s =>
      s[denominator] && s[key] !== undefined
        ? (100 * s[key]) / s[denominator]
        : null;
  const metrics = [
    ['Rounds finished', s => s.won],
    ['Rounds without a winner', s => s.rounds - s.won],
    ['Mean turns', s => s.mean],
    ['Median turns', s => s.median],
    ['90th percentile turns', s => s.p90],
    ['95th percentile turns', s => s.p95],
    ['Over 100 turns', ratio('over100'), '%'],
    ['Any Sequence run', ratio('anyRun'), '%'],
    ['Color Sequence run', ratio('colorRun'), '%'],
    ['Echo Sequence run', ratio('echoRun'), '%'],
    ['Shield block', ratio('shield'), '%'],
    ['Bomb counter', ratio('bomb'), '%'],
    ['Echo Bomb win', ratio('echoBomb'), '%'],
    ['Surge reached ×4 or above', ratio('surge'), '%'],
    ['Draw of more than eight cards', ratio('longDraw'), '%'],
    ['Hand reached at least 15 cards', ratio('largeHand'), '%'],
    ['Discard pile recycled during a draw', ratio('reshuffle'), '%'],
    ['First seat to act won', ratio('firstSeatWin', 'won'), '%'],
    [
      'First player to one card won',
      ratio('firstOneWins', 'firstOneCases'),
      '%',
    ],
  ];
  const rows = metrics.map(([label, read, suffix = '']) => {
    const value = read(summary);
    const format = item => (item === null ? '—' : number(item) + suffix);
    const row = [label, format(value)];
    if (baseline) {
      const old = read(baseline.summary);
      const change = value - old;
      row.push(
        format(old),
        value === null || old === null
          ? '—'
          : (change > 0 ? '+' : '') + number(change) + (suffix ? ' pp' : '')
      );
    }
    return row;
  });
  const headers = ['Metric', 'Current'];
  if (baseline) headers.push('Baseline', 'Change');
  return table(
    'Simulation results',
    headers,
    rows,
    'Rates use all attempted rounds unless the metric requires a winner. Round length includes forced draws and excludes skipped turns.'
  );
}

function section(title, content, open = false) {
  const details = element('details');
  details.className = 'panel';
  details.open = open;
  details.append(element('summary', title), content);
  return details;
}

export function reportDetails(report) {
  const { totals } = report;
  const { choices, sequences, recovery } = totals;
  const ordinaryTurns = choices.zero + choices.one + choices.more;
  const winRow = (name, counts) => [
    name,
    counts.appearances,
    counts.decided,
    counts.wins,
    rate(counts.wins, counts.decided),
  ];
  const winTable = (name, rows) =>
    table(name, ['Group', 'Entries', 'Decided', 'Wins', 'Win rate'], rows);
  const usage = [
    [
      'Ordinary turns with zero legal lead options',
      rate(choices.zero, ordinaryTurns),
    ],
    [
      'Ordinary turns with one legal lead option',
      rate(choices.one, ordinaryTurns),
    ],
    [
      'Ordinary turns with two or more legal lead options',
      rate(choices.more, ordinaryTurns),
    ],
    ['Decisions after a playable draw', choices.afterDraw],
    [
      'Color Sequence runs available per 1,000 ordinary turns',
      mean(1000 * sequences.colorReady, ordinaryTurns),
    ],
    [
      'Echo Sequence runs available per 1,000 ordinary turns',
      mean(1000 * sequences.echoReady, ordinaryTurns),
    ],
    [
      'Color Sequence plays with a run',
      rate(sequences.colorRuns, sequences.colorRuns + sequences.colorSolo),
    ],
    [
      'Echo Sequence plays with a run',
      rate(sequences.echoRuns, sequences.echoRuns + sequences.echoSolo),
    ],
    ...Object.entries(sequences.lengths).map(([length, times]) => [
      `Runs with ${length} companions`,
      times,
    ]),
  ];
  const cardRows = deckGroups.map(({ key, name }) => {
    const stat = totals.cards[key];
    return [
      name,
      stat.entries,
      stat.leads,
      stat.defensive,
      stat.fuel,
      stat.runPieces,
      stat.echoBomb,
      stat.refreshed,
      stat.heldAtEnd,
      stat.finish,
      mean(stat.turnsHeld, stat.exits),
      stat.openingHolders,
      rate(stat.openingWins, stat.openingDecided),
    ];
  });
  const recoveryRows = Object.entries(recovery).map(([band, item]) => [
    band,
    item.penalties,
    rate(item.recovered, item.penalties),
    mean(item.turnsToRecover, item.recovered),
    rate(item.wins, item.decided),
  ]);
  const effects = [
    ['Echo copied', totals.echoEffects],
    ['Cards drawn', totals.drawReasons],
    ['Shield blocked', totals.shields],
    ['Trap', totals.trap],
    ['Power Surge', totals.surge],
  ].flatMap(([name, counts]) =>
    Object.entries(counts).map(([key, count]) => [name, key, count])
  );
  const seats = element('div');
  seats.append(
    winTable(
      'Win rate by seat',
      totals.seats.map((row, index) => winRow('Seat ' + (index + 1), row))
    ),
    winTable(
      'Win rate by personality',
      Object.entries(totals.profiles).map(([name, row]) =>
        winRow(PERSONALITIES[name], row)
      )
    ),
    winTable(
      'Win rate after a large hand',
      Object.entries(totals.handMilestones).map(([size, row]) =>
        winRow(`Hand reached ${size}+`, row)
      )
    )
  );
  return [
    section(
      'Player choices and Sequences',
      table(
        'Player choices',
        ['Metric', 'Result'],
        usage,
        'Identical copies count as one option. An available Echo Bomb or a run on an exposed Sequence counts as an additional option. Sequence availability includes the color and run requirements. Ordinary turns exclude forced draws and final Bomb responses.'
      ),
      true
    ),
    section('Seats, personality, and large hands', seats),
    section(
      'Card utilization and opening hands',
      table(
        'Card utilization',
        [
          'Card',
          'Acquired',
          'Lead plays',
          'Blocks',
          'Bomb fuel',
          'Run piece',
          'Echo Bomb discard',
          'Exchanged',
          'Held at end',
          'Finishes',
          'Mean turns held',
          'Opening holders',
          'Opening holder win rate',
        ],
        cardRows,
        'Opening win rates are observational. Use fixed opening cards and matched seeds for a controlled follow-up.'
      )
    ),
    section(
      'Penalty recovery',
      table(
        'Penalty recovery',
        [
          'Cards drawn',
          'Events',
          'Recovered',
          'Mean turns to recover',
          'Recipient win rate',
        ],
        recoveryRows,
        'Recovery means returning to the hand size immediately before the draw. A round can contribute multiple events. Win rates include decided rounds only.'
      )
    ),
    section(
      'Action effects',
      table('Action effects', ['Effect', 'Detail', 'Count'], effects)
    ),
  ];
}
