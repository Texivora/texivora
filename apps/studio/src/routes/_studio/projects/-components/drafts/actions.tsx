import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { DiscardDraft } from '../../../-components/agent-drafts/discard';
import { useAcceptAppDraft } from '../../-hooks/accept-draft';
import { appDraftQueryOptions } from '../../-utils/app-drafts';
import { SitePagePicker } from '../site-preview';
import { DraftActionsLoading } from './actions-loading';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Chooses the page to look at, and decides what becomes of the draft. */
export function AppDraftActions() {
  const { projectId, draftId } = draftRoute.useParams();
  const { page } = draftRoute.useSearch();
  const navigate = useNavigate();
  const draft = useQuery(appDraftQueryOptions(projectId, draftId));
  const accept = useAcceptAppDraft({ projectId, draftId });

  if (draft.isPending) {
    return <DraftActionsLoading />;
  }

  if (!draft.data) {
    return null;
  }

  const { name, agent, version, files } = draft.data;

  return (
    <>
      <SitePagePicker label='Page of the draft' files={files} page={page} />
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
        onClick={() => accept.mutate({ data: { projectId, draftId, version } })}
      >
        {accept.isPending && <Spinner />}
        Add to project
      </Button>
    </>
  );
}
