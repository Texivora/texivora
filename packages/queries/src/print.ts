import { quoteText } from './names';
import type {
  BinaryOperator,
  ColumnReference,
  Expression,
  Ordering,
  QueryValue,
  Select,
  Source,
  UnaryOperator,
} from './tree';

/** A select being written, inside the selects around it. */
export type Frame = { select: Select; parent: Frame | null };

/** Where an output reference is written. */
export type OutputPlace = 'order' | 'group' | 'having';

/**
 * How names are written. Studio writes collections and fields by name;
 * compiling writes them as the names its own tables give them.
 */
export type Naming = {
  source: (source: Source, frame: Frame) => string;
  column: (reference: ColumnReference, frame: Frame) => string;
  columns: (frame: Frame) => string;
  output: (index: number, place: OutputPlace, frame: Frame) => string;
  parameter: (name: string) => string;
  limit: (frame: Frame) => string;
};

const conditions = new Set<BinaryOperator>(['and', 'or']);
const comparisons = new Set<BinaryOperator>([
  '=',
  '!=',
  'is',
  'is not',
  'like',
  'not like',
  'glob',
  '<',
  '<=',
  '>',
  '>=',
]);
const values = new Set<BinaryOperator>(['+', '-', '*', '/', '%', '||']);
const products = new Set<BinaryOperator>(['*', '/', '%']);

function isComparison(expression: Expression) {
  return (
    (expression.type === 'binary' && comparisons.has(expression.operator)) ||
    expression.type === 'in' ||
    expression.type === 'in-query' ||
    expression.type === 'between'
  );
}

/**
 * Whether a part of a binary expression reads the same without
 * parentheses, both to SQLite and to the parser, which groups AND with OR
 * and some comparisons from left to right. Only these plain cases go
 * without: a chain of one operator, comparisons joined by AND or OR,
 * values compared, and products added.
 */
function standsAlone(
  parent: BinaryOperator,
  child: Expression,
  side: 'left' | 'right',
) {
  if (child.type === 'unary') {
    return child.operator !== 'not' || conditions.has(parent);
  }

  if (isComparison(child)) {
    return conditions.has(parent);
  }

  if (child.type !== 'binary') {
    return true;
  }

  if (child.operator === parent && side === 'left') {
    return !comparisons.has(parent);
  }

  if (comparisons.has(parent)) {
    return values.has(child.operator);
  }

  return (parent === '+' || parent === '-') && products.has(child.operator);
}

/** A value as SQL writes it. */
export function printValue(value: QueryValue) {
  if (value === null) {
    return 'NULL';
  }

  if (typeof value === 'boolean') {
    return value ? 'TRUE' : 'FALSE';
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('A query value must be a finite number.');
    }

    return String(value);
  }

  return quoteText(value);
}

/** A writer of selects and expressions with the names `naming` gives. */
export function createPrinter(naming: Naming) {
  // Operands of NOT, IN and BETWEEN are wrapped unless they stand alone, so
  // no reader can take them apart differently.
  function operand(expression: Expression, frame: Frame) {
    const text = printExpression(expression, frame);
    const alone =
      expression.type !== 'binary' &&
      expression.type !== 'unary' &&
      !isComparison(expression);

    return alone ? text : `(${text})`;
  }

  function side(
    parent: BinaryOperator,
    expression: Expression,
    which: 'left' | 'right',
    frame: Frame,
  ) {
    const text = printExpression(expression, frame);

    return standsAlone(parent, expression, which) ? text : `(${text})`;
  }

  function printBinary(
    operator: BinaryOperator,
    left: Expression,
    right: Expression,
    frame: Frame,
  ) {
    return `${side(operator, left, 'left', frame)} ${operator.toUpperCase()} ${side(operator, right, 'right', frame)}`;
  }

  function printUnary(
    operator: UnaryOperator,
    value: Expression,
    frame: Frame,
  ) {
    const text = operand(value, frame);

    if (operator === 'not') {
      return `NOT ${text}`;
    }

    // `--` would start a comment, so a negative operand is wrapped.
    return text.startsWith('-') ? `${operator}(${text})` : `${operator}${text}`;
  }

  function printExpression(expression: Expression, frame: Frame): string {
    switch (expression.type) {
      case 'column':
        return naming.column(expression, frame);
      case 'output':
        return naming.output(expression.index, 'having', frame);
      case 'value':
        return expression.real
          ? `${printValue(expression.value)}.0`
          : printValue(expression.value);
      case 'parameter':
        return naming.parameter(expression.name);
      case 'current':
        return `CURRENT_${expression.value.toUpperCase()}`;
      case 'unary':
        return printUnary(expression.operator, expression.operand, frame);
      case 'binary':
        return printBinary(
          expression.operator,
          expression.left,
          expression.right,
          frame,
        );
      case 'in':
        return `${operand(expression.operand, frame)} ${expression.negated ? 'NOT IN' : 'IN'} (${expression.values.map((value) => printExpression(value, frame)).join(', ')})`;
      case 'in-query':
        return `${operand(expression.operand, frame)} ${expression.negated ? 'NOT IN' : 'IN'} (${printSelect(expression.query, frame)})`;
      case 'between':
        return `${operand(expression.operand, frame)} ${expression.negated ? 'NOT BETWEEN' : 'BETWEEN'} ${operand(expression.low, frame)} AND ${operand(expression.high, frame)}`;
      case 'function':
        return `${expression.name}(${expression.distinct ? 'DISTINCT ' : ''}${expression.args.map((argument) => printExpression(argument, frame)).join(', ')})`;
      case 'count-all':
        return 'count(*)';
      case 'case':
        return [
          'CASE',
          ...(expression.operand ? [operand(expression.operand, frame)] : []),
          ...expression.branches.map(
            (branch) =>
              `WHEN ${printExpression(branch.when, frame)} THEN ${printExpression(branch.result, frame)}`,
          ),
          ...(expression.otherwise
            ? [`ELSE ${printExpression(expression.otherwise, frame)}`]
            : []),
          'END',
        ].join(' ');
      case 'cast':
        return `CAST(${printExpression(expression.operand, frame)} AS ${expression.as.toUpperCase()})`;
      case 'exists':
        return `${expression.negated ? 'NOT EXISTS' : 'EXISTS'} (${printSelect(expression.query, frame)})`;
      case 'subquery':
        return `(${printSelect(expression.query, frame)})`;
    }
  }

  function printOrdering(ordering: Ordering, frame: Frame) {
    const text =
      ordering.expression.type === 'output'
        ? naming.output(ordering.expression.index, 'order', frame)
        : printExpression(ordering.expression, frame);

    return ordering.direction === 'desc' ? `${text} DESC` : text;
  }

  function printGrouping(expression: Expression, frame: Frame) {
    return expression.type === 'output'
      ? naming.output(expression.index, 'group', frame)
      : printExpression(expression, frame);
  }

  function printSelect(select: Select, parent: Frame | null = null): string {
    const frame: Frame = { select, parent };
    const parts = [
      `SELECT ${select.distinct ? 'DISTINCT ' : ''}${naming.columns(frame)}`,
    ];

    if (select.from) {
      // The parser reads CROSS JOIN as a name, so a cross join is a comma.
      const from = select.from.joins.reduce(
        (written, join) => {
          const source = naming.source(join.source, frame);

          if (join.type === 'cross') {
            return `${written}, ${source}`;
          }

          const keyword = join.type === 'left' ? 'LEFT JOIN' : 'JOIN';
          const on = join.on ? ` ON ${printExpression(join.on, frame)}` : '';

          return `${written} ${keyword} ${source}${on}`;
        },
        `FROM ${naming.source(select.from.source, frame)}`,
      );

      parts.push(from);
    }

    if (select.where) {
      parts.push(`WHERE ${printExpression(select.where, frame)}`);
    }

    if (select.groupBy.length > 0) {
      parts.push(
        `GROUP BY ${select.groupBy.map((expression) => printGrouping(expression, frame)).join(', ')}`,
      );
    }

    if (select.having) {
      parts.push(`HAVING ${printExpression(select.having, frame)}`);
    }

    if (select.orderBy.length > 0) {
      parts.push(
        `ORDER BY ${select.orderBy.map((ordering) => printOrdering(ordering, frame)).join(', ')}`,
      );
    }

    const limit = naming.limit(frame);

    if (limit) {
      parts.push(limit);
    }

    return parts.join(' ');
  }

  return { printSelect, printExpression };
}
