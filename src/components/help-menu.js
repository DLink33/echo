import { drawCardPreview } from '../display.js';
import { describeCard } from './card-help.js';
import { Deck } from './deck.js';
import { ECHO_BOMB_FACE } from './echo-bomb-effect.js';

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
  for (const variants of groups) {
    const [card] = variants;
    const { name, description } = describeCard(card, { genericColor: true });
    const row = document.createElement('li');
    const image = document.createElement('canvas');
    image.width = 72;
    image.height = 100;
    image.setAttribute('aria-hidden', 'true');
    const ctx = image.getContext('2d');
    const index = previews.length % variants.length;
    if (variants.length > 1) previews.push({ ctx, variants, index });
    drawCardPreview(ctx, variants[index]);

    const text = document.createElement('div');
    const heading = document.createElement('h4');
    heading.textContent = card.type === 'number' ? 'Number cards (0–9)' : name;
    text.append(heading);
    const paragraphs =
      card.type === 'number'
        ? [
            'Match the active color or the same rank. Number cards score their face value in Battle and can join a Sequence or fuel a Bomb of their color.',
          ]
        : description.split('\n\n');
    for (const paragraph of paragraphs) {
      const rules = document.createElement('p');
      rules.textContent = paragraph;
      text.append(rules);
    }
    row.append(image, text);
    list.append(row);
  }
  return () => {
    for (const preview of previews) {
      preview.index = (preview.index + 1) % preview.variants.length;
      drawCardPreview(preview.ctx, preview.variants[preview.index]);
    }
  };
}
