export async function showCanvasPicker(dialog, signal) {
  const canvas = document.getElementById('display');
  document.body.append(dialog);

  const position = () => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    dialog.style.setProperty('--canvas-center-x', `${left + width / 2}px`);
    dialog.style.setProperty('--canvas-center-y', `${top + height / 2}px`);
    dialog.style.setProperty('--canvas-width', `${width}px`);
    dialog.style.setProperty('--canvas-height', `${height}px`);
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
