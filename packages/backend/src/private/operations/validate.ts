import { z } from 'zod';
import { InvalidOperatorError } from '../../errors';
import type { OperationAction, OperationCategory } from './calls';
import { operations } from './index';

const categorySchema = z.enum(Object.keys(operations));

/** Throws if the operations have no such category. */
export function parseOperationCategory<Category extends OperationCategory>(
  category: Category,
) {
  if (!categorySchema.safeParse(category).success) {
    throw new InvalidOperatorError({ operator: category });
  }

  return category;
}

/** Throws if the category has no such action. */
export function parseOperationAction<
  Category extends OperationCategory,
  Action extends OperationAction<Category>,
>(category: Category, action: Action) {
  const actionSchema = z.enum(
    Object.keys(operations[parseOperationCategory(category)]),
  );

  if (!actionSchema.safeParse(action).success) {
    throw new InvalidOperatorError({
      operator: `${category}.${String(action)}`,
    });
  }

  return action;
}
