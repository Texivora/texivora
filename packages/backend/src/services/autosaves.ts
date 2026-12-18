import { sql } from 'drizzle-orm';

/** How long one person's autosaves keep replacing each other. */
const autosaveRun = 10 * 60 * 1000;

/** Whether a release was published from this revision of a page. */
export function pageReleased(
  projectId: string,
  pageId: string,
  revision: number,
) {
  return sql<boolean>`EXISTS (SELECT 1 FROM project_releases, json_each(project_releases.pages) page WHERE project_releases.application_id = ${projectId} AND json_extract(page.value, '$.pageId') = ${pageId} AND json_extract(page.value, '$.revision') = ${revision})`.mapWith(
    Boolean,
  );
}

/** Whether a release was published from this components revision. */
export function componentsReleased(projectId: string, revision: number) {
  return sql<boolean>`EXISTS (SELECT 1 FROM project_releases WHERE application_id = ${projectId} AND component_revision = ${revision})`.mapWith(
    Boolean,
  );
}

/**
 * Whether an app has autosaved edits that none of its releases hold. A page
 * saved by hand settles its own autosaves. The components document is
 * shared, so a save of one component says nothing about edits to another,
 * and only publishing settles those.
 */
export function autosavesPending(
  projectId: string,
  partId: string,
  targetId: string,
) {
  return sql<boolean>`(EXISTS (SELECT 1 FROM project_pages JOIN page_revisions ON page_revisions.page_id = project_pages.id AND page_revisions.revision = project_pages.revision WHERE project_pages.application_id = ${projectId} AND project_pages.part_id = ${partId} AND project_pages.deleted_at IS NULL AND page_revisions.autosave_started_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM project_releases, json_each(project_releases.pages) page WHERE project_releases.target_id = ${targetId} AND json_extract(page.value, '$.pageId') = project_pages.id AND json_extract(page.value, '$.revision') = project_pages.revision)) OR EXISTS (SELECT 1 FROM component_revisions WHERE component_revisions.application_id = ${projectId} AND component_revisions.autosave_started_at IS NOT NULL AND component_revisions.revision > COALESCE((SELECT MAX(component_revision) FROM project_releases WHERE target_id = ${targetId}), 0)))`.mapWith(
    Boolean,
  );
}

/**
 * When the run of autosaves a save belongs to began: null for a save made by
 * hand. `replaces` is whether it takes the place of the revision before it,
 * which the same person autosaved in the same run and nobody published.
 */
export function autosaveOf(
  autosave: boolean,
  actorId: string,
  previous:
    | {
        actorId: string | null;
        autosaveStartedAt: Date | null;
        published: boolean;
      }
    | undefined,
) {
  if (!autosave) {
    return { startedAt: null, replaces: false };
  }

  const now = Date.now();
  const began = previous?.autosaveStartedAt;
  const replaces =
    !!began &&
    previous.actorId === actorId &&
    !previous.published &&
    now - began.getTime() < autosaveRun;

  return { startedAt: replaces ? began : new Date(now), replaces };
}
