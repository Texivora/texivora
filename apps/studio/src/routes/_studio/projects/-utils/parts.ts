import {
  appPartKinds,
  type PartKind,
  partKind,
  partNames,
} from '@texivora/kernel';
import { AppWindow, Database, Puzzle, Server, Smartphone } from 'lucide-react';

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

/** The project's open Web app, which holds the pages its site publishes. */
export function webApp(parts: ProjectPart[]) {
  return parts.find((part) => part.kind === 'web' && !part.archived);
}

/**
 * The Web app that publishing acts on: the open app when it is a Web app,
 * else the project's first open Web app.
 */
export function selectedWebApp(parts: ProjectPart[], partId?: string) {
  return (
    parts.find(
      (part) => part.id === partId && part.kind === 'web' && !part.archived,
    ) ?? webApp(parts)
  );
}

/** Whether a part is one of the project's open apps, whose pages can be edited. */
export function isOpenApp(parts: ProjectPart[], partId: string) {
  return parts.some(
    (part) =>
      part.id === partId && !part.archived && appKinds.includes(part.kind),
  );
}

function openParts(parts: ProjectPart[]) {
  return parts.filter((part) => !part.archived);
}

/** The icon of the project's first open part, apps before services. */
export function projectIcon(parts: ProjectPart[]) {
  const open = openParts(parts);
  const lead = open.find((part) => appKinds.includes(part.kind)) ?? open.at(0);

  return partDetails[lead?.kind ?? 'web'].icon;
}

/** A short summary of the project's open parts, such as "Web app + Backend". */
export function projectSummary(parts: ProjectPart[]) {
  const open = new Set(openParts(parts).map((part) => part.kind));
  // In a fixed order, apps first, whatever order the parts were added in.
  const kinds = partKind.options.filter((kind) => open.has(kind));

  return kinds.map((kind) => partNames[kind]).join(' + ') || 'No open parts';
}

/** The planned tools of the project's open parts, without duplicates. */
export function projectTools(parts: ProjectPart[]) {
  return [
    ...new Set(
      openParts(parts).flatMap((part) => partDetails[part.kind].tools),
    ),
  ];
}
