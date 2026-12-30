import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { notify } from '../../-utils/notify';
import { useAfterSave } from '../-components/editor/form/after-save';
import {
  acceptAppDraftMutationOptions,
  appDraftQueryOptions,
  appDraftsQueryOptions,
} from '../-utils/app-drafts';
import {
  acceptAppEditsMutationOptions,
  appEditsQueryOptions,
} from '../-utils/app-edits';

type DraftIds = {
  projectId: string;
  draftId: string;
  /**
   * Closes what the person accepted it in. It comes before the lists are read
   * again, because what is left of the draft can then replace that.
   */
  onAccepted?: (() => void) | undefined;
};

/** Whether the address shows this draft, so that deciding on it leaves it. */
export function useIsDraftOpen(draftId: string) {
  return useParams({
    strict: false,
    select: (params) => params.draftId === draftId,
  });
}

/** Has every list of drafts say what is left of them. */
function reloadDrafts(client: QueryClient, projectId: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ['notifications'] }),
    client.invalidateQueries({
      ...appDraftsQueryOptions(projectId),
      exact: true,
    }),
  ]);
}

/** Says what plugins could not do, which stays in the draft. */
function notifyFailed(failed: readonly { name: string; why: string }[]) {
  for (const { name, why } of failed) {
    notify.warning(`Not done: ${name}`, why);
  }
}

/** Adds the app an agent built. Its own page moves on to the app. */
export function useAcceptAppDraft({
  projectId,
  draftId,
  onAccepted,
}: DraftIds) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const isOpen = useIsDraftOpen(draftId);
  const { onSuccess, ...options } = acceptAppDraftMutationOptions(draftId);

  return useMutation({
    ...options,
    onSuccess: async (app, ...rest) => {
      onAccepted?.();
      await onSuccess?.(app, ...rest);

      const hasLeft = app.left > 0;

      if (isOpen && !hasLeft) {
        await navigate({
          to: '/projects/$projectId/apps/$partId',
          params: { projectId, partId: app.id },
          replace: true,
        });
      }

      // What is left changes the app now, which the list says first.
      await reloadDrafts(client, projectId);

      if (isOpen && hasLeft) {
        await navigate({ to: '.', search: {}, replace: true });
      }

      notify.success(
        `Added ${app.name}`,
        hasLeft
          ? 'What is left stays in the draft.'
          : 'Publish it when you are ready.',
      );
      notifyFailed(app.failed);
    },
    // Where it shows says why. What changed is what the person looks at now.
    onError: () =>
      void client.invalidateQueries(appDraftQueryOptions(projectId, draftId)),
  });
}

/** Saves changes to an app. Their own page leaves once none are left. */
export function useAcceptEdits({
  projectId,
  draftId,
  onAccepted,
  appId,
  name,
}: DraftIds & { appId: string; name: string | undefined }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const isOpen = useIsDraftOpen(draftId);
  const afterSave = useAfterSave(projectId, appId);
  const { onSuccess, ...options } = acceptAppEditsMutationOptions(draftId);

  return useMutation({
    ...options,
    onSuccess: async (accepted, ...rest) => {
      onAccepted?.();
      await onSuccess?.(accepted, ...rest);
      const { left, failed, autoPublish } = accepted;

      if (isOpen) {
        await (left > 0
          ? navigate({ to: '.', search: {}, replace: true })
          : navigate({
              to: '/projects/$projectId/apps/$partId',
              params: { projectId, partId: appId },
              replace: true,
            }));
      }

      void reloadDrafts(client, projectId);

      if (!autoPublish) {
        notify.success(
          `Changed ${name}`,
          left > 0 ? 'The others wait for you here.' : undefined,
        );
      }

      notifyFailed(failed);
      await afterSave(autoPublish, { offers: isOpen && left === 0 });
    },
    // Where it shows says why. What changed is what the person looks at now.
    onError: () =>
      void client.invalidateQueries({
        ...appEditsQueryOptions(projectId, draftId),
        exact: true,
      }),
  });
}
