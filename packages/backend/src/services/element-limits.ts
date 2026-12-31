import { pageRevisions, projectPages } from '@texivora/database/schema';
import {
  brokenCopy,
  brokenDesign,
  brokenLimit,
  type Component,
  ElementLimitedError,
  elementLimits,
  type PageDocument,
  type ProjectAction,
  pageDocument,
  withoutHidden,
} from '@texivora/kernel';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { hiddenBy } from './hidden-content';
import { parseInput } from './input';
import { savedComponents } from './saved-components';

/** Something about to be saved, by the ID that its limits name first. */
type Change = {
  id: string;
  document: PageDocument;
  /** What it was. Something new has no limits yet. */
  previous?: PageDocument | undefined;
};

/** What changes elements, which a limit can be about. */
const editing: readonly string[] = [
  'editor.editPages',
  'editor.editContent',
  'editor.editComponents',
] satisfies ProjectAction[];

const makeElementLimits = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const { db, query } = database;

  /** What the person has to leave as it is, on one page. */
  const limitsOf = (projectId: string, id: string) =>
    checkpoint.limits(projectId).pipe(
      Effect.map((limits) =>
        elementLimits(
          limits.filter(({ action }) => editing.includes(action)),
          id,
        ),
      ),
    );

  const projectComponents = (projectId: string) =>
    savedComponents(projectId).pipe(
      Effect.provideService(Database, database),
      Effect.map(({ components }) => components.components),
    );

  /** Those of these pages that are there, as they were last saved. */
  const readPages = Effect.fnUntraced(function* (
    projectId: string,
    ids: readonly string[],
  ) {
    const rows = yield* query(() =>
      db
        .select({ id: projectPages.id, document: pageRevisions.document })
        .from(projectPages)
        .innerJoin(
          pageRevisions,
          and(
            eq(pageRevisions.pageId, projectPages.id),
            eq(pageRevisions.applicationId, projectPages.applicationId),
            eq(pageRevisions.revision, projectPages.revision),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            isNull(projectPages.deletedAt),
            sql`${projectPages.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
          ),
        ),
    );

    return yield* Effect.forEach(rows, ({ id, document }) =>
      parseInput(pageDocument, JSON.parse(document)).pipe(
        Effect.map((page) => ({ id, document: page })),
      ),
    );
  });

  /**
   * Refuses to save or delete an element that the person has to leave as it is.
   * The write then fails too if any rule changes before it.
   */
  const requireKept = Effect.fnUntraced(function* (
    projectId: string,
    {
      changes = [],
      removed = [],
      components: changed,
    }: {
      changes?: readonly Change[];
      /** The IDs of what is deleted. */
      removed?: readonly string[];
      /** What the project's components become. */
      components?: (saved: readonly Component[]) => readonly Component[];
    },
  ) {
    const every = yield* checkpoint.limits(projectId);
    const limits = every.filter(({ action }) => editing.includes(action));

    if (limits.length === 0) {
      return;
    }

    function limitsHere(id: string) {
      return elementLimits(limits, id);
    }

    const pages = yield* readPages(projectId, [
      ...new Set(limits.map(({ target }) => target[0]!)),
    ]);
    const before = changed ? yield* projectComponents(projectId) : [];
    const after = changed?.(before) ?? [];
    const broken = [
      ...changes.map(({ id, document, previous }) => ({
        id,
        node: previous && brokenLimit(previous, document, limitsHere(id)),
      })),
      ...pages
        .filter(({ id }) => removed.includes(id))
        .map(({ id, document }) => ({
          id,
          node: brokenLimit(document, undefined, limitsHere(id)),
        })),
      ...before.map((component) => ({
        id: component.id,
        node: brokenDesign(
          component,
          after.find(({ id }) => id === component.id),
          limitsHere(component.id),
        ),
      })),
      ...(changed
        ? [
            ...pages,
            ...before.map(({ id, design }) => ({ id, document: design })),
          ].map(({ id, document }) => ({
            id,
            node: brokenCopy(document, limitsHere(id), before, after),
          }))
        : []),
    ].find(({ node }) => node !== undefined);

    if (broken?.node) {
      const { id, node } = broken;
      const hidden = hiddenBy(every);
      const page = pages.find((item) => item.id === id);
      const isSeen =
        !page ||
        (!hidden.pages.includes(id) &&
          withoutHidden(page.document, hidden.elementsOf(id)).nodes.some(
            (item) => item.id === node.id,
          ));

      return yield* Effect.fail(
        new ElementLimitedError({
          name: isSeen ? (node.name ?? node.type) : 'something you can’t see',
        }),
      );
    }
  });

  return { limitsOf, requireKept };
});

/** Keeps what people can't change of a page or a component, whoever says so. */
export class ElementLimits extends Context.Service<ElementLimits>()(
  '@texivora/backend/ElementLimits',
  { make: makeElementLimits },
) {
  static layer = Layer.effect(ElementLimits, ElementLimits.make);
}
