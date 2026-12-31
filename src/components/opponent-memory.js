// Only the deck recipe, face-up discards, hand sizes and the acting player's
// own cards are available to the strategy. The order of recycled cards is hidden.
function tally(cards) {
  const counts = {
    total: cards.length,
    bombs: 0,
    bombsByColor: {},
    points: 0,
    shields: {},
    colors: {},
  };
  for (const card of cards) {
    counts.colors[card.color] = (counts.colors[card.color] ?? 0) + 1;
    if (card.type === 'number') counts.points += card.value;
    if (card.type === 'bomb') {
      counts.bombs++;
      counts.bombsByColor[card.color] =
        (counts.bombsByColor[card.color] ?? 0) + 1;
    }
    if (card.type === 'shield')
      counts.shields[card.color] = (counts.shields[card.color] ?? 0) + 1;
  }
  return counts;
}

// Sampling without replacement, independent of the order in the draw pile.
export function chanceInHand(hits, total, size) {
  if (hits <= 0 || total <= 0 || size <= 0) return 0;
  let miss = 1;
  for (let i = 0; i < Math.min(total, size) && miss > 0; i++) {
    miss *= Math.max(0, total - hits - i) / (total - i);
  }
  return 1 - miss;
}

export class OpponentMemory {
  constructor(recipe) {
    this.recipe = tally(recipe);
    this.weakness = new Map();
    this.refill = null;
  }
  get averagePoints() {
    return this.recipe.total ? this.recipe.points / this.recipe.total : 0;
  }
  unseen(hand, discards) {
    const known = tally([...hand, ...discards]);
    const total = Math.max(0, this.recipe.total - known.total);
    const remaining = (key, color) =>
      Math.max(0, (this.recipe[key][color] ?? 0) - (known[key][color] ?? 0));
    return {
      meanPoints: total ? (this.recipe.points - known.points) / total : 0,
      bombChance: size =>
        chanceInHand(this.recipe.bombs - known.bombs, total, size),
      shieldChance: (size, color) =>
        chanceInHand(
          remaining('shields', 'all') +
            (color === 'all' ? 0 : remaining('shields', color)),
          total,
          size
        ),
      colorShare: color => (total ? remaining('colors', color) / total : 0),
    };
  }
  observeRefill(publicCards, stockSize) {
    this.refill = {
      stockSize,
      bombs: publicCards.filter(card => card.type === 'bomb'),
    };
  }
  bombOutlook(hand, discards, { stockSize, opponentSize, recyclable, top }) {
    const visible = new Set([...hand, ...discards]);
    const { bombsByColor } = tally([...visible]);
    const unknown = Math.max(0, this.recipe.total - visible.size);
    const unknownRecyclable = Math.max(
      0,
      recyclable - discards.filter(card => card !== top).length
    );
    const recycled =
      this.refill?.bombs.filter(card => !visible.has(card)) ?? [];

    return color => {
      const unseen = Math.max(
        0,
        (this.recipe.bombsByColor[color] ?? 0) - (bombsByColor[color] ?? 0)
      );
      const knownRecycled = Math.min(
        unseen,
        recycled.filter(card => card.color === color).length
      );
      const refillSize = this.refill?.stockSize ?? 0;
      const knownInStock = stockSize
        ? Math.max(0, knownRecycled - Math.max(0, refillSize - stockSize))
        : 0;
      const canRecycle = discards.some(
        card => card !== top && card.type === 'bomb' && card.color === color
      );

      // The discard pile only becomes drawable when the stock runs out.
      const stockChance = stockSize
        ? knownInStock > 0
          ? 1
          : Math.max(
              chanceInHand(unseen, unknown, stockSize),
              chanceInHand(knownRecycled, refillSize, stockSize)
            )
        : canRecycle
          ? 1
          : chanceInHand(unseen, unknown, unknownRecyclable);
      return {
        stockChance,
        blocked: unseen === 0 && stockChance === 0,
        opponentChance: chanceInHand(
          unseen - knownInStock,
          unknown - knownInStock,
          opponentSize
        ),
      };
    };
  }
  // A voluntary draw/pass is a hint, not proof that a color is missing.
  observePass(player, color) {
    if (!color) return;
    const record = this.weakness.get(player) ?? {};
    this.weakness.set(player, {
      ...record,
      [color]: Math.min(2, (record[color] ?? 0) + 1),
    });
  }
  observePlay(player, cards, chosenColor) {
    const record = this.weakness.get(player);
    if (!record) return;
    const next = { ...record };
    for (const card of cards) delete next[card.color];
    if (chosenColor) delete next[chosenColor];
    this.weakness.set(player, next);
  }
  observeDraw(player, count) {
    const record = this.weakness.get(player);
    if (!record || !count) return;
    const next = {};
    for (const [color, score] of Object.entries(record)) {
      const decayed = score * 0.8 ** count;
      if (decayed > 0.05) next[color] = decayed;
    }
    this.weakness.set(player, next);
  }
  weaknessAt(player, color) {
    return this.weakness.get(player)?.[color] ?? 0;
  }
}
