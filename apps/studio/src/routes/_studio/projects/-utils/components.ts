import { type QueryClient, queryOptions } from '@tanstack/react-query';
import type {
  Component,
  ComponentProp,
  PageConversionNote,
  PageDocument,
} from '@texivora/kernel';
import { dequal } from 'dequal';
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
  /** Tells the server which elements you were not shown. */
  hiddenVersion?: string;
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

/** The component changed since the editor loaded it. */
export class StaleComponentError extends Error {}

/** What the component editor edits of a component. */
export type ComponentDesign = {
  name: string;
  design: PageDocument;
  props: ComponentProp[];
};

/**
 * Saves a component's name, main design and props over the components as
 * last saved, keeping every other component and the component's scope. A
 * change made to this component since the editor loaded it is refused, so
 * the save never undoes it unseen.
 */
export async function saveComponentDesign(
  queryClient: QueryClient,
  projectId: string,
  componentId: string,
  change: ComponentDesign,
  loaded: ComponentDesign,
  autosave = false,
) {
  const options = componentsQueryOptions(projectId);
  const current = await queryClient.fetchQuery({ ...options, staleTime: 0 });
  const latest = current.components.components.find(
    (item) => item.id === componentId,
  );

  if (!latest) {
    throw new Error('This component was deleted.');
  }

  if (
    !dequal(
      { name: latest.name, design: latest.design, props: latest.props },
      loaded,
    )
  ) {
    throw new StaleComponentError(
      'This component changed since you opened it. Reload it to see the latest.',
    );
  }

  try {
    const saved = await saveComponents({
      data: {
        projectId,
        expectedRevision: current.revision,
        autosave,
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
