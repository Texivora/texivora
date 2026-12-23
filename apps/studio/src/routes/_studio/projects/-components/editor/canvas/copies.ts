import { getRouteApi, useParams } from '@tanstack/react-router';
import type { PageDocument } from '@texivora/kernel';
import { use, useMemo } from 'react';
import { useComponents } from '../../../-hooks/components';
import { sizedCopies } from '../../../-utils/size-preview';
import { CopyDesignContext } from '../components/copy-design';
import { useSizePreview } from './size';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * The canvas page as its copies draw it, so their contents' data, states
 * and size class resolve as the page's own elements do.
 */
export function useExpandedPage(document: PageDocument) {
  const { projectId } = projectRoute.useParams();
  const { partId } = useParams({ strict: false });
  const { size, base } = useSizePreview(projectId, partId ?? '');
  const { document: components } = useComponents();
  const drafts = use(CopyDesignContext)?.drafts;

  return useMemo(
    () =>
      sizedCopies(
        document,
        components.components.map(
          (saved) => drafts?.[saved.id]?.current ?? saved,
        ),
        size,
        base,
      ),
    [document, components, drafts, size, base],
  );
}
