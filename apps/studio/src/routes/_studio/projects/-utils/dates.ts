const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

/** A stored calendar date, such as `2026-12-15`, as a local date. */
export function parseDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);

  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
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
  return dateFormat.format(parseDate(value));
}
