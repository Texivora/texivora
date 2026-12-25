import type { Database } from '@texivora/database';
import { partTargets, projectParts } from '@texivora/database/schema';
import { type AppPartKind, appPartKinds } from '@texivora/kernel';
import { sql } from 'drizzle-orm';

const appKinds = sql.join(
  appPartKinds.map((kind) => sql`${kind}`),
  sql`, `,
);

/**
 * Adds an app part, with a site target for a Web app. Its pages are added
 * after it, in the same batch.
 */
export function insertApp(
  db: Database,
  app: { id: string; applicationId: string; kind: AppPartKind; name: string },
) {
  return [
    db.insert(projectParts).values(app).returning(),
    ...(app.kind === 'web'
      ? [
          db.insert(partTargets).values({
            id: crypto.randomUUID(),
            partId: app.id,
            applicationId: app.applicationId,
            platform: 'site',
          }),
        ]
      : []),
  ] as const;
}

/** Whether a part is an app of the project that is not archived. */
export function activeAppPart(projectId: string, partId: string) {
  return sql`EXISTS (SELECT 1 FROM project_parts WHERE id = ${partId} AND application_id = ${projectId} AND kind IN (${appKinds}) AND archived_at IS NULL)`;
}

/** Whether the project has a part of this kind that is not archived. */
export function activePart(projectId: string, kind: 'backend' | 'content') {
  return sql`EXISTS (SELECT 1 FROM project_parts WHERE application_id = ${projectId} AND kind = ${kind} AND archived_at IS NULL)`;
}
