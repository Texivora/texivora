import { sectionId } from '@texivora/kernel';
import MarkdownIt from 'markdown-it';

/** What a link in an article can open: the web, the site itself, mail, phone. */
const allowedLink = /^(?:https?:|mailto:|tel:|\/|#)/i;

const line = 'color-mix(in srgb,currentColor 20%,transparent)';
const shade = 'color-mix(in srgb,currentColor 7%,transparent)';

/**
 * How an article looks. It has the font, size and color of the element it is
 * in, so everything here is measured from those.
 */
export const articleCss = [
  '.article{overflow-wrap:break-word;white-space:normal}',
  '.article *{margin:0}',
  '.article>*+*{margin-top:1em}',
  '.article>*+:is(h2,h3,h4,h5,h6){margin-top:1.75em}',
  '.article>:is(h2,h3,h4,h5,h6)+*{margin-top:.6em}',
  '.article :is(h2,h3,h4,h5,h6){font-weight:600;line-height:1.25}',
  '.article h2{font-size:1.75em}',
  '.article h3{font-size:1.4em}',
  '.article h4{font-size:1.15em}',
  '.article :is(h5,h6){font-size:1em}',
  '.article :is(ul,ol){padding-left:1.5em}',
  '.article ul{list-style:disc}',
  '.article ul ul{list-style:circle}',
  '.article ol{list-style:decimal}',
  '.article :is(li,li>*)+*{margin-top:.35em}',
  // Above the action of the element the article is in, like other links.
  '.article a{position:relative;pointer-events:auto;color:inherit;text-decoration:underline}',
  `.article blockquote{padding-left:1em;border-left:3px solid ${line}}`,
  '.article blockquote>*+*{margin-top:.75em}',
  `.article code{padding:.15em .35em;border-radius:.3em;background:${shade};font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.875em}`,
  `.article pre{overflow-x:auto;padding:1em;border-radius:.5em;background:${shade};line-height:1.5}`,
  '.article pre code{padding:0;background:none}',
  '.article .table{overflow-x:auto}',
  '.article table{border-collapse:collapse}',
  `.article :is(th,td){padding:.5em .75em;border-bottom:1px solid ${line};text-align:left}`,
  '.article :is(th,td):first-child{padding-left:0}',
  '.article :is(th,td):last-child{padding-right:0}',
  '.article .center{text-align:center}',
  '.article .right{text-align:right}',
  `.article hr{border:0;border-top:1px solid ${line}}`,
];

type ArticleSettings = {
  /** The anchor of a heading with these words. Without one it has none. */
  anchor?: ((words: string) => string | undefined) | undefined;
};

/** A reader that writes an article as part of a page. */
function articleReader() {
  const reader = new MarkdownIt({ html: false, linkify: false });
  const { escapeHtml } = reader.utils;

  reader.validateLink = (url) => allowedLink.test(url.trim());

  // The page's own title is above the article, so its headings start below.
  reader.core.ruler.push('article', ({ tokens, env }) => {
    const { anchor } = env as ArticleSettings;

    for (const [index, token] of tokens.entries()) {
      if (token.type === 'heading_open' || token.type === 'heading_close') {
        token.tag = `h${Math.min(6, Number(token.tag.slice(1)) + 1)}`;
      }

      if (token.type === 'heading_open') {
        const words = (tokens[index + 1]?.children ?? [])
          .map((child) => child.content)
          .join('');
        const id = anchor?.(words);

        if (id) {
          token.attrSet('id', id);
        }
      }

      // A site's content policy refuses `style`, which columns come with.
      if (token.type === 'th_open' || token.type === 'td_open') {
        const align = /(center|right)/.exec(
          String(token.attrGet('style')),
        )?.[1];

        token.attrs = align ? [['class', align]] : null;
      }
    }
  });

  // What is wider than the page scrolls on its own, also with the keyboard.
  reader.renderer.rules.table_open = () =>
    '<div class="table" tabindex="0"><table>\n';
  reader.renderer.rules.table_close = () => '</table></div>\n';

  function code(content: string) {
    return `<pre tabindex="0"><code>${escapeHtml(content)}</code></pre>\n`;
  }

  reader.renderer.rules.fence = (tokens, index) => code(tokens[index]!.content);
  reader.renderer.rules.code_block = (tokens, index) =>
    code(tokens[index]!.content);
  // Pictures come from the project's library, which an address cannot name.
  reader.renderer.rules.image = (tokens, index) =>
    escapeHtml(tokens[index]!.content);

  return reader;
}

let reader: ReturnType<typeof articleReader> | undefined;

/**
 * A formatted text as markup. HTML in it shows as it was typed, and a link
 * that could run code stays plain words, so the markup is safe in a page.
 */
export function articleHtml(markdown: string, settings: ArticleSettings = {}) {
  reader ??= articleReader();

  return reader.render(markdown, settings).trim();
}

/** Gives each heading an anchor of its own among those already in the page. */
export function headingAnchors(taken: Set<string>) {
  return (words: string) => {
    const base = sectionId(words);

    if (!base) {
      return undefined;
    }

    let id = base;

    for (let number = 2; taken.has(id); number += 1) {
      id = `${base}-${number}`;
    }

    taken.add(id);

    return id;
  };
}
