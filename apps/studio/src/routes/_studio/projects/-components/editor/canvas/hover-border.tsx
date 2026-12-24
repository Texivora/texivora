import { colorStyle, type PageNode } from '@texivora/kernel';

/**
 * The border of the hover design being edited, over the element's own, so
 * nothing inside moves and the selection's outline stays.
 */
export function HoverBorder({ node }: { node: PageNode }) {
  const { appearance } = node;
  const width = appearance?.hover?.borderWidth;

  if (!width) {
    return null;
  }

  const color =
    colorStyle(appearance?.hover?.borderColor ?? appearance?.borderColor) ??
    'currentColor';

  return (
    <span
      data-hover-border
      className='pointer-events-none absolute rounded-[inherit]'
      style={{
        inset: -(appearance?.borderWidth ?? 0),
        border: `${width}px solid ${color}`,
      }}
    />
  );
}
