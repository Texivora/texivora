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

it('refuses settings that are too long together with those that stay', () => {
  const before = pageWith({ gone: { note: 'a'.repeat(19_990) } });

  expect(() =>
    Effect.runSync(
      checkedSettings(pageWith({ seo: { title: 'Home' } }), before),
    ),
  ).toThrow('The input is invalid.');
});
