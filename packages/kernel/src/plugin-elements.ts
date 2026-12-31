import { z } from 'zod';
import type { PageNode } from './pages';

/** What an element of a plugin puts on a page, without any code. */
export const elementDrawing = z.strictObject({
  /** Its texts are escaped. */
  html: z.string(),
  /** CSS that only reaches its own parts. */
  styles: z.array(z.string()),
});
export type ElementDrawing = z.infer<typeof elementDrawing>;

export type PluginNode = Extract<PageNode, { type: 'plugin' }>;

function sorted(values: Readonly<Record<string, unknown>> = {}) {
  return Object.entries(values).sort(([one], [other]) =>
    one < other ? -1 : 1,
  );
}

/** Names what an element draws: its plugin, and all that it was given. */
export function pluginElementKey({
  plugin,
  props,
  css,
}: Pick<PluginNode, 'plugin' | 'props' | 'css'>) {
  return JSON.stringify([
    plugin.author,
    plugin.name,
    sorted(props),
    sorted(css),
  ]);
}

/**
 * Where a drawing says that an image of the library goes. Whoever shows it puts
 * its own address there, as a site, a screenshot and Studio have others.
 */
export function elementImageAddress(assetId: string) {
  return `/~image/${assetId}`;
}

/** A drawing's HTML with its images, or without those that are not there. */
export function withElementImages(
  html: string,
  addressOf: (assetId: string) => string | undefined,
) {
  return html.replace(
    /<img\b[^>]*? src="\/~image\/([\da-f-]{36})"[^>]*>/g,
    (tag, assetId: string) => {
      const address = addressOf(assetId);

      return address
        ? tag.replace(elementImageAddress(assetId), () =>
            address.replaceAll('&', '&amp;').replaceAll('"', '&quot;'),
          )
        : '';
    },
  );
}

/**
 * Where a drawing says that it opens a page of the project, and which item's.
 * Whoever shows it puts the page's own address there.
 */
export function elementPageAddress(pageId: string, item?: string) {
  return `/~page/${pageId}${item ? `/${encodeURIComponent(item)}` : ''}`;
}

const pageAddress = /\/~page\/([\da-f-]{36})(?:\/([\w%.!~*'()-]+))?/;

/** The page that an address of an element opens, if it is one of the project. */
export function elementPage(address: string) {
  const [whole, pageId, item] = pageAddress.exec(address) ?? [];

  if (!pageId || whole !== address) {
    return undefined;
  }

  try {
    return { pageId, item: item && decodeURIComponent(item) };
  } catch {
    // Someone typed something that only looks like one.
    return undefined;
  }
}

/** A drawing's HTML with its pages, and no link to those that are not there. */
export function withElementPages(
  html: string,
  addressOf: (pageId: string, item?: string) => string | undefined,
) {
  return html.replace(
    // Only as a whole link or text, as other sites can have such paths too.
    new RegExp(
      ` href="(${pageAddress.source})"|(?<=>)${pageAddress.source}(?=<)`,
      'g',
    ),
    (found, linked?: string) => {
      const page = elementPage(linked ?? found);
      const address = page && addressOf(page.pageId, page.item);
      const written = address
        ?.replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('"', '&quot;');

      if (!written) {
        return '';
      }

      return linked ? ` href="${written}"` : written;
    },
  );
}

/** The elements of a page that plugins draw. */
export function pluginNodes({ nodes }: { nodes: readonly PageNode[] }) {
  return nodes.filter((node) => node.type === 'plugin');
}
