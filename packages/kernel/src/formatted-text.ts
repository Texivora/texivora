import MarkdownIt from 'markdown-it';

let reader: ReturnType<typeof MarkdownIt> | undefined;

/** Reads Markdown without any HTML in it, which shows as it was typed. */
function markdownReader() {
  reader ??= new MarkdownIt({ html: false, linkify: false });

  return reader;
}

/**
 * The words of a formatted text without its formatting, on one line: for a
 * short preview of it, or where it is shown between other words.
 */
export function formattedWords(markdown: string) {
  const words: string[] = [];

  for (const token of markdownReader().parse(markdown, {})) {
    if (token.type === 'inline') {
      words.push(
        (token.children ?? [])
          .map((child) => (child.type.endsWith('break') ? ' ' : child.content))
          .join(''),
      );
    } else if (token.type === 'fence' || token.type === 'code_block') {
      words.push(token.content);
    }
  }

  return words.join(' ').replace(/\s+/g, ' ').trim();
}
