import { ECHO_SHIELD_NAME } from './expansion-cards.js';

function shieldName(card) {
  if (card.type === 'echo') return `${card.color} Echo (replay Shield)`;
  return card.color === 'all' ? ECHO_SHIELD_NAME : `${card.color} Shield`;
}

export function showShieldResponse(canvas, cards, attack, signal) {
  signal.throwIfAborted();
  const priorFocus = document.activeElement;
  const attackName = attack.replace(/^Wild /, 'Echo ');
  const countering = attack === 'Shield';
  const response = countering ? 'Counter Shield' : `Block ${attackName}`;
  const controls = document.createElement('div');
  controls.className = 'shield-response';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', `${response}?`);

  const accept = document.createElement('button');
  accept.type = 'button';
  accept.className = 'shield-accept';
  accept.textContent = '✓';
  const decline = document.createElement('button');
  decline.type = 'button';
  decline.className = 'shield-decline';
  decline.textContent = '×';
  decline.title = countering ? 'Take the draw penalty' : `Accept ${attackName}`;
  decline.setAttribute('aria-label', decline.title);
  controls.append(accept, decline);

  const alternate = cards.length > 1 ? document.createElement('button') : null;
  if (alternate) {
    alternate.type = 'button';
    alternate.className = 'shield-alternate';
    alternate.textContent = '↔';
    controls.append(alternate);
  }

  let index = 0;
  const nextIndex = () => (index + 1) % cards.length;
  let resolve;
  const choice = new Promise(done => {
    resolve = done;
  });
  const position = lift => {
    const bounds = canvas.getBoundingClientRect();
    const scaleX = canvas.clientWidth / canvas.width;
    const scaleY = canvas.clientHeight / canvas.height;
    const { x, y } = cards[index].pos;
    const left = bounds.left + canvas.clientLeft;
    const top = bounds.top + canvas.clientTop;
    const halfWidth = controls.offsetWidth / 2 + 4;
    const center = left + x * scaleX;
    const aboveCard = top + (y - lift - 42) * scaleY;
    controls.style.left = `${Math.max(left + halfWidth, Math.min(left + canvas.clientWidth - halfWidth, center))}px`;
    controls.style.top = `${Math.max(top + 4, Math.min(top + canvas.clientHeight - controls.offsetHeight - 4, aboveCard))}px`;
  };
  const refresh = () => {
    accept.title = `${response} with ${shieldName(cards[index])}`;
    accept.setAttribute('aria-label', accept.title);
    if (alternate) {
      alternate.title = `Choose ${shieldName(cards[nextIndex()])}`;
      alternate.setAttribute('aria-label', alternate.title);
    }
  };
  let closed = false;
  const finish = card => {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', abort);
    const restoreFocus = controls.contains(document.activeElement);
    controls.remove();
    if (restoreFocus && priorFocus?.isConnected)
      priorFocus.focus({ preventScroll: true });
    resolve(card);
  };
  const abort = () => finish(null);
  signal.addEventListener('abort', abort, { once: true });
  accept.addEventListener('click', () => finish(cards[index]));
  decline.addEventListener('click', () => finish(null));
  alternate?.addEventListener('click', () => {
    index = nextIndex();
    refresh();
  });
  controls.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish(null);
    }
  });

  refresh();
  document.body.append(controls);
  position(0);
  accept.focus({ preventScroll: true });
  return {
    attack,
    choice,
    position,
    dismiss: abort,
    get card() {
      return cards[index];
    },
  };
}
