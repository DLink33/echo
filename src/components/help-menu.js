import { drawCardPreview } from '../display.js';
import { Deck } from './deck.js';
import { ECHO_BOMB_FACE } from './echo-bomb-effect.js';
import { appendHelpText, help, renderHelpBlocks } from './help-content.js';
import { element } from './match-ui.js';
import { powerSurgeTable } from './power-surge-table.js';

export function populateHelpRules(title, rules, touch) {
  title.replaceChildren();
  appendHelpText(title, help.blocks('title')[0].text);
  rules.replaceChildren();
  for (const heading of [
    ...(touch ? ['Touch controls'] : []),
    'Playing a round',
    'Computer personalities',
  ]) {
    rules.append(
      element('h3', heading),
      ...renderHelpBlocks(help.blocks(heading))
    );
  }
  rules.append(element('h3', 'Card guide'));
}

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
    const { name, blocks } = help.describeCard(card, { genericColor: true });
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
    text.append(element('h4', name), ...renderHelpBlocks(blocks));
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
