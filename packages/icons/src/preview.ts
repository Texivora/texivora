/** The parts of an Iconify JSON set that a smaller one keeps. */
type IconSet = {
  icons: Record<string, unknown>;
  aliases?: Record<string, { parent: string }>;
  width?: number;
  height?: number;
};

/**
 * An icon by its name or another plain name for it, as `readIconPack` knows
 * them: a turned or mirrored icon is not the same drawing.
 */
function findIcon({ icons, aliases = {} }: IconSet, name: string) {
  if (Object.hasOwn(icons, name)) {
    return icons[name];
  }

  const alias = Object.hasOwn(aliases, name) ? aliases[name] : undefined;

  return alias &&
    Object.keys(alias).length === 1 &&
    Object.hasOwn(icons, alias.parent)
    ? icons[alias.parent]
    : undefined;
}

/**
 * A set of only the named icons, to show some without reading the whole pack.
 * Each is kept under the name that was asked for.
 * Like any set, it is read with `readIconPack` before it is drawn.
 */
export function iconSubset(set: IconSet, names: string[]): IconSet {
  const { width, height } = set;
  const icons = names.map((name) => {
    const icon = findIcon(set, name);

    if (icon === undefined) {
      throw new Error(`The pack has no icon named “${name}”.`);
    }

    return [name, icon] as const;
  });

  return {
    icons: Object.fromEntries(icons),
    ...(width !== undefined && { width }),
    ...(height !== undefined && { height }),
  };
}
