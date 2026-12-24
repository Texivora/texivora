import { expect, it } from 'vite-plus/test';
import {
  dateLabel,
  parseDate,
  storedDate,
} from '../src/routes/_studio/projects/$projectId/data/-utils/dates';

it('reads back the dates it stores, whatever the year', () => {
  for (const date of ['2026-12-15', '1900-01-01', '0050-02-03']) {
    expect(storedDate(parseDate(date)!)).toBe(date);
  }
});

it('shows anything that is not a date as it is', () => {
  expect(parseDate('soon')).toBeUndefined();
  expect(parseDate('2026-02-31')).toBeUndefined();
  expect(dateLabel('soon')).toBe('soon');
});
