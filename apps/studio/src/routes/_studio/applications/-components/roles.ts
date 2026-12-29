import { useQuery } from '@tanstack/react-query';
import type { GrantableAction, ProjectRole } from '@texivora/kernel';
import { listWorkspaceRoles } from '../../../../server/functions';
import { applicationQueryOptions } from '../../-utils/queries';

/** A role that a workspace made itself. */
export type WorkspaceRole = Awaited<
  ReturnType<typeof listWorkspaceRoles>
>[number];

/** How Studio names each role that every workspace has. */
export const projectRoles: Record<
  ProjectRole,
  { label: string; description: string }
> = {
  designer: {
    label: 'Designer',
    description: 'Edits pages, the theme and assets, and publishes.',
  },
  editor: {
    label: 'Editor',
    description: 'Edits content, such as collection items.',
  },
  viewer: { label: 'Viewer', description: 'Views the project.' },
};

/** How Studio names what a role can do. */
export const roleActions: Record<
  GrantableAction,
  { label: string; description: string }
> = {
  'pages.edit': {
    label: 'Edit pages',
    description: 'Make, change and delete pages.',
  },
  'components.edit': {
    label: 'Edit components',
    description:
      'Change them on every page that uses them. Needs editing pages.',
  },
  'theme.edit': {
    label: 'Edit the theme',
    description: 'Change colors, fonts, spacing and text styles.',
  },
  'images.edit': {
    label: 'Edit images',
    description: 'Upload and delete the images of the project.',
  },
  'items.edit': {
    label: 'Edit content',
    description: 'Change and publish the items of collections.',
  },
  'data.edit': {
    label: 'Set up data',
    description: 'Change collections, variables and the items to design with.',
  },
  'redirects.edit': {
    label: 'Edit redirects',
    description: 'Send old addresses of a site to its pages.',
  },
  'site.publish': {
    label: 'Publish sites',
    description: 'Publish a site, take it offline and restore a release.',
  },
  'site.address': {
    label: 'Choose addresses',
    description: 'Change the address and domains of a site. Needs publishing.',
  },
  'plugins.install': {
    label: 'Install plugins',
    description: 'Add plugins to the project and remove them.',
  },
};

const listed = new Intl.ListFormat('en');

/** What a role of a workspace allows, such as `Can edit pages and images.` */
export function describeRole({ actions }: WorkspaceRole) {
  if (actions.length === 0) {
    return projectRoles.viewer.description;
  }

  if (actions.length === Object.keys(roleActions).length) {
    return 'Can do everything but manage and share the project.';
  }

  const labels = actions.map((action) =>
    roleActions[action].label.toLowerCase(),
  );

  return `Can ${listed.format(labels)}.`;
}

export function workspaceRolesQueryOptions(workspaceId: string) {
  return {
    queryKey: ['workspace-roles', workspaceId],
    queryFn: () => listWorkspaceRoles({ data: { workspaceId } }),
  };
}

/** The roles that the workspace of a project made. Only for its owner. */
export function useProjectWorkspaceRoles(applicationId: string) {
  const { data: workspaceId } = useQuery({
    ...applicationQueryOptions(),
    select: (applications) =>
      applications.find(({ id }) => id === applicationId)?.workspaceId,
  });
  const roles = useQuery({
    ...workspaceRolesQueryOptions(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
  });

  return roles.data ?? [];
}
