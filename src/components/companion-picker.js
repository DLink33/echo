import {
  EXPANSION_CARD_NAMES,
  canAddCompanion,
  hasEnoughCompanions,
  sequenceAssignments,
} from './expansion-cards.js';

export async function chooseCompanions(card, hand, signal) {
  signal.throwIfAborted();
  const dialog = document.createElement('dialog');
  dialog.className = 'wild-color-picker companion-picker';
  dialog.setAttribute('aria-labelledby', 'companion-heading');

  const heading = document.createElement('h2');
  heading.id = 'companion-heading';
  heading.textContent =
    card.color === 'all'
      ? EXPANSION_CARD_NAMES[card.type]
      : `${card.color} ${EXPANSION_CARD_NAMES[card.type]}`;
  const numbers = card.color === 'all' ? 'numbers' : `${card.color} numbers`;
  const instructions = document.createElement('p');
  instructions.textContent =
    card.type === 'bomb'
      ? `Choose up to three ${card.color} or Wild cards. Only the Bomb takes effect.`
      : `Choose two or more consecutive ${numbers} in either direction. The last card sets the match.`;
  const choices = document.createElement('div');
  choices.className = 'companion-choices';
  const summary = document.createElement('p');
  summary.setAttribute('aria-live', 'polite');

  const form = document.createElement('form');
  form.method = 'dialog';
  const undo = document.createElement('button');
  undo.type = 'button';
  undo.textContent = 'Undo last';
  const cancel = document.createElement('button');
  cancel.value = 'cancel';
  cancel.textContent = 'Cancel';
  cancel.autofocus = true;
  const play = document.createElement('button');
  play.value = 'play';
  form.append(undo, cancel, play);

  const selected = [];
  const label = next =>
    next.color === 'all' ? next.symbol : `${next.color} ${next.symbol}`;
  const buttons = hand
    .filter(next => canAddCompanion(card, [], next))
    .map(next => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label(next);
      button.addEventListener('click', () => {
        selected.push(next);
        renderSelection();
      });
      choices.append(button);
      return { button, next };
    });

  function renderSelection() {
    for (const { button, next } of buttons) {
      button.disabled = !canAddCompanion(card, selected, next);
    }
    const playAlone = !selected.length && hasEnoughCompanions(card, selected);
    const assignments =
      card.type === 'sequence' && selected.length >= 2
        ? [...sequenceAssignments(selected)]
        : [];
    summary.textContent = playAlone
      ? 'You can also play just the Sequence card.'
      : selected
          .map((next, index) => {
            if (next.type !== 'mimic') return label(next);
            const ranks = new Set(assignments.map(ranks => ranks[index]));
            return ranks.size === 1
              ? `${label(next)} as ${[...ranks][0]}`
              : label(next);
          })
          .join(' → ') || 'Choose a card to start.';
    play.textContent = playAlone ? 'Play alone' : 'Play';
    undo.disabled = selected.length === 0;
    play.disabled = !hasEnoughCompanions(card, selected);
  }

  undo.addEventListener('click', () => {
    selected.pop();
    renderSelection();
  });
  renderSelection();
  dialog.append(heading, instructions, choices, summary, form);
  document.body.append(dialog);

  const close = () => dialog.close();
  signal.addEventListener('abort', close, { once: true });
  try {
    dialog.showModal();
    await new Promise(resolve => {
      dialog.addEventListener('close', resolve, { once: true });
    });
    return dialog.returnValue === 'play' ? selected : null;
  } finally {
    signal.removeEventListener('abort', close);
    dialog.remove();
  }
}
