/** The parts of an Iconify JSON set that a smaller one keeps. */
type IconSet = {
  icons: Record<string, unknown>;
  width?: number;
  height?: number;
};

/**
 * A set of only the named icons, to show some without reading the whole pack.
 * Like any set, it is read with `readIconPack` before it is drawn.
 */
export function iconSubset(
  { icons, width, height }: IconSet,
  names: string[],
): IconSet {
  const missing = names.find((name) => !Object.hasOwn(icons, name));

  if (missing !== undefined) {
    throw new Error(`The pack has no icon named “${missing}”.`);
  }

  return {
    icons: Object.fromEntries(names.map((name) => [name, icons[name]])),
    ...(width !== undefined && { width }),
    ...(height !== undefined && { height }),
  };
}
