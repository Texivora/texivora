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

/** The elements of a page that plugins draw. */
export function pluginNodes({ nodes }: { nodes: readonly PageNode[] }) {
  return nodes.filter((node) => node.type === 'plugin');
}
