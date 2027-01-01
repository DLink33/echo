import { expect, test } from 'vitest';
import markdown from '../HELP.md?raw';
import { Deck } from '../src/components/deck.js';
import { ECHO_BOMB_FACE } from '../src/components/echo-bomb-effect.js';
import {
  createHelp,
  help,
  plainHelpText,
} from '../src/components/help-content.js';

const deck = new Deck({ headless: true }).drawPile.cards;
const findCard = (type, color) =>
  deck.find(card => card.type === type && card.color === color);
const textFor = (card, options, content = help) =>
  plainHelpText(content.describeCard(card, options).blocks);

test('every deck face and Echo Bomb have guide, mouse, and touch text', () => {
  for (const card of [...deck, ECHO_BOMB_FACE]) {
    const { name } = help.describeCard(card, { genericColor: true });
    for (const options of [
      { genericColor: true },
      { input: 'mouse' },
      { input: 'touch' },
    ]) {
      const text = textFor(card, options);
      expect(text, 'Card Guide / ' + name).toMatch(/\w/);
      expect(text, 'Card Guide / ' + name).not.toMatch(/{{|undefined/);
      if (options.genericColor)
        expect(text, 'Card Guide / ' + name).not.toMatch(
          /\b(red|blue|green|yellow)\b/i
        );
    }
  }
});

test('the guide and both tooltip variants use edits to the same card rule', () => {
  const card = findCard('sequence', 'blue');
  const edited = createHelp(
    markdown
      .replace('For a run, select', 'For a run, choose')
      .replace('can join a Sequence or fuel', 'can extend a Sequence or fuel')
  );
  const guide = textFor(card, { genericColor: true }, edited);
  const mouse = textFor(card, { input: 'mouse' }, edited);
  const touch = textFor(card, { input: 'touch' }, edited);
  for (const text of [guide, mouse, touch])
    expect(text).toContain('For a run, choose');
  expect(guide).toContain('a number or Mimic of its printed color');
  expect(mouse).toContain('start with a blue number or Mimic');
  expect(mouse).toContain('Esc cancels selection.');
  expect(touch).toContain('Tap empty space to cancel.');
  expect(touch).not.toMatch(/\b(click|clicking|Esc)\b/i);
  const card7 = deck.find(
    card => card.type === 'number' && card.color === 'green' && card.value === 7
  );
  expect(textFor(card7)).toContain(
    'Match green or a number or Mimic showing 7.'
  );
  expect(textFor(card7)).toContain('This card scores 7 in Echo Battle');
  for (const options of [
    { genericColor: true },
    { input: 'mouse' },
    { input: 'touch' },
  ]) {
    expect(textFor(card7, options, edited)).toContain('can extend a Sequence');
  }
});

test('missing headings and invalid substitutions identify the section to fix', () => {
  const card = findCard('shield', 'all');
  const missing = createHelp(
    markdown.replace('### Echo Shield\n', '### Wrong\n')
  );
  expect(() => textFor(card, {}, missing)).toThrow(
    'HELP.md: missing heading "Card Guide / Echo Shield"'
  );
  const badTemplate = createHelp(
    markdown.replace('{{shieldEffect}}', '{{missingShieldEffect}}')
  );
  expect(() => textFor(findCard('shield', 'red'), {}, badTemplate)).toThrow(
    'invalid substitution "{{missingShieldEffect}}" in "Card Guide / Shield"'
  );
});

test('new rules appear in document order with nested headings and list formatting', () => {
  const extra = [
    '## Practice',
    '',
    '### Getting started',
    '',
    '3. Choose a card',
    '   from your hand.',
    '4. Play the card.',
    '',
  ].join('\n');
  const content = createHelp(
    markdown.replace('## Card Guide', extra + '\n## Card Guide')
  );
  expect(content.ruleSections(false).slice(-3)).toEqual([
    { tag: 'h3', heading: 'Practice', blocks: [] },
    {
      tag: 'h4',
      heading: 'Getting started',
      blocks: [
        {
          tag: 'ol',
          start: 3,
          items: ['Choose a card from your hand.', 'Play the card.'],
        },
      ],
    },
    { tag: 'h3', heading: 'Card Guide', blocks: [] },
  ]);
});
