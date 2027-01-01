import { drawCardPreview } from '../display.js';
import { help, renderHelpBlocks } from './help-content.js';

export class CardHelp {
  constructor(canvas) {
    this.canvas = canvas;
    this.controller = new AbortController();
    const { signal } = this.controller;
    const tooltip = document.createElement('div');
    tooltip.className = 'card-help';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.hidden = true;
    this.tooltip = tooltip;
    this.name = document.createElement('strong');
    this.description = document.createElement('div');
    tooltip.append(this.name, this.description);
    document.body.append(tooltip);

    canvas.addEventListener(
      'mousemove',
      event => {
        this.pointer = { x: event.clientX, y: event.clientY };
      },
      { signal }
    );
    canvas.addEventListener(
      'mouseleave',
      () => {
        this.pointer = null;
        this.show(null);
      },
      { signal }
    );
    canvas.addEventListener(
      'wheel',
      event => {
        if (
          !this.held ||
          tooltip.hidden ||
          event.ctrlKey ||
          tooltip.scrollHeight <= tooltip.clientHeight ||
          !event.deltaY
        )
          return;
        const unit =
          event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? tooltip.clientHeight
              : 1;
        tooltip.scrollTop += event.deltaY * unit;
        event.preventDefault();
      },
      { signal, passive: false }
    );
    document.addEventListener(
      'keydown',
      event => {
        if (
          event.key.toLowerCase() === 'h' &&
          !event.defaultPrevented &&
          !event.isComposing &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey &&
          !event.target?.isContentEditable &&
          !event.target?.closest?.('input, select, textarea, dialog')
        ) {
          this.held = true;
        }
      },
      { signal }
    );
    document.addEventListener(
      'keyup',
      event => {
        if (event.key.toLowerCase() === 'h') this.release();
      },
      { signal }
    );
    window.addEventListener(
      'blur',
      () => {
        this.pointer = null;
        this.release();
      },
      { signal }
    );
  }

  inspect(event) {
    this.pointer = { x: event.clientX, y: event.clientY };
    this.inspecting = true;
    this.held = true;
  }

  openPreview(card, input = 'mouse') {
    const dialog = document.createElement('dialog');
    this.preview = dialog;
    dialog.className = 'match-dialog card-preview';
    const { name, blocks } = help.describeCard(card, { input });
    dialog.setAttribute('aria-label', name);
    const close = document.createElement('button');
    close.textContent = 'Close';
    close.onclick = () => dialog.close();
    const image = document.createElement('canvas');
    image.width = 108;
    image.height = 150;
    drawCardPreview(image.getContext('2d'), card);
    const heading = document.createElement('h2');
    heading.textContent = name;
    dialog.append(close, heading, image, ...renderHelpBlocks(blocks));
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }

  release() {
    this.inspecting = false;
    this.held = false;
    this.show(null);
  }

  boardPoint() {
    if (!this.held || !this.pointer || document.querySelector('dialog[open]'))
      return null;
    const { canvas, pointer } = this;
    const rect = canvas.getBoundingClientRect();
    const x = pointer.x - rect.left - canvas.clientLeft;
    const y = pointer.y - rect.top - canvas.clientTop;
    if (x < 0 || y < 0 || x >= canvas.clientWidth || y >= canvas.clientHeight)
      return null;
    return {
      x: (x * canvas.width) / canvas.clientWidth,
      y: (y * canvas.height) / canvas.clientHeight,
    };
  }

  show(card) {
    if (this.inspecting) {
      this.release();
      if (card) this.openPreview(card, 'touch');
      return;
    }
    if (!card) {
      if (!this.tooltip.hidden) this.tooltip.hidden = true;
      return;
    }
    const { canvas, tooltip, pointer } = this;
    const rect = canvas.getBoundingClientRect();
    const left = rect.left + canvas.clientLeft;
    const top = rect.top + canvas.clientTop;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (tooltip.hidden || this.card !== card) {
      const { name, blocks } = help.describeCard(card);
      this.name.textContent = name;
      this.description.replaceChildren(...renderHelpBlocks(blocks));
      tooltip.scrollTop = 0;
    } else if (
      this.positionedAt === pointer &&
      this.width === width &&
      this.height === height &&
      this.left === left &&
      this.top === top
    ) {
      return;
    }
    this.card = card;
    this.positionedAt = pointer;
    this.width = width;
    this.height = height;
    this.left = left;
    this.top = top;
    tooltip.hidden = false;

    const gap = 12;
    tooltip.style.maxWidth = `min(29rem, ${width - 2 * gap}px)`;
    tooltip.style.maxHeight = `${height - 2 * gap}px`;
    const maxX = left + width - tooltip.offsetWidth - gap;
    const maxY = top + height - tooltip.offsetHeight - gap;
    const below = pointer.y + gap;
    const desiredTop =
      below <= maxY ? below : pointer.y - tooltip.offsetHeight - gap;
    tooltip.style.left = `${Math.max(left + gap, Math.min(pointer.x + gap, maxX))}px`;
    tooltip.style.top = `${Math.max(top + gap, Math.min(desiredTop, maxY))}px`;
  }

  destroy() {
    this.controller.abort();
    this.preview?.remove();
    this.tooltip.remove();
  }
}
