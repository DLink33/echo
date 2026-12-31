import { drawCardPreview } from '../display.js';
import { describeCard } from './card-help.js';
import { Deck } from './deck.js';
import { ECHO_BOMB_FACE } from './echo-bomb-effect.js';
import { powerSurgeTable } from './power-surge-table.js';

export function populateCardGuide(list) {
  const examples = new Map();
  const { cards } = new Deck({ headless: true }).drawPile;
  for (const card of cards) {
    const key = `${card.type}:${card.color === 'all' ? 'wild' : 'colored'}`;
    if (!examples.has(key)) examples.set(key, new Map());
    const colors = examples.get(key);
    if (!colors.has(card.color)) colors.set(card.color, card);
  }

  const groups = [...examples.values()].map(colors => [...colors.values()]);
  groups.sort(([a], [b]) => {
    const wildOrder = Number(a.color === 'all') - Number(b.color === 'all');
    return wildOrder || a.value - b.value;
  });
  groups.push([ECHO_BOMB_FACE]);
  const previews = [];
  let rotatingIndex = 0;
  for (const variants of groups) {
    const [card] = variants;
    const showSurgeTable = card.type === 'powerSurge';
    const { name, description } = describeCard(card, {
      genericColor: true,
      showSurgeTable,
    });
    const row = document.createElement('li');
    const image = document.createElement('canvas');
    image.width = 72;
    image.height = 100;
    image.setAttribute('aria-hidden', 'true');
    const ctx = image.getContext('2d');
    const index = variants.length > 1 ? rotatingIndex++ % variants.length : 0;
    previews.push({ ctx, variants, index });
    drawCardPreview(ctx, variants[index]);

    const text = document.createElement('div');
    const heading = document.createElement('h4');
    heading.textContent = name;
    text.append(heading);
    for (const paragraph of description.split('\n\n')) {
      const rules = document.createElement('p');
      rules.textContent = paragraph;
      text.append(rules);
    }
    if (showSurgeTable) text.append(...powerSurgeTable());
    row.append(image, text);
    list.append(row);
  }
  return {
    redraw() {
      for (const { ctx, variants, index } of previews)
        drawCardPreview(ctx, variants[index]);
    },
    advance() {
      for (const preview of previews) {
        if (preview.variants.length === 1) continue;
        preview.index = (preview.index + 1) % preview.variants.length;
        drawCardPreview(preview.ctx, preview.variants[preview.index]);
      }
    },
  };
}
