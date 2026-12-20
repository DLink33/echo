import { COLORS } from './deck.js';

export async function chooseWildColor(signal) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-label', 'Choose a wild card color');

  const form = document.createElement('form');
  form.method = 'dialog';
  const heading = document.createElement('p');
  heading.textContent = 'Choose a color';
  form.append(heading);
  for (const value of [...COLORS, '']) {
    const button = document.createElement('button');
    button.type = 'submit';
    button.value = value;
    button.textContent = value
      ? value[0].toUpperCase() + value.slice(1)
      : 'Cancel';
    form.append(button, ' ');
  }
  dialog.append(form);
  document.body.append(dialog);

  const close = () => dialog.close();
  signal.addEventListener('abort', close, { once: true });
  try {
    dialog.showModal();
    await new Promise(resolve => {
      dialog.addEventListener('close', resolve, { once: true });
    });
    return dialog.returnValue;
  } finally {
    signal.removeEventListener('abort', close);
    dialog.remove();
  }
}
