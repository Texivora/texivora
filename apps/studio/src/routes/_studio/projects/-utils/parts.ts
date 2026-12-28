import {
  addablePartKind,
  appPartKinds,
  type PartKind,
  partKind,
  partNames,
} from '@texivora/kernel';
import { AppWindow, Database, Puzzle, Server, Smartphone } from 'lucide-react';
import { defineQuery } from 'typed-natural-query';

type ProjectPart = { id: string; kind: PartKind; archived: boolean };
type PartDetails = { icon: typeof AppWindow; tools: string[] };

const appKinds: readonly PartKind[] = appPartKinds;

export const partDetails = {
  web: { icon: AppWindow, tools: ['Pages', 'Components', 'Assets'] },
  mobile: { icon: Smartphone, tools: ['Pages', 'Components', 'Assets'] },
  extension: { icon: Puzzle, tools: ['Pages', 'Components'] },
  backend: { icon: Server, tools: ['Data', 'Endpoints', 'Logic', 'Plugins'] },
  content: { icon: Database, tools: ['Collections', 'Content', 'Assets'] },
} satisfies Record<PartKind, PartDetails>;

const partQueries = defineQuery<ProjectPart>()({
  extras: {
    open: (part) => !part.archived,
    app: (part) => appKinds.includes(part.kind),
  },
});

/** The project's open Backend, which holds its collections. */
export function backendPart<TPart extends ProjectPart>(parts: TPart[]) {
  return parts.find((part) => part.kind === 'backend' && !part.archived);
}

/** The project's open Web app, which holds the pages its site publishes. */
export function webApp(parts: ProjectPart[]) {
  return partQueries.on(parts)('first where open and kind is web');
}

/**
 * The Web app that publishing acts on. Inside an app it is that app, and none
 * when the app is not an open Web app; outside one it is the first Web app.
 */
export function selectedWebApp(parts: ProjectPart[], partId?: string) {
  return partQueries.on(parts)(
    'first where open and kind is web and id is $id?',
    { id: partId },
  );
}

/**
 * The app whose pages the project shows: the open app inside one, else the
 * project's first open app, Web apps first.
 */
export function selectedApp<TPart extends ProjectPart>(
  parts: TPart[],
  partId?: string,
) {
  return partQueries.on(sortParts(parts))(
    'first where open and app and id is $id?',
    { id: partId },
  );
}

/** Whether a part is one of the project's open apps, whose pages can be edited. */
export function isOpenApp(parts: ProjectPart[], partId: string) {
  return partQueries.on(parts)('any where open and app and id is $id', {
    id: partId,
  });
}

export function openParts<TPart extends ProjectPart>(parts: TPart[]) {
  return partQueries.on(parts)('where open');
}

/** The project's open apps, which have pages, Web apps first. */
export function openApps<TPart extends ProjectPart>(parts: TPart[]) {
  return partQueries.on(sortParts(parts))('where open and app');
}

/** The project's open Web apps, which have releases. */
export function openWebApps<TPart extends ProjectPart>(parts: TPart[]) {
  return partQueries.on(parts)('where open and kind is web');
}

/** Parts in a fixed order, apps first, whatever order they were added in. */
export function sortParts<TPart extends ProjectPart>(parts: TPart[]) {
  return [...parts].sort(
    (left, right) =>
      partKind.options.indexOf(left.kind) -
      partKind.options.indexOf(right.kind),
  );
}

/** The sidebar lists parts only once a project has more than one open part. */
export function showsParts(parts: ProjectPart[]) {
  return openParts(parts).length > 1;
}

/**
 * Part kinds the project can add: a Backend only while it has none, since an
 * archived Backend is restored rather than added again.
 */
export function addableKinds(parts: ProjectPart[]) {
  const hasBackend = partQueries.on(parts)('any where kind is backend');

  return addablePartKind.options.filter(
    (kind) => kind !== 'backend' || !hasBackend,
  );
}

/** The icon of the project's first open part, apps before services. */
export function projectIcon(parts: ProjectPart[]) {
  const lead = sortParts(openParts(parts)).at(0);

  return partDetails[lead?.kind ?? 'web'].icon;
}

/** A short summary of the project's open parts, such as "Web app + Backend". */
export function projectSummary(parts: ProjectPart[]) {
  const kinds = new Set(sortParts(openParts(parts)).map((part) => part.kind));

  return (
    [...kinds].map((kind) => partNames[kind]).join(' + ') || 'No open parts'
  );
}

/** The planned tools of the project's open parts, without duplicates. */
export function projectTools(parts: ProjectPart[]) {
  return [
    ...new Set(
      openParts(parts).flatMap((part) => partDetails[part.kind].tools),
    ),
  ];
}
