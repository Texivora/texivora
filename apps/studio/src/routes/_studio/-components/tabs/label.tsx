import { useQueries, useQuery } from '@tanstack/react-query';
import { partNames } from '@texivora/kernel';
import { Folder, History, Layers, LayoutGrid, Palette } from 'lucide-react';
import type { ReactNode } from 'react';
import type { listProjects } from '../../../../server/functions';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../-utils/queries';
import { pagesQueryOptions } from '../../projects/-utils/pages';
import { partDetails } from '../../projects/-utils/parts';
import {
  allReleases,
  releasesQueryOptions,
} from '../../projects/-utils/releases';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { ApplicationIcon } from '../projects/icon';
import { type TabResource, tabResource } from './location';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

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

function partKey(resource: TabResource) {
  return 'partId' in resource
    ? `${resource.projectId}/${resource.partId}`
    : undefined;
}

function releaseTitle(number: number | undefined) {
  return number === undefined ? 'Releases' : `Release #${number}`;
}

/**
 * Labels for resources by link. Each resource shows an icon of what it is:
 * an app's pages take the app's icon, such as a phone for a Mobile app.
 */
export function useResourceLabels(hrefs: string[]): ResourceLabel[] {
  const resources = hrefs.map(tabResource);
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
    const app = part ? partNames[part.kind] : undefined;
    const PartIcon = part ? partDetails[part.kind].icon : undefined;
    const title =
      resource.kind === 'page'
        ? pages[pageParts.indexOf(key ?? '')]?.data?.find(
            (page) => page.id === resource.pageId,
          )?.name
        : resource.kind === 'releases'
          ? releaseTitle(
              releases[releaseParts.indexOf(key ?? '')]?.data?.releases.find(
                (release) => release.id === resource.releaseId,
              )?.number,
            )
          : resource.kind === 'app'
            ? part?.name
            : resource.kind === 'theme'
              ? 'Theme'
              : resource.kind === 'workspaces'
                ? 'Workspaces'
                : resource.kind === 'projects'
                  ? 'Projects'
                  : undefined;
    // A project's own route has no resource of its own to name.
    const name = title ?? project?.name ?? workspace?.name ?? 'Loading';
    const description =
      resource.kind === 'page'
        ? `Page in ${part?.name ?? app ?? 'an app'}`
        : resource.kind === 'releases'
          ? `${resource.releaseId ? 'Release' : 'Releases'} of ${part?.name ?? app ?? 'an app'}`
          : resource.kind === 'app'
            ? app
            : resource.kind === 'theme'
              ? 'Project theme'
              : resource.kind === 'project'
                ? 'Project'
                : resource.kind === 'workspace'
                  ? 'Workspace'
                  : undefined;

    return {
      name,
      context: title && project ? project.name : undefined,
      label: title && project ? `${title} · ${project.name}` : name,
      description,
      workspace: workspace?.name,
      projectIcon: project && (
        <ApplicationIcon
          name={project.name}
          url={project.icon.url}
          monogramColor={project.icon.monogramColor}
          className='size-4 shrink-0 text-[8px]'
        />
      ),
      icon:
        resource.kind === 'releases' ? (
          <History className='size-3.5 shrink-0' />
        ) : resource.kind === 'theme' ? (
          <Palette className='size-3.5 shrink-0' />
        ) : PartIcon ? (
          <PartIcon className='size-3.5 shrink-0' />
        ) : project ? (
          <ApplicationIcon
            name={project.name}
            url={project.icon.url}
            monogramColor={project.icon.monogramColor}
            className='size-4 shrink-0 text-[8px]'
          />
        ) : workspace ? (
          <WorkspaceAvatar
            name={workspace.name}
            imageUrl={workspace.imageUrl}
            className='size-4 shrink-0 rounded'
          />
        ) : resource.kind === 'workspaces' ? (
          <Layers className='size-3.5 shrink-0' />
        ) : resource.kind === 'workspace' ? (
          <Folder className='size-3.5 shrink-0' />
        ) : (
          <LayoutGrid className='size-3.5 shrink-0' />
        ),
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
