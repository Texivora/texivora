import { useMutationState, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { useDraftUpdates } from '../../-hooks/app-edits';
import {
  acceptAppDraftMutationOptions,
  appDraftQueryOptions,
} from '../../-utils/app-drafts';
import { assetUrl } from '../../-utils/asset-files';
import { SitePreview } from '../site-preview';
import { DraftArea, DraftSite } from './layout';
import { DraftPreviewSkeleton } from './skeleton';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** The app as its site would be, with links that work. */
export function AppDraftPreview() {
  const { projectId, draftId } = draftRoute.useParams();
  const { page } = draftRoute.useSearch();
  const draft = useQuery(appDraftQueryOptions(projectId, draftId));
  useDraftUpdates(draftId, draft);
  const { mutationKey } = acceptAppDraftMutationOptions(draftId);
  const notAdded = useMutationState({
    filters: { mutationKey, exact: true },
    select: ({ state }) => state.error,
  }).at(-1);

  if (draft.isPending) {
    return <DraftPreviewSkeleton />;
  }

  if (draft.isError) {
    return (
      <div role='alert' className='space-y-2 p-4 text-sm'>
        <p>{draft.error.message}</p>
        <Button size='sm' onClick={() => void draft.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <DraftArea>
      {/* Not a notification, which would cover the button to try again. */}
      {notAdded && (
        <p role='alert' className='text-sm text-destructive'>
          {notAdded.message}
        </p>
      )}
      <DraftSite>
        <SitePreview
          title={`${draft.data.name} preview`}
          files={draft.data.files}
          page={page}
          // Named after the image, which the draft shows from the library.
          imageSrc={(file) =>
            assetUrl(projectId, file.replace(/\.[a-z]+$/, ''))
          }
        />
      </DraftSite>
    </DraftArea>
  );
}
