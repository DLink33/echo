import { ECHO_SHIELD_NAME, EXPANSION_CARD_NAMES } from './expansion-cards.js';

const STANDARD_NAMES = {
  reverse: 'Reverse',
  skip: 'Skip',
  draw2: 'Draw Two',
  wild: 'Wild',
  wild4: 'Wild Draw Four',
};

const MATCH_ACTION = 'Match the active color or the symbol on the top discard.';
const PLAY_WILD = 'Play on any discard and choose the active color.';

const EFFECTS = {
  reverse:
    'Reverse the direction of play. The player who was immediately before you takes the next turn. With two players, you take another turn unless your opponent blocks the skip with a matching Shield.',
  skip: 'The next player loses their turn. Power Surge skips additional players, up to all your opponents. A skipped player can block with a Shield of this color and take the turn.',
  draw2:
    'The next player draws two cards and loses their turn. Power Surge multiplies the draw. A Shield of this color blocks the attack and gives the defender their turn.',
  wild: 'Play passes to the next player. Use this card to switch to a color you hold or keep the current color active.',
  wild4:
    'The next player draws four cards and loses their turn. Power Surge multiplies the draw. A Shield of the chosen color blocks the attack and gives the defender their turn.',
  bomb: 'Select one to three cards of this color or Wilds as fuel, then click the discard pile. Fuel cards have no effect of their own. To counter a Bomb, play any Bomb by itself. The previous Bomb’s player draws two per fuel card they used. If your Bomb was played by itself and gets countered, draw two.',
  echo: 'Move the latest eligible action in the discard pile to the top and replay it. Search past number cards, Echoes, Bombs, and Sequences. Choose the color for a Wild after it lands. A copied Mimic restores its previous number.',
  mimic:
    'When its color is active, choose a number from 0 to 9. On another color, copy the number on top. Mimic takes that numbered face in its printed color. It can fill a gap in a Sequence and counts as zero in Wild Battle.',
  battle:
    'Compare your number-card total with the next player’s. The lower total draws four, multiplied by any active Power Surge. A tie is safe for both players. The challenged player can block with a Shield of the chosen color before totals are revealed.',
  refresh:
    'Put the rest of your hand under the draw pile, then draw the same number of cards. If Hand Refresh was your last card, draw one. Choose the active color after seeing your new hand, then pass the turn.',
  draw7:
    'The next player draws until they hold seven cards, then loses their turn. A player already holding seven or more is still skipped. A Shield of the chosen color blocks both effects.',
  hotPotato:
    'Start or reset the five-draw countdown. Each voluntary or forced draw counts once, even when several cards are drawn together. The draw that reaches zero costs that player three extra cards, multiplied by any active Power Surge. Play Shield on your turn at one to defuse it.',
  powerSurge:
    'Double the next Skip or the draw penalty from Draw Two, Wild Draw Four, Bomb, Wild Battle, or Hot Potato. Another Surge doubles the active multiplier and restarts its duration. An unused boost lasts through the latest Surge player’s next turn and the turn after it.',
  shield:
    'Play when its color is active, or use it to block a matching Skip, a two-player Reverse, a draw attack, Wild Battle, or Bomb detonation. Match the chosen color for a Wild attack. The attacker draws one card. Play Shield on your turn when Hot Potato is at one to defuse it.',
};

function describeCard(card) {
  const { type, color, symbol } = card;
  const wild = color === 'all';
  const colorName = color[0].toUpperCase() + color.slice(1);
  const typeName = STANDARD_NAMES[type] ?? EXPANSION_CARD_NAMES[type] ?? symbol;
  const name = wild ? typeName : `${colorName} ${typeName}`;

  if (type === 'sequence') {
    const play = wild
      ? 'Play on any discard. Click the discard pile to play alone and choose the active color, or first select at least two consecutive numbers in any mix of colors.'
      : `Play when ${color} is active or when any Sequence card is on top of the discard pile. A click plays this card alone if you have no run. If you have a run, select at least two consecutive ${color} numbers or confirm the card by itself.`;
    return {
      name: wild ? 'Echo Sequence' : `${colorName} Sequence`,
      description: `${play}\n\nSelect the numbers in ascending or descending order, then click the discard pile to confirm. The last number sets the color and number to match next.`,
    };
  }
  if (type === 'number') {
    return {
      name,
      description: `Play when ${color} is active or the top discard shows ${symbol}.\n\nThis card contributes ${symbol} to your Wild Battle total and can be part of a consecutive run in a Sequence.`,
    };
  }
  const effect = EFFECTS[type];
  if (type === 'shield' && wild) {
    return {
      name: ECHO_SHIELD_NAME,
      description: `${PLAY_WILD}\n\nBlock Skip, a two-player Reverse, draw attacks, Wild Battle, or Bomb detonation in any color. The attacker draws one and the attack’s color stays active. Play Echo Shield on your turn when Hot Potato is at one to defuse it.`,
    };
  }
  if (type === 'mimic' || type === 'shield')
    return { name, description: effect };
  const play =
    type === 'refresh'
      ? 'Play on any discard.'
      : wild
        ? PLAY_WILD
        : MATCH_ACTION;
  return { name, description: `${play}\n\n${effect}` };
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
