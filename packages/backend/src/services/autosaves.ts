import { sql } from 'drizzle-orm';

/** How long one person's autosaves keep replacing each other. */
const autosaveRun = 10 * 60 * 1000;

/**
 * Whether the project published while a revision was its latest, which makes
 * that revision one to keep. Names the revision's table itself, because
 * Drizzle leaves table names out of a query on one table.
 */
export function publishedSince(
  revisions: 'page_revisions' | 'component_revisions',
  projectId: string,
) {
  return sql`EXISTS (SELECT 1 FROM project_releases WHERE project_releases.application_id = ${projectId} AND project_releases.created_at >= ${sql.identifier(revisions)}.created_at)`.mapWith(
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
