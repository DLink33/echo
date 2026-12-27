const COLOR_SELECTOR = new URL(
  '../assets/echo-color-select.png',
  import.meta.url
);
const COLORS = ['Red', 'Blue', 'Yellow', 'Green'];

export async function chooseWildColor(signal, { required = false } = {}) {
  signal.throwIfAborted();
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
    form.append(button);
  }

  if (required) {
    dialog.addEventListener('cancel', event => event.preventDefault());
  } else {
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }
  dialog.append(image, form);
  document.body.append(dialog);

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
    dialog.remove();
  }
}
