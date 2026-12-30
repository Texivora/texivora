import { useQueryClient } from '@tanstack/react-query';
import type { ComponentsDocument } from '@texivora/kernel';
import { getPage, savePage } from '../../../../../../server/functions';
import { syncProps } from '../../../-utils/component-props';
import {
  componentPage,
  componentsQueryOptions,
  type EditorPage,
  saveComponentDesign,
} from '../../../-utils/components';
import { pageQueryOptions, pagesQueryOptions } from '../../../-utils/pages';
import type { EditedKind, EditorValues, SavedPage } from './values';

/** Saves and loads the page, or the component, that the editor edits. */
export function usePageStorage({
  initialPage,
  kind,
  beforePageSave,
}: {
  initialPage: EditorPage;
  kind: EditedKind;
  /** Saves what a page names and must exist before it. */
  beforePageSave: () => Promise<void>;
}) {
  const queryClient = useQueryClient();

  /** This component in the project's components, as the editor edits it. */
  function savedComponent(components: ComponentsDocument, revision: number) {
    const component = components.components.find(
      (item) => item.id === initialPage.id,
    );

    if (!component) {
      throw new Error('This component was deleted.');
    }

    return componentPage(
      initialPage.applicationId,
      initialPage.partId,
      component,
      revision,
    );
  }

  /** Saves values over the page or component as last saved or loaded. */
  async function persist(
    value: EditorValues,
    { baseline, revision, hiddenVersion }: SavedPage,
    autosave: boolean,
  ) {
    if (kind === 'component') {
      // Each prop's default is what its element shows in the design.
      const synced = syncProps(value.document, value.props);
      const result = await saveComponentDesign(
        queryClient,
        initialPage.applicationId,
        initialPage.id,
        { name: value.name, ...synced },
        {
          name: baseline.name,
          design: baseline.document,
          props: baseline.props,
        },
        autosave,
      );

      return {
        page: savedComponent(result.components, result.revision),
        autoPublish: null,
      };
    }

    await beforePageSave();

    const { autoPublish, ...page } = await savePage({
      data: {
        projectId: initialPage.applicationId,
        partId: initialPage.partId,
        pageId: initialPage.id,
        expectedRevision: revision,
        hiddenVersion,
        name: value.name,
        document: value.document,
        slug: value.slug,
        title: value.title,
        description: value.description,
        autosave,
      },
    });
    queryClient.setQueryData(
      pageQueryOptions(page.applicationId, page.partId, page.id).queryKey,
      page,
    );
    await queryClient.invalidateQueries({
      queryKey: pagesQueryOptions(page.applicationId, page.partId).queryKey,
    });

    return { page, autoPublish };
  }

  /** The page or component as saved now. */
  async function load(): Promise<EditorPage> {
    if (kind === 'component') {
      const latest = await queryClient.fetchQuery({
        ...componentsQueryOptions(initialPage.applicationId),
        staleTime: 0,
      });

      return savedComponent(latest.components, latest.revision);
    }

    const page = await getPage({
      data: {
        projectId: initialPage.applicationId,
        partId: initialPage.partId,
        pageId: initialPage.id,
      },
    });
    queryClient.setQueryData(
      pageQueryOptions(page.applicationId, page.partId, page.id).queryKey,
      page,
    );

    return page;
  }

  return { persist, load };
}

export type PageStorage = ReturnType<typeof usePageStorage>;
