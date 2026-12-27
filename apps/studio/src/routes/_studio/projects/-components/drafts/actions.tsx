import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { notify } from '../../../-utils/notify';
import {
  acceptAppDraftMutationOptions,
  appDraftQueryOptions,
  appDraftsQueryOptions,
  discardAppDraftMutationOptions,
} from '../../-utils/app-drafts';
import { SitePagePicker } from '../site-preview';
import { DraftActionsLoading } from './actions-loading';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Chooses the page to look at, and decides what becomes of the draft. */
export function AppDraftActions() {
  const { projectId, draftId } = draftRoute.useParams();
  const { page } = draftRoute.useSearch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const draft = useQuery(appDraftQueryOptions(projectId, draftId));
  const accept = useMutation(acceptAppDraftMutationOptions(draftId));
  const discard = useMutation(discardAppDraftMutationOptions());
  const deciding = accept.isPending || discard.isPending;

  if (draft.isPending) {
    return <DraftActionsLoading />;
  }

  if (!draft.data) {
    return null;
  }

  const { name, agent, version, files } = draft.data;

  /** Takes the draft off the list. The page itself has left it by then. */
  function forgetDraft() {
    void queryClient.invalidateQueries({
      ...appDraftsQueryOptions(projectId),
      exact: true,
    });
  }

  function acceptDraft() {
    accept.mutate(
      { data: { projectId, draftId, version } },
      {
        onSuccess: async (app) => {
          await navigate({
            to: '/projects/$projectId/apps/$partId',
            params: { projectId, partId: app.id },
            replace: true,
          });
          forgetDraft();
          notify.success(`Added ${name}`, 'Publish it when you are ready.');
        },
        // The preview says why. What changed is what the person looks at now.
        onError: () => void draft.refetch(),
      },
    );
  }

  function discardDraft() {
    discard.mutate(
      { data: { projectId, draftId } },
      {
        onSuccess: async () => {
          await navigate({
            to: '/projects/$projectId',
            params: { projectId },
            replace: true,
          });
          forgetDraft();
          notify.success(`Discarded ${name}`);
        },
        onError: (cause) =>
          notify.error('The draft was not discarded', cause.message),
      },
    );
  }

  return (
    <>
      <SitePagePicker label='Page of the draft' files={files} page={page} />
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            size='sm'
            variant='outline'
            disabled={deciding}
            className='cursor-pointer'
          >
            {discard.isPending && <Spinner />}
            Discard
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything {agent} built in this draft is deleted. You cannot get
              it back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className='cursor-pointer'>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className='cursor-pointer'
              onClick={discardDraft}
            >
              Discard draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button
        size='sm'
        disabled={deciding || draft.isFetching}
        className='cursor-pointer'
        onClick={acceptDraft}
      >
        {accept.isPending && <Spinner />}
        Add to project
      </Button>
    </>
  );
}
