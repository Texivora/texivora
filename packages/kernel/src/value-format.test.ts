import { describe, expect, it } from 'vite-plus/test';
import { formatValue } from './value-format';

describe('formatValue', () => {
  it('shows text, numbers and yes or no as they are by default', () => {
    expect(formatValue('Hello', 'text')).toBe('Hello');
    expect(formatValue(1234.5, 'number')).toBe('1234.5');
    expect(formatValue(true, 'boolean')).toBe('Yes');
    expect(formatValue(false, 'boolean')).toBe('No');
  });

  it('formats dates and moments in one time zone', () => {
    expect(formatValue('2026-03-04', 'date')).toBe('2026-03-04');
    expect(formatValue('2026-03-04', 'date', { date: 'medium' })).toBe(
      'Mar 4, 2026',
    );
    expect(formatValue('2026-03-04', 'date', { date: 'long' })).toBe(
      'March 4, 2026',
    );
    expect(formatValue('2026-03-04', 'date', { date: 'short' })).toBe('3/4/26');
    const moment = Date.UTC(2026, 2, 4, 23, 30);
    expect(formatValue(moment, 'datetime')).toBe('Mar 4, 2026');
    expect(formatValue(moment, 'datetime', { date: 'iso' })).toBe('2026-03-04');
    // Queries write moments as text.
    const written = '2026-03-04T23:30:00.000Z';
    expect(formatValue(written, 'datetime')).toBe('Mar 4, 2026');
    expect(formatValue(written, 'datetime', { date: 'long' })).toBe(
      'March 4, 2026',
    );
    expect(formatValue('2026-03-04 23:30:00', 'datetime')).toBe('Mar 4, 2026');
    // A date option leaves values that are not dates alone.
    expect(formatValue('soon', 'text', { date: 'long' })).toBe('soon');
  });

  it('rounds and groups numbers', () => {
    expect(formatValue(1234.567, 'number', { decimals: 2 })).toBe('1234.57');
    expect(formatValue(1234.5, 'number', { grouping: true })).toBe('1,234.5');
    expect(formatValue(3, 'number', { decimals: 1, grouping: true })).toBe(
      '3.0',
    );
  });

  it('changes case and shortens long text', () => {
    expect(formatValue('hello there', 'text', { case: 'upper' })).toBe(
      'HELLO THERE',
    );
    expect(formatValue('hello there', 'text', { case: 'title' })).toBe(
      'Hello There',
    );
    expect(formatValue('HELLO THERE', 'text', { case: 'sentence' })).toBe(
      'Hello there',
    );
    expect(formatValue('hello there', 'text', { truncate: 6 })).toBe('hello…');
    expect(formatValue('hi', 'text', { truncate: 6 })).toBe('hi');
  });

  it('shows the empty text for missing values', () => {
    expect(formatValue(null, 'text')).toBe('');
    expect(formatValue(null, 'text', { empty: 'None yet' })).toBe('None yet');
    expect(formatValue('', 'text', { empty: 'None yet' })).toBe('None yet');
  });
});
