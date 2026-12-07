import { expect, expectTypeOf, it } from 'vite-plus/test';
import { InvalidOperatorError } from '../src/errors';
import { registerOperations } from '../src/operations/register';
import {
  type Operation,
  operationSchema,
  parseOperation,
} from '../src/operations/schema';
import { define } from '../src/private/operations/define';
import {
  parseOperationAction,
  parseOperationCategory,
} from '../src/private/operations/validate';

it('returns a typed tuple of names', () => {
  const note = registerOperations('note', 'read', 'save');

  expect(note).toEqual(['note.read', 'note.save']);
  expectTypeOf(note).toEqualTypeOf<readonly ['note.read', 'note.save']>();
});

it('accepts registered operations only', () => {
  expect(parseOperation('workspace.save')).toBe('workspace.save');
  expect(operationSchema.safeParse('workspace.publish').success).toBe(false);
  expectTypeOf<'workspace.publish'>().not.toExtend<Operation>();
  expect(() => parseOperation('workspace.publish' as never)).toThrow(
    '"workspace.publish" is not a registered operation.',
  );
});

it('refuses to define an unregistered operation', () => {
  for (const build of [define.member, define.anonymous]) {
    expect(() => build('workspace.publish' as never)).toThrow(
      InvalidOperatorError,
    );
  }
});

it('checks a category and its actions', () => {
  expect(parseOperationCategory('workspaces')).toBe('workspaces');
  expect(parseOperationAction('workspaces', 'save')).toBe('save');

  // An action of another category, and names every object inherits.
  for (const action of ['accept', 'toString', 'constructor']) {
    expect(() => parseOperationAction('workspaces', action as never)).toThrow(
      InvalidOperatorError,
    );
  }

  for (const category of ['unregistered', 'toString']) {
    expect(() => parseOperationCategory(category as never)).toThrow(
      InvalidOperatorError,
    );
  }
});
