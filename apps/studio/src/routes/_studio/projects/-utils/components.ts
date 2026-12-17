import { type QueryClient, queryOptions } from '@tanstack/react-query';
import type {
  Component,
  ComponentProp,
  PageConversionNote,
  PageDocument,
} from '@texivora/kernel';
import { getComponents, saveComponents } from '../../../../server/functions';

export function componentsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['components', projectId],
    queryFn: () => getComponents({ data: { projectId } }),
    staleTime: 30_000,
  });
}

/**
 * What the editor edits, a page or a component's main design: the page's
 * details, or for a component its name, design and props.
 */
export type EditorPage = {
  id: string;
  applicationId: string;
  partId: string;
  name: string;
  slug: string | null;
  title: string;
  description: string;
  revision: number;
  document: PageDocument;
  conversionNotes: PageConversionNote[];
  /** A component's props; pages have none. */
  props?: ComponentProp[];
};

/** A component as the editor edits it, in an app of its scope. */
export function componentPage(
  projectId: string,
  partId: string,
  component: Component,
  revision: number,
): EditorPage {
  return {
    id: component.id,
    applicationId: projectId,
    partId,
    name: component.name,
    slug: null,
    title: '',
    description: '',
    revision,
    document: component.design,
    conversionNotes: [],
    props: component.props,
  };
}

/**
 * Saves a component's name, main design and props over the components as
 * last loaded, keeping every other component and the component's scope.
 */
export async function saveComponentDesign(
  queryClient: QueryClient,
  projectId: string,
  componentId: string,
  change: { name: string; design: PageDocument; props: ComponentProp[] },
) {
  const options = componentsQueryOptions(projectId);
  const current = await queryClient.ensureQueryData(options);

  if (!current.components.components.some((item) => item.id === componentId)) {
    throw new Error('This component was deleted.');
  }

  try {
    const saved = await saveComponents({
      data: {
        projectId,
        expectedRevision: current.revision,
        components: {
          ...current.components,
          components: current.components.components.map((item) =>
            item.id === componentId ? { ...item, ...change } : item,
          ),
        },
      },
    });
    queryClient.setQueryData(options.queryKey, saved);

    return saved;
  } catch (cause) {
    // Loaded again, so saving once more saves over the latest components.
    await queryClient.invalidateQueries({ queryKey: options.queryKey });
    throw cause;
  }
}
