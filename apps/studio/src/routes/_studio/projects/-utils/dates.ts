const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

/**
 * A stored calendar date, such as `2026-12-15`, as a local date; undefined for
 * anything else, such as a filter typed into the address bar.
 */
export function parseDate(value: string) {
  const [year = 0, month = 1, day = 1] = value.split('-').map(Number);
  const date = new Date(2000, 0, 1);
  // The constructor reads years below 100 as 19xx.
  date.setFullYear(year, month - 1, day);

  return storedDate(date) === value ? date : undefined;
}

/** A local date as it is stored, such as `2026-12-15`. */
export function storedDate(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/** A stored calendar date in the reader's own words. */
export function dateLabel(value: string) {
  const date = parseDate(value);

  return date ? dateFormat.format(date) : value;
}
