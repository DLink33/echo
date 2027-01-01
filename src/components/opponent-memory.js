// Only the deck recipe, face-up discards, hand sizes and the acting player's
// own cards are available to the strategy. The order of recycled cards is hidden.
function tally(cards) {
  const counts = {
    total: cards.length,
    bombs: 0,
    points: 0,
    shields: {},
    colors: {},
  };
  for (const card of cards) {
    counts.colors[card.color] = (counts.colors[card.color] ?? 0) + 1;
    if (card.type === 'number') counts.points += card.value;
    if (card.type === 'bomb') counts.bombs++;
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
