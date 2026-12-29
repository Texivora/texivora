import type { UseQueryResult } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { FileX2, TriangleAlert } from 'lucide-react';
import { useListedDraft } from '../../-hooks/app-edits';
import { PaneEmpty } from '../../$projectId/-layout';
import { DraftArea } from './layout';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Why a draft does not show: because it is gone, or something went wrong. */
export function DraftError({
  draft: { error, refetch },
}: {
  draft: Pick<UseQueryResult, 'error' | 'refetch'>;
}) {
  const { projectId } = draftRoute.useParams();
  const isGone = useListedDraft().data === null;

  return (
    <DraftArea role='alert'>
      {isGone ? (
        <PaneEmpty
          icon={<FileX2 />}
          title='This draft is gone'
          description='It was accepted or discarded, or nobody changed it for seven days.'
        >
          <Button size='sm' asChild>
            <Link to='/projects/$projectId' params={{ projectId }} replace>
              Back to the project
            </Link>
          </Button>
        </PaneEmpty>
      ) : (
        <PaneEmpty
          icon={<TriangleAlert />}
          title='This draft can’t be shown'
          description={error?.message ?? 'Try again.'}
        >
          <Button size='sm' variant='outline' onClick={() => void refetch()}>
            Retry
          </Button>
        </PaneEmpty>
      )}
    </DraftArea>
  );
}
