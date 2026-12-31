import { getRouteApi } from '@tanstack/react-router';
import { editor } from '@texivora/editor-plugin';
import {
  drawElement,
  elementOf,
  elementProblem,
  findElement,
} from '@texivora/editor-plugin/elements';
import { type PluginNode, pluginElementKey } from '@texivora/kernel';
import { useContributions } from '@texivora/plugin-sdk-react';
import { useMemo } from 'react';
import { assetUrl } from '../-utils/asset-files';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Everything that plugins bring for pages. */
export function usePageElements() {
  const contributions = useContributions(editor, 'elements');

  return useMemo(
    () =>
      contributions.flatMap(({ id, plugin, value }) => {
        const element = elementOf(plugin, value);

        return element ? [{ ...element, id }] : [];
      }),
    [contributions],
  );
}

/** What draws an element that is on a page, if its plugin is there. */
export function usePageElement(node: PluginNode) {
  const elements = usePageElements();

  return findElement(elements, node);
}

/** What an element puts on the page, or nothing if its plugin can't draw it. */
export function useElementDrawing(node: PluginNode) {
  const { projectId } = projectRoute.useParams();
  const element = usePageElement(node);
  const key = pluginElementKey(node);
  const unread = Object.keys(node.data ?? {}).join();

  // These say all that the drawing is made of.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  return useMemo(
    () =>
      element && !elementProblem(element, node)
        ? drawElement(element, node, (assetId) => assetUrl(projectId, assetId))
        : undefined,
    [element, key, unread, projectId],
  );
}
