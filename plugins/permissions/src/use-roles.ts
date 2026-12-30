import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { core } from '@texivora/core-plugin';
import { isPluginError } from '@texivora/plugin-sdk';
import { usePlugin } from '@texivora/plugin-sdk-react';
import { permissions, type Role } from './index';
import { allows, viewing } from './roles';

function rolesKey(workspaceId: string) {
  return ['permissions', 'roles', workspaceId];
}

/** Every role that people in the workspace can have. */
export function useRoles(workspaceId: string) {
  const { query } = usePlugin(permissions);

  return useQuery({
    queryKey: rolesKey(workspaceId),
    queryFn: () => query('roles'),
  });
}

/** What a role can allow, which is the same everywhere in one app. */
export function useActions() {
  const { query } = usePlugin(core);

  return useQuery({
    queryKey: ['permissions', 'actions'],
    queryFn: async () =>
      (await query('actions')).filter(({ name }) => name !== viewing),
  });
}

/** Changes the roles of the workspace, and shows them as they are then. */
export function useRolesChange<Input>(
  workspaceId: string,
  change: (input: Input) => Promise<unknown>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: change,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: rolesKey(workspaceId) }),
  });
}

/** Why a change failed, in words for the person who made it. */
export function reasonOf(error: unknown) {
  return (
    (isPluginError(error) ? error.reason : undefined) ??
    'That did not work. Please try again.'
  );
}

/** What a role lets someone do, in a sentence. */
export function useSummary(role: Role | undefined) {
  const { data: actions } = useActions();

  if (!role || !actions) {
    return undefined;
  }

  const isOpen = role.startsWith === 'everything';
  const named = actions
    .filter(({ name }) => allows(role, name) !== isOpen)
    .map(({ label }) => label);

  if (isOpen) {
    return named.length
      ? `Everything except: ${named.join(', ')}.`
      : 'Everything but what only the owner can do.';
  }

  return named.length ? `${named.join(', ')}.` : 'Can only look around.';
}
