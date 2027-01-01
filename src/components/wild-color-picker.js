import { showCanvasPicker } from './canvas-picker.js';
import { colorblindMode } from './colorblind-mode.js';

const COLOR_SELECTOR = new URL(
  '../assets/echo-color-select.png',
  import.meta.url
);
const COLORBLIND_SELECTOR = new URL(
  '../assets/echo-color-select-color-blind.png',
  import.meta.url
);
const COLORS = ['Red', 'Blue', 'Yellow', 'Green'];

export async function chooseWildColor(
  signal,
  { required = false, endGame } = {}
) {
  signal.throwIfAborted();
  const dialog = document.createElement('dialog');
  dialog.className = 'wild-color-picker';
  dialog.setAttribute('aria-label', 'Choose a color');

  const image = document.createElement('img');
  image.src = (colorblindMode ? COLORBLIND_SELECTOR : COLOR_SELECTOR).href;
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
  return showCanvasPicker(dialog, signal);
}
