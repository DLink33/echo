import { COMPUTER_LEVELS } from '../components/opponent-strategy.js';
import {
  countCards,
  deckGroups,
  defaultConfig,
  ruleFields,
  validateConfig,
} from './config.js';
import { reportDetails, summaryTable } from './report.js';

const get = id => document.getElementById(id);
const setup = get('setup');
const replayForm = get('replay');
const deckInputs = new Map();
const ruleInputs = new Map();
const profileInputs = [];
const baselineKey = 'echo.balance.baseline.v1';
const setupKey = 'echo.balance.setup.v1';
let report = null;
let worker = null;
let baseline;
try {
  baseline = JSON.parse(localStorage.getItem(baselineKey));
  if (baseline?.format !== 1 || !baseline.summary || !baseline.config)
    baseline = null;
  else baseline.config = validateConfig(baseline.config);
} catch {
  baseline = null;
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function numberInput(min, max) {
  const input = element('input');
  input.type = 'number';
  input.min = min;
  input.max = max;
  return input;
}

function labeled(text, control) {
  const label = element('label', text);
  label.append(control);
  return label;
}

for (let seat = 0; seat < 4; seat++) {
  const select = element('select');
  for (const difficulty of COMPUTER_LEVELS) {
    select.add(
      new Option(
        difficulty.replace(/^./, c => c.toUpperCase()),
        difficulty
      )
    );
  }
  get('profiles').append(labeled(`Seat ${seat + 1}`, select));
  profileInputs.push(select);
}
for (const { key, colored, name } of deckGroups) {
  const row = get('deck-editor').tBodies[0].insertRow();
  const heading = element('th', name);
  heading.scope = 'row';
  if (key !== name) heading.append(element('code', key));
  row.append(heading);
  const input = numberInput(0, 30);
  input.required = true;
  input.setAttribute(
    'aria-label',
    `${name} copies ${colored ? 'per color' : 'in deck'}`
  );
  deckInputs.set(key, input);
  row.insertCell().append(input);
}
for (const field of ruleFields) {
  const { key, label, choices, min, max, optional } = field;
  const input = choices ? element('select') : numberInput(min, max);
  if (choices) {
    input.add(new Option('Uncapped', ''));
    for (const option of choices) input.add(new Option('×' + option, option));
  } else {
    input.required = !optional;
    if (optional) input.placeholder = 'Uncapped';
  }
  ruleInputs.set(key, input);
  get('rules').append(labeled(label, input));
}

const fields = ['seed', 'deals', 'players', 'handSize', 'maxTurns'];
const countsFromForm = () =>
  Object.fromEntries(
    [...deckInputs].map(([key, input]) => [key, input.valueAsNumber])
  );
function refreshFields() {
  const count = countCards(countsFromForm());
  get('deck-count').textContent = Number.isFinite(count)
    ? `${count} cards`
    : '';
  const players = Number(setup.elements.players.value);
  profileInputs.forEach((select, seat) => {
    select.parentElement.hidden = seat >= players;
  });
}

function showConfig(config) {
  for (const key of fields) setup.elements[key].value = config[key];
  setup.elements.rotateSeats.checked = config.rotateSeats;
  setup.elements.opening.value = config.opening.join(', ');
  profileInputs.forEach((select, seat) => {
    select.value = config.profiles[seat] ?? 'medium';
  });
  for (const [key, input] of deckInputs) input.value = config.counts[key];
  for (const [key, input] of ruleInputs) input.value = config.rules[key] ?? '';
  refreshFields();
}

function readConfig() {
  const getValue = key => setup.elements[key].value;
  return validateConfig({
    seed: getValue('seed'),
    ...Object.fromEntries(
      fields.slice(1).map(key => [key, Number(getValue(key))])
    ),
    rotateSeats: setup.elements.rotateSeats.checked,
    opening: getValue('opening')
      .split(',')
      .map(value => value.trim())
      .filter(Boolean),
    profiles: profileInputs.map(input => input.value),
    counts: countsFromForm(),
    rules: Object.fromEntries(
      [...ruleInputs].map(([key, input]) => [
        key,
        input.value === '' ? null : Number(input.value),
      ])
    ),
  });
}

function message(text, error = false, replay = false) {
  const target = get(replay ? 'replay-status' : 'status');
  target.textContent = text;
  target.classList.toggle('error', error);
}

function showBaseline() {
  const caption = get('baseline-status');
  get('clear-pin').hidden = !baseline;
  caption.hidden = !baseline;
  if (baseline) {
    const { seed, handSize, players } = baseline.config;
    const matchingSeed = !report || report.config.seed === seed;
    caption.textContent = `Baseline “${seed}” · ${countCards(baseline.config.counts)} cards · ${players} seats · ${handSize} cards per hand · ${baseline.summary.rounds.toLocaleString()} rounds.${matchingSeed ? '' : ' The current report uses a different seed.'}`;
  }
  if (report) get('overview').replaceChildren(summaryTable(report, baseline));
}

function displayReport(next) {
  report = next;
  const { config, summary, rounds } = next;
  message(
    `Seed “${config.seed}” · ${countCards(config.counts)} cards · ${config.players} seats · ${config.handSize} cards per hand · ${rounds.length.toLocaleString()} rounds, ${summary.won.toLocaleString()} with a winner.`
  );
  get('overview').hidden =
    get('downloads').hidden =
    get('details').hidden =
    get('replay-panel').hidden =
      false;
  get('details').replaceChildren(...reportDetails(next));
  replayForm.elements.deal.max = config.deals;
  replayForm.elements.deal.value = 1;
  replayForm.elements.rotation.max = config.rotateSeats
    ? config.players - 1
    : 0;
  replayForm.elements.rotation.value = 0;
  get('trace').hidden = true;
  get('trace').replaceChildren();
  message('', false, true);
  showBaseline();
}

function showReplay(round) {
  const list = get('trace');
  list.replaceChildren(
    ...round.events.map(({ turn, message: text }) =>
      element('li', turn ? `Turn ${turn} · ${text}` : text)
    )
  );
  list.hidden = false;
  message(
    `Deal ${round.deal}, rotation ${round.rotation} · ${round.turns} turns · ${round.winner ? `Seat ${round.winner} won` : round.status}.`,
    false,
    true
  );
}

function stopWorker() {
  worker?.terminate();
  worker = null;
  get('run').disabled = false;
  get('stop').disabled = true;
  get('pin').disabled = !report;
  for (const button of replayForm.querySelectorAll('button'))
    button.disabled = false;
  get('progress').hidden = true;
}

function launch(request) {
  if (worker) return;
  const replay = request.action === 'replay';
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        const progress = get('progress');
        progress.max = data.total;
        progress.value = data.done;
        message(
          `${data.done.toLocaleString()} of ${data.total.toLocaleString()} rounds processed.`
        );
        return;
      }
      try {
        if (data.type === 'report') displayReport(data.report);
        if (data.type === 'replay') showReplay(data.round);
        if (data.type === 'error') message(data.message, true, replay);
      } catch (error) {
        message(error.message, true, replay);
      } finally {
        stopWorker();
      }
    };
    worker.onerror = event => {
      message(
        event.message ||
          'Could not load the simulation worker. Open this page through the local web server.',
        true,
        replay
      );
      stopWorker();
    };
    get('run').disabled = get('pin').disabled = true;
    for (const button of replayForm.querySelectorAll('button'))
      button.disabled = true;
    get('stop').disabled = false;
    if (!replay) {
      get('progress').removeAttribute('value');
      get('progress').hidden = false;
    }
    message(replay ? 'Replaying round…' : 'Running simulation…', false, replay);
    worker.postMessage(request);
  } catch (error) {
    message(error.message, true, replay);
    stopWorker();
  }
}

function persist(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The form, reports and downloads are still available without local storage.
  }
}

function download(name, body, type) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const anchor = element('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const json = (name, value) =>
  download(name, JSON.stringify(value, null, 2), 'application/json');

function csvCell(value) {
  if (value === null || value === undefined) return '';
  let text = Array.isArray(value) ? value.join(' / ') : String(value);
  if (typeof value === 'string' && /^[\s=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

setup.addEventListener('input', refreshFields);
setup.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const config = readConfig();
    persist(setupKey, config);
    launch({ action: 'run', config });
  } catch (error) {
    message(error.message, true);
  }
});
get('stop').addEventListener('click', () => {
  stopWorker();
  message('Stopped.');
  message('', false, true);
});
get('reset').addEventListener('click', () => showConfig(defaultConfig()));
get('pin').addEventListener('click', () => {
  baseline = {
    format: report.format,
    config: report.config,
    summary: report.summary,
  };
  persist(baselineKey, baseline);
  showBaseline();
});
get('clear-pin').addEventListener('click', () => {
  baseline = null;
  persist(baselineKey, null);
  showBaseline();
});
get('save-config').addEventListener('click', () => {
  try {
    json('echo-balance-setup.json', readConfig());
  } catch (error) {
    message(error.message, true);
  }
});
get('load-config').addEventListener('change', async ({ target }) => {
  try {
    const file = target.files[0];
    if (!file) return;
    const data = JSON.parse(await file.text());
    const config = validateConfig(data.config ?? data);
    showConfig(config);
    persist(setupKey, config);
    message('Setup imported.');
  } catch (error) {
    message(error.message, true);
  } finally {
    target.value = '';
  }
});
get('save-report').addEventListener('click', () => {
  const { format, config, summary, totals } = report;
  json('echo-balance-report.json', {
    format,
    config,
    summary,
    totals,
    baseline,
  });
});
get('save-rounds').addEventListener('click', () => {
  const { config, rounds } = report;
  const keys = Object.keys(rounds[0]);
  const lines = [['seed', ...keys].join(',')];
  for (const row of rounds)
    lines.push(
      [config.seed, ...keys.map(key => row[key])].map(csvCell).join(',')
    );
  download(
    'echo-balance-rounds.csv',
    lines.join('\r\n'),
    'text/csv;charset=utf-8'
  );
});
replayForm.addEventListener('submit', event => {
  event.preventDefault();
  launch({
    action: 'replay',
    config: report.config,
    deal: replayForm.elements.deal.valueAsNumber,
    rotation: replayForm.elements.rotation.valueAsNumber,
  });
});
get('largest-draw').addEventListener('click', () => {
  const round = report.rounds.reduce((a, b) => (b.maxDraw > a.maxDraw ? b : a));
  replayForm.elements.deal.value = round.deal;
  replayForm.elements.rotation.value = round.rotation;
  replayForm.requestSubmit();
});
try {
  const saved = JSON.parse(localStorage.getItem(setupKey));
  showConfig(saved ? validateConfig(saved) : defaultConfig());
} catch {
  showConfig(defaultConfig());
}
showBaseline();
