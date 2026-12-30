import { createHash } from 'node:crypto';
import {
  HiddenContentError,
  type PageDocument,
  type ProjectAction,
  pageDocument,
  withHidden,
} from '@texivora/kernel';
import { type SQL, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { Checkpoint } from './checkpoint';
import { parseInput } from './input';

type Limits = Effect.Success<ReturnType<Checkpoint['Service']['limits']>>;

/** What someone can't see in a project. */
export type HiddenContent = {
  pages: readonly string[];
  /**
   * The elements of a page. Pages are stored whole, also in drafts, so what
   * reads one for someone takes these out, and what stores one from them puts
   * these back.
   */
  elementsOf: (pageId: string) => string[];
};

const viewing: ProjectAction = 'workspace.viewProject';

/** Limits on seeing a page, or an element of one. */
export function hiddenBy(limits: Limits): HiddenContent {
  const targets = limits
    .filter(({ action }) => action === viewing)
    .map(({ target: [pageId, elementId] }) => ({ pageId: pageId!, elementId }));

  return {
    pages: targets.flatMap(({ pageId, elementId }) =>
      elementId === undefined ? [pageId] : [],
    ),
    elementsOf: (id) =>
      targets.flatMap(({ pageId, elementId }) =>
        pageId === id && elementId !== undefined ? [elementId] : [],
      ),
  };
}

/** Limits that say what someone can't do to what they see. */
export function withoutHiding(limits: Limits) {
  return limits.filter(({ action }) => action !== viewing);
}

/** What the actor can't see. A write after it fails if that changes meanwhile. */
export const readHidden = Effect.fnUntraced(function* (projectId: string) {
  const checkpoint = yield* Checkpoint;

  return hiddenBy(yield* checkpoint.limits(projectId));
});

/** Whether someone can see a page, which says nothing about what else they need. */
export function seesPage({ pages }: HiddenContent, pageId: SQL) {
  return sql<boolean>`${pageId} NOT IN (SELECT value FROM json_each(${JSON.stringify(pages)}))`;
}

/**
 * Tells whether someone's page still has the same elements left out as when
 * they opened it, without saying which. Nothing is left out of most pages.
 */
export function hiddenVersion(elementIds: readonly string[]) {
  return elementIds.length === 0
    ? ''
    : createHash('sha256')
        .update(JSON.stringify([...elementIds].sort()))
        .digest('hex')
        .slice(0, 16);
}

/** The page that someone changed, with what they can't see of it. */
export const wholePage = Effect.fnUntraced(function* (
  before: PageDocument,
  after: PageDocument,
  elementIds: readonly string[],
) {
  const whole = withHidden(before, after, elementIds);

  return whole
    ? yield* parseInput(pageDocument, whole)
    : yield* Effect.fail(new HiddenContentError(undefined));
});
