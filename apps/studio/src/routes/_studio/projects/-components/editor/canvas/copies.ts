import { getRouteApi, useParams } from '@tanstack/react-router';
import type { PageDocument } from '@texivora/kernel';
import { use, useMemo } from 'react';
import { useComponents } from '../../../-hooks/components';
import { showPropNames } from '../../../-utils/prop-names';
import { sizedCopies } from '../../../-utils/size-preview';
import { CopyDesignContext } from '../components/copy-design';
import { useSizePreview } from './size';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * The canvas page as its copies draw it, so their contents' data, states
 * and size class resolve as the page's own elements do.
 */
export function useExpandedPage(document: PageDocument, preview: boolean) {
  const { projectId } = projectRoute.useParams();
  const { partId } = useParams({ strict: false });
  const { size, base } = useSizePreview(projectId, partId ?? '');
  const { document: components } = useComponents();
  const draft = use(CopyDesignContext)?.draft;

  return useMemo(() => {
    const shown = preview
      ? {
          document,
          components: components.components.map((saved) =>
            saved.id === draft?.id ? draft : saved,
          ),
        }
      : showPropNames(document, components.components, draft);

    return sizedCopies(shown.document, shown.components, size, base);
  }, [document, components, draft, preview, size, base]);
}
