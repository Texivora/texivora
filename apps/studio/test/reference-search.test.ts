import { describe, expect, it } from 'vite-plus/test';
import { offeredItems } from '../src/routes/_studio/projects/$projectId/data/-utils/reference-search';

const loaded = { data: { items: ['Ada'] }, isPlaceholderData: false };

describe('reference search', () => {
  it('offers the results of what is typed', () => {
    expect(offeredItems(' ada ', 'ada', loaded)).toEqual(['Ada']);
  });

  it('offers nothing while the typing pause holds back a new search', () => {
    expect(offeredItems('grace', 'ada', loaded)).toEqual([]);
  });

  it('offers nothing while a new search loads with the last results in place', () => {
    expect(
      offeredItems('grace', 'grace', { ...loaded, isPlaceholderData: true }),
    ).toEqual([]);
  });

  it('offers nothing before the first results arrive', () => {
    expect(
      offeredItems('', '', { data: undefined, isPlaceholderData: false }),
    ).toEqual([]);
  });
});
