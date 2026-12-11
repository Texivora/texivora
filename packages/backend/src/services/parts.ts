import { appPartKinds } from '@texivora/kernel';
import { sql } from 'drizzle-orm';

const appKinds = sql.join(
  appPartKinds.map((kind) => sql`${kind}`),
  sql`, `,
);

/** Whether a part is an app of the project that is not archived. */
export function activeAppPart(projectId: string, partId: string) {
  return sql`EXISTS (SELECT 1 FROM project_parts WHERE id = ${partId} AND application_id = ${projectId} AND kind IN (${appKinds}) AND archived_at IS NULL)`;
}

/** Whether the project has a part of this kind that is not archived. */
export function activePart(projectId: string, kind: 'backend' | 'content') {
  return sql`EXISTS (SELECT 1 FROM project_parts WHERE application_id = ${projectId} AND kind = ${kind} AND archived_at IS NULL)`;
}
