import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { core } from '@texivora/core-plugin';
import { allowsActions, type RequiredActions } from '@texivora/kernel';
import {
  type CapabilityRef,
  type FeaturePlugin,
  isSamePlugin,
} from '@texivora/plugin-sdk';
import type { AskedCapability } from '@texivora/plugin-sdk-react';
import { useCallback } from 'react';
import { actionNameOf, builtInId } from '../../../../lib/plugins';
import { applicationQueryOptions } from '../../-utils/queries';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The open project, as the list of your projects has it. */
export function useOpenProject() {
  const { projectId } = projectRoute.useParams();
  const projects = useQuery(applicationQueryOptions());

  return projects.data?.find((item) => item.id === projectId);
}

/** The projects of the open project's workspace that you can see, by name. */
export function useWorkspaceProjects() {
  const project = useOpenProject();
  const { data = [] } = useQuery(applicationQueryOptions());

  return data
    .filter(({ workspaceId }) => workspaceId === project?.workspaceId)
    .sort((first, second) => first.name.localeCompare(second.name));
}

/**
 * Whether your role in the open project can do `actions`. The server checks
 * every operation again; this only decides what Studio offers.
 */
export function useProjectPermission(actions: RequiredActions) {
  const { projectId } = projectRoute.useParams();

  return usePermissionIn(projectId, actions);
}

/** The same in any project, such as one that the sidebar shows. */
export function usePermissionIn(projectId: string, actions: RequiredActions) {
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);

  return project ? allowsActions(project.actions, actions) : false;
}

/** Tells plugins which of their queries and actions you can use in a project. */
export function useAllowsIn(projectId: string) {
  const projects = useQuery(applicationQueryOptions());
  const actions = projects.data?.find((item) => item.id === projectId)?.actions;

  return useCallback(
    ({ plugin, name }: AskedCapability) =>
      // What the core offers is for everyone, and so is what only happens in
      // their own browser.
      isSamePlugin(plugin, core) ||
      (plugin.queries?.[name] ?? plugin.actions?.[name])?.browser ||
      (actions?.includes(`${builtInId(plugin)}.${name}`) ?? false),
    [actions],
  );
}

/**
 * Of what plugins contribute, the things that your role can use in a project
 * that is not the one around it. `useContributions` does that there.
 */
export function useAllowedIn<
  Contribution extends {
    plugin: FeaturePlugin;
    needs?: CapabilityRef | undefined;
  },
>(projectId: string, contributions: readonly Contribution[]) {
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);

  return contributions.filter(
    ({ plugin, needs }) =>
      project &&
      (!needs || project.actions.includes(actionNameOf(plugin, needs))),
  );
}
