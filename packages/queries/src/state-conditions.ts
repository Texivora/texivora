import {
  type StateCondition,
  type StateExpression,
  stateConditionTree,
  variableKey,
} from '@texivora/kernel';
import type { QueryCollection } from './collections';
import { quoteName } from './names';

export type ConditionVariable = {
  id: string;
  name: string;
  columns: readonly { key: string; name: string }[];
};

/** Virtual schemas use only the variable's returned columns, including computed ones. */
export function stateConditionVariables(
  variables: readonly ConditionVariable[],
): QueryCollection[] {
  return variables.map((variable) => ({
    id: variable.id,
    name: variable.name,
    slug: variableKey(variable.name),
    fields: variable.columns.map((column) => ({
      id: column.key,
      name:
        variable.columns.filter(
          (other) => other.name.toLowerCase() === column.name.toLowerCase(),
        ).length === 1
          ? column.name
          : column.key,
      type: 'text',
      required: false,
    })),
  }));
}

/** Conditions keep stable IDs while their editable SQL uses current names. */
export function printStateCondition(
  condition: StateCondition,
  variables: readonly QueryCollection[],
) {
  return printExpression(stateConditionTree(condition), variables);
}

function printExpression(
  condition: StateExpression,
  variables: readonly QueryCollection[],
): string {
  switch (condition.type) {
    case 'value':
      return condition.value === null
        ? 'NULL'
        : typeof condition.value === 'string'
          ? `'${condition.value.replaceAll("'", "''")}'`
          : String(condition.value);

    case 'column': {
      const variable = variables.find((item) => item.id === condition.source);
      const column = variable?.fields.find(
        (item) => item.id === condition.column,
      );

      return `${quoteName(variable?.slug ?? condition.source)}.${quoteName(column?.name ?? condition.column)}`;
    }

    case 'current':
      return `CURRENT_${condition.value.toUpperCase()}`;
    case 'call':
      return `${condition.name}(${condition.arguments.map((argument) => printExpression(argument, variables)).join(', ')})`;
    case 'unary':
      return `(${condition.operator.toUpperCase()} ${printExpression(condition.operand, variables)})`;
    case 'binary':
      return `(${printExpression(condition.left, variables)} ${condition.operator.toUpperCase()} ${printExpression(condition.right, variables)})`;
  }
}
