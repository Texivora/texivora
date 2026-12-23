import { converter, wcagContrast } from 'culori';
import { type Element, isTag } from 'domhandler';
import { findAll, findOne, getChildren, textContent } from 'domutils';
import { parseDocument } from 'htmlparser2';
import { themeCollection } from './collection';
import { type Computed, pageStyles } from './computed';
import { readCss } from './css';
import { readMedia, type Scheme } from './stylesheet';
import type { ImportedColor, ImportedTheme } from './types';

export { readImports, wrapStyles } from './stylesheet';

type Role = NonNullable<ImportedColor['role']>;

const toOklch = converter('oklch');
/** Below this, a color reads as a shade of gray. */
const colorful = 0.05;
/** How far apart two colors have to be to tell them apart at a glance. */
const distinct = 3;
/** The contrast text needs to be read with ease. */
const readable = 4.5;
/** Beyond this radius a corner is a pill's or a circle's. */
const roundest = 64;
/** The elements of one kind that are looked at. */
const looked = 30;

/** A page's elements. A page may leave out the outer ones. */
function parsePage(html: string) {
  if (/<html[\s>]/i.test(html)) {
    return parseDocument(html);
  }

  return parseDocument(
    /<body[\s>]/i.test(html)
      ? `<html>${html}</html>`
      : `<html><body>${html}</body></html>`,
  );
}

/**
 * The stylesheets a page uses, in order: the address of each it links to, and
 * the text of those written in the page, with the at-rules it stands in.
 */
export function findStylesheets(html: string, address: string) {
  const page = parsePage(html);
  const base = findOne(
    (element) => element.name === 'base' && Boolean(element.attribs.href),
    page.children,
  )?.attribs.href;
  const from =
    base && URL.canParse(base, address) ? new URL(base, address) : address;

  return findAll(
    (element) => element.name === 'link' || element.name === 'style',
    page.children,
  ).flatMap(
    (
      element,
    ): (({ href: string } | { css: string }) & { around: string[] })[] => {
      const { rel = '', href, media = '' } = element.attribs;
      const kinds = rel.toLowerCase().split(/\s+/);

      const around = readMedia(media);

      if (!around) {
        return [];
      }

      if (element.name === 'style') {
        return [{ css: textContent(element), around }];
      }

      return href &&
        kinds.includes('stylesheet') &&
        !kinds.includes('alternate') &&
        URL.canParse(href, from)
        ? [{ href: new URL(href, from).href, around }]
        : [];
    },
  );
}

/** The value met most often, and of those the first. */
function mostCommon(values: readonly number[]) {
  const counts = new Map<number, number>();

  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }

  return [...counts].sort(([, a], [, b]) => b - a)[0]?.[0];
}

/** Marks a page as its light or dark version, in the ways sites do. */
function setScheme(elements: readonly Element[], scheme: Scheme) {
  for (const element of elements) {
    const classes = (element.attribs.class ?? '')
      .split(/\s+/)
      .filter((name) => name && name !== 'dark' && name !== 'light');

    if (element.name === 'html') {
      element.attribs['data-theme'] = scheme;
      element.attribs['data-mode'] = scheme;
      element.attribs['data-color-scheme'] = scheme;
      element.attribs['data-color-mode'] = scheme;
      element.attribs['data-bs-theme'] = scheme;
    }

    element.attribs.class = [...classes, scheme].join(' ');
  }
}

/**
 * Reads the design of a website from its page and stylesheets: the colors,
 * type and corners its page, headings, buttons and cards are drawn with, then
 * the design values its stylesheets name. Content is only looked at to tell
 * what an element is, and nothing in the page is run.
 */
export function readWebsite(
  html: string,
  css: string,
): ImportedTheme | undefined {
  const styles = pageStyles(css);
  const document = parsePage(html);
  const root = findOne((element) => element.name === 'html', document.children);
  const body =
    findOne((element) => element.name === 'body', document.children) ?? root;

  if (!body) {
    return undefined;
  }

  const collection = themeCollection();
  const { theme, addColor, addFont, addTextStyle } = collection;
  const page = [root, body].filter((element) => element !== null);
  const elements = findAll(isTag, document.children).filter(
    (element) =>
      !/\b(?:sr-only|visually-hidden|screen-reader)/.test(
        element.attribs.class ?? '',
      ),
  );
  const some = (test: (element: Element) => boolean) =>
    elements.filter(test).slice(0, looked);
  const named = (pattern: RegExp) => (element: Element) =>
    pattern.test(element.attribs.class ?? '');
  const headingElements = elements
    .filter((element) => /^h[1-3]$/.test(element.name))
    .slice(0, 100);

  const readers = {
    light: styles.reader('light'),
    dark: styles.reader('dark'),
  };
  let shown: Scheme | undefined;

  /** How an element is drawn in one version of the page. */
  function drawn(element: Element, scheme: Scheme) {
    if (shown !== scheme) {
      setScheme(page, scheme);
      shown = scheme;
    }

    return readers[scheme](element);
  }

  const light = (element: Element) => drawn(element, 'light');

  // Some pages color a box around everything instead of the page itself.
  const wrappers = [body];

  while (wrappers.length < 7) {
    const [largest] = getChildren(wrappers.at(-1)!)
      .filter((child) => isTag(child))
      .filter((child) => /^(?:div|main)$/.test(child.name))
      .map((element) => ({ element, size: textContent(element).length }))
      .sort((a, b) => b.size - a.size);

    if (!largest) {
      break;
    }

    wrappers.push(largest.element);
  }

  const boxes = [...wrappers, ...page];
  const canvas = boxes.find((element) => light(element).background) ?? body;
  const background = light(canvas).background ?? '#ffffff';
  // The dark version can color another box than the light one does.
  const darkBackground =
    (styles.mentionsDark
      ? boxes
          .map((element) => drawn(element, 'dark').background)
          .find((color) => color !== undefined)
      : undefined) ?? background;
  const isReadableInDark = (color = '#000000') =>
    wcagContrast(color, darkBackground) >= readable;
  const contrast = (color: string | undefined) =>
    color === undefined ? 0 : wcagContrast(color, background);
  const chroma = (color: string | undefined) =>
    color === undefined ? 0 : (toOklch(color)?.c ?? 0);
  const buttons = some(
    (element) =>
      // A search field often is a button that opens it.
      !named(/search/i)(element) &&
      (element.name === 'button' ||
        element.attribs.role === 'button' ||
        element.attribs.type === 'submit' ||
        (element.name === 'a' && named(/\b(?:btn|button|cta)/i)(element))),
  );
  const cards = some(
    (element) =>
      element.name === 'article' ||
      named(/(?:^|[\s_-])(?:card|panel)/i)(element),
  );
  const inputs = some((element) => /^(?:input|textarea)$/.test(element.name));
  const texts = some((element) =>
    /^(?:p|small|time|figcaption|li)$/.test(element.name),
  );
  // Links in text show the site's link color more often than its menus do.
  const links = [
    ...some(
      (element) =>
        element.name === 'a' &&
        element.parent !== null &&
        isTag(element.parent) &&
        element.parent.name === 'p',
    ),
    ...some((element) => element.name === 'a'),
  ];
  // The size most of the text has, rather than that of an opening line.
  const paragraphs = elements
    .filter((element) => element.name === 'p')
    .slice(0, 100)
    .map((element) => ({ element, length: textContent(element).length }))
    .filter(({ length }) => length > 60);
  const lengths = new Map<number, number>();

  for (const { element, length } of paragraphs) {
    const { fontSize } = light(element);
    lengths.set(fontSize, (lengths.get(fontSize) ?? 0) + length);
  }

  const [usual] = [...lengths].sort(([, a], [, b]) => b - a);
  const prose =
    paragraphs.find(({ element }) => light(element).fontSize === usual?.[0])
      ?.element ?? body;
  // Text that can be read on the page's background, not on a banner's.
  const legible = [...wrappers.toReversed(), ...headingElements, prose].filter(
    (element) => contrast(light(element).color) >= readable,
  );
  const written =
    legible.find(
      (element) =>
        !styles.mentionsDark || isReadableInDark(drawn(element, 'dark').color),
    ) ??
    legible[0] ??
    body;
  const textColor = light(written).color ?? '#000000';
  const filled = buttons.filter((element) => {
    const { background: fill, color } = light(element);

    return (
      fill !== undefined &&
      color !== undefined &&
      wcagContrast(fill, color) >= distinct
    );
  });
  // A site's main button stands out by color, or by contrast without one.
  const button =
    filled.find((element) => named(/primary/i)(element)) ??
    filled.find((element) => chroma(light(element).background) > colorful) ??
    filled.find((element) => contrast(light(element).background) >= distinct);
  const link = links.find((element) => chroma(light(element).color) > colorful);
  const card = cards.find((element) => {
    const { background: own } = light(element);

    return own !== undefined && own !== background;
  });
  const quiet = texts.find((element) => {
    const { color } = light(element);

    return (
      color !== undefined &&
      color !== textColor &&
      chroma(color) < colorful &&
      contrast(color) >= distinct &&
      contrast(color) < contrast(textColor) * 0.8
    );
  });
  const edge = [
    ...cards,
    ...inputs,
    ...some((element) =>
      /^(?:header|footer|hr|section|nav)$/.test(element.name),
    ),
  ].find((element) => light(element).border);

  const colors: [
    Role | undefined,
    string,
    Element | undefined,
    (style: Computed) => string | undefined,
  ][] = [
    ['background', 'Page background', canvas, (style) => style.background],
    ['surface', 'Cards', card, (style) => style.background],
    ['text', 'Page text', written, (style) => style.color],
    ['mutedText', 'Quiet text', quiet, (style) => style.color],
    ['primary', 'Buttons', button, (style) => style.background],
    ['onPrimary', 'Button text', button, (style) => style.color],
    ['border', 'Borders', edge, (style) => style.border],
    [button ? undefined : 'primary', 'Links', link, (style) => style.color],
  ];
  const before = colors.map(([, , element, read]) =>
    element ? read(light(element)) : undefined,
  );
  // The page's own color is white until a site sets one.
  before[0] = background;
  before[2] = textColor;

  let after = before;

  if (styles.mentionsDark) {
    after = colors.map(([, , element, read], index) =>
      element ? (read(drawn(element, 'dark')) ?? before[index]) : undefined,
    );
    after[0] = darkBackground;

    // No text that was read suits the dark version, so it gets plain white.
    if (!isReadableInDark(after[2]) && isReadableInDark('#ffffff')) {
      after[2] = '#ffffff';
    }

    theme.hasDark = after.some((color, index) => color !== before[index]);
  }

  colors.forEach(([role, name], index) => {
    const value = before[index];

    if (
      value &&
      addColor(name, value, theme.hasDark ? after[index] : undefined)
    ) {
      theme.colors.at(-1)!.role = role;
    }
  });

  for (const [role, name, options] of [
    ['small', 'Buttons', filled.length > 0 ? filled : [...buttons, ...inputs]],
    ['medium', 'Cards', cards],
  ] as const) {
    const value = mostCommon(
      options
        .flatMap((element) => light(element).radius ?? [])
        // Themes have a token of their own for pills.
        .filter((radius) => radius <= roundest),
    );

    if (value !== undefined) {
      theme.radii.push({ key: `site-${role}`, name, role, value });
    }
  }

  // Smaller headings are often used for labels, which say little about type.
  const headings: (Element | undefined)[] = [];
  let largest = Number.POSITIVE_INFINITY;

  for (const name of ['h1', 'h2', 'h3']) {
    const heading = headingElements.find((element) => {
      const { fontSize } = light(element);

      return (
        element.name === name &&
        fontSize <= largest &&
        fontSize > light(prose).fontSize
      );
    });

    headings.push(heading);
    largest = heading ? light(heading).fontSize : largest;
  }

  for (const [role, name, element] of [
    ['heading1', 'Heading 1', headings[0]],
    ['heading2', 'Heading 2', headings[1]],
    ['heading3', 'Heading 3', headings[2]],
    ['body', 'Paragraphs', prose],
    ['button', 'Buttons', button],
  ] as const) {
    if (!element) {
      continue;
    }

    const { fontSize, fontWeight, lineHeight, letterSpacing } = light(element);
    addTextStyle(name, {
      fontSize,
      // Checked where it was read.
      fontWeight:
        fontWeight as ImportedTheme['textStyles'][number]['fontWeight'],
      lineHeight,
      letterSpacing,
    });
    theme.textStyles.at(-1)!.role = role;
  }

  // Fonts come apart from the styles, so they can be chosen on their own.
  for (const [name, element] of [
    ['heading', headings.find(Boolean)],
    ['body', prose],
  ] as const) {
    const family = element && light(element).fontFamily;

    if (family) {
      addFont(name, family);
    }
  }

  // Nothing but the browser's own look was read, which says nothing about the
  // site. Its stylesheets can still name its values.
  const result = readCss(css, styles.isStyled() ? collection : undefined);
  // A site's stylesheets name plenty that is not part of its design.
  result.leftOut = [];

  return [
    result.colors,
    result.spacing,
    result.radii,
    result.textStyles,
    result.fonts,
  ].some((values) => values.length > 0)
    ? result
    : undefined;
}
