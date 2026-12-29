import { auditEvents, projectPages } from '@texivora/database/schema';
import { AccessDeniedError, homePageId, projectRole } from '@texivora/kernel';
import { hiddenPages } from '@texivora/permissions-plugin/tables';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { hasProjectPermission } from './ownership';
import { listedPageOrder, pageOrder } from './page-order';
import { tenantTable } from './tenant-table';

const makeHiddenPages = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const execution = yield* Execution;
  const { db, query } = database;

  /** Which roles can't see which pages. Only for who shares the project. */
  const listHidden = Effect.fnUntraced(function* (projectId: string) {
    yield* applicationsService.requireApplication(projectId, 'project.share');
    const stored = tenantTable(db, hiddenPages, { applicationId: projectId });

    return (yield* query(() => stored.select())).map(({ pageId, role }) => ({
      pageId,
      role,
    }));
  });

  /**
   * Hides a page from these roles, and shows it to all others. The home page
   * stays visible, since that is where an app opens, and so do Not found and
   * Error pages, since a site has only one of each.
   */
  const hidePage = Effect.fnUntraced(function* (
    projectId: string,
    pageId: string,
    roles: readonly string[],
  ) {
    const { id: actorId } = yield* Actor;
    const { workspaceId } = yield* applicationsService.requireApplication(
      projectId,
      'project.share',
    );
    const pages = yield* query(() =>
      db
        .select({ id: projectPages.id, partId: projectPages.partId })
        .from(projectPages)
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            sql`${projectPages.partId} = (SELECT part_id FROM project_pages WHERE id = ${pageId})`,
            isNull(projectPages.deletedAt),
            sql`${pageOrder} = 0`,
          ),
        )
        .orderBy(...listedPageOrder),
    );
    const page = pages.find(({ id }) => id === pageId);

    if (!page?.partId || homePageId(pages, page.partId) === pageId) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const stored = tenantTable(db, hiddenPages, { applicationId: projectId });
    const chosen = [...new Set(roles)];
    const own = chosen.filter((role) => !projectRole.safeParse(role).success);

    yield* database.commit(
      sql`${hasProjectPermission(actorId, projectId, 'project.share')} AND NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(own)}) role WHERE NOT EXISTS (SELECT 1 FROM roles WHERE id = role.value AND workspace_id = ${workspaceId}))`,
      [
        stored.delete(eq(hiddenPages.pageId, pageId)),
        ...chosen.map((role) =>
          stored.insert({ pageId, role, setBy: actorId }),
        ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId,
          applicationId: projectId,
          operation: 'page.hidden',
          executionId: execution.id,
        }),
      ],
    );
  });

  return { listHidden, hidePage };
});

export class HiddenPages extends Context.Service<HiddenPages>()(
  '@texivora/backend/HiddenPages',
  { make: makeHiddenPages },
) {
  static layer = Layer.effect(HiddenPages, HiddenPages.make);
}
