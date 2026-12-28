const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000_000],
  ['month', 2_592_000_000],
  ['week', 604_800_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

/** How long ago a moment was, as in "5 minutes ago" or "yesterday". */
export function ago(at: number) {
  const elapsed = at - Date.now();
  const [unit, size] = units.find(
    ([, length]) => Math.abs(elapsed) >= length,
  ) ?? ['second', 1000];

  return Math.abs(elapsed) < 60_000
    ? 'just now'
    : relative.format(Math.round(elapsed / size), unit);
}

/** How many new ones there are, as in “2 new pages”. None is nothing to say. */
export function counted(count: number, name: string) {
  if (count === 0) {
    return undefined;
  }

  return `${count} new ${count === 1 ? name : `${name}s`}`;
}
