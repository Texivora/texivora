import { allowsActions, contentEditors } from '@texivora/kernel';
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

/** Whether someone changes what a project says and shows, and not its design. */
export function onlyEditsContent({ actions }: Pick<Project, 'actions'>) {
  return (
    allowsActions(actions, contentEditors) &&
    !allowsActions(actions, 'editor.editPages')
  );
}

/** Whether a project opens at the form with the content of its pages. */
export function opensAtContent(project: Pick<Project, 'actions' | 'parts'>) {
  return selectedApp(project.parts) !== undefined && onlyEditsContent(project);
}

/**
 * Where a project opens: its first app for who can design it, its content for
 * who can only change that, else its overview. It names the page itself, so
 * opening one follows no redirects.
 */
export function projectHref(
  project: Pick<Project, 'id' | 'actions' | 'parts'>,
) {
  if (opensAtContent(project)) {
    return `/projects/${project.id}/content`;
  }

  const app = allowsActions(project.actions, 'editor.editPages')
    ? selectedApp(project.parts)
    : undefined;

  return app ? appHref(project.id, app) : `/projects/${project.id}`;
}
