import { EXPANSION_CARD_NAMES } from './expansion-cards.js';

const STANDARD_NAMES = {
  reverse: 'Reverse',
  skip: 'Skip',
  draw2: 'Draw Two',
  wild: 'Wild',
  wild4: 'Wild Draw Four',
};

const DESCRIPTIONS = {
  number: 'Match the active color or the number on top of the discard pile.',
  reverse:
    'Match its color or symbol to reverse the turn order. With two players, you take another turn.',
  skip: 'Match its color or symbol to skip the next player.',
  draw2:
    'Match its color or symbol. The next player draws two and loses their turn.',
  wild: 'Play on any discard and choose the next color.',
  wild4:
    'Play on any discard and choose a color. The next player draws four and loses their turn.',
  bomb: 'Match its color or symbol and add one to three cards of that color or Wilds. A Bomb of any color can counter and make the original bomber draw six.',
  echo: 'Match its color or symbol. Move the latest Skip, Reverse, or Draw Two in the discard pile to the top and replay it.',
  mimic:
    'Play as any number of its printed color, including in a Sequence. On another color, match the number already on top.',
  battle:
    'Choose a color and challenge the next player. Add the numbers in each hand. The lower total draws four. A matching Shield can cancel the battle before the reveal.',
  refresh:
    'Choose a color. Put the rest of your hand under the draw pile and draw the same number. If this is your last card, draw one.',
  draw7:
    'Choose a color. The next player draws up to seven cards and takes their usual turn.',
  hotPotato:
    'Choose a color and start a five-draw countdown. Each voluntary or forced draw counts once. The player who reaches zero draws four extra, multiplied by any active Power Surge. Playing Shield at one defuses it.',
  powerSurge:
    'Match its color or symbol to boost the next eligible action. Play another Surge to double and refresh the boost. If unused, it lasts through your next turn and the turn after.',
  shield:
    'Play on its active color or use it to block a matching attack and make the attacker draw one. Play it when Hot Potato is at one to defuse the countdown.',
};

function describeCard(card) {
  const color = card.color[0].toUpperCase() + card.color.slice(1);
  const typeName = STANDARD_NAMES[card.type] ?? EXPANSION_CARD_NAMES[card.type];
  if (card.type === 'sequence') {
    return card.color === 'all'
      ? {
          name: 'Wild Sequence',
          description:
            'Play on any discard with two or more consecutive numbers in either direction. Colors can mix. Click the discard pile to confirm.',
        }
      : {
          name: `${color} Sequence`,
          description:
            'Play when its color is active. Select two or more consecutive numbers of that color or play it alone, then click the discard pile.',
        };
  }
  return {
    name:
      card.color === 'all' ? typeName : `${color} ${typeName ?? card.symbol}`,
    description: DESCRIPTIONS[card.type],
  };
}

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
    this.description = document.createElement('p');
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

  release() {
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
    if (!card) {
      if (!this.tooltip.hidden) this.tooltip.hidden = true;
      return;
    }
    const { tooltip, pointer } = this;
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (tooltip.hidden || this.card !== card) {
      const { name, description } = describeCard(card);
      this.name.textContent = name;
      this.description.textContent = description;
    } else if (
      this.positionedAt === pointer &&
      this.width === width &&
      this.height === height
    ) {
      return;
    }
    this.card = card;
    this.positionedAt = pointer;
    this.width = width;
    this.height = height;
    tooltip.hidden = false;

    const gap = 12;
    const maxX = width - tooltip.offsetWidth - gap;
    const maxY = height - tooltip.offsetHeight - gap;
    const below = pointer.y + gap;
    tooltip.style.left = `${Math.max(gap, Math.min(pointer.x + gap, maxX))}px`;
    tooltip.style.top = `${Math.max(gap, below <= maxY ? below : pointer.y - tooltip.offsetHeight - gap)}px`;
  }

  destroy() {
    this.controller.abort();
    this.tooltip.remove();
  }
}
