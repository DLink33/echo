import { COLOR_MARKS, colorblindMode } from './colorblind-mode.js';

const COLOR_SELECTOR = new URL(
  '../assets/echo-color-select.png',
  import.meta.url
);
const COLORS = ['Red', 'Blue', 'Yellow', 'Green'];

export async function chooseWildColor(
  signal,
  { required = false, endGame } = {}
) {
  signal.throwIfAborted();
  const canvas = document.getElementById('display');
  const dialog = document.createElement('dialog');
  dialog.className = 'wild-color-picker';
  dialog.setAttribute('aria-label', 'Choose a color');

  const image = document.createElement('img');
  image.src = COLOR_SELECTOR.href;
  image.alt = '';
  image.width = 234;
  image.height = 75;

  const form = document.createElement('form');
  form.method = 'dialog';
  for (const color of COLORS) {
    const button = document.createElement('button');
    button.type = 'submit';
    button.value = color.toLowerCase();
    button.setAttribute('aria-label', color);
    if (colorblindMode) {
      const label = document.createElement('span');
      label.className = 'wild-color-label';
      label.textContent = COLOR_MARKS[button.value] + ' ' + color;
      button.append(label);
    }
    form.append(button);
  }

  if (required) {
    dialog.addEventListener('cancel', event => event.preventDefault());
  } else {
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }
  if (endGame) {
    // A required color cannot be dismissed to reach the host's table menu.
    const choices = document.createElement('div');
    choices.className = 'wild-color-choices';
    choices.append(image, form);
    const end = document.createElement('button');
    end.type = 'button';
    end.className = 'wild-end-game';
    end.textContent = 'End Game';
    end.onclick = endGame;
    dialog.append(choices, end);
  } else dialog.append(image, form);
  document.body.append(dialog);

  const position = () => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    dialog.style.setProperty('--canvas-center-x', `${left + width / 2}px`);
    dialog.style.setProperty('--canvas-center-y', `${top + height / 2}px`);
    dialog.style.setProperty('--canvas-width', `${width}px`);
  };
  position();
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, { capture: true });

  const close = () => dialog.close();
  signal.addEventListener('abort', close, { once: true });
  try {
    await new Promise(resolve => {
      dialog.addEventListener('close', resolve, { once: true });
      dialog.showModal();
    });
    return dialog.returnValue;
  } finally {
    signal.removeEventListener('abort', close);
    window.removeEventListener('resize', position);
    window.removeEventListener('scroll', position, { capture: true });
    dialog.remove();
  }
}
