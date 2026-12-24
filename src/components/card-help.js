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
  'Match the active color or the symbol on a colored top discard.';
const PLAY_WILD =
  'Play on any discard and choose the active color, even if you already have a match.';
const BLOCKED_DRAW =
  'A matching Shield cancels the draw and gives the defender their turn. When another player blocks you, you draw one card.';
const FINISH = 'If this is your last card, the round ends immediately.';
const SHIELD_EFFECT = [
  'Block Skip, the skip from a two-player Reverse, Draw Two, Echo Draw Four, Draw to Seven, Echo Battle, or a Bomb detonation. A block cancels the attack. If the attack would take away your turn, you get it back. A blocked Reverse still changes direction.',
  'For Skip or a two-player Reverse, your Shield rises. Before the next card is played, click the green check over your Shield to block or the red X to accept the skip. You can switch Shield types if both are eligible. Other attacks offer a choice to block or accept.',
  'The Shield goes on top of the discard pile. The attacker draws one card, which counts toward Hot Potato. An opening attack has no attacker. You can win by blocking with your last Shield.',
  'To defuse Hot Potato at one, play Shield as your turn. Blocking a different attack does not defuse it.',
];

const EFFECTS = {
  reverse: [
    'Flip the direction of play so the player who would have gone immediately before you goes next. With two players, you take another turn unless the opponent blocks the skip with a matching Shield or Echo Shield. A blocked Reverse still flips direction, the opponent takes their turn, and you draw one.',
    'An opening Reverse starts play with the dealer in the opposite direction. Power Surge does not boost Reverse.',
    FINISH,
  ],
  skip: [
    'The next player loses their turn. Power Surge can skip more players, up to every opponent. If everyone is skipped, you go again.',
    'Each player being skipped can use a matching Shield or Echo Shield. The first one to block gets the turn and ends the skip chain. Any players already skipped stay skipped, and you draw one.',
    'An opening Skip skips Player 1 unless they block it. ' + FINISH,
  ],
  draw2: [
    'The next player draws two cards and loses their turn. Power Surge multiplies the draw.',
    BLOCKED_DRAW,
    'An opening Draw Two targets Player 1. ' + FINISH,
  ],
  wild: [
    'Play passes to the next player. A following colored card normally matches the color you chose. If this is the opening discard, Player 1 chooses the color.',
  ],
  wild4: [
    'The next player draws four cards and loses their turn. Power Surge multiplies the draw.',
    BLOCKED_DRAW + ' A colored Shield must match the color you chose.',
    'If this would open the round, it is shuffled back and replaced. ' + FINISH,
  ],
  bomb: [
    'Select one to three cards of the Bomb’s color or any wild cards as fuel, then click the discard pile. Fuel goes underneath the Bomb and its effects do not fire. Click a selected fuel card again to remove it, or click the Bomb or press Esc to cancel.',
    'Any Bomb can counter a Bomb still on top, in any color and without fuel. If you hold all four Bomb colors, select one Bomb and click the discard pile to use it as a normal counter. The player who placed the Bomb underneath draws two cards per fuel card they used, or two if it had no fuel. Players who drew or passed in between are skipped over when identifying the target. The new Bomb can be countered again.',
    'Power Surge multiplies the detonation draw. The original bomber can block with a Shield matching the countering Bomb’s color or with Echo Shield. The Shield covers the Bomb and ends the chain. The player who tried to detonate then draws one.',
    'If your Bomb empties your hand, the next player can counter to keep the round going. If they have no Bomb or choose to let your Bomb stand, you win.',
    'Hold a red, blue, green, and yellow Bomb to unlock Echo Bomb. On your turn, click one Bomb of each color in any order. Click a selected Bomb again to remove it, or press Esc to start over. Click the discard pile to fuse all four, then click the hovering Echo Bomb. The rest of your hand discards one card at a time without firing any effects. The Echo Bomb lands and you win, even if the four Bombs were your whole hand. Echo Bomb needs no color match or fuel and cannot be blocked or countered.',
  ],
  echo: [
    'Click to commit. Search backward for the most recent eligible action still in the discard pile. Pass over ordinary numbers, colored Echo cards, Bombs, and both types of Sequence. Cards discarded as Bomb fuel can still be found. Standard Echo and Echo Shield are eligible.',
    'The original card moves to the top and stays there. It becomes the active discard and its effect follows the usual rules, including Shields and Power Surge. If the replayed card needs a color, pick it after the replay animation, or after drawing the new hand for Hand Refresh.',
    'A copied Mimic uses its previous rank, or zero if it was discarded as fuel. A copied Shield can defuse Hot Potato at one. If there is no eligible action, the colored Echo stays on top and sets the active color.',
  ],
  mimic: [
    'On its own color, choose any rank from 0 to 9. On another color, play it only if a number or a numbered Mimic is on top, and copy that rank. The next player matches the chosen rank or the Mimic’s printed color.',
    'Mimic can stand in for a missing rank in either kind of Sequence. Its printed color must match a Color Sequence when Mimic is the first card. If Mimic ends a run and more than one rank fits, choose the final rank.',
    'Mimic counts as zero in Echo Battle and can fuel a Bomb of its color. It returns to its original face when recycled. Echo restores its last rank, or uses zero if it was discarded as fuel.',
  ],
  battle: [
    'After you play this card, compare the sum of the ordinary numbers left in your hand with the next player’s. Action cards and Mimics count as zero. The lower total draws four, multiplied by Power Surge. Either player can lose. A tie draws nothing and leaves Power Surge active.',
    'The challenged player can block before totals are revealed with a Shield of the chosen color or Echo Shield. A block uses any active Power Surge and makes you draw one. The challenged player keeps their regular turn.',
    'Battle resolves before the game checks for a win. Playing it as your last card leaves you with a total of zero, so you may have to draw and stay in the round.',
  ],
  refresh: [
    'Play on any discard. Put your remaining hand under the draw pile and draw the same number of cards. If Hand Refresh was your last card, draw one instead and stay in the round.',
    'Choose the active color after seeing your new hand. Then play passes to the next player. The draw counts once toward Hot Potato, even when you exchange several cards.',
  ],
  draw7: [
    'The next player draws until they hold seven cards and loses their turn. At seven or more, they still lose their turn. The target of seven does not change under Power Surge, and Draw to Seven leaves the boost available.',
    BLOCKED_DRAW + ' A colored Shield must match the color you chose.',
    'A block can keep you from winning on your last card because you draw one.',
  ],
  hotPotato: [
    'Start or reset the countdown to five. It appears beside the draw pile. A voluntary draw, forced draw, Hand Refresh exchange, or Shield retaliation counts once if it adds or replaces cards. A discard or pass does not count.',
    'The fifth draw makes that player take three extra cards in addition to their original draw. An active Power Surge multiplies the extra cards and is spent. If the original penalty already used the boost, the extras are three.',
    'At one, play a Shield on your turn to defuse it. You can also play another Hot Potato at any count to reset it to five.',
  ],
  powerSurge: [
    'Start at ×2. Playing another Surge while one is active doubles the current multiplier and refreshes the duration, even with other cards in between. Any player can use the boost.',
    'The next Skip uses the boost to skip up to all opponents. Draw Two, Echo Draw Four, Bomb detonation, Echo Battle, and Hot Potato detonation multiply their draw penalties. Echo inherits the effect it copies.',
    'A blocked eligible attack still uses the boost. An unblocked Battle tie, Draw to Seven, Reverse, and ordinary draws leave it available. An ordinary draw can still set off Hot Potato and use the boost that way.',
    'If unspent, it lasts through the latest Surge player’s next turn and the turn immediately after that.',
  ],
};

function describeCard(card) {
  const { type, color, symbol } = card;
  const wild = color === 'all';
  const colorName = color[0].toUpperCase() + color.slice(1);
  const typeName = STANDARD_NAMES[type] ?? EXPANSION_CARD_NAMES[type] ?? symbol;
  const name = wild ? typeName : `${colorName} ${typeName}`;
  const help = (title, paragraphs) => ({
    name: title,
    description: paragraphs.join('\n\n'),
  });

  if (type === 'echoBomb') {
    return help(name, [
      'Formed from one Bomb of each color. Click the hovering card to release it. Your remaining cards discard one at a time without firing their effects, then the Echo Bomb lands and wins the round. It cannot be blocked or countered.',
    ]);
  }
  if (type === 'sequence') {
    return help(wild ? 'Echo Sequence' : `${colorName} Sequence`, [
      wild
        ? 'Play on any discard. For a solo play, click the discard pile without selecting a run and choose the active color.'
        : `Play when ${color} is active or when either kind of Sequence is the top discard. A solo play sets the active color to ${color}. If you have no legal run in hand, clicking this card plays it immediately. Otherwise click the discard pile without selecting companions to play it alone.`,
      `For a run, select at least two consecutive numbers in ascending or descending order. ${wild ? 'Use any mix of colors.' : `The first number or Mimic must be ${color}. After that any color works.`} Mimics can fill missing ranks. There is no wrap between 9 and 0.`,
      'Click the discard pile to confirm. The last card sets the color and rank to match next. Click a selected companion to remove it and everything after it, or click the lead card again or press Esc to cancel.',
    ]);
  }
  if (type === 'number') {
    return help(name, [
      `Play when ${color} is active or the top discard is a number or Mimic showing ${symbol}.`,
      `Adds ${symbol} to your Echo Battle total. Use it as part of a consecutive run, including to start a ${color} Sequence, or as fuel for a ${color} Bomb.`,
    ]);
  }
  if (type === 'shield') {
    return help(wild ? ECHO_SHIELD_NAME : name, [
      wild
        ? PLAY_WILD +
          ' It can defend against any attack color and keeps that color active when used as a block.'
        : `Play on your turn when ${color} is active or any colored Shield is on top. To defend, match the attack’s color, the chosen color for a wild attack, or the countering Bomb’s color.`,
      ...SHIELD_EFFECT,
    ]);
  }
  const play = ['refresh', 'mimic'].includes(type)
    ? []
    : [wild ? PLAY_WILD : MATCH_ACTION];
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
      tooltip.scrollTop = 0;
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
