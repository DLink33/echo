import { DISPLAY_FONT } from '../display.js';

export const EFFECT_DURATION = 1200;
const FADE_START = 0.35;
const RISE = 52;

function clamp(progress) {
  return Math.max(0, Math.min(1, progress));
}

function drawText(ctx, text, x, y, maxWidth) {
  ctx.strokeText(text, x, y, maxWidth);
  ctx.fillText(text, x, y, maxWidth);
}

function drawVictory(ctx, text, color, progress, reduced) {
  const { width, height } = ctx.canvas;
  const x = width / 2;
  const y = height / 2;
  const entrance = reduced ? 1 : 1 - (1 - clamp(progress / 0.12)) ** 3;
  const wash = ctx.createRadialGradient(x, y, 0, x, y, width * 0.65);
  wash.addColorStop(0, '#302617');
  wash.addColorStop(1, '#070b11');
  ctx.globalAlpha *= 0.45 + 0.55 * entrance;
  ctx.save();
  ctx.globalAlpha *= 0.8;
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const ruleWidth = width * (0.45 + 0.33 * entrance);
  const ruleOffset = width * 0.085;
  ctx.fillStyle = color;
  ctx.fillRect(x - ruleWidth / 2, y - ruleOffset, ruleWidth, 1);
  ctx.fillRect(x - ruleWidth / 2, y + ruleOffset, ruleWidth, 1);
  const scale = 0.88 + 0.12 * entrance;
  ctx.font = `700 ${width * 0.12 * scale}px ${DISPLAY_FONT}`;
  ctx.shadowColor = color;
  ctx.shadowBlur = width * 0.025;
  drawText(ctx, text, x, y, width * 0.84);
}

function drawLetters(ctx, text, x, y, maxWidth, progress, motion) {
  const letters = [...text].map(letter => ({
    letter,
    width: ctx.measureText(letter).width,
  }));
  const width = letters.reduce((sum, letter) => sum + letter.width, 0);
  const fit = Math.min(1, maxWidth / width);
  let left = -width / 2;
  ctx.translate(x, y);
  ctx.scale(fit, 1);

  letters.forEach(({ letter, width }, index) => {
    const delay = (index / letters.length) * 0.43;
    const step = clamp((progress - delay) / 0.2);
    ctx.save();
    ctx.translate(
      left + width / 2,
      motion === 'sequence' ? 22 * (1 - step) : 0
    );
    if (motion === 'reverse') ctx.scale(-Math.cos(Math.PI * step), 1);
    else ctx.globalAlpha *= step;
    drawText(ctx, letter, 0, 0, width);
    ctx.restore();
    left += width;
  });
}

function skipHeight(progress) {
  const contacts = [0.33, 0.58, 0.76];
  if (progress < contacts[0]) {
    const entry = progress / contacts[0];
    return 58 * (1 - entry) + 26 * Math.sin(Math.PI * entry);
  }
  if (progress < contacts[1])
    return 38 * Math.sin((Math.PI * (progress - contacts[0])) / 0.25);
  if (progress < contacts[2])
    return 19 * Math.sin((Math.PI * (progress - contacts[1])) / 0.18);
  return (34 * (progress - contacts[2])) / (1 - contacts[2]);
}

function drawAnimated(ctx, text, x, y, maxWidth, progress, motion) {
  switch (motion) {
    case 'reverse':
    case 'sequence':
      drawLetters(ctx, text, x, y, maxWidth, progress, motion);
      break;
    case 'skip': {
      const travel = ctx.canvas.width * (1.3 * progress - 0.15);
      drawText(ctx, text, travel, y - skipHeight(progress), maxWidth);
      break;
    }
    case 'echo':
      for (const distance of [2, 1]) {
        ctx.save();
        ctx.globalAlpha *= 0.22 / distance;
        drawText(ctx, text, x, y - distance * (8 + 34 * progress), maxWidth);
        ctx.restore();
      }
      drawText(ctx, text, x, y - RISE * progress, maxWidth);
      break;
    case 'refresh':
      ctx.translate(x, y);
      ctx.scale(1, Math.sin((Math.PI / 2) * clamp(progress / 0.27)));
      drawText(ctx, text, 0, 0, maxWidth);
      break;
    case 'battle': {
      const middle = Math.ceil(text.length / 2);
      const left = text.slice(0, middle);
      const right = text.slice(middle);
      const separation = (1 - clamp(progress / 0.28)) ** 2 * 46;
      const leftWidth = ctx.measureText(left).width;
      const rightWidth = ctx.measureText(right).width;
      const fit = Math.min(1, maxWidth / (leftWidth + rightWidth));
      const seam = x + ((leftWidth - rightWidth) * fit) / 2;
      ctx.textAlign = 'right';
      drawText(ctx, left, seam - separation, y, leftWidth * fit);
      ctx.textAlign = 'left';
      drawText(ctx, right, seam + separation, y, rightWidth * fit);
      break;
    }
    case 'hop': {
      const hop = Math.abs(Math.sin(Math.PI * 3 * progress));
      drawText(ctx, text, x, y - 36 * hop * (1 - progress), maxWidth);
      break;
    }
    case 'impact': {
      const recoil = 1 - clamp(progress / 0.48);
      ctx.translate(x + Math.sin(progress * 65) * 9 * recoil, y);
      ctx.scale(1 + 0.25 * recoil, 1 + 0.25 * recoil);
      drawText(ctx, text, 0, 0, maxWidth / 1.25);
      break;
    }
    case 'pulse': {
      const scale = 1 + 0.14 * Math.sin(Math.PI * 3 * progress) ** 2;
      ctx.translate(x, y - 20 * progress);
      ctx.scale(scale, scale);
      drawText(ctx, text, 0, 0, maxWidth / 1.14);
      break;
    }
    default:
      drawText(ctx, text, x, y - RISE * progress, maxWidth);
  }
}

export class EffectMessages {
  queue = [];
  startedAt = null;
  motionPreference = globalThis.matchMedia?.(
    '(prefers-reduced-motion: reduce)'
  );

  get isPlaying() {
    return this.queue.length > 0;
  }

  has(text) {
    return this.queue.some(message => message.text === text);
  }

  show(
    text,
    { motion = 'rise', color = '#fff', duration = EFFECT_DURATION } = {}
  ) {
    const message = { text, motion, color, duration };
    this.queue.push(message);
    return message;
  }

  async showAndWait(text, options, signal) {
    signal.throwIfAborted();
    return this.waitFor(this.show(text, options), signal);
  }

  waitForQueuedMessages(signal) {
    return this.waitFor(this.queue.at(-1), signal);
  }

  async waitFor(message, signal) {
    signal.throwIfAborted();
    if (!message) return;
    await new Promise(resolve => {
      const finish = () => {
        signal.removeEventListener('abort', finish);
        message.waiters.delete(finish);
        resolve();
      };
      message.waiters ??= new Set();
      message.waiters.add(finish);
      signal.addEventListener('abort', finish, { once: true });
    });
    signal.throwIfAborted();
  }

  clear() {
    for (const message of this.queue)
      for (const finish of message.waiters ?? []) finish();
    this.queue.length = 0;
    this.startedAt = null;
  }

  draw(ctx, now) {
    if (!this.queue.length) return;
    const { text, motion, color, duration } = this.queue[0];
    this.startedAt ??= now;
    const progress = (now - this.startedAt) / duration;
    if (progress >= 1) {
      const message = this.queue.shift();
      this.startedAt = null;
      for (const finish of message.waiters ?? []) finish();
      return;
    }

    const { width, height } = ctx.canvas;
    const fontSize = width * (text.length <= 8 ? 0.12 : 0.0924);
    const reduced = this.motionPreference?.matches;
    let fadeStart = FADE_START;
    if (motion === 'victory') fadeStart = 0.86;
    else if (!reduced && motion === 'skip') fadeStart = 0.58;
    const opacity = Math.min(1, (1 - progress) / (1 - fadeStart));
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fontSize}px ${DISPLAY_FONT}`;
    ctx.letterSpacing = `${fontSize * 0.05}px`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#131a24';
    ctx.fillStyle = color;
    if (motion === 'victory') drawVictory(ctx, text, color, progress, reduced);
    else if (reduced) drawText(ctx, text, width / 2, height / 2, width * 0.9);
    else
      drawAnimated(
        ctx,
        text,
        width / 2,
        height / 2,
        width * 0.9,
        progress,
        motion
      );
    ctx.restore();
  }
}
