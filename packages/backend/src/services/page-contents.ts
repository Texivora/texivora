import {
  brokenLimit,
  type ContentChange,
  contentEditors,
  type PageContent,
  type PageDocument,
  pageContents,
  RevisionConflictError,
  withoutHidden,
  withPageContents,
} from '@texivora/kernel';
import { Context, Effect, Layer } from 'effect';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { Components } from './components';
import { Database } from './database';
import { drawnApp } from './drawn-app';
import { DrawnSites } from './drawn-sites';
import { ElementLimits } from './element-limits';
import { readHidden } from './hidden-content';
import { Pages } from './pages';
import { appPages } from './saved-pages';
import { SitePages } from './site-pages';

type Allows = (change: ContentChange) => boolean;

/** A text with what of it is locked, unless that is all of it. */
function openText(
  content: Extract<PageContent, { kind: 'text' }>,
  allows: Allows,
): PageContent[] {
  const { id } = content;
  const words = content.pieces.map((piece) => piece.words);
  const pieces = content.pieces.map((piece, index) =>
    piece.kind === 'value' ||
    allows({
      kind: 'text',
      id,
      words: words.with(index, `${piece.words} other`),
    })
      ? piece
      : { ...piece, isLocked: true },
  );

  return pieces.some((piece) => piece.kind !== 'value' && !piece.isLocked)
    ? [{ ...content, pieces }]
    : [];
}

/** An image with only what can change: which one it is, what describes it. */
function openImage(
  content: Extract<PageContent, { kind: 'image' }>,
  allows: Allows,
): PageContent[] {
  const { alt, ...image } = content;
  const { id, assetId } = content;
  const canReplace = allows({
    kind: 'image',
    id,
    assetId: crypto.randomUUID(),
  });
  const canDescribe =
    alt !== undefined &&
    allows({
      kind: 'image',
      id,
      // One that is not there yet gets its description with the image.
      assetId: assetId ?? crypto.randomUUID(),
      alt: `${alt} other`,
    });

  return canReplace || canDescribe
    ? [
        {
          ...image,
          ...(canDescribe && { alt }),
          ...(!canReplace && { isLocked: true }),
        },
      ]
    : [];
}

const makePageContents = Effect.gen(function* () {
  const applications = yield* Applications;
  const componentsService = yield* Components;
  const elementLimits = yield* ElementLimits;
  const pages = yield* Pages;
  const reading = Context.make(Database, yield* Database).pipe(
    Context.add(Checkpoint, yield* Checkpoint),
    Context.add(DrawnSites, yield* DrawnSites),
    Context.add(SitePages, yield* SitePages),
  );

  const componentsOf = (projectId: string) =>
    componentsService
      .currentComponents(projectId)
      .pipe(Effect.map(({ components }) => components.components));

  /** The page with those changes, unless it says something else by now. */
  function changed(
    document: PageDocument,
    components: Parameters<typeof withPageContents>[1],
    changes: readonly ContentChange[],
  ) {
    const next = withPageContents(document, components, changes);

    return next
      ? Effect.succeed(next)
      : Effect.fail(new RevisionConflictError(undefined));
  }

  /** The words and images of a page that someone can change. */
  const readContents = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
  ) {
    const { document, name, revision } = yield* pages.getPage(
      projectId,
      partId,
      pageId,
      contentEditors,
    );
    const components = yield* componentsOf(projectId);
    const limits = yield* elementLimits.limitsOf(projectId, pageId);

    function allows(change: ContentChange) {
      const other = withPageContents(document, components, [change]);

      return !brokenLimit(document, other, limits);
    }

    const contents = pageContents(document, components);

    return {
      name,
      revision,
      contents:
        limits.length > 0
          ? contents.flatMap((content) =>
              content.kind === 'text'
                ? openText(content, allows)
                : openImage(content, allows),
            )
          : contents,
    };
  });

  /** Saves only those words and images, as the next version of the page. */
  const saveContents = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
    expectedRevision: number,
    changes: readonly ContentChange[],
  ) {
    const { document, name, revision, hiddenVersion } = yield* pages.getPage(
      projectId,
      partId,
      pageId,
      contentEditors,
    );

    if (revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    const next = yield* changed(
      document,
      yield* componentsOf(projectId),
      changes,
    );
    const saved = yield* pages.savePage(
      projectId,
      partId,
      pageId,
      revision,
      { name, document: next, hiddenVersion },
      contentEditors,
    );

    return { revision: saved.revision };
  });

  /** The page on its site, with changes that are not saved yet. */
  const previewContents = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pageId: string,
    changes: readonly ContentChange[],
  ) {
    const project = yield* applications.requireApplication(
      projectId,
      contentEditors,
    );
    // Whether the person sees this page, in an app that is there.
    const { document } = yield* pages.getPage(
      projectId,
      partId,
      pageId,
      contentEditors,
    );
    const next = yield* changed(
      document,
      yield* componentsOf(projectId),
      changes,
    );
    const { elementsOf } = yield* readHidden(projectId).pipe(
      Effect.provide(reading),
    );
    const rows = yield* appPages(projectId, partId).pipe(
      Effect.provide(reading),
    );
    const { files, fileOf } = yield* drawnApp(
      project,
      partId,
      rows.map((row) => ({
        ...row,
        document:
          row.id === pageId
            ? next
            : withoutHidden(row.document, elementsOf(row.id)),
      })),
    ).pipe(Effect.provide(reading));
    const file = fileOf(pageId);

    return {
      file,
      // The other pages could be many, and nobody looks at them here.
      files: files.filter(
        ({ path }) => path === file || !path.endsWith('.html'),
      ),
    };
  });

  return { previewContents, readContents, saveContents };
});

/** Lets people change what pages say and show, and nothing of how they look. */
export class PageContents extends Context.Service<PageContents>()(
  '@texivora/backend/PageContents',
  { make: makePageContents },
) {
  static layer = Layer.effect(PageContents, PageContents.make);
}
