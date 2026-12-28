import type { IconDrawing } from '@texivora/kernel';
import { drawSvgIcons, type SvgPack } from '../svg-files/pack';

type Icons = Readonly<Record<string, IconDrawing>>;

/** What someone does to a pack before it is saved. */
export type IconChange = {
  /** Icons to add, or to use instead of the ones with the same name. */
  added: SvgPack['icons'];
  /** Whether added icons with one color take the color of the text. */
  textColor: boolean;
  removed: ReadonlySet<string>;
};

export const noChange: IconChange = {
  added: [],
  textColor: true,
  removed: new Set(),
};

/** The icons that were read last win over ones with the same name. */
export function addIcons(change: IconChange, icons: SvgPack['icons']) {
  const names = new Set(icons.map(({ name }) => name));

  return {
    ...change,
    added: [...icons, ...change.added.filter(({ name }) => !names.has(name))],
    removed: new Set([...change.removed].filter((name) => !names.has(name))),
  };
}

export function toggleIcon(change: IconChange, name: string): IconChange {
  const removed = new Set(change.removed);

  if (!removed.delete(name)) {
    removed.add(name);
  }

  return { ...change, removed };
}

/** All icons to choose from, the added ones first, and what is changed. */
export function applyChange(
  current: Icons,
  { added, textColor, removed }: IconChange,
) {
  const drawings = drawSvgIcons(added, textColor);
  const icons = { ...drawings, ...current, ...drawings };
  const kept = Object.fromEntries(
    Object.entries(icons)
      .filter(([name]) => !removed.has(name))
      .sort(([first], [second]) => first.localeCompare(second)),
  );
  const names = Object.keys(kept);

  return {
    icons,
    kept,
    counts: {
      total: names.length,
      added: names.filter((name) => !Object.hasOwn(current, name)).length,
      replaced: names.filter(
        (name) => Object.hasOwn(current, name) && Object.hasOwn(drawings, name),
      ).length,
      removed: Object.keys(current).filter((name) => removed.has(name)).length,
    },
  };
}
