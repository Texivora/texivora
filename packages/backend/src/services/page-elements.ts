import {
  drawElement,
  elementProblem,
  elementsOf,
  findElement,
} from '@texivora/editor-plugin/elements';
import {
  type ElementDrawing,
  elementImageAddress,
  type PageDocument,
  PageEditError,
  type PluginNode,
  pluginElementKey,
  pluginNodes,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { includedFeatures } from './included-features';

type Page = Pick<PageDocument, 'nodes'>;

/** What the plugins that come with Texivora bring for pages. */
export const includedElements = elementsOf(
  includedFeatures.map(({ plugin }) => plugin),
);

/**
 * What the elements of plugins on these pages draw, by their key. One that its
 * plugin can't draw is left out.
 */
export function drawnElements(pages: readonly Page[]) {
  const drawn = new Map<string, ElementDrawing>();

  for (const node of pages.flatMap(pluginNodes)) {
    const key = pluginElementKey(node);
    const element = findElement(includedElements, node);

    if (element && !drawn.has(key) && !elementProblem(element, node)) {
      drawn.set(key, drawElement(element, node, elementImageAddress));
    }
  }

  return drawn;
}

/**
 * What is wrong with the elements of plugins on a page. Those it had before can
 * stay as they are, also when their plugin is gone.
 */
export function elementProblems(page: Page, previous?: Page) {
  // Only the same element, as a copy of one that can't be drawn is a new one.
  const keyOf = (node: PluginNode) => `${node.id} ${pluginElementKey(node)}`;
  const before = new Set(pluginNodes(previous ?? { nodes: [] }).map(keyOf));

  return pluginNodes(page).flatMap((node) => {
    if (before.has(keyOf(node))) {
      return [];
    }

    const element = findElement(includedElements, node);
    const problem = element
      ? elementProblem(element, node)
      : `No plugin has an element called ${node.plugin.name}.`;

    return problem ? [`Element "${node.id}": ${problem}`] : [];
  });
}

/** Refuses pages with elements that no plugin can draw, and says why. */
export function checkElements(
  pages: readonly { document: Page; previous?: Page | undefined }[],
) {
  const problems = pages.flatMap(({ document, previous }) =>
    elementProblems(document, previous),
  );

  return problems.length > 0
    ? Effect.fail(new PageEditError({ problem: problems.join('\n') }))
    : Effect.void;
}
