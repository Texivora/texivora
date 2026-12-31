import type { SourceInputs, SourceValue } from '@texivora/editor-plugin';
import {
  type Comparison,
  type ConditionSettings,
  comparesWith,
  conditionSettings,
} from './rules';

/** What a rule shows, as someone is choosing it. */
export type DraftResult =
  | { kind: 'data'; from?: SourceValue | undefined }
  | { kind: 'own'; from?: SourceValue | undefined }
  | { kind: 'nothing' };

export type DraftCheck = {
  id: string;
  of?: SourceValue | undefined;
  is: Comparison;
  than: string;
};

export type DraftRule = {
  id: string;
  join: 'and' | 'or';
  checks: DraftCheck[];
  gives: DraftResult;
};

export type Draft = { rules: DraftRule[]; otherwise: DraftResult };

export function newCheck(of?: SourceValue): DraftCheck {
  return { id: crypto.randomUUID(), of, is: 'notEmpty', than: '' };
}

/** A rule to fill in, or one that shows a value if there is one. */
export function newRule(from?: SourceValue): DraftRule {
  return {
    id: crypto.randomUUID(),
    join: 'and',
    checks: [newCheck(from)],
    gives: { kind: 'data', from },
  };
}

function resultOf(name: string | null, inputs: SourceInputs): DraftResult {
  if (name === null) {
    return { kind: 'nothing' };
  }

  const from = inputs[name];

  return { kind: from && 'value' in from ? 'own' : 'data', from };
}

/** A first rule, about a value if there is one, and nothing without it. */
export function newDraft(from?: SourceValue): Draft {
  return { rules: [newRule(from)], otherwise: { kind: 'nothing' } };
}

/** What the page has, to be changed, or a rule to fill in. */
export function draftOf(settings: unknown, inputs: SourceInputs): Draft {
  const saved = conditionSettings.safeParse(settings);

  if (!saved.success) {
    return newDraft();
  }

  return {
    rules: saved.data.rules.map(({ join, checks, gives }) => ({
      id: crypto.randomUUID(),
      join,
      checks: checks.map(({ input, is, than = '' }) => ({
        id: crypto.randomUUID(),
        of: inputs[input],
        is,
        than,
      })),
      gives: resultOf(gives, inputs),
    })),
    otherwise: resultOf(saved.data.otherwise, inputs),
  };
}

/** What is left to choose before the page can have it. */
export function missingIn({ rules, otherwise }: Draft) {
  if (rules.some(({ checks }) => checks.some(({ of }) => !of))) {
    return 'Choose the value that each rule looks at.';
  }

  if (
    rules.some(({ checks }) =>
      checks.some(({ is, than }) => comparesWith(is) && !than.trim()),
    )
  ) {
    return 'Enter what each rule compares with.';
  }

  return [...rules.map(({ gives }) => gives), otherwise].some(
    (result) => result.kind !== 'nothing' && !result.from,
  )
    ? 'Choose what each rule shows.'
    : undefined;
}

/** A finished draft as it is saved, with a name for every value it uses. */
export function savedDraft({ rules, otherwise }: Draft) {
  const names = new Map<string, string>();
  const inputs: Record<string, SourceValue> = {};

  function nameOf(value: SourceValue) {
    const key = JSON.stringify(value);
    const name = names.get(key) ?? `value${names.size + 1}`;
    names.set(key, name);
    inputs[name] = value;

    return name;
  }

  const given = (result: DraftResult) =>
    result.kind === 'nothing' || !result.from ? null : nameOf(result.from);
  const settings: ConditionSettings = {
    rules: rules.map(({ join, checks, gives }) => ({
      join,
      checks: checks.flatMap(({ of, is, than }) =>
        of
          ? [{ input: nameOf(of), is, ...(comparesWith(is) && { than }) }]
          : [],
      ),
      gives: given(gives),
    })),
    otherwise: given(otherwise),
  };

  return { inputs, settings };
}
