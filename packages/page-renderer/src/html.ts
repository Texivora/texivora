import type { PageDocument, PageNode } from '@texivora/kernel';
import { childrenStyle, nodeStyle, sectionId } from './style';

type Style = Record<string, string | number | undefined>;

// React treats these as unitless; every other number is a pixel length.
const unitless = new Set(['opacity', 'fontWeight', 'lineHeight', 'flexShrink']);
const baseCss = [
  '*,*::before,*::after{box-sizing:border-box}',
  'body{margin:0;font-family:ui-sans-serif,system-ui,sans-serif;color:#0f172a;background:#f5f5f4}',
  '.page{margin:0 auto;background-color:#ffffff}',
  '.shape{background-color:#e2e8f0}',
  '.circle{border-radius:9999px}',
  '.text{margin:0;font:inherit;white-space:pre-wrap;overflow-wrap:break-word}',
  '.label{white-space:pre-wrap}',
  '.action{position:absolute;inset:0;display:block}',
  // Inside an action, only nested actions take clicks, so the deepest one wins.
  '.through{pointer-events:none}',
  '.target{pointer-events:auto}',
];

export function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function declarations(style: Style) {
  return Object.entries(style)
    .filter(
      (entry): entry is [string, string | number] =>
        entry[1] !== undefined && !/[;{}<>]/.test(String(entry[1])),
    )
    .map(([property, value]) => {
      const name = property.replace(
        /[A-Z]/g,
        (letter) => `-${letter.toLowerCase()}`,
      );
      const text =
        typeof value === 'number' && !unitless.has(property)
          ? `${value}px`
          : String(value);

      return `${name}:${text}`;
    })
    .join(';');
}

/**
 * Renders a page document to static markup and a stylesheet. Output is
 * deterministic for a given document, so a release can be rebuilt and
 * compared. Text is escaped and styles come only from validated appearance
 * values; no customer code is emitted.
 */
export function renderPage(
  document: PageDocument,
  options: { pageHref?: (pageId: string) => string | undefined } = {},
) {
  const rules = [...baseCss];
  const sections = new Set<string>();

  function href(action: NonNullable<PageNode['action']>) {
    if (action.type === 'page') {
      return options.pageHref?.(action.pageId);
    }

    return action.url.startsWith('#')
      ? `#${sectionId(action.url.slice(1))}`
      : action.url;
  }

  function render(node: PageNode, insideAction: boolean): string {
    const index = document.nodes.indexOf(node);
    const isRoot = node.parentId === null;
    const link = node.action ? href(node.action) : undefined;
    const section = node.name ? sectionId(node.name) : '';
    const classes = [
      `e${index}`,
      isRoot ? 'page' : node.type === 'text' ? undefined : 'shape',
      node.type === 'circle' ? 'circle' : undefined,
      insideAction ? (link ? 'target' : 'through') : undefined,
    ].filter(Boolean);
    const id = section && !sections.has(section) ? section : undefined;
    const parts: string[] = [];

    if (id) {
      sections.add(id);
    }

    rules.push(`.e${index}{${declarations(nodeStyle(document, node))}}`);

    if (link) {
      const label =
        node.name ?? ((node.type !== 'circle' ? node.text : '') || 'Open link');

      parts.push(
        `<a class="action" href="${escapeHtml(link)}" aria-label="${escapeHtml(label)}"></a>`,
      );
    }

    if (node.type === 'rectangle') {
      rules.push(`.c${index}{${declarations(childrenStyle(node))}}`);

      const children = document.nodes
        .filter((child) => child.parentId === node.id)
        .map((child) => render(child, insideAction || Boolean(link)))
        .join('');

      parts.push(
        `<div class="c${index}${link ? ' through' : ''}">${node.text ? `<span class="label">${escapeHtml(node.text)}</span>` : ''}${children}</div>`,
      );
    } else if (node.type === 'text') {
      const tag = node.variant === 'heading' ? 'h2' : 'p';

      parts.push(`<${tag} class="text">${escapeHtml(node.text)}</${tag}>`);
    }

    return `<div class="${classes.join(' ')}"${id ? ` id="${escapeHtml(id)}"` : ''}>${parts.join('')}</div>`;
  }

  const root = document.nodes.find((node) => node.parentId === null)!;
  const html = render(root, false);

  return { html, css: rules.join('\n') };
}
