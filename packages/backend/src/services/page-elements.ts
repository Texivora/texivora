import {
  drawElement,
  elementProblem,
  elementsOf,
  findElement,
} from '@texivora/editor-plugin/elements';
import {
  giveFrom,
  sourceProblem,
  sourcesOf,
} from '@texivora/editor-plugin/sources';
import {
  type ElementData,
  type ElementDrawing,
  elementImageAddress,
  elementSources,
  isValueSource,
  type PageDocument,
  PageEditError,
  type PluginNode,
  pluginElementKey,
  pluginNodes,
  type SourceInput,
} from '@texivora/kernel';
import { Effect } from 'effect';
import { includedFeatures } from './included-features';

type Page = Pick<PageDocument, 'nodes'>;

/** What the plugins that come with Texivora bring for pages. */
export const includedElements = elementsOf(
  includedFeatures.map(({ plugin }) => plugin),
);

/** The values that those plugins can give. */
export const includedSources = sourcesOf(
  includedFeatures.map(({ plugin }) => plugin),
);

/** Asks them for the value of an element. */
export const giveValue = giveFrom(includedSources);

/** What is wrong with what an element takes from plugins. */
function dataProblem(node: PluginNode) {
  function problemOf(from: ElementData | SourceInput): string | undefined {
    if (!isValueSource(from)) {
      return undefined;
    }

    return (
      sourceProblem(includedSources, from) ??
      Object.values(from.inputs).map(problemOf).find(Boolean)
    );
  }

  return elementSources(node)
    .map(([, from]) => problemOf(from))
    .find(Boolean);
}

/** Whether there is a plugin for each element, which takes its values. */
export function canDrawElements(page: Page) {
  return pluginNodes(page).every((node) => {
    const element = findElement(includedElements, node);

    return element && !elementProblem(element, node) && !dataProblem(node);
  });
}

/**
 * What the elements of plugins on these pages draw, by their key. One that its
 * plugin can't draw is left out.
 */
export function drawnElements(
  pages: readonly Page[],
  /** What is drawn already, which stays as it is. */
  known: Readonly<Record<string, ElementDrawing>> = {},
) {
  const drawn = new Map(Object.entries(known));

  for (const node of pages.flatMap(pluginNodes)) {
    const key = pluginElementKey(node);
    const element = findElement(includedElements, node);

    if (element && !drawn.has(key) && !elementProblem(element, node)) {
      drawn.set(key, drawElement(element, node, elementImageAddress));
    }
  }

  return drawn;
}

/** A page with only the elements of plugins that take nothing from data. */
export function withoutElementData<Shown extends { document: Page }>({
  document,
}: Shown) {
  return {
    document: {
      nodes: document.nodes.filter((node) => elementSources(node).length === 0),
    },
  };
}

/**
 * A site that also has what its elements draw with the data of now. What it
 * had already stays, so that later versions of plugins don't change it.
 */
export function withDrawings<Site extends object>(
  site: Site & { elements?: Record<string, ElementDrawing> | undefined },
  pages: readonly { document: Page }[],
): Site & { elements?: Record<string, ElementDrawing> | undefined } {
  const elements = drawnElements(
    pages.map(({ document }) => document),
    site.elements,
  );

  return elements.size > 0
    ? { ...site, elements: Object.fromEntries(elements) }
    : site;
}

/**
 * What is wrong with the elements of plugins on a page. Those it had before can
 * stay as they are, also when their plugin is gone.
 */
export function elementProblems(page: Page, previous?: Page) {
  // Only the same element, as a copy of one that can't be drawn is a new one.
  const keyOf = (node: PluginNode) =>
    `${node.id} ${pluginElementKey(node)} ${JSON.stringify(node.data)}`;
  const before = new Set(pluginNodes(previous ?? { nodes: [] }).map(keyOf));

  return pluginNodes(page).flatMap((node) => {
    if (before.has(keyOf(node))) {
      return [];
    }

    const element = findElement(includedElements, node);
    const problem = element
      ? (elementProblem(element, node) ?? dataProblem(node))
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
