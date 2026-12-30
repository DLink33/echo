// Coordinates here are in the 500-unit board, except pointer deltas and target sizes.
export const HAND_TOP = 320;
export const HAND_SCALE = 1.16;
const STEP = 86;
const EDGE = 44;

export class TouchHand {
  offset = 0;
  limit = 0;

  layout(count, width) {
    const spacing = Math.min(71, Math.floor(432 / (count + 1)));
    this.limit =
      count > 1 && (spacing * width) / 500 < 40
        ? Math.max(0, (count - 1) * STEP + 2 * EDGE - 500)
        : 0;
    this.offset = Math.min(this.offset, this.limit);
  }

  x(index) {
    return EDGE + index * STEP - this.offset;
  }

  scrollTo(offset, cards) {
    if (!this.limit) return;
    this.offset = Math.max(0, Math.min(this.limit, offset));
    cards.forEach((card, index) => {
      const x = this.x(index);
      if (card.transform.dest) card.transform.dest.x = x;
      else card.pos.x = x;
    });
  }

  reveal(card, cards) {
    const index = cards.indexOf(card);
    if (index < 0 || !this.limit) return;
    const x = this.x(index);
    if (x < EDGE || x > 500 - EDGE) this.scrollTo(this.offset + x - 250, cards);
  }
}

export function bindTouch(game) {
  const { canvas } = game;
  const controller = new AbortController();
  const { signal } = controller;
  const hand = new TouchHand();
  let gesture;
  let touchInput = false;
  const player = () => game.echo.players[0];
  const cancel = () => {
    clearTimeout(gesture?.timer);
    gesture = null;
  };
  const resize = () => {
    cancel();
    const user = player();
    if (!game.touchHand || !user.isUser) return;
    const previous = hand.limit;
    hand.layout(user.hand.cards.length, canvas.clientWidth);
    if (Boolean(previous) !== Boolean(hand.limit)) {
      const positions = user.calculateCardPositions();
      user.hand.cards.forEach((card, i) => {
        if (card.transform.dest) card.transform.dest.x = positions[i].x;
        else card.pos.x = positions[i].x;
      });
    }
    hand.reveal(
      game.shieldResponse?.controls.card ??
        game.touchCard ??
        game.comboSelection?.bombs?.at(-1) ??
        game.comboSelection?.companions?.at(-1) ??
        game.comboSelection?.card ??
        game.drawnCard,
      user.hand.cards
    );
  };
  function enable() {
    if (game.touchHand) return;
    game.touchHand = hand;
    resize();
  }
  if (window.matchMedia?.('(pointer: coarse)').matches) enable();
  window.addEventListener('resize', resize, { signal });
  window.addEventListener('blur', cancel, { signal });
  // iOS Safari can start its magnifier even when pointerdown is canceled.
  canvas.addEventListener('touchstart', event => event.preventDefault(), {
    passive: false,
    signal,
  });
  document.addEventListener(
    'pointerdown',
    event => {
      touchInput = event.target === canvas && event.pointerType !== 'mouse';
      if (!event.isPrimary) cancel();
    },
    { signal, capture: true }
  );
  document.addEventListener(
    'click',
    event => {
      if (
        event.pointerType !== 'touch' ||
        game.isPaused ||
        game.playInProgress ||
        (!game.touchCard && !game.comboSelection) ||
        event.target.closest('canvas, button, dialog, label, input, select')
      )
        return;
      game.clearSelection();
    },
    { signal }
  );
  canvas.addEventListener(
    'pointerdown',
    event => {
      touchInput = event.pointerType !== 'mouse';
      if (!touchInput || !event.isPrimary || game.isPaused) return;
      event.preventDefault();
      enable();
      cancel();
      game.setHoveredCard(null);
      canvas.setPointerCapture(event.pointerId);
      gesture = {
        turn: game.activePlayer,
        forcedDraw: game.forcedDraw,
        readyToDeal: game.readyToDeal,
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        offset: hand.offset,
        inHand: (event.offsetY * 500) / canvas.clientHeight >= HAND_TOP,
        timer: setTimeout(() => {
          cancel();
          game.cardHelp.inspect(event);
        }, 480),
      };
    },
    { signal }
  );
  function move(event) {
    if (gesture?.id !== event.pointerId) return;
    const dx = gesture.x - event.clientX;
    const dy = gesture.y - event.clientY;
    if (!gesture.moved && Math.hypot(dx, dy) > 9) {
      clearTimeout(gesture.timer);
      gesture.moved = true;
      gesture.swipe = gesture.inHand && Math.abs(dx) > Math.abs(dy);
    }
    if (gesture.swipe && !game.shieldResponse)
      hand.scrollTo(
        gesture.offset + (dx * 500) / canvas.clientWidth,
        player().hand.cards
      );
  }
  canvas.addEventListener('pointermove', move, { signal });
  canvas.addEventListener(
    'pointerup',
    event => {
      if (gesture?.id !== event.pointerId) return;
      move(event);
      const tap =
        !gesture.moved &&
        gesture.turn === game.activePlayer &&
        gesture.forcedDraw === game.forcedDraw &&
        gesture.readyToDeal === game.readyToDeal;
      cancel();
      if (tap && !game.isPaused) game.handleBoardClick(event, true);
    },
    { signal }
  );
  for (const type of ['pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, cancel, { signal });
  // A tap can open a dialog under the finger before the browser dispatches
  // its compatibility click. Suppress that click even if its target changed.
  document.addEventListener(
    'click',
    event => {
      if (touchInput && event.detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    { signal, capture: true }
  );
  canvas.addEventListener(
    'contextmenu',
    event => {
      if (touchInput) event.preventDefault();
    },
    { signal }
  );
  return () => {
    cancel();
    controller.abort();
    game.touchHand = null;
  };
}
