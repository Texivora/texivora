import {
  componentRevisions,
  projectComponents,
} from '@texivora/database/schema';
import { componentsDocument, createComponentsDocument } from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { Effect } from 'effect';
import { Database } from './database';
import { parseInput } from './input';

/**
 * A project's components as last saved, without checking who asks. A
 * project that never saved components has none, at revision 0. Pages,
 * assets and themes read it to know what copies show.
 */
export const savedComponents = Effect.fnUntraced(function* (projectId: string) {
  const { db, query } = yield* Database;
  const [record] = yield* query(() =>
    db
      .select({
        revision: projectComponents.revision,
        updatedAt: projectComponents.updatedAt,
        document: componentRevisions.document,
      })
      .from(projectComponents)
      .innerJoin(
        componentRevisions,
        and(
          eq(componentRevisions.applicationId, projectComponents.applicationId),
          eq(componentRevisions.revision, projectComponents.revision),
        ),
      )
      .where(eq(projectComponents.applicationId, projectId)),
  );

  if (!record) {
    return {
      revision: 0,
      updatedAt: null,
      components: createComponentsDocument(),
    };
  }

  const components = yield* parseInput(
    componentsDocument,
    JSON.parse(record.document),
  );

  return {
    revision: record.revision,
    updatedAt: record.updatedAt,
    components,
  };
});
