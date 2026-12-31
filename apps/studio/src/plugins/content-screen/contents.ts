import {
  keepPreviousData,
  mutationOptions,
  queryOptions,
} from '@tanstack/react-query';
import type { ContentChange, PageContent } from '@texivora/kernel';
import { dequal } from 'dequal';
import { refreshApp } from '../../routes/_studio/projects/-utils/app-drafts';
import {
  getPageContents,
  previewPageContents,
  savePageContents,
} from '../../server/functions';

export type PagePlace = { projectId: string; partId: string; pageId: string };

export type OpenedContents = Awaited<ReturnType<typeof getPageContents>>;

/** What people can change of a page. */
export function pageContentsQueryOptions(place: PagePlace) {
  const { projectId, partId, pageId } = place;

  return queryOptions({
    queryKey: ['page-contents', projectId, partId, pageId],
    queryFn: () => getPageContents({ data: place }),
    // Somebody else can change it at any time.
    staleTime: 0,
  });
}

/** The page on its site, with what someone wrote and did not save yet. */
export function contentPreviewQueryOptions(
  place: PagePlace,
  revision: number,
  changes: ContentChange[],
) {
  return queryOptions({
    queryKey: ['page-contents-preview', place, revision, changes],
    queryFn: () => previewPageContents({ data: { ...place, changes } }),
    // It stays as it is until the next one is there.
    placeholderData: keepPreviousData,
    // Each word that someone writes makes another one.
    gcTime: 10_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

export function saveContentsMutationOptions(place: PagePlace) {
  const { projectId, partId } = place;

  return mutationOptions({
    mutationFn: (saved: {
      expectedRevision: number;
      changes: ContentChange[];
    }) => savePageContents({ data: { ...place, ...saved } }),
    // After a failure too, as someone else may have changed the page.
    onSettled: (_saved, _error, _input, _context, { client }) =>
      Promise.all([
        client.invalidateQueries({
          queryKey: pageContentsQueryOptions(place).queryKey,
        }),
        refreshApp(client, projectId, partId),
      ]),
  });
}

type ImageChange = Extract<ContentChange, { kind: 'image' }>;

/** What one place of the form has. An image can be missing at first. */
export type Written =
  | Extract<ContentChange, { kind: 'text' }>
  | (Omit<ImageChange, 'assetId'> & { assetId?: string | undefined });

export type ContentValues = { contents: Written[] };

function writtenOf(content: PageContent): Written {
  const { id } = content;

  return content.kind === 'text'
    ? { kind: 'text', id, words: content.pieces.map(({ words }) => words) }
    : { kind: 'image', id, assetId: content.assetId, alt: content.alt };
}

/** What the form starts with. */
export function valuesOf({ contents }: OpenedContents): ContentValues {
  return { contents: contents.map(writtenOf) };
}

/** What someone changed, compared with what was there. */
export function changesOf(before: ContentValues, after: ContentValues) {
  return after.contents.flatMap((written): ContentChange[] => {
    const old = before.contents.find(({ id }) => id === written.id);

    // One that is not there any more has nothing to change.
    if (!old || dequal(old, written)) {
      return [];
    }

    if (written.kind === 'text') {
      return [written];
    }

    const { assetId, alt, ...image } = written;

    return assetId
      ? [{ ...image, assetId, ...(alt !== undefined && { alt }) }]
      : [];
  });
}

/** Whether a change still fits what is in its place by now. */
function fits(written: Written, change: ContentChange) {
  return (
    written.id === change.id &&
    (written.kind === 'text'
      ? change.kind === 'text' && change.words.length === written.words.length
      : change.kind === 'image')
  );
}

/** Puts what someone wrote into a page that changed since. */
export function withChanges(
  { contents }: ContentValues,
  changes: readonly ContentChange[],
): ContentValues {
  return {
    contents: contents.map(
      (written) => changes.find((change) => fits(written, change)) ?? written,
    ),
  };
}

/** What someone wrote for a place that is not there as it was. */
export type LostContent = {
  id: string;
  label: string;
  /** The words, or the description of the image. */
  written: string;
  assetId?: string;
};

/** What of those changes has no place on the page any more, to copy it. */
export function lostContents(
  before: readonly PageContent[],
  { contents }: ContentValues,
  changes: readonly ContentChange[],
): LostContent[] {
  return changes
    .filter((change) => !contents.some((written) => fits(written, change)))
    .map((change) => ({
      id: change.id,
      label: before.find(({ id }) => id === change.id)?.label ?? 'Text',
      ...(change.kind === 'text'
        ? { written: change.words.join('') }
        : { written: change.alt ?? '', assetId: change.assetId }),
    }));
}

type ContentSection = {
  id: string;
  name: string;
  items: { content: PageContent; index: number }[];
};

/** The places under the part of the page that they are in, in its order. */
export function sectionsOf(contents: readonly PageContent[]) {
  const sections: ContentSection[] = [];

  for (const [index, content] of contents.entries()) {
    const { id, name } = content.section ?? { id: '', name: '' };

    if (sections.at(-1)?.id !== id) {
      sections.push({ id, name, items: [] });
    }

    sections.at(-1)!.items.push({ content, index });
  }

  return sections;
}
