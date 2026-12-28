import type { IconDrawing } from '@texivora/kernel';

/** How many icons the page of a pack shows, when none were chosen. */
const sampleCount = 8;

/** Some of these names, from the first to the last. */
function spread(names: readonly string[]) {
  const step = Math.max(1, names.length / sampleCount);

  return names
    .filter((_, index) => Math.floor(index % step) === 0)
    .slice(0, sampleCount);
}

/** The icons that the page of a pack shows: these, or some of them all. */
export function pickSamples(
  icons: Readonly<Record<string, IconDrawing>>,
  names: readonly string[] = spread(Object.keys(icons)),
) {
  return Object.fromEntries(
    Object.entries(icons).filter(([name]) => names.includes(name)),
  );
}
