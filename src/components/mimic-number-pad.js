const KEYPAD_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

export async function chooseMimicRank(ranks, signal) {
  signal.throwIfAborted();
  const dialog = document.createElement('dialog');
  dialog.className = 'companion-picker mimic-number-pad';
  const title = document.createElement('h2');
  title.id = 'mimic-number-pad-title';
  title.textContent = 'Choose a number for Mimic';
  dialog.setAttribute('aria-labelledby', title.id);
  const form = document.createElement('form');
  form.method = 'dialog';
  const keys = document.createElement('div');
  keys.className = 'mimic-number-keys';
  const buttons = new Map();
  for (const rank of KEYPAD_ORDER.filter(rank => ranks.includes(rank))) {
    const button = document.createElement('button');
    button.value = button.textContent = String(rank);
    buttons.set(button.value, button);
    keys.append(button);
  }
  const cancel = document.createElement('button');
  cancel.textContent = 'Cancel';
  form.append(keys, cancel);
  dialog.append(title, form);
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const button = buttons.get(event.key);
    if (!button) return;
    event.preventDefault();
    button.click();
  });
  document.body.append(dialog);

  const close = () => dialog.close();
  signal.addEventListener('abort', close, { once: true });
  try {
    await new Promise(resolve => {
      dialog.addEventListener('close', resolve, { once: true });
      dialog.showModal();
    });
    return !signal.aborted && buttons.has(dialog.returnValue)
      ? Number(dialog.returnValue)
      : null;
  } finally {
    signal.removeEventListener('abort', close);
    dialog.remove();
  }
}
