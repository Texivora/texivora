import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { DiscardDraft } from '../../../../-components/agent-drafts/discard';
import { notify } from '../../../../-utils/notify';
import { useAppEdits } from '../../../-hooks/app-edits';
import { appDraftsQueryOptions } from '../../../-utils/app-drafts';
import {
  acceptAppEditsMutationOptions,
  editsOf,
} from '../../../-utils/app-edits';
import { useAfterSave } from '../../editor/form/after-save';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

function acceptLabel(chosen: number, all: number) {
  return chosen === all ? 'Accept all' : `Accept ${chosen} of ${all}`;
}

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
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { review, chosen } = useAppEdits();
  const { appId = '', name, version = '' } = review.data ?? {};
  const all = review.data ? editsOf(review.data).length : 0;
  const afterSave = useAfterSave(projectId, appId);
  const accept = useMutation(acceptAppEditsMutationOptions(draftId));

  function acceptChosen() {
    accept.mutate(
      { data: { projectId, draftId, version, ids: chosen } },
      {
        onSuccess: async ({ left, autoPublish }) => {
          await (left > 0
            ? navigate({ to: '.', search: {}, replace: true })
            : navigate({
                to: '/projects/$projectId/apps/$partId',
                params: { projectId, partId: appId },
                replace: true,
              }));
          // The lists still have the draft, or what it had before.
          void queryClient.invalidateQueries({
            ...appDraftsQueryOptions(projectId),
            exact: true,
          });

          if (!autoPublish) {
            notify.success(
              `Changed ${name}`,
              left > 0 ? 'The others wait for you here.' : undefined,
            );
          }

          await afterSave(autoPublish, { offers: left === 0 });
        },
        // The review says why. What changed is what the person looks at now.
        onError: () => void review.refetch(),
      },
    );
  }

  return (
    <Button
      size='sm'
      disabled={
        accept.isPending ||
        review.isFetching ||
        (chosen.length === 0 && all > 0)
      }
      onClick={acceptChosen}
    >
      {accept.isPending && <Spinner />}
      {acceptLabel(chosen.length, all)}
    </Button>
  );
}
