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
      expect(text, 'Card guide / ' + name).toMatch(/\w/);
      expect(text, 'Card guide / ' + name).not.toMatch(/{{|undefined/);
      if (options.genericColor)
        expect(text, 'Card guide / ' + name).not.toMatch(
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
    'HELP.md: missing heading "Card guide / Echo Shield"'
  );
  const badTemplate = createHelp(
    markdown.replace('{{shieldEffect}}', '{{missingShieldEffect}}')
  );
  expect(() => textFor(findCard('shield', 'red'), {}, badTemplate)).toThrow(
    'invalid substitution "{{missingShieldEffect}}" in "Card guide / Shield"'
  );
});
