import { appPartKinds, type PartKind } from '@texivora/kernel';

type ProjectPart = { id: string; kind: PartKind; archived: boolean };

const appKinds: readonly PartKind[] = appPartKinds;

/** The project's open Web app, which holds the pages its site publishes. */
export function webApp(parts: ProjectPart[]) {
  return parts.find((part) => part.kind === 'web' && !part.archived);
}

/** Whether a part is one of the project's open apps, whose pages can be edited. */
export function isOpenApp(parts: ProjectPart[], partId: string) {
  return parts.some(
    (part) =>
      part.id === partId && !part.archived && appKinds.includes(part.kind),
  );
}
