import { useQuery } from '@tanstack/react-query';
import { Folder, Layers, LayoutGrid } from 'lucide-react';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../-utils/queries';
import { pagesQueryOptions } from '../../projects/-utils/pages';
import {
  allReleases,
  releasesQueryOptions,
} from '../../projects/-utils/releases';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { ApplicationIcon } from '../projects/icon';
import { tabResource } from './location';

function releaseTitle(number: number | undefined) {
  return number === undefined ? 'Releases' : `Release #${number}`;
}

/**
 * How a tab or recent item names what it shows: the resource, such as a page,
 * and the project it belongs to.
 */
export function useResourceLabel(href: string) {
  const resource = tabResource(href);
  const projects = useQuery(applicationQueryOptions());
  const workspaces = useQuery(workspaceQueryOptions());
  const projectId = 'projectId' in resource ? resource.projectId : undefined;
  const partId = 'partId' in resource ? resource.partId : '';
  const pages = useQuery({
    ...pagesQueryOptions(projectId ?? '', partId),
    enabled: resource.kind === 'page',
  });
  const releases = useQuery({
    ...releasesQueryOptions(projectId ?? '', partId, allReleases),
    enabled: resource.kind === 'releases' && !!resource.releaseId,
  });
  const project = projects.data?.find((item) => item.id === projectId);
  const workspace = workspaces.data?.find(
    (item) =>
      item.id ===
      (project?.workspaceId ??
        (resource.kind === 'workspace' ? resource.workspaceId : undefined)),
  );
  const part = project?.parts.find((item) => item.id === partId);
  const title =
    resource.kind === 'page'
      ? pages.data?.find((page) => page.id === resource.pageId)?.name
      : resource.kind === 'releases'
        ? releaseTitle(
            releases.data?.releases.find(
              (release) => release.id === resource.releaseId,
            )?.number,
          )
        : resource.kind === 'app'
          ? part?.name
          : resource.kind === 'workspaces'
            ? 'Workspaces'
            : resource.kind === 'projects'
              ? 'Projects'
              : undefined;
  // A project's own route has no resource of its own to name.
  const name = title ?? project?.name ?? workspace?.name ?? 'Loading';

  return {
    name,
    /** The project, named beside resources inside it. */
    context: title && project ? project.name : undefined,
    label: title && project ? `${title} · ${project.name}` : name,
    icon: project ? (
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
}
