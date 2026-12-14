import {
  addablePartKind,
  appPartKinds,
  type PartKind,
  partKind,
  partNames,
} from '@texivora/kernel';
import { AppWindow, Database, Puzzle, Server, Smartphone } from 'lucide-react';

type ProjectPart = { id: string; kind: PartKind; archived: boolean };
type PartDetails = { icon: typeof AppWindow; tools: string[] };
type PartPredicate = (part: ProjectPart) => boolean;

const appKinds: readonly PartKind[] = appPartKinds;

export const partDetails = {
  web: { icon: AppWindow, tools: ['Pages', 'Components', 'Assets'] },
  mobile: { icon: Smartphone, tools: ['Pages', 'Components', 'Assets'] },
  extension: { icon: Puzzle, tools: ['Pages', 'Components'] },
  backend: { icon: Server, tools: ['Data', 'Endpoints', 'Logic', 'Plugins'] },
  content: { icon: Database, tools: ['Collections', 'Content', 'Assets'] },
} satisfies Record<PartKind, PartDetails>;

/** Types a part test as a predicate, so callers need no annotation. */
function createPartPredicate(test: PartPredicate) {
  return test;
}

/** A part that meets every one of the predicates. */
function every(...predicates: PartPredicate[]) {
  return createPartPredicate((part) =>
    predicates.every((predicate) => predicate(part)),
  );
}

const isOpen = createPartPredicate((part) => !part.archived);

const isApp = createPartPredicate((part) => appKinds.includes(part.kind));

function isKind(kind: PartKind) {
  return createPartPredicate((part) => part.kind === kind);
}

/** Matches the part with this id, or any part when there is no id. */
function withId(partId?: string) {
  return createPartPredicate(
    (part) => partId === undefined || part.id === partId,
  );
}

/** The project's open Web app, which holds the pages its site publishes. */
export function webApp(parts: ProjectPart[]) {
  return parts.find(every(isOpen, isKind('web')));
}

/**
 * The Web app that publishing acts on. Inside an app it is that app, and none
 * when the app is not an open Web app; outside one it is the first Web app.
 */
export function selectedWebApp(parts: ProjectPart[], partId?: string) {
  return parts.find(every(isOpen, isKind('web'), withId(partId)));
}

/**
 * The app whose pages the project shows: the open app inside one, else the
 * project's first open app, Web apps first.
 */
export function selectedApp<TPart extends ProjectPart>(
  parts: TPart[],
  partId?: string,
) {
  return sortParts(parts).find(every(isOpen, isApp, withId(partId)));
}

/** Whether a part is one of the project's open apps, whose pages can be edited. */
export function isOpenApp(parts: ProjectPart[], partId: string) {
  return parts.some(every(isOpen, isApp, withId(partId)));
}

export function openParts<TPart extends ProjectPart>(parts: TPart[]) {
  return parts.filter(isOpen);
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
  return addablePartKind.options.filter(
    (kind) => kind !== 'backend' || !parts.some(isKind('backend')),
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
