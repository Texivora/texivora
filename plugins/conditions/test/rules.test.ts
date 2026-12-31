import type { SourceCell } from '@texivora/editor-plugin';
import { describe, expect, it } from 'vite-plus/test';
import { missingIn, newDraft, savedDraft } from '../src/draft';
import {
  type Check,
  type ConditionSettings,
  decide,
  givenInputs,
} from '../src/rules';

function text(value: string | number | null, type = 'text'): SourceCell {
  return { value, type };
}

/** Whether one check is true for a value. */
function holds(check: Omit<Check, 'input'>, value: SourceCell | undefined) {
  const inputs: Record<string, SourceCell | undefined> = {
    value,
    yes: text('yes'),
  };

  return (
    decide(
      {
        rules: [
          { join: 'and', checks: [{ ...check, input: 'value' }], gives: 'yes' },
        ],
        otherwise: null,
      },
      (name) => inputs[name],
    ) !== undefined
  );
}

describe('conditions', () => {
  it('give what the first true rule says, and otherwise the last', () => {
    const settings: ConditionSettings = {
      rules: [
        {
          join: 'and',
          checks: [{ input: 'picture', is: 'notEmpty' }],
          gives: 'picture',
        },
        {
          join: 'or',
          checks: [
            { input: 'link', is: 'contains', than: 'example.com' },
            { input: 'link', is: 'contains', than: 'example.org' },
          ],
          gives: 'preview',
        },
      ],
      otherwise: null,
    };
    const give = (inputs: Record<string, SourceCell>) =>
      decide(settings, (name) => inputs[name])?.value;
    const preview = text('preview', 'image');
    const link = (url: string) =>
      text(JSON.stringify({ type: 'openUrl', url }), 'link');

    expect(
      give({
        picture: text('own', 'image'),
        link: link('https://example.org'),
        preview,
      }),
    ).toBe('own');
    expect(
      give({
        picture: text(null, 'image'),
        link: link('https://example.org'),
        preview,
      }),
    ).toBe('preview');
    expect(give({ link: link('https://other.test'), preview })).toBeUndefined();
  });

  it.each([
    [{ is: 'empty' }, undefined, true],
    [{ is: 'empty' }, text(''), true],
    [{ is: 'empty' }, text(0, 'number'), false],
    [{ is: 'equal', than: 'news' }, text('News'), true],
    [{ is: 'equal', than: '1.0' }, text(1, 'number'), true],
    [{ is: 'notEqual', than: 'news' }, undefined, true],
    // As numbers, not as words.
    [{ is: 'more', than: '9' }, text(10, 'number'), true],
    [{ is: 'more', than: '2026-01-31' }, text('2026-02-01', 'date'), true],
    [{ is: 'less', than: '5' }, undefined, false],
    [{ is: 'contains', than: '' }, text('anything'), false],
  ] as const)('checks %o of %o', (check, value, expected) => {
    expect(holds(check, value)).toBe(expected);
  });
});

it('waits for what a rule compares with, and says what it can show', () => {
  const draft = newDraft({ variable: 'a', column: 'stock' });
  const [rule] = draft.rules;
  const compared = {
    ...draft,
    rules: [
      { ...rule!, checks: [{ ...rule!.checks[0]!, is: 'contains' as const }] },
    ],
  };

  expect(missingIn(draft)).toBeUndefined();
  expect(missingIn(compared)).toMatch(/compares with/);

  const { settings } = savedDraft({
    ...draft,
    rules: [
      ...draft.rules,
      { ...rule!, gives: { kind: 'own', from: { value: 'Back soon' } } },
    ],
  });
  expect(givenInputs(settings)).toEqual(['value1', 'value2']);
});
