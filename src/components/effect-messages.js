const DURATION = 1200;
const FADE_START = 0.35;
const RISE = 52;

export class EffectMessages {
  queue = [];
  startedAt = null;
  motionPreference = globalThis.matchMedia?.(
    '(prefers-reduced-motion: reduce)'
  );

  show(text) {
    this.queue.push(text);
  }

  clear() {
    this.queue.length = 0;
    this.startedAt = null;
  }

  draw(ctx, now) {
    if (!this.queue.length) return;
    this.startedAt ??= now;
    const progress = (now - this.startedAt) / DURATION;
    if (progress >= 1) {
      this.queue.shift();
      this.startedAt = null;
      return;
    }

    const { width, height } = ctx.canvas;
    const x = width / 2;
    const y =
      height / 2 - (this.motionPreference?.matches ? 0 : RISE * progress);
    const opacity = Math.min(1, (1 - progress) / (1 - FADE_START));
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#131a24';
    ctx.fillStyle = '#fff';
    ctx.strokeText(this.queue[0], x, y, width * 0.9);
    ctx.fillText(this.queue[0], x, y, width * 0.9);
    ctx.restore();
  }
}
