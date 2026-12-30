import { allowsActions } from '@texivora/kernel';
import type { listProjects } from '../../../../server/functions';
import { selectedApp } from './parts';
import { paneHref } from './split';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/**
 * Where an app opens: its first page, which the project list names. An app
 * without one opens at the screen that says so.
 */
export function appHref(
  projectId: string,
  part: Pick<Project['parts'][number], 'id' | 'firstPageId'>,
) {
  return part.firstPageId
    ? paneHref(projectId, {
        kind: 'page',
        part: part.id,
        page: part.firstPageId,
      })
    : `/projects/${projectId}/apps/${part.id}`;
}

/**
 * Where a project opens: its first app for who can design it, else its
 * overview. It names the page itself, so opening one follows no redirects.
 */
export function projectHref(
  project: Pick<Project, 'id' | 'actions' | 'parts'>,
) {
  const app = allowsActions(project.actions, 'editor.editPages')
    ? selectedApp(project.parts)
    : undefined;

  return app ? appHref(project.id, app) : `/projects/${project.id}`;
}
