export async function chooseCardOption(
  heading,
  options,
  signal,
  cancelLabel = 'Cancel'
) {
  signal.throwIfAborted();
  const dialog = document.createElement('dialog');
  dialog.className = 'wild-color-picker companion-picker';
  dialog.setAttribute('aria-label', heading);
  const title = document.createElement('h2');
  title.textContent = heading;
  const form = document.createElement('form');
  form.method = 'dialog';
  for (const option of [...options, cancelLabel]) {
    const button = document.createElement('button');
    button.textContent = option;
    button.value = option;
    form.append(button);
  }
  dialog.append(title, form);
  document.body.append(dialog);

  const close = () => dialog.close();
  signal.addEventListener('abort', close, { once: true });
  try {
    await new Promise(resolve => {
      dialog.addEventListener('close', resolve, { once: true });
      dialog.showModal();
    });
    return options.includes(dialog.returnValue) ? dialog.returnValue : null;
  } finally {
    signal.removeEventListener('abort', close);
    dialog.remove();
  }
}
