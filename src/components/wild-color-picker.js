import { WILD_COLOR_SWATCHES } from '../display.js';

export async function chooseWildColor(signal, { required = false } = {}) {
  signal.throwIfAborted();
  const dialog = document.createElement('dialog');
  dialog.className = 'wild-color-picker';
  dialog.setAttribute('aria-labelledby', 'wild-color-heading');

  const form = document.createElement('form');
  form.method = 'dialog';
  const heading = document.createElement('h2');
  heading.id = 'wild-color-heading';
  heading.textContent = 'Choose a color';

  const wheel = document.createElement('div');
  wheel.className = 'wild-color-wheel';
  for (const [color, swatch] of Object.entries(WILD_COLOR_SWATCHES)) {
    const button = document.createElement('button');
    button.type = 'submit';
    button.value = color;
    button.textContent = color[0].toUpperCase() + color.slice(1);
    button.style.setProperty('--wild-swatch', swatch);
    wheel.append(button);
  }

  form.append(heading, wheel);
  if (required) {
    dialog.addEventListener('cancel', event => event.preventDefault());
  } else {
    const cancel = document.createElement('button');
    cancel.type = 'submit';
    cancel.value = '';
    cancel.className = 'wild-color-cancel';
    cancel.textContent = 'Cancel';
    form.append(cancel);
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
