import { getRouteApi, useParams } from '@tanstack/react-router';
import type { Component, PageDocument } from '@texivora/kernel';
import { createContext, use, useMemo } from 'react';
import { useComponents } from '../../../-hooks/components';
import { sizedCopies } from '../../../-utils/size-preview';
import { useSizePreview } from './size';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export const CopyPropsDraftContext = createContext<Component | undefined>(
  undefined,
);

/**
 * The canvas page as its copies draw it, so their contents' data, states
 * and size class resolve as the page's own elements do.
 */
export function useExpandedPage(document: PageDocument, preview: boolean) {
  const { projectId } = projectRoute.useParams();
  const { partId } = useParams({ strict: false });
  const { size, base } = useSizePreview(projectId, partId ?? '');
  const { document: components } = useComponents();
  const draft = use(CopyPropsDraftContext);

  const designs = useMemo(
    () =>
      !draft || preview
        ? components.components
        : components.components.map((saved) =>
            saved.id === draft.id
              ? {
                  ...draft,
                  props: draft.props.map((prop) =>
                    prop.kind === undefined && prop.default === null
                      ? { ...prop, default: `{${prop.name}}` }
                      : prop,
                  ),
                }
              : saved,
          ),
    [components, draft, preview],
  );

  return useMemo(
    () => sizedCopies(document, designs, size, base),
    [document, designs, size, base],
  );
}
