import { cardContainsPoint, drawCard } from '../display.js';
import { degToRads, delay, interpolationFuncs } from '../utils.js';

const INK = '#141724';
const PAPER = '#fff7dd';
const COLORS = ['#e94152', '#4974ed', '#e6ae13', '#23985d'];
export const ECHO_BOMB_FACE = {
  type: 'echoBomb',
  color: 'all',
  symbol: 'Echo Bomb',
};
const TAU = 2 * Math.PI;
const DURATION = { fusion: 1250, slam: 420, shockwave: 1050 };
const clamp = n => Math.max(0, Math.min(1, n));
const mix = (a, b, t) => a + (b - a) * t;

// The four lobes share a stepped silhouette, like the printed Bomb sprites.
const BOMB_ICON = [
  '     ++  ',
  '    +    ',
  '   ##    ',
  '  #####  ',
  ' ####### ',
  '#########',
  '#########',
  '#########',
  ' ####### ',
  '  #####  ',
];

export function drawEchoBombFace(ctx, pos) {
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(degToRads(pos.theta));
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(-35, -50, 70, 100, 5);
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.fillRect(-30, -46, 60, 1);
  ctx.fillRect(-30, 45, 60, 1);
  for (const [i, color] of COLORS.entries()) {
    const left = i % 2 === 0;
    const x = left ? -32 : 32;
    const y = i < 2 ? -43 : 43;
    ctx.fillStyle = color;
    ctx.fillRect(x - 1, Math.min(0, y), 3, Math.abs(y));
    ctx.fillRect(left ? x : x - 12, y, 13, 3);
  }
  for (const [row, line] of BOMB_ICON.entries()) {
    for (const [col, tile] of Array.from(line).entries()) {
      if (tile === ' ') continue;
      ctx.fillStyle =
        tile === '+' ? PAPER : COLORS[(row < 6 ? 0 : 2) + Number(col >= 4)];
      ctx.fillRect(-18 + col * 4, -21 + row * 4, 4, 4);
    }
  }
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('ECHO', 0, -27);
  ctx.fillText('BOMB', 0, 34);
  ctx.restore();
}

function glow(ctx, x, y, radius, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawShockwave(ctx, origin, progress) {
  const { x, y } = origin;
  const { width, height } = ctx.canvas;
  const edge = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const front = (edge + 80) * interpolationFuncs.easeOutQuad(progress);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 1 - progress * progress;
  // A bright leading edge followed by four distinct widening bands.
  for (const [index, color] of [PAPER, ...COLORS].entries()) {
    const radius = front * (1 - 0.036 * index) - 4 * index;
    if (radius <= 0) continue;
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 7;
    ctx.lineWidth = index === 0 ? 3 : 5 + 7 * progress;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  for (let i = 0; i < 40; i++) {
    const angle = (i * TAU) / 40 + 0.065 * Math.sin(i * 7);
    const radius = front * (0.57 + 0.1 * (i % 4));
    const tail = Math.max(0, radius - (1 - progress) * (8 + (i % 13)));
    ctx.strokeStyle = COLORS[i % 4];
    ctx.lineWidth = (i % 3) + 1;
    ctx.beginPath();
    ctx.moveTo(tail * Math.cos(angle), tail * Math.sin(angle));
    ctx.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
    ctx.stroke();
  }
  ctx.globalAlpha = (1 - progress) ** 3;
  glow(ctx, 0, 0, 120, PAPER);
  ctx.restore();
}

export class EchoBombEffect {
  constructor(bombs, starts, pile) {
    this.bombs = bombs;
    this.starts = starts;
    this.pile = pile;
    this.above = { x: pile.x - 24, y: pile.y - 95, theta: 0 };
    this.reduced = globalThis.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    this.setPhase('fusion');
    this.hoverStart = this.startedAt;
  }

  setPhase(phase) {
    const now = performance.now();
    if (phase === 'hover') this.hoverStart = now;
    if (phase === 'slam') this.slamStart = this.hoverPosition(now);
    this.phase = phase;
    this.startedAt = now;
  }

  async animate(phase, signal) {
    signal.throwIfAborted();
    this.setPhase(phase);
    await delay(this.reduced ? 180 : DURATION[phase]);
    signal.throwIfAborted();
  }

  async awaitRelease(manual, signal) {
    signal.throwIfAborted();
    this.setPhase('hover');
    if (!manual) {
      await delay(650);
      return;
    }
    await new Promise(resolve => {
      this.release = resolve;
      signal.addEventListener('abort', resolve, { once: true });
    }).finally(() => {
      signal.removeEventListener('abort', this.release);
      this.release = null;
    });
  }

  hoverPosition(now) {
    const t = (now - this.hoverStart) / 430;
    return {
      ...this.above,
      y: this.above.y + (this.reduced ? 0 : 4 * Math.sin(t)),
      theta: this.reduced ? 0 : 2.5 * Math.sin(0.75 * t),
    };
  }

  click({ x, y }) {
    if (!this.release) return;
    const onCaption =
      Math.abs(x - this.above.x) <= 51 &&
      y >= this.above.y - 81 &&
      y <= this.above.y - 59;
    if (
      onCaption ||
      cardContainsPoint({ pos: this.hoverPosition(performance.now()) }, x, y)
    ) {
      this.release();
    }
  }

  draw(ctx, now) {
    const elapsed = now - this.startedAt;
    const duration = DURATION[this.phase];
    const progress = duration
      ? clamp(elapsed / (this.reduced ? 180 : duration))
      : 0;
    ctx.save();
    if (this.phase === 'fusion') {
      this.drawFusion(ctx, progress);
    } else if (this.phase === 'shockwave') {
      drawEchoBombFace(ctx, this.pile);
      if (!this.reduced) drawShockwave(ctx, this.pile, progress);
      else glow(ctx, this.pile.x, this.pile.y, 75, '#fff7dd66');
    } else {
      let pos = this.hoverPosition(now);
      if (this.phase === 'slam') {
        const drop = this.reduced ? progress : progress ** 3;
        pos = {
          x: mix(this.slamStart.x, this.pile.x, drop),
          y:
            mix(this.slamStart.y, this.pile.y, drop) -
            (this.reduced ? 0 : 25 * Math.sin(progress * Math.PI)),
          theta: this.slamStart.theta * (1 - drop),
        };
      }
      glow(ctx, pos.x, pos.y, 82, '#ffe16a68');
      drawEchoBombFace(ctx, pos);
      if (this.phase === 'hover' && this.release) {
        ctx.fillStyle = '#141724';
        ctx.fillRect(this.above.x - 51, this.above.y - 81, 102, 22);
        ctx.textAlign = 'center';
        ctx.font = 'bold 12px system-ui';
        ctx.fillStyle = PAPER;
        ctx.fillText('Click to release', this.above.x, this.above.y - 66);
      }
    }
    ctx.restore();
  }

  drawFusion(ctx, progress) {
    const meet = interpolationFuncs.easeInOutCubic(
      clamp((progress - 0.2) / 0.58)
    );
    if (progress < 0.8) {
      for (const [i, card] of this.bombs.entries()) {
        const start = this.starts[i];
        const shake = this.reduced ? 0 : (1 - meet) * Math.min(1, progress * 8);
        const angle = progress * 92 + i * 2;
        const rise = this.reduced
          ? 0
          : 30 * Math.sin(Math.PI * Math.min(1, progress / 0.78));
        const pos = {
          x: mix(start.x, this.above.x, meet) + shake * 4 * Math.sin(angle),
          y:
            mix(start.y, this.above.y, meet) -
            rise +
            shake * 2 * Math.cos(angle),
          theta: start.theta * (1 - meet) + shake * 6 * Math.cos(angle),
        };
        drawCard({ ...card, pos }, true);
      }
    } else {
      drawEchoBombFace(ctx, this.above);
    }
    const flash = clamp(1 - Math.abs(progress - 0.8) / 0.18);
    if (flash > 0) {
      ctx.globalAlpha = flash * (this.reduced ? 0.25 : 1);
      glow(ctx, this.above.x, this.above.y, 98, '#fffbee');
    }
  }
}
