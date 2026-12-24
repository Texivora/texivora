import type { ValueDisplay } from './page-links';

/** A value a variable holds: text, a number, yes or no, or nothing. */
export type LinkedValue = string | number | boolean | null;

/**
 * Pages read in one locale and time zone for now, so a page shows the same
 * words wherever it is drawn.
 */
const locale = 'en-US';
const timeZone = 'UTC';
const calendarDay = /^\d{4}-\d{2}-\d{2}$/;
/** A moment as queries write it, always in UTC. */
const writtenMoment =
  /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)Z?)?$/;

/** A date field's day, or a moment such as when an item was made. */
function dateOf(value: LinkedValue, type: string) {
  if (type === 'datetime' && typeof value === 'number') {
    return new Date(value);
  }

  if (type === 'datetime' && typeof value === 'string') {
    const [, day, time = '00:00'] = writtenMoment.exec(value) ?? [];

    return day ? new Date(`${day}T${time}Z`) : null;
  }

  if (type === 'date' && typeof value === 'string' && calendarDay.test(value)) {
    return new Date(`${value}T00:00:00Z`);
  }

  return null;
}

function dateText(date: Date, style: NonNullable<ValueDisplay['date']>) {
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  if (style === 'iso') {
    return date.toISOString().slice(0, 10);
  }

  return new Intl.DateTimeFormat(locale, { dateStyle: style, timeZone }).format(
    date,
  );
}

function numberText(value: number, display: ValueDisplay) {
  if (display.decimals === undefined && !display.grouping) {
    return String(value);
  }

  return new Intl.NumberFormat(locale, {
    useGrouping: display.grouping ?? false,
    ...(display.decimals !== undefined && {
      minimumFractionDigits: display.decimals,
      maximumFractionDigits: display.decimals,
    }),
  }).format(value);
}

/** A value's words before its case and length are changed. */
function plainText(
  value: Exclude<LinkedValue, null>,
  type: string,
  display: ValueDisplay,
) {
  const date = dateOf(value, type);

  if (date) {
    // Moments have no stored words, so they read as a date by default.
    const style = display.date ?? (type === 'datetime' ? 'medium' : undefined);

    return style ? dateText(date, style) : String(value);
  }

  if (typeof value === 'number') {
    return numberText(value, display);
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  return value;
}

function changeCase(text: string, letterCase: ValueDisplay['case']) {
  switch (letterCase) {
    case 'upper':
      return text.toLocaleUpperCase(locale);
    case 'lower':
      return text.toLocaleLowerCase(locale);
    case 'title':
      return text.replace(
        /(^|\s)(\p{L})/gu,
        (_, space: string, letter: string) =>
          `${space}${letter.toLocaleUpperCase(locale)}`,
      );

    case 'sentence': {
      const lower = text.toLocaleLowerCase(locale);

      return lower.replace(/\p{L}/u, (letter) =>
        letter.toLocaleUpperCase(locale),
      );
    }

    default:
      return text;
  }
}

/**
 * A linked value as a page shows it, with its display options. `type` is
 * its column's type, which says whether a value is a date.
 */
export function formatValue(
  value: LinkedValue,
  type: string,
  display: ValueDisplay = {},
) {
  const text = value === null ? '' : plainText(value, type, display);

  if (text === '') {
    return display.empty ?? '';
  }

  const cased = changeCase(text, display.case);
  const characters = Array.from(cased);

  if (display.truncate !== undefined && characters.length > display.truncate) {
    return `${characters.slice(0, display.truncate).join('').trimEnd()}…`;
  }

  return cased;
}
