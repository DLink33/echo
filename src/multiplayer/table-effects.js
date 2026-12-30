import { EchoBombEffect } from '../components/echo-bomb-effect.js';
import { EffectMessages } from '../components/effect-messages.js';
import { drawBattleTotals, WILD_COLOR_SWATCHES } from '../display.js';

const banners = {
  skipped: ['SKIPPED', 'skip'],
  reversed: ['REVERSED', 'reverse'],
  shield: ['BLOCKED', 'impact'],
  battle: ['BATTLE', 'battle'],
  refresh: ['HAND REFRESH', 'refresh'],
  'echo-reveal': ['ECHO', 'echo'],
  'echo-bomb-victory': ['ECHO BOMB', 'victory'],
};
const bombPhases = {
  fusion: 'fusion',
  'echo-bomb-hover': 'hover',
  'echo-bomb-slam': 'slam',
  'echo-bomb-victory': 'shockwave',
};

export class TableEffects {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'online-effects-canvas';
    this.canvas.width = 500;
    this.canvas.height = 310;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.context = this.canvas.getContext('2d');
    this.messages = new EffectMessages();
  }

  attach(board, animation, newStream, localRow) {
    board.append(this.canvas);
    if (newStream) {
      this.id = animation?.id;
      this.messages.clear();
      this.bomb = null;
      this.battle = null;
      return;
    }
    if (!animation || animation.id === this.id) return;
    const latest = this.id == null || animation.id === this.id + 1;
    this.id = animation.id;
    this.messages.clear();
    this.bomb = null;
    this.battle = null;
    if (!latest) return;
    const { type, ms, cards, count, color } = animation;
    if (type === 'battle-totals') {
      const positions = [
        { x: 250, y: 300, theta: 0 },
        { x: 486, y: 155, theta: -90 },
        { x: 250, y: 10, theta: 180 },
        { x: 14, y: 155, theta: 90 },
      ];
      const totals = animation.totals.map(({ row, total }) => ({
        row,
        total,
        player: { pos: positions[(row - localRow + 4) % 4] },
      }));
      this.battle = {
        totals,
        loser: totals.find(entry => entry.row === animation.loser)?.player,
      };
      this.battleEnd = performance.now() + ms;
    }
    const phase = bombPhases[type];
    if (phase && cards) {
      const pile = { x: 290, y: 164, theta: 0 };
      const starts = cards.map((_, index) => ({
        x: 105 + 95 * index,
        y: 245,
        theta: 9 * (index - 1.5),
      }));
      this.bomb = new EchoBombEffect(cards, starts, pile);
      if (phase !== 'fusion') this.bomb.setPhase(phase);
      this.bombEnd = performance.now() + ms;
    }
    const banner =
      type === 'draw-banner'
        ? ['DRAW ' + count, 'rise']
        : type === 'color'
          ? [color.toUpperCase(), 'pulse']
          : banners[type];
    if (banner)
      this.messages.show(banner[0], {
        motion: banner[1],
        color: WILD_COLOR_SWATCHES[color],
        duration: ms,
      });
    if (!this.frame && (this.battle || this.bomb || this.messages.isPlaying))
      this.frame = requestAnimationFrame(this.draw);
  }

  draw = now => {
    this.frame = null;
    const { canvas, context } = this;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!canvas.isConnected) {
      this.bomb = null;
      this.battle = null;
      this.messages.clear();
      return;
    }
    if (now >= this.bombEnd) this.bomb = null;
    this.bomb?.draw(context, now);
    if (now >= this.battleEnd) this.battle = null;
    if (this.battle) drawBattleTotals(context, this.battle);
    this.messages.draw(context, now);
    if (this.battle || this.bomb || this.messages.isPlaying)
      this.frame = requestAnimationFrame(this.draw);
  };
}
