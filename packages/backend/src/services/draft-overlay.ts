import { createHash } from 'node:crypto';

/** Something a project shares between its apps, under a name of its own. */
type Shared = { id: string; name: string; scope: unknown };

/** How the names of one kind of thing are told apart. */
type Naming = {
  keyOf: (name: string) => string;
  free: (taken: string[], name: string) => string;
};

/** What the project has without what a draft deletes. */
export function withoutRemoved<Item extends { id: string }>(
  saved: readonly Item[],
  removed: readonly { id: string }[],
) {
  return saved.filter(({ id }) => !removed.some((item) => item.id === id));
}

/**
 * What the project has with that of a draft: its changes in place of what they
 * change, then its new ones. Changes to something that was deleted since are
 * left out. The project can also have got one of the same name since the agent
 * chose it, so each keeps a name of its own. A change stays where the project
 * offers it, unless it says where that is, which a draft does not.
 */
export function withDrafted<
  Item extends Shared,
  Change extends Item & {
    base?: string | undefined;
    hasOwnScope?: true | undefined;
  },
>(
  saved: readonly Item[],
  drafted: readonly Change[],
  { keyOf, free }: Naming,
  /** The item without what only the draft says about it. */
  itemOf: (change: Change) => Item,
  /** What the draft deletes. */
  removed: readonly { id: string }[],
): Item[] {
  const kept = withoutRemoved(saved, removed);
  const names = kept
    .filter((item) => !drafted.some(({ id }) => id === item.id))
    .map(({ name }) => name);
  const ofDraft = new Map<string, Item>();

  for (const change of drafted) {
    const { id, name } = change;
    const before = saved.find((item) => item.id === id);

    if (change.base !== undefined && !before) {
      continue;
    }

    const taken = names.map(keyOf).includes(keyOf(name));
    const own = taken ? free(names, name) : name;

    names.push(own);
    ofDraft.set(id, {
      ...itemOf(change),
      name: own,
      scope: (change.hasOwnScope ? change : (before ?? change)).scope,
    });
  }

  return [
    ...kept.map((item) => ofDraft.get(item.id) ?? item),
    ...[...ofDraft.values()].filter(
      ({ id }) => !saved.some((item) => item.id === id),
    ),
  ];
}

/**
 * What an agent can change of something, in short. The components of a project
 * share one revision, as its variables do, which says nothing about one.
 */
export function contentVersion(...content: unknown[]) {
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}
