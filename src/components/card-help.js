import { drawCardPreview } from '../display.js';
import { ECHO_SHIELD_NAME, EXPANSION_CARD_NAMES } from './expansion-cards.js';

const STANDARD_NAMES = {
  reverse: 'Reverse',
  skip: 'Skip',
  draw2: 'Draw Two',
  wild: 'Standard Echo',
  wild4: 'Echo Draw Four',
  battle: 'Echo Battle',
};

const MATCH_ACTION =
  'Match the active color or the same symbol if the top discard is colored.';
const PLAY_WILD = 'Play on any color and choose the active color.';
const BLOCKED_DRAW =
  'A matching Shield cancels the skip and sends the draw penalty back to you, including any Power Surge boost. The defender takes their turn if the penalty stays with you.';
const FINISH =
  'If this is your only card, a legal play wins without resolving its effect.';
const ECHO_BOMB_FUSION =
  'On your turn, select one Bomb of each color from your hand. If the top discard is a Bomb, you can select it as one of the four and select one Bomb of each other color from your hand. Click or tap the discard pile once all four are selected to fuse them.';
const ECHO_BOMB_DETONATION =
  'Click or tap the hovering Echo Bomb to detonate it and win immediately. Discard the rest of your hand without triggering its effects. In Elimination, everyone keeps their current points. No opponent can block or counter the Echo Bomb.';
const SHIELD_EFFECT = [
  'Block Skip, a Reverse that grants another turn, Draw Two, Echo Draw Four, Draw to Seven, Echo Battle, or a Bomb detonation. Click ✓ to block, × to take the effect, or ↔ to switch Shields. For Skip or a Reverse that grants another turn, respond before the next card is played.',
  'Your Shield becomes the top discard. You recover any turn the attack would skip. The attacker draws the cards you would have drawn, including any Power Surge boost. If the blocked effect did not require you to draw, the attacker draws one. Opening attacks have no attacker.',
  'To counter a block, use a Shield of any color or an Echo Shield. Each counter sends the same draw penalty back. If the penalty returns to the original defender, the original attack’s turn order applies. Check for a winner after all responses and required draws.',
  'Playing a Shield on your turn defuses the Trap at one. When you block, the attacker’s draw can trip the Trap.',
];

const EFFECTS = {
  reverse: [
    'Reverse play direction. With two players or an active Power Surge, take one extra turn. A Reverse spends the Surge, even when stacked. The opponent who is next in the new direction can block the extra turn.',
    'On a block, direction still reverses, the blocker takes the turn, and you draw one if you do not counter. An opening Reverse starts with the dealer. ' +
      FINISH,
  ],
  skip: [
    'Skip the next player. Power Surge can skip up to every opponent. The first player to block takes the turn and you draw one. Earlier skips stand.',
    'An opening Skip targets the first player. ' + FINISH,
  ],
  draw2: [
    'The next player draws two and loses their turn. Power Surge multiplies the draw. ' +
      BLOCKED_DRAW,
    'An opening Draw Two targets the first player. ' + FINISH,
  ],
  wild: [
    'The next player takes their turn. If this opens the round, the first player chooses the color.',
    FINISH,
  ],
  wild4: [
    'The next player draws four and loses their turn. Power Surge multiplies the draw. ' +
      BLOCKED_DRAW,
    'A colored Shield must match your chosen color. ' + FINISH,
  ],
  bomb: [
    'Select one to three fuel cards of this color or any wilds, then click the discard pile. Fuel goes under the Bomb without taking effect.',
    'Counter an exposed Bomb with any single Bomb, without fuel. The previous bomber draws two per fuel card, or two for an unfueled Bomb. Power Surge multiplies the draw. A Shield matching the counter’s color or an Echo Shield ends the chain and sends the draw penalty to the countering player.',
    'If arming a Bomb with fuel empties your hand, you win unless the next player counters. They may click the draw pile to concede. A counter with your last card resolves the detonation, any Shield and all draws before checking for a winner. If you counter your own Bomb, you take the detonation penalty.',
    ECHO_BOMB_FUSION,
    ECHO_BOMB_DETONATION,
  ],
  echo: [
    'Replay the most recent action in the discard pile. Skip numbers, Mimics, colored Echoes, and Bombs. Eligible Bomb fuel counts.',
    'The original action moves to the top and follows its usual rules. Choose any required color after the reveal, or after seeing your new hand for Hand Refresh. With no eligible action, this Echo stays on top.',
    'If Echo replays a Sequence and you can build a run, select the exposed Sequence and play the run this turn. Click the draw pile to pass.',
    'Use Echo to block an attack of its color if the replay finds a matching Shield or Echo Shield. For this response, look past the incoming attack.',
  ],
  mimic: [
    'On this color, choose a rank from 0 to 9. On another color, copy the rank of an exposed number or numbered Mimic. Your printed color and new rank set the next match.',
    'In a Sequence, fill one rank and follow the run’s color rules. If several ranks fit a final Mimic, choose one. Mimic scores zero in Battle and cannot be replayed by a colored Echo.',
  ],
  battle: [
    'Challenge the next player. Add up the ordinary numbers left in each hand. All other cards score zero. The lower total draws four, multiplied by Power Surge. A tie draws nothing and preserves the boost.',
    'The defender may block before totals are shown. A block spends the boost. If the defender would have lost, you draw their full penalty. Otherwise you draw one. The defender keeps their normal turn.',
    FINISH,
  ],
  refresh: [
    'Play on any color. Put the rest of your hand under the draw pile and automatically draw that many cards. The exchange counts as one draw for Trap.',
    'Choose the active color after seeing your new hand.',
    FINISH,
  ],
  draw7: [
    'The next player draws the number of cards missing from seven and loses their turn. Power Surge multiplies that number. At seven or more cards, the player draws zero and still loses their turn.',
    BLOCKED_DRAW,
    FINISH,
  ],
  trap: [
    'Start or reset the countdown to five. Each draw counts once, regardless of size, including Hand Refresh and a Shield penalty. On the fifth draw, that player draws three extra cards.',
    'Block the extra draw with a matching Shield or an Echo Shield you just drew. On a voluntary draw, blocking ends your turn.',
    'An unspent Power Surge multiplies the three extra cards. At one, either Shield played on its owner’s turn defuses the Trap.',
  ],
  powerSurge: [
    'Start at ×2. Multiply the number of players skipped by Skip or the cards drawn for Draw Two, Echo Draw Four, Draw to Seven, a Bomb detonation, a Battle loss, or a triggered Trap. Another Surge doubles the current multiplier and restarts its duration.',
    'A block spends the boost. A Battle tie preserves it. If unused, the boost expires after the turn following the latest Surge player’s next turn.',
  ],
};

export function describeCard(
  card,
  { genericColor = false, showSurgeTable = false } = {}
) {
  const { type, color, symbol } = card;
  const wild = color === 'all';
  const colorName = color[0].toUpperCase() + color.slice(1);
  const typeName = STANDARD_NAMES[type] ?? EXPANSION_CARD_NAMES[type] ?? symbol;
  const name = wild || genericColor ? typeName : `${colorName} ${typeName}`;
  const playColor = genericColor ? 'its printed color' : color;
  const help = (title, paragraphs) => ({
    name: title,
    description: paragraphs.join('\n\n'),
  });

  if (type === 'echoBomb') {
    return help(name, [ECHO_BOMB_DETONATION, ECHO_BOMB_FUSION]);
  }
  if (type === 'sequence') {
    const sequenceName = wild
      ? 'Echo Sequence'
      : genericColor
        ? 'Color Sequence'
        : name;
    const anchor = genericColor ? 'match its printed color' : `be ${color}`;
    return help(sequenceName, [
      wild
        ? 'Play on any color. Play alone to choose the active color, or start a run in any mix of colors.'
        : `Play on ${playColor} or on any exposed Sequence. Only the first card of your run must ${anchor}. Played alone, this sets the active color to ${playColor}.`,
      'For a run, select at least two consecutive ranks going up or down. Mimics fill one rank each. Runs stop at 0 or 9. The final card sets the color and rank to match.',
      'A Full Sequence covers all ten ranks. Every other player in the round draws four cards before play continues or the round ends.',
      wild
        ? 'On the discard pile, click this Sequence, select a run in any colors, then click it again to play.'
        : `On the discard pile, click this Sequence, start with a ${playColor} number or Mimic, then use any colors to continue the run. Click the Sequence again to play.`,
      'From your hand, click the discard pile to confirm a run or a solo play. Esc cancels selection.' +
        (wild
          ? ''
          : ' With no available run, clicking this card plays it immediately.'),
    ]);
  }
  if (type === 'number') {
    if (genericColor)
      return help('Number cards (0–9)', [
        'Match the active color or the same rank. Number cards score their face value in Battle and can join a Sequence or fuel a Bomb of their color.',
      ]);
    return help(name, [
      `Match ${color} or a number or Mimic showing ${symbol}. This card scores ${symbol} in Echo Battle and can join a Sequence or fuel a ${color} Bomb.`,
    ]);
  }
  if (type === 'shield') {
    return help(wild ? ECHO_SHIELD_NAME : name, [
      wild
        ? 'Play on any color, or block an attack of any color. In either case, choose the new active color. When blocking, choose after the Shield lands.'
        : `Play on ${playColor} or any colored Shield. To block, ${playColor} must match the attack color, including the chosen color of a wild attack or the color of a countering Bomb.`,
      ...SHIELD_EFFECT,
    ]);
  }
  const play = ['refresh', 'mimic'].includes(type)
    ? []
    : [wild ? PLAY_WILD : MATCH_ACTION];
  if (type === 'powerSurge' && showSurgeTable) {
    return help(name, [
      ...play,
      'Power Surge starts at ×2. Stacking restarts its duration. ' +
        EFFECTS.powerSurge[1],
    ]);
  }
  return help(name, [...play, ...EFFECTS[type]]);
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

  openPreview(card) {
    const dialog = document.createElement('dialog');
    this.preview = dialog;
    dialog.className = 'match-dialog card-preview';
    const { name, description } = describeCard(card);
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
    const rules = document.createElement('p');
    rules.textContent = description
      .replace(
        ' With no available run, clicking this card plays it immediately.',
        ''
      )
      .replace('Esc cancels selection.', 'Tap empty space to cancel.')
      .replaceAll('Click', 'Tap')
      .replaceAll('click', 'tap');
    dialog.append(close, heading, image, rules);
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
      if (card) this.openPreview(card);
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
      const { name, description } = describeCard(card);
      this.name.textContent = name;
      this.description.textContent = description;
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
