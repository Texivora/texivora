import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { DiscardDraft } from '../../../-components/agent-drafts/discard';
import { useAcceptAppDraft } from '../../-hooks/accept-draft';
import { useLeftOut } from '../../-hooks/app-edits';
import { addLabel, appDraftQueryOptions } from '../../-utils/app-drafts';
import { DraftActionsLoading } from './actions-loading';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Decides what becomes of the draft: all of its pages, or the chosen ones. */
export function AppDraftActions() {
  const { projectId, draftId } = draftRoute.useParams();
  const { without } = useLeftOut();
  const navigate = useNavigate();
  const draft = useQuery(appDraftQueryOptions(projectId, draftId));
  const accept = useAcceptAppDraft({ projectId, draftId });

  if (draft.isPending) {
    return <DraftActionsLoading />;
  }

  if (!draft.data) {
    return null;
  }

  const { name, agent, version, pages } = draft.data;
  const left = pages.map(({ id }) => id).filter((id) => without.includes(id));

  return (
    <>
      <DiscardDraft
        draft={{ id: draftId, projectId, change: 'app', name, agent }}
        onDiscarded={() =>
          void navigate({
            to: '/projects/$projectId',
            params: { projectId },
            replace: true,
          })
        }
      />
      <Button
        size='sm'
        disabled={accept.isPending || draft.isFetching}
        className='cursor-pointer'
        onClick={() =>
          accept.mutate({ data: { projectId, draftId, version, left } })
        }
      >
        {accept.isPending && <Spinner />}
        {addLabel(pages.length - left.length, pages.length)}
      </Button>
    </>
  );
}
