import type { PageDocument } from '@texivora/kernel';
import { Effect } from 'effect';
import { expect, it } from 'vite-plus/test';
import { checkedSettings } from '../src/services/page-settings';

function pageWith(settings: PageDocument['settings']) {
  return { settings } as PageDocument;
}

it('keeps what a plugin that is gone has set, whoever saves the page', () => {
  const before = pageWith({ gone: { note: 'Kept' } });

  for (const settings of [undefined, { gone: { note: 'Changed' } }]) {
    expect(
      Effect.runSync(checkedSettings(pageWith(settings), before)).settings,
    ).toEqual({ gone: { note: 'Kept' } });
  }
});
