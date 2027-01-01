import markdown from '../../HELP.md?raw';
import { cardName } from './card-name.js';

const PLACEHOLDER = /{{(\w+)}}/g;

function sectionsFrom(markdown) {
  const sections = new Map();
  const headings = [];
  let current;
  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^(#{1,4})\s+(.+?)\s*$/.exec(line);
    if (!heading) {
      current?.push(line);
      continue;
    }
    const [, marks, title] = heading;
    const depth = marks.length;
    const parentCount = Math.max(0, depth - 2);
    if (parentCount > headings.length)
      throw new Error(`HELP.md: heading level skipped before "${title}"`);
    headings.length = parentCount;
    if (depth > 1) headings.push(title);
    const path = depth === 1 ? 'title' : headings.join(' / ');
    if (sections.has(path))
      throw new Error(`HELP.md: duplicate heading "${path}"`);
    current = depth === 1 ? [title] : [];
    sections.set(path, current);
  }
  return new Map(
    [...sections].map(([path, lines]) => [path, lines.join('\n').trim()])
  );
}

function toBlocks(text) {
  return text.split(/\n[ \t]*\n/).map(paragraph => {
    const lines = paragraph.split('\n');
    if (lines.every(line => /^[-*+]\s/.test(line)))
      return { tag: 'ul', items: lines.map(line => line.slice(2).trim()) };
    return { tag: 'p', text: lines.map(line => line.trim()).join(' ') };
  });
}

export function createHelp(markdown) {
  const sections = sectionsFrom(markdown);

  function section(path) {
    if (!sections.has(path))
      throw new Error(`HELP.md: missing heading "${path}"`);
    return sections.get(path);
  }

  function blocks(
    path,
    { values = {}, input = 'mouse', genericColor = false } = {}
  ) {
    const text = section(path);
    if (!text) throw new Error(`HELP.md: "${path}" needs text`);
    const wording = [
      input === 'touch' ? 'Touch wording' : 'Mouse wording',
      genericColor ? 'Guide wording' : 'Tooltip wording',
      'Shared card wording',
    ];
    function expand(text, stack = []) {
      return text.replace(PLACEHOLDER, (_, key) => {
        if (Object.hasOwn(values, key)) return String(values[key]);
        const source = wording
          .map(heading => `${heading} / ${key}`)
          .find(candidate => sections.has(candidate));
        const substitution = sections.get(source);
        if (!substitution || stack.includes(key))
          throw new Error(
            `HELP.md: invalid substitution "{{${key}}}" in "${path}"` +
              (source ? ` (from "${source}")` : '')
          );
        return expand(substitution, [...stack, key]);
      });
    }
    return toBlocks(expand(text));
  }

  function describeCard(card, { genericColor = false, input = 'mouse' } = {}) {
    const { color, type, symbol } = card;
    const name = cardName(card, genericColor);
    const path = 'Card guide / ' + cardName(card, true);
    const values = genericColor ? {} : { color, rank: symbol };
    const options = { genericColor, input, values };
    const description = blocks(path, options);
    if (type === 'powerSurge') {
      const variant = genericColor ? 'Guide' : 'Tooltip';
      description.push(...blocks(`${path} / ${variant}`, options));
    }
    return { name, blocks: description };
  }

  return { blocks, describeCard };
}

export const help = createHelp(markdown);

export function appendHelpText(parent, text) {
  for (const [index, part] of text.split(/\*\*(.+?)\*\*/).entries()) {
    if (index % 2 === 0) {
      if (part) parent.append(document.createTextNode(part));
    } else {
      const strong = document.createElement('strong');
      strong.textContent = part;
      parent.append(strong);
    }
  }
}

export function renderHelpBlocks(blocks) {
  return blocks.map(({ tag, text, items }) => {
    const node = document.createElement(tag);
    if (tag === 'ul') {
      for (const item of items) {
        const li = document.createElement('li');
        appendHelpText(li, item);
        node.append(li);
      }
    } else appendHelpText(node, text);
    return node;
  });
}

export function plainHelpText(blocks) {
  return blocks
    .map(({ text, items }) =>
      items ? items.map(item => '• ' + item).join('\n') : text
    )
    .join('\n\n')
    .replaceAll(/\*\*(.+?)\*\*/g, '$1');
}
