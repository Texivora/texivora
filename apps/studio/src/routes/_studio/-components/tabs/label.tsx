import { useQueries, useQuery } from '@tanstack/react-query';
import { Icon } from '@texivora/base-ui-plugin';
import { partNames } from '@texivora/kernel';
import { useContributions } from '@texivora/plugin-sdk-react';
import { tabs } from '@texivora/tabs-plugin';
import {
  CornerDownRight,
  Folder,
  Globe,
  History,
  Layers,
  LayoutGrid,
  Sparkles,
  Variable,
  Workflow,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type {
  listAppDrafts,
  listPages,
  listProjects,
  listReleases,
  listWorkspaces,
} from '../../../../server/functions';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../-utils/queries';
import {
  type SiteScreen,
  useAllSiteScreens,
} from '../../projects/-hooks/site-screens';
import { appDraftsQueryOptions } from '../../projects/-utils/app-drafts';
import {
  collectionsQueryOptions,
  type ProjectCollection,
} from '../../projects/-utils/collections';
import { openPacksQueryOptions } from '../../projects/-utils/icon-packs';
import { pagesQueryOptions } from '../../projects/-utils/pages';
import { backendPart, partDetails } from '../../projects/-utils/parts';
import {
  isPluginAt,
  type ListedPlugin,
  pluginsQueryOptions,
} from '../../projects/-utils/plugins';
import {
  allReleases,
  releasesQueryOptions,
} from '../../projects/-utils/releases';
import {
  type SavedVariables,
  variablesQueryOptions,
} from '../../projects/-utils/saved-variables';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { ApplicationIcon } from '../projects/icon';
import { type TabResource, tabResource } from './location';

type Project = Awaited<ReturnType<typeof listProjects>>[number];
type Workspace = Awaited<ReturnType<typeof listWorkspaces>>[number];

/** How a tab, recent item or tab preview names what it shows. */
export type ResourceLabel = {
  /** The resource's own name, such as a page's. */
  name: string;
  /** The project the resource belongs to, if it is inside one. */
  context: string | undefined;
  /** The name with its project, for when names alone are ambiguous. */
  label: string;
  icon: ReactNode;
  /** What the resource is, such as "Page in Web app". */
  description: string | undefined;
  workspace: string | undefined;
  /** The icon of the project the resource belongs to, if any. */
  projectIcon: ReactNode;
};

type Screen = ReturnType<
  typeof useContributions<typeof tabs, 'screens'>
>[number];

const iconSize = 'width: 0.875rem; height: 0.875rem;';

function partKey(resource: TabResource) {
  return 'partId' in resource
    ? `${resource.projectId}/${resource.partId}`
    : undefined;
}

function releaseTitle(number: number | undefined) {
  return number === undefined ? 'Releases' : `Release #${number}`;
}

function projectIcon(project: Project | undefined) {
  if (!project) {
    return undefined;
  }

  return (
    <ApplicationIcon
      name={project.name}
      url={project.icon.url}
      monogramColor={project.icon.monogramColor}
      className='size-4 shrink-0 text-[8px]'
    />
  );
}

function workspaceIcon(workspace: Workspace | undefined) {
  if (!workspace) {
    return undefined;
  }

  return (
    <WorkspaceAvatar
      name={workspace.name}
      imageUrl={workspace.imageUrl}
      className='size-4 shrink-0 rounded'
    />
  );
}

/**
 * The title, description and icon of a resource. An app's pages take the
 * app's icon, and anything still loading falls back to a generic one.
 */
function getMetaData(options: {
  resource: TabResource;
  pages: Awaited<ReturnType<typeof listPages>> | undefined;
  releases: Awaited<ReturnType<typeof listReleases>>['releases'] | undefined;
  drafts: Awaited<ReturnType<typeof listAppDrafts>> | undefined;
  collections: ProjectCollection[] | undefined;
  variables: SavedVariables | undefined;
  plugins: ListedPlugin[];
  siteScreens: SiteScreen[];
  screens: Screen[];
  part: Project['parts'][number] | undefined;
  project: Project | undefined;
  workspace: Workspace | undefined;
}) {
  const {
    resource,
    pages,
    releases,
    drafts,
    collections,
    variables,
    plugins,
    siteScreens,
    screens,
    part,
    project,
    workspace,
  } = options;
  const { kind } = resource;
  const app = part ? partNames[part.kind] : undefined;
  const appDescription = part?.name ?? app ?? 'an app';
  const PartIcon = part ? partDetails[part.kind].icon : undefined;
  const appIcon = PartIcon ? (
    <PartIcon className='size-3.5 shrink-0' />
  ) : (
    (projectIcon(project) ?? <LayoutGrid className='size-3.5 shrink-0' />)
  );

  switch (kind) {
    case 'page': {
      const page = pages?.find(({ id }) => id === resource.pageId);

      return {
        title: page?.name,
        description: `Page in ${appDescription}`,
        icon: appIcon,
      };
    }

    case 'releases': {
      const release = releases?.find(({ id }) => id === resource.releaseId);

      return {
        title: releaseTitle(release?.number),
        description: `${resource.releaseId ? 'Release' : 'Releases'} of ${appDescription}`,
        icon: <History className='size-3.5 shrink-0' />,
      };
    }

    case 'domains': {
      return {
        title: 'Domains',
        description: `Domains of ${appDescription}`,
        icon: <Globe className='size-3.5 shrink-0' />,
      };
    }

    case 'redirects': {
      return {
        title: 'Redirects',
        description: `Redirects of ${appDescription}`,
        icon: <CornerDownRight className='size-3.5 shrink-0' />,
      };
    }

    case 'site': {
      const screen = siteScreens.find(
        ({ key }) => key === resource.screen,
      )?.value;

      return {
        title: screen?.title,
        description: `Site of ${appDescription}`,
        icon: <Icon name={screen?.icon ?? 'globe'} css={{ root: iconSize }} />,
      };
    }

    case 'app': {
      return { title: part?.name, description: app, icon: appIcon };
    }

    case 'draft': {
      return {
        title:
          drafts?.find(({ id }) => id === resource.draftId)?.name ?? 'Draft',
        description: 'Draft of an app',
        icon: <Sparkles className='size-3.5 shrink-0' />,
      };
    }

    case 'screen':

    case 'plugins': {
      const plugin =
        resource.kind === 'plugins'
          ? plugins.find((item) => isPluginAt(item, resource.pluginId))
          : undefined;
      const screen = screens.find(
        ({ key }) =>
          key === (resource.kind === 'screen' ? resource.screen : 'plugins'),
      )?.value;

      return {
        title: plugin?.name ?? screen?.title,
        description: plugin ? 'Plugin' : screen?.summary,
        icon: screen && <Icon name={screen.icon} css={{ root: iconSize }} />,
      };
    }

    case 'data': {
      if (resource.collectionId === 'query') {
        return {
          title: 'Query',
          description: 'Development data',
          icon: <Workflow className='size-3.5 shrink-0' />,
        };
      }

      const screen = screens.find(({ key }) => key === 'data')?.value;
      const collection = collections?.find(
        ({ id }) => id === resource.collectionId,
      );

      return {
        title: collection?.name ?? screen?.title,
        description: collection ? 'Collection' : screen?.summary,
        icon: screen && <Icon name={screen.icon} css={{ root: iconSize }} />,
      };
    }

    case 'variable': {
      return {
        title: variables?.variables.variables.find(
          ({ id }) => id === resource.variableId,
        )?.name,
        description: 'Variable query',
        icon: <Variable className='size-3.5 shrink-0' />,
      };
    }

    // A project or a workspace is named after itself, by the caller.
    case 'project': {
      return {
        title: undefined,
        description: 'Project',
        icon: projectIcon(project) ?? (
          <LayoutGrid className='size-3.5 shrink-0' />
        ),
      };
    }

    case 'workspace': {
      return {
        title: undefined,
        description: 'Workspace',
        icon: workspaceIcon(workspace) ?? (
          <Folder className='size-3.5 shrink-0' />
        ),
      };
    }

    case 'workspaces': {
      return {
        title: 'Workspaces',
        description: undefined,
        icon: <Layers className='size-3.5 shrink-0' />,
      };
    }

    case 'projects': {
      return {
        title: 'Projects',
        description: undefined,
        icon: <LayoutGrid className='size-3.5 shrink-0' />,
      };
    }
  }
}

/** Labels for resources by link, each with an icon of what it is. */
export function useResourceLabels(hrefs: string[]): ResourceLabel[] {
  const resources = hrefs.map(tabResource);
  const siteScreens = useAllSiteScreens();
  const screens = useContributions(tabs, 'screens');
  const projects = useQuery(applicationQueryOptions());
  const workspaces = useQuery(workspaceQueryOptions());
  const pageParts = [
    ...new Set(
      resources.flatMap((resource) =>
        resource.kind === 'page' ? [partKey(resource) ?? ''] : [],
      ),
    ),
  ];
  const releaseParts = [
    ...new Set(
      resources.flatMap((resource) =>
        resource.kind === 'releases' && resource.releaseId
          ? [partKey(resource) ?? '']
          : [],
      ),
    ),
  ];
  // Projects with a tab on one collection, which is named after it.
  const collectionProjects = [
    ...new Set(
      resources.flatMap((resource) =>
        resource.kind === 'data' && resource.collectionId
          ? [resource.projectId]
          : [],
      ),
    ),
  ];
  const collections = useQueries({
    queries: collectionProjects.map((projectId) => {
      const project = projects.data?.find((item) => item.id === projectId);
      const backend = project ? backendPart(project.parts) : undefined;

      return {
        ...collectionsQueryOptions(projectId, backend?.id ?? ''),
        enabled: backend !== undefined,
      };
    }),
  });
  // Projects with a tab on a variable's query, which is named after it.
  const variableProjects = [
    ...new Set(
      resources.flatMap((resource) =>
        resource.kind === 'variable' ? [resource.projectId] : [],
      ),
    ),
  ];
  const variables = useQueries({
    queries: variableProjects.map(variablesQueryOptions),
  });
  // Projects with a tab on one plugin, which is named after it.
  const pluginProjects = [
    ...new Set(
      resources.flatMap((resource) =>
        resource.kind === 'plugins' && resource.pluginId
          ? [resource.projectId]
          : [],
      ),
    ),
  ];
  const plugins = useQueries({
    queries: pluginProjects.map(pluginsQueryOptions),
  });
  // The open packs are many, so they are read only to name a tab of one.
  const openPacks = useQuery({
    ...openPacksQueryOptions(),
    enabled: resources.some((resource) => {
      if (resource.kind !== 'plugins' || !resource.pluginId) {
        return false;
      }

      const { projectId, pluginId } = resource;
      const listed = plugins[pluginProjects.indexOf(projectId)]?.data;

      return (
        listed !== undefined &&
        !listed.some((plugin) => isPluginAt(plugin, pluginId))
      );
    }),
  });
  // Projects with a tab on a draft, which is named after its app.
  const draftProjects = [
    ...new Set(
      resources.flatMap((resource) =>
        resource.kind === 'draft' ? [resource.projectId] : [],
      ),
    ),
  ];
  const drafts = useQueries({
    queries: draftProjects.map(appDraftsQueryOptions),
  });
  const pages = useQueries({
    queries: pageParts.map((key) => {
      const [projectId = '', partId = ''] = key.split('/');

      return pagesQueryOptions(projectId, partId);
    }),
  });
  const releases = useQueries({
    queries: releaseParts.map((key) => {
      const [projectId = '', partId = ''] = key.split('/');

      return releasesQueryOptions(projectId, partId, allReleases);
    }),
  });

  return resources.map((resource) => {
    const projectId = 'projectId' in resource ? resource.projectId : undefined;
    const project: Project | undefined = projects.data?.find(
      (item) => item.id === projectId,
    );
    const workspace = workspaces.data?.find(
      (item) =>
        item.id ===
        (project?.workspaceId ??
          (resource.kind === 'workspace' ? resource.workspaceId : undefined)),
    );
    const key = partKey(resource);
    const part = project?.parts.find(
      (item) => 'partId' in resource && item.id === resource.partId,
    );
    const { title, description, icon } = getMetaData({
      resource,
      pages: pages[pageParts.indexOf(key ?? '')]?.data,
      releases: releases[releaseParts.indexOf(key ?? '')]?.data?.releases,
      drafts: drafts[draftProjects.indexOf(projectId ?? '')]?.data,
      collections:
        collections[collectionProjects.indexOf(projectId ?? '')]?.data,
      variables: variables[variableProjects.indexOf(projectId ?? '')]?.data,
      plugins: [
        ...(plugins[pluginProjects.indexOf(projectId ?? '')]?.data ?? []),
        ...(openPacks.data ?? []),
      ],
      siteScreens,
      screens,
      part,
      project,
      workspace,
    });

    // A project's own route has no resource of its own to name.
    const name = title ?? project?.name ?? workspace?.name ?? 'Loading';

    return {
      name,
      context: title && project ? project.name : undefined,
      label: title && project ? `${title} · ${project.name}` : name,
      description,
      workspace: workspace?.name,
      projectIcon: projectIcon(project),
      icon,
    };
  });
}

export function useResourceLabel(href: string) {
  const [label] = useResourceLabels([href]);

  if (!label) {
    throw new Error('A resource label is missing.');
  }

  return label;
}
