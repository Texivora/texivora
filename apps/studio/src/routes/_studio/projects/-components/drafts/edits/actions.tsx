import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { DiscardDraft } from '../../../../-components/agent-drafts/discard';
import { useAcceptEdits } from '../../../-hooks/accept-draft';
import { useAppEdits } from '../../../-hooks/app-edits';
import { acceptLabel, editsOf } from '../../../-utils/app-edits';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Decides what becomes of the changes: all of them, or the chosen ones. */
export function EditsActions() {
  const { projectId, draftId } = draftRoute.useParams();
  const navigate = useNavigate();
  const { review } = useAppEdits();

  if (review.isPending) {
    return (
      <>
        <Button type='button' size='sm' variant='ghost' disabled>
          Discard
        </Button>
        <Button type='button' size='sm' disabled>
          Accept all
        </Button>
      </>
    );
  }

  if (!review.data) {
    return null;
  }

  const { appId, name, agent } = review.data;

  return (
    <>
      <DiscardDraft
        draft={{ id: draftId, projectId, change: 'edits', name, agent }}
        onDiscarded={() =>
          void navigate({
            to: '/projects/$projectId/apps/$partId',
            params: { projectId, partId: appId },
            replace: true,
          })
        }
      />
      <AcceptEdits />
    </>
  );
}

/** Saves the chosen ones, and leaves once none are left to decide on. */
function AcceptEdits() {
  const { projectId, draftId } = draftRoute.useParams();
  const { review, chosen } = useAppEdits();
  const { appId = '', name, version = '' } = review.data ?? {};
  const all = review.data ? editsOf(review.data).length : 0;
  const accept = useAcceptEdits({ projectId, draftId, appId, name });

  return (
    <Button
      size='sm'
      disabled={
        accept.isPending ||
        review.isFetching ||
        (chosen.length === 0 && all > 0)
      }
      onClick={() =>
        accept.mutate({ data: { projectId, draftId, version, ids: chosen } })
      }
    >
      {accept.isPending && <Spinner />}
      {acceptLabel(chosen.length, all)}
    </Button>
  );
}
