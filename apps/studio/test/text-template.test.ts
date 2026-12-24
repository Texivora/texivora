import type { PageNode, ValueLink } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  insertValue,
  readProps,
  retypeTemplate,
  templateSource,
  tidyTemplate,
  unlinkTemplate,
  withTemplate,
} from '../src/routes/_studio/projects/-utils/text-template';

const title: ValueLink = {
  variable: '4eec3e0c-6261-416f-9533-0700c11041a5',
  column: 'title',
};
const author: ValueLink = { ...title, column: 'author' };

function text(words: string, links?: { text: (string | ValueLink)[] }) {
  return {
    id: 'text-1',
    parentId: 'root',
    type: 'text',
    text: words,
    ...(links && { links }),
  } as Extract<PageNode, { type: 'text' }>;
}

describe('linked text', () => {
  it('joins neighbouring words and drops empty ones', () => {
    expect(tidyTemplate(['Hi', '', ' there', title, '', '!'])).toEqual([
      'Hi there',
      title,
      '!',
    ]);
  });

  it('puts a value where the caret was while the text is unchanged', () => {
    const node = text('Hello !');
    const caret = { nodeId: node.id, before: ['Hello '], after: ['!'] };

    expect(insertValue(node, title, caret)?.links?.text).toEqual([
      'Hello ',
      title,
      '!',
    ]);
  });

  it('puts a value at the end when the caret is stale or elsewhere', () => {
    const node = text('Hello', { text: ['By ', author] });

    expect(
      insertValue(node, title, { nodeId: node.id, before: ['x'], after: [] })
        ?.links?.text,
    ).toEqual(['By ', author, title]);
    expect(
      insertValue(node, title, { nodeId: 'other', before: [], after: [] })
        ?.links?.text,
    ).toEqual(['By ', author, title]);
  });

  it('keeps its own words while it links values, and takes them back after', () => {
    const node = text('Placeholder');
    const linked = withTemplate(node, ['Hi ', title]);

    expect(linked.text).toBe('Placeholder');
    expect(linked.links?.text).toEqual(['Hi ', title]);

    const plain = withTemplate(linked, ['Hi ', 'there']);

    expect(plain.text).toBe('Hi there');
    expect(plain.links).toBeUndefined();
  });

  it('refuses a value that would make the text too long', () => {
    const parts = Array.from({ length: 40 }, (_, index) =>
      index % 2 ? title : `word ${index}`,
    );
    const node = text('', { text: parts });

    expect(
      insertValue(node, author, {
        nodeId: node.id,
        before: [...parts.slice(0, 2), 'wo'],
        after: ['rd 2', ...parts.slice(3)],
      }),
    ).toBeUndefined();
  });

  it('keeps the words values show when it is unlinked', () => {
    const node = text('Placeholder', { text: ['By ', author, ' on ', title] });
    const unlinked = unlinkTemplate(node, (link) =>
      'column' in link && link.column === 'author' ? 'Ada' : undefined,
    );

    expect(unlinked.text).toBe('By Ada on ');
    expect(unlinked.links).toBeUndefined();
  });

  it('reads a prop typed by name and keeps how it was shown', () => {
    const props = [{ id: 'first', name: 'First Name', default: null }];
    const shown = { prop: 'first', display: { case: 'upper' as const } };
    const parts = ["user's first name is ", shown];

    expect(templateSource(parts, props)).toBe(
      "user's first name is {First Name}",
    );
    expect(
      tidyTemplate(readProps('Hi {First Name}, {Other}', props, parts)),
    ).toEqual(['Hi ', shown, ', {Other}']);
  });
});

describe('links on words', () => {
  const link = {
    words: 'the docs',
    action: { type: 'openUrl' as const, url: 'https://example.com' },
  };
  const parts = ['Read ', link, ' today'];

  it('keeps the text its own words, and goes back to them without a link', () => {
    const linked = withTemplate(text('Read the docs today'), parts);

    expect(linked).toMatchObject({
      text: 'Read the docs today',
      links: { text: parts },
    });
    expect(withTemplate(linked, ['Read ', link.words, ' today'])).toEqual(
      text('Read the docs today'),
    );
  });

  it('joins the halves of a link that was split', () => {
    expect(
      tidyTemplate([
        { ...link, words: 'the ' },
        '',
        { ...link, words: 'docs' },
      ]),
    ).toEqual([link]);
  });

  it('keeps links while the words around and inside them are retyped', () => {
    const all = 'Please read the docs today';
    expect(retypeTemplate(parts, all, all.length, [])).toEqual([
      'Please read ',
      link,
      ' today',
    ]);
    expect(retypeTemplate(parts, 'Read the new docs today', 12, [])).toEqual([
      'Read ',
      { ...link, words: 'the new docs' },
      ' today',
    ]);
    // Changed on both sides at once.
    const both = 'Open the docs tomorrow';
    expect(retypeTemplate(parts, both, both.length, [])).toEqual([
      'Open ',
      link,
      ' tomorrow',
    ]);
    // Deleted whole, though `today` and the ends of the link share letters.
    expect(retypeTemplate(parts, 'Read today', 5, [])).toEqual(['Read today']);
    expect(retypeTemplate(['news', link], 'news', 4, [])).toEqual(['news']);
  });
});
