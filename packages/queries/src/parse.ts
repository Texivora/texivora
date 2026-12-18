import { type StateCondition, stateConditionFromTree } from '@texivora/kernel';
import sqlite from 'node-sql-parser/build/sqlite.js';
import {
  collectionColumns,
  findCollection,
  type QueryCollection,
} from './collections';
import { createDisplay, type SourceColumn } from './display';
import { findFunction, isFunctionName } from './functions';
import type {
  BinaryOperator,
  CastType,
  ColumnReference,
  Expression,
  Join,
  JoinType,
  Ordering,
  Query,
  ResultColumn,
  Select,
  Source,
} from './tree';

/** Something wrong with a query, and where in its text it is. */
export type QueryProblem = { message: string; from: number; to: number };

export type ParsedQuery =
  | { query: Query; problem: null }
  | { query: null; problem: QueryProblem };

/** The longest query text, in characters. */
export const maximumQueryLength = 20_000;
const maximumParts = 2_000;
const maximumDepth = 40;
const maximumSources = 16;
const maximumParameters = 20;
const maximumTextValue = 10_000;
const maximumName = 64;

// The parser's nodes, read field by field and never trusted to be whole.
type Node = Record<string, unknown>;
type Place =
  | 'columns'
  | 'on'
  | 'where'
  | 'group'
  | 'having'
  | 'order'
  | 'limit';
type ScopedSource = {
  source: Source;
  names: string[];
  columns: SourceColumn[];
};
type Scope = { sources: ScopedSource[]; parent: Scope | null };
type Reader = {
  collections: readonly QueryCollection[];
  nextKey: number;
  parts: number;
  sources: number;
  parameters: Set<string>;
};
type Context = {
  reader: Reader;
  scope: Scope;
  place: Place;
  // Names given with AS, by the position of their column in the result.
  outputs: (string | null)[];
  inAggregate: boolean;
  depth: number;
};
type Located = string | { start: number; end: number } | null;

const parser = new sqlite.Parser();
const parserOptions = {
  database: 'sqlite',
  parseOptions: { includeLocations: true },
};

/** A condition's variables described as virtual collections, never database tables. */
export function parseStateCondition(
  source: string,
  variables: readonly QueryCollection[],
): { condition: StateCondition | null; problem: QueryProblem | null } {
  if (!source.trim() || source.length > 4000) {
    return {
      condition: null,
      problem: {
        message: 'Write a condition using 1 to 4,000 characters.',
        from: 0,
        to: source.length,
      },
    };
  }

  try {
    const ast: unknown = parser.astify(
      `SELECT 1 WHERE (${source})`,
      parserOptions,
    );

    if (
      !isNode(ast) ||
      ast.type !== 'select' ||
      !isNode(ast.where) ||
      ast.from ||
      ast.groupby ||
      ast.having ||
      ast.orderby ||
      ast.limit ||
      ast._next ||
      nodes(ast.columns).length !== 1
    ) {
      return {
        condition: null,
        problem: {
          message: 'Write one condition, without queries or extra SQL clauses.',
          from: 0,
          to: source.length,
        },
      };
    }

    const scope: Scope = {
      parent: null,
      sources: variables.map((variable) => ({
        source: {
          type: 'collection',
          collectionId: variable.id,
          key: variable.id,
          alias: null,
        },
        names: [variable.slug.toLowerCase()],
        columns: variable.fields.map((field) => ({
          id: field.id,
          name: field.name,
        })),
      })),
    };
    const expression = readExpression(ast.where, {
      reader: {
        collections: variables,
        nextKey: 0,
        parts: 0,
        sources: 0,
        parameters: new Set(),
      },
      scope,
      place: 'where',
      outputs: [],
      inAggregate: false,
      depth: 0,
    });
    const checked = stateConditionFromTree(conditionExpression(expression));

    return checked.success
      ? { condition: checked.data, problem: null }
      : {
          condition: null,
          problem: {
            message:
              'Use comparisons, AND, OR, NOT, LIKE, null checks, lower(), upper(), length() or date() over variables.',
            from: 0,
            to: source.length,
          },
        };
  } catch (cause) {
    return {
      condition: null,
      problem: {
        message:
          cause instanceof Refusal
            ? cause.message
            : 'Write a single SQL condition over the available variables.',
        from: 0,
        to: source.length,
      },
    };
  }
}

function conditionExpression(expression: Expression): unknown {
  switch (expression.type) {
    case 'function':
      return {
        type: 'call',
        name: expression.name,
        arguments: expression.distinct
          ? []
          : expression.args.map(conditionExpression),
      };
    case 'binary':
      return {
        ...expression,
        left: conditionExpression(expression.left),
        right: conditionExpression(expression.right),
      };
    case 'unary':
      return {
        ...expression,
        operand: conditionExpression(expression.operand),
      };
    default:
      return expression;
  }
}

const binaryOperators: Record<string, BinaryOperator> = {
  OR: 'or',
  AND: 'and',
  '=': '=',
  '==': '=',
  '!=': '!=',
  '<>': '!=',
  '<': '<',
  '<=': '<=',
  '>': '>',
  '>=': '>=',
  IS: 'is',
  'IS NOT': 'is not',
  LIKE: 'like',
  'NOT LIKE': 'not like',
  GLOB: 'glob',
  '+': '+',
  '-': '-',
  '*': '*',
  '/': '/',
  '%': '%',
  '||': '||',
};
const castTypes: Record<string, CastType> = {
  TEXT: 'text',
  INTEGER: 'integer',
  INT: 'integer',
  REAL: 'real',
  FLOAT: 'real',
  DOUBLE: 'real',
  NUMERIC: 'numeric',
};
const currentValues = {
  CURRENT_DATE: 'date',
  CURRENT_TIME: 'time',
  CURRENT_TIMESTAMP: 'timestamp',
} as const;
// How tightly SQLite binds each operator, loosest first.
const levels: Record<string, number> = {
  OR: 1,
  AND: 2,
  '=': 4,
  '==': 4,
  '!=': 4,
  '<>': 4,
  IS: 4,
  'IS NOT': 4,
  IN: 4,
  'NOT IN': 4,
  LIKE: 4,
  'NOT LIKE': 4,
  GLOB: 4,
  BETWEEN: 4,
  'NOT BETWEEN': 4,
  '<': 5,
  '<=': 5,
  '>': 5,
  '>=': 5,
  '+': 7,
  '-': 7,
  '*': 8,
  '/': 8,
  '%': 8,
  '||': 9,
};
const aggregatePlaces = new Set<Place>(['columns', 'having', 'order']);
const parameterName = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

class Refusal extends Error {
  constructor(
    message: string,
    readonly at: Located,
  ) {
    super(message);
  }
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nodes(value: unknown): Node[] {
  return Array.isArray(value) ? value.filter(isNode) : [];
}

function text(value: unknown) {
  return typeof value === 'string' ? value : null;
}

function refuse(message: string, at: Located = null): never {
  throw new Refusal(message, at);
}

function locationOf(node: Node): Located {
  const loc = node.loc;

  if (!isNode(loc) || !isNode(loc.start) || !isNode(loc.end)) {
    return null;
  }

  const start = loc.start.offset;
  const end = loc.end.offset;

  return typeof start === 'number' && typeof end === 'number'
    ? { start, end }
    : null;
}

// Where a name first appears in the text, quoted or not, to mark it.
function locate(source: string, at: Located) {
  const whole = { from: 0, to: source.length };

  if (at === null) {
    return whole;
  }

  if (typeof at !== 'string') {
    return { from: at.start, to: at.end };
  }

  const escaped = at.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const found = new RegExp(
    `"${escaped}"|\`${escaped}\`|'${escaped}'|(?<![\\w"])${escaped}(?![\\w"])`,
    'i',
  ).exec(source);

  return found
    ? { from: found.index, to: found.index + found[0].length }
    : whole;
}

function parseError(source: string, cause: unknown): QueryProblem {
  const location =
    isNode(cause) && isNode(cause.location) ? cause.location : null;
  const start =
    location &&
    isNode(location.start) &&
    typeof location.start.offset === 'number'
      ? location.start.offset
      : source.length;
  const near = source.slice(start).match(/^\S{1,24}/)?.[0];

  return {
    message: near
      ? `Check the SQL near “${near}”.`
      : 'The query ends before it is finished.',
    from: start,
    to: start + (near?.length ?? 0),
  };
}

function nextKey(reader: Reader) {
  reader.nextKey += 1;

  return `s${reader.nextKey}`;
}

function findColumn(scoped: ScopedSource, name: string) {
  const wanted = name.toLowerCase();

  return scoped.columns.find((column) => column.name.toLowerCase() === wanted);
}

function shownName(scoped: ScopedSource) {
  return scoped.names[0] ?? scoped.source.key;
}

function reference(
  scoped: ScopedSource,
  column: SourceColumn,
): ColumnReference {
  return { type: 'column', source: scoped.source.key, column: column.id };
}

function findOutput(context: Context, name: string): Expression | null {
  const wanted = name.toLowerCase();
  const index = context.outputs.findIndex(
    (alias) => alias !== null && alias.toLowerCase() === wanted,
  );

  return index === -1 ? null : { type: 'output', index };
}

function resolveQualified(context: Context, table: string, column: string) {
  const wanted = table.toLowerCase();

  for (let scope: Scope | null = context.scope; scope; scope = scope.parent) {
    const scoped = scope.sources.find((candidate) =>
      candidate.names.includes(wanted),
    );

    if (scoped) {
      const found = findColumn(scoped, column);

      if (!found) {
        return refuse(
          `${shownName(scoped)} has no column named ${column}.`,
          column,
        );
      }

      return reference(scoped, found);
    }
  }

  return refuse(`This query has no collection called ${table}.`, table);
}

function resolveName(
  context: Context,
  name: string,
  quoted: boolean,
): Expression {
  const output = findOutput(context, name);

  // ORDER BY means a result column's name before a source's column.
  if (context.place === 'order' && output) {
    return output;
  }

  for (let scope: Scope | null = context.scope; scope; scope = scope.parent) {
    const matches = scope.sources.flatMap((scoped) => {
      const column = findColumn(scoped, name);

      return column ? [{ scoped, column }] : [];
    });
    const [first, second] = matches;

    if (first && second) {
      return refuse(
        `${name} is a column of ${shownName(first.scoped)} and ${shownName(second.scoped)}. Say which, as in ${shownName(first.scoped)}.${name}.`,
        name,
      );
    }

    if (first) {
      return reference(first.scoped, first.column);
    }
  }

  if ((context.place === 'group' || context.place === 'having') && output) {
    return output;
  }

  return refuse(
    quoted
      ? `No column is named “${name}”. Write text in single quotes, as '${name}'.`
      : `No column is named ${name}.`,
    name,
  );
}

function readNumber(node: Node): Expression {
  const value = Number(node.value);

  if (
    !Number.isFinite(value) ||
    (Number.isInteger(value) && !Number.isSafeInteger(value))
  ) {
    return refuse('Numbers in a query must be smaller.', String(node.value));
  }

  // The parser gives integers as numbers and keeps a real's spelling, such
  // as `2.0` or `1e3`, which SQLite reads as real even when it is whole.
  const real =
    typeof node.value === 'string' &&
    (node.type === 'number' || /[.e]/i.test(node.value));

  return real && Number.isInteger(value)
    ? { type: 'value', value, real: true }
    : { type: 'value', value };
}

// The parser keeps text as written, so a quote doubled to escape it is
// read back to one.
function readText(node: Node) {
  const value = (text(node.value) ?? '').replaceAll("''", "'");

  if (value.length > maximumTextValue) {
    return refuse(
      `Text in a query must be ${maximumTextValue} characters or fewer.`,
    );
  }

  if (value.includes('\0')) {
    return refuse('Text in a query cannot hold a null character.');
  }

  return value;
}

function subqueryOf(node: Node) {
  return isNode(node.ast) ? node.ast : null;
}

function expressionList(node: unknown) {
  return isNode(node) && node.type === 'expr_list' ? nodes(node.value) : null;
}

function within(context: Context, changes: Partial<Context>): Context {
  return { ...context, ...changes };
}

// `NOT EXISTS` is kept as one, however it was written.
function negation(operand: Expression): Expression {
  if (operand.type === 'exists') {
    return { ...operand, negated: !operand.negated };
  }

  return { type: 'unary', operator: 'not', operand };
}

function readFunction(node: Node, context: Context): Expression {
  const nameParts = isNode(node.name) ? nodes(node.name.name) : [];
  const [part] = nameParts;
  const name = part ? text(part.value) : null;

  if (!name || nameParts.length !== 1) {
    return refuse('Call functions by their own name.', locationOf(node));
  }

  if (node.over) {
    return refuse('Window functions are not supported.', locationOf(node));
  }

  const upper = name.toUpperCase();

  if (part?.type === 'origin' && upper in currentValues) {
    return {
      type: 'current',
      value: currentValues[upper as keyof typeof currentValues],
    };
  }

  const args = expressionList(node.args) ?? [];

  // The parser reads `NOT (…)` as a call.
  if (upper === 'NOT' && args.length === 1 && args[0]) {
    return negation(readExpression(args[0], context));
  }

  if (upper === 'EXISTS') {
    const query = args[0] ? subqueryOf(args[0]) : null;

    if (!query || args.length !== 1) {
      return refuse('EXISTS takes one query.', locationOf(node));
    }

    return {
      type: 'exists',
      negated: false,
      query: readSelect(query, context.reader, context.scope),
    };
  }

  return readCall(name, args, false, node, context);
}

function readCall(
  name: string,
  args: Node[],
  distinct: boolean,
  node: Node,
  context: Context,
): Expression {
  const definition = findFunction(name, args.length);

  if (!definition) {
    return refuse(
      isFunctionName(name)
        ? `${name.toLowerCase()} does not take ${args.length} arguments.`
        : `Queries cannot use the function ${name}.`,
      locationOf(node) ?? name,
    );
  }

  if (definition.aggregate) {
    if (!aggregatePlaces.has(context.place)) {
      return refuse(
        `${definition.name}() sums up rows, so it goes in the columns, HAVING or ORDER BY.`,
        locationOf(node) ?? name,
      );
    }

    if (context.inAggregate) {
      return refuse(
        `${definition.name}() cannot be inside another summary.`,
        locationOf(node) ?? name,
      );
    }
  }

  const inner = within(context, {
    inAggregate: context.inAggregate || definition.aggregate,
  });

  return {
    type: 'function',
    name: definition.name,
    distinct,
    args: args.map((argument) => readExpression(argument, inner)),
  };
}

function readAggregate(node: Node, context: Context): Expression {
  const name = text(node.name) ?? '';
  const args = isNode(node.args) ? node.args : {};

  if (node.over) {
    return refuse('Window functions are not supported.', name);
  }

  if (args.orderby) {
    return refuse('Summaries cannot order their rows.', name);
  }

  const argument = isNode(args.expr) ? args.expr : null;

  if (argument?.type === 'star') {
    if (name.toUpperCase() !== 'COUNT' || args.distinct) {
      return refuse('Only count(*) takes *.', name);
    }

    if (!aggregatePlaces.has(context.place) || context.inAggregate) {
      return refuse(
        'count(*) sums up rows, so it goes in the columns, HAVING or ORDER BY.',
        'count',
      );
    }

    return { type: 'count-all' };
  }

  return readCall(
    name,
    argument ? [argument] : [],
    args.distinct === 'DISTINCT',
    node,
    context,
  );
}

function levelOf(node: Node) {
  if (node.parentheses || node.type !== 'binary_expr') {
    return null;
  }

  return levels[text(node.operator)?.toUpperCase() ?? ''] ?? null;
}

function isNotCall(node: Node) {
  const [part] = isNode(node.name) ? nodes(node.name.name) : [];

  return (
    !node.parentheses &&
    node.type === 'function' &&
    text(part?.value)?.toUpperCase() === 'NOT'
  );
}

/**
 * Whether the parser grouped an expression as SQLite would. It reads AND
 * and OR, and some comparisons, from left to right as if they bound alike,
 * so `a OR b AND c` would mean `(a OR b) AND c`. Such text has to say with
 * parentheses how it groups.
 */
function groupsAsSqlite(left: Node, right: Node, operator: string) {
  const level = levels[operator];

  if (level === undefined) {
    return true;
  }

  const leftLevel = levelOf(left);
  const rightLevel = levelOf(right);

  return (
    (leftLevel === null || leftLevel >= level) &&
    (rightLevel === null || rightLevel > level) &&
    !(level >= 4 && isNotCall(left))
  );
}

// The parts joined by one AND or OR, however the parser nested them.
function chainOf(node: Node, operator: string): Node[] {
  if (
    node.type !== 'binary_expr' ||
    node.parentheses ||
    text(node.operator)?.toUpperCase() !== operator ||
    !isNode(node.left) ||
    !isNode(node.right)
  ) {
    return [node];
  }

  return [...chainOf(node.left, operator), ...chainOf(node.right, operator)];
}

/**
 * Reads parts joined by AND or OR from left to right. A part that is an
 * unparenthesized OR inside AND means the text groups differently to
 * SQLite than to the parser, so it has to say how with parentheses.
 */
function readChain(
  node: Node,
  operator: 'AND' | 'OR',
  context: Context,
): Expression {
  const parts = [
    ...chainOf(isNode(node.left) ? node.left : node, operator),
    ...chainOf(isNode(node.right) ? node.right : node, operator),
  ];
  const level = levels[operator] ?? 0;

  if (parts.some((part) => (levelOf(part) ?? level + 1) <= level)) {
    return refuse(
      'Add parentheses to show which parts go together, as in a OR (b AND c).',
      operator.toLowerCase(),
    );
  }

  const [first, ...rest] = parts.map((part) => readExpression(part, context));

  return rest.reduce<Expression>(
    (left, right) => ({
      type: 'binary',
      operator: operator === 'AND' ? 'and' : 'or',
      left,
      right,
    }),
    first as Expression,
  );
}

function readBinary(node: Node, context: Context): Expression {
  const operator = text(node.operator)?.toUpperCase() ?? '';
  const left = isNode(node.left) ? node.left : null;
  const right = isNode(node.right) ? node.right : null;

  if (!left || !right) {
    return refuse(`${operator} needs something on each side.`);
  }

  if (operator === 'AND' || operator === 'OR') {
    return readChain(node, operator, context);
  }

  if (!groupsAsSqlite(left, right, operator)) {
    return refuse(
      'Add parentheses to show which parts go together, as in a OR (b AND c).',
      operator.toLowerCase(),
    );
  }

  if (operator === 'IN' || operator === 'NOT IN') {
    const list = expressionList(right) ?? [];
    const [only] = list;
    const query = only && list.length === 1 ? subqueryOf(only) : null;
    const operand = readExpression(left, context);
    const negated = operator === 'NOT IN';

    if (query) {
      return {
        type: 'in-query',
        operand,
        negated,
        query: readSelect(query, context.reader, context.scope),
      };
    }

    if (list.length === 0 || list.length > 100) {
      return refuse('IN takes from 1 to 100 values.', 'in');
    }

    return {
      type: 'in',
      operand,
      negated,
      values: list.map((value) => readExpression(value, context)),
    };
  }

  if (operator === 'BETWEEN' || operator === 'NOT BETWEEN') {
    const [low, high] = expressionList(right) ?? [];

    if (!low || !high) {
      return refuse('BETWEEN takes a low and a high value.', 'between');
    }

    return {
      type: 'between',
      operand: readExpression(left, context),
      negated: operator === 'NOT BETWEEN',
      low: readExpression(low, context),
      high: readExpression(high, context),
    };
  }

  const mapped = binaryOperators[operator];

  if (!mapped || node.escape) {
    return refuse(`Queries cannot use ${operator}.`, operator.toLowerCase());
  }

  return {
    type: 'binary',
    operator: mapped,
    left: readExpression(left, context),
    right: readExpression(right, context),
  };
}

function readUnary(node: Node, context: Context): Expression {
  const operator = text(node.operator)?.toUpperCase() ?? '';
  const operand = isNode(node.expr) ? node.expr : null;

  if (!operand) {
    return refuse(`${operator} needs something after it.`);
  }

  if (operator === 'NOT EXISTS') {
    const query = subqueryOf(operand);

    if (!query) {
      return refuse('NOT EXISTS takes one query.', 'exists');
    }

    return {
      type: 'exists',
      negated: true,
      query: readSelect(query, context.reader, context.scope),
    };
  }

  if (operator !== 'NOT' && operator !== '-' && operator !== '+') {
    return refuse(`Queries cannot use ${operator}.`, operator);
  }

  if (operator === 'NOT') {
    return negation(readExpression(operand, context));
  }

  return {
    type: 'unary',
    operator,
    operand: readExpression(operand, context),
  };
}

function readCase(node: Node, context: Context): Expression {
  const branches = nodes(node.args);
  const otherwise = branches.find((branch) => branch.type === 'else');
  const whens = branches.filter((branch) => branch.type === 'when');

  if (whens.length === 0) {
    return refuse('CASE needs a WHEN.', 'case');
  }

  return {
    type: 'case',
    operand: isNode(node.expr) ? readExpression(node.expr, context) : null,
    branches: whens.map((branch) => {
      if (!isNode(branch.cond) || !isNode(branch.result)) {
        return refuse('Each WHEN needs a THEN.', 'when');
      }

      return {
        when: readExpression(branch.cond, context),
        result: readExpression(branch.result, context),
      };
    }),
    otherwise:
      otherwise && isNode(otherwise.result)
        ? readExpression(otherwise.result, context)
        : null,
  };
}

function readCast(node: Node, context: Context): Expression {
  const targets = nodes(node.target);
  const [target] = targets;
  const type = target ? text(target.dataType)?.toUpperCase() : undefined;
  const as = type ? castTypes[type] : undefined;

  if (!as || targets.length !== 1 || !isNode(node.expr)) {
    return refuse('CAST converts to TEXT, INTEGER, REAL or NUMERIC.', 'cast');
  }

  return { type: 'cast', operand: readExpression(node.expr, context), as };
}

function readExpression(node: Node, context: Context): Expression {
  const { reader } = context;

  reader.parts += 1;

  if (reader.parts > maximumParts) {
    return refuse('This query is too long. Split it up or simplify it.');
  }

  if (context.depth > maximumDepth) {
    return refuse('This query nests too deeply.');
  }

  const inner = within(context, { depth: context.depth + 1 });
  const query = subqueryOf(node);

  if (query) {
    return {
      type: 'subquery',
      query: readSelect(query, reader, context.scope),
    };
  }

  if (node.collate) {
    return refuse('Queries cannot use COLLATE.', 'collate');
  }

  switch (node.type) {
    case 'column_ref': {
      const column = text(node.column);
      const table = text(node.table);

      if (!column || column === '*') {
        return refuse('* goes only in the columns, as SELECT *.', '*');
      }

      if (node.db || node.schema) {
        return refuse(
          'Name collections on their own, without a database.',
          column,
        );
      }

      return table
        ? resolveQualified(context, table, column)
        : resolveName(context, column, false);
    }

    case 'double_quote_string':
      // SQLite reads a double-quoted name as a column's.
      return resolveName(context, readText(node), true);
    case 'single_quote_string':
      return { type: 'value', value: readText(node) };
    case 'number':
    case 'bigint':
      return readNumber(node);
    case 'bool':
      return { type: 'value', value: node.value === true };
    case 'null':
      return { type: 'value', value: null };

    case 'param': {
      const name = text(node.value) ?? '';

      if (!parameterName.test(name)) {
        return refuse(
          'Name parameters with letters, numbers and _, as :slug.',
          name,
        );
      }

      reader.parameters.add(name);

      if (reader.parameters.size > maximumParameters) {
        return refuse(
          `A query takes ${maximumParameters} parameters or fewer.`,
          name,
        );
      }

      return { type: 'parameter', name };
    }

    case 'var':
    case 'origin':
      return refuse(
        'Write parameters with a name, as :slug.',
        text(node.name) ?? null,
      );
    case 'unary_expr':
      return readUnary(node, inner);
    case 'binary_expr':
      return readBinary(node, inner);
    case 'function':
      return readFunction(node, inner);
    case 'aggr_func':
      return readAggregate(node, inner);
    case 'case':
      return readCase(node, inner);
    case 'cast':
      return readCast(node, inner);
    default:
      return refuse('Queries cannot use this part of SQL.', locationOf(node));
  }
}

function readSource(item: Node, reader: Reader): ScopedSource {
  reader.sources += 1;

  if (reader.sources > maximumSources) {
    return refuse(`A query reads ${maximumSources} collections or fewer.`);
  }

  const alias =
    item.as === null || item.as === undefined ? null : text(item.as);

  if (alias !== null && (alias.length === 0 || alias.length > maximumName)) {
    return refuse(
      `Names given with AS take 1 to ${maximumName} characters.`,
      alias,
    );
  }

  if (alias?.toUpperCase() === 'NATURAL') {
    return refuse('Joins say how rows match with ON.', 'natural');
  }

  const expression = isNode(item.expr) ? item.expr : null;

  if (expression) {
    const query = subqueryOf(expression);

    if (!query) {
      return refuse(
        'Read rows from collections or from a query in parentheses.',
      );
    }

    if (alias === null) {
      return refuse('Name a query in FROM with AS.');
    }

    const select = readSelect(query, reader, null);
    const source: Source = {
      type: 'query',
      key: nextKey(reader),
      alias,
      query: select,
    };

    return {
      source,
      names: [alias.toLowerCase()],
      columns: createDisplay(reader.collections, select).columnsOf(source),
    };
  }

  const table = text(item.table);

  if (!table) {
    return refuse('Read rows from collections or from a query in parentheses.');
  }

  if (item.db || item.schema) {
    return refuse('Name collections on their own, without a database.', table);
  }

  const collection = findCollection(reader.collections, table);

  if (!collection) {
    return refuse(`No collection is called ${table}.`, table);
  }

  const source: Source = {
    type: 'collection',
    key: nextKey(reader),
    alias,
    collectionId: collection.id,
  };
  const names = alias
    ? [alias.toLowerCase()]
    : [
        ...new Set([
          table.toLowerCase(),
          collection.slug,
          collection.name.toLowerCase(),
        ]),
      ];

  return {
    source,
    names,
    columns: collectionColumns(collection).map(({ id, name }) => ({
      id,
      name,
    })),
  };
}

function joinType(item: Node): JoinType {
  const join = text(item.join)?.toUpperCase();

  if (join === undefined) {
    return 'cross';
  }

  const types: Record<string, JoinType> = {
    JOIN: 'inner',
    'INNER JOIN': 'inner',
    'LEFT JOIN': 'left',
    'LEFT OUTER JOIN': 'left',
    'CROSS JOIN': 'cross',
  };
  const type = types[join];

  if (!type) {
    return refuse(`Queries cannot use ${join}.`, join.split(' ')[0] ?? null);
  }

  return type;
}

function readFrom(value: unknown, context: Context): Select['from'] {
  const items = nodes(value);
  const [first, ...rest] = items;

  if (!first) {
    return null;
  }

  const scope = context.scope;

  const add = (scoped: ScopedSource) => {
    const taken = scope.sources.flatMap((existing) => existing.names);
    const clash = scoped.names.find((name) => taken.includes(name));

    if (clash) {
      return refuse(`Give each use of ${clash} its own name with AS.`, clash);
    }

    scope.sources.push(scoped);
  };

  const firstSource = readSource(first, context.reader);

  add(firstSource);

  const joins = rest.map((item): Join => {
    if (item.using) {
      return refuse('Say how rows match with ON instead of USING.', 'using');
    }

    const type = joinType(item);
    const scoped = readSource(item, context.reader);

    add(scoped);

    if (type !== 'cross' && !isNode(item.on)) {
      return refuse('Joins say how rows match with ON.', 'join');
    }

    return {
      type,
      source: scoped.source,
      on: isNode(item.on)
        ? readExpression(item.on, within(context, { place: 'on' }))
        : null,
    };
  });

  return { source: firstSource.source, joins };
}

function readColumns(value: unknown, context: Context): ResultColumn[] {
  const items = nodes(value);

  if (items.length === 0 || items.length > 100) {
    return refuse('A query returns from 1 to 100 columns.');
  }

  return items.map((item): ResultColumn => {
    const expression = isNode(item.expr) ? item.expr : null;

    if (!expression) {
      return refuse('Each column needs a value.');
    }

    if (expression.type === 'column_ref' && expression.column === '*') {
      const table = text(expression.table);
      const scoped = table
        ? context.scope.sources.find((candidate) =>
            candidate.names.includes(table.toLowerCase()),
          )
        : undefined;

      if (table && !scoped) {
        return refuse(`This query has no collection called ${table}.`, table);
      }

      if (context.scope.sources.length === 0) {
        return refuse('* needs a collection to read, with FROM.', '*');
      }

      const sources = scoped ? [scoped] : context.scope.sources;

      return {
        type: 'all',
        source: scoped?.source.key ?? null,
        columns: sources.flatMap((source) =>
          source.columns.map((column) => reference(source, column)),
        ),
      };
    }

    const alias =
      item.as === null || item.as === undefined ? null : text(item.as);

    if (alias !== null && (alias.length === 0 || alias.length > maximumName)) {
      return refuse(
        `Names given with AS take 1 to ${maximumName} characters.`,
        alias,
      );
    }

    return {
      type: 'expression',
      expression: readExpression(expression, context),
      alias,
    };
  });
}

// A number alone in ORDER BY or GROUP BY means a result column by position.
function readPositional(node: Node, context: Context): Expression {
  if (node.type === 'number' && typeof node.value === 'number') {
    const index = node.value - 1;

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= context.outputs.length
    ) {
      return refuse(
        `There is no column ${node.value} to use.`,
        String(node.value),
      );
    }

    return { type: 'output', index };
  }

  return readExpression(node, context);
}

function readLimit(value: unknown, context: Context) {
  if (!isNode(value)) {
    return { limit: null, offset: null };
  }

  const parts = nodes(value.value);
  const inner = within(context, { place: 'limit' });
  const [first, second] = parts.map((part) => readExpression(part, inner));

  if (!first) {
    return { limit: null, offset: null };
  }

  // `LIMIT 5, 10` skips 5 rows and takes 10.
  if (value.seperator === ',') {
    return { limit: second ?? null, offset: first };
  }

  return { limit: first, offset: second ?? null };
}

function outputNames(columns: ResultColumn[]) {
  return columns.flatMap((column) =>
    column.type === 'all' ? column.columns.map(() => null) : [column.alias],
  );
}

function readSelect(node: Node, reader: Reader, parent: Scope | null): Select {
  if (node.type !== 'select') {
    return refuse(
      `Queries only read data, so ${String(node.type ?? 'this').toUpperCase()} is not allowed.`,
    );
  }

  if (node.with) {
    return refuse(
      'WITH is not supported yet. Use a query in FROM instead.',
      'with',
    );
  }

  if (node._next || node.set_op) {
    return refuse('UNION and other combined queries are not supported yet.');
  }

  if (node.into && isNode(node.into) && node.into.position) {
    return refuse('Queries only read data.', 'into');
  }

  if (
    node.for_update ||
    node.window ||
    (Array.isArray(node.options) && node.options.length > 0)
  ) {
    return refuse('Queries cannot use this part of SQL.');
  }

  const scope: Scope = { sources: [], parent };
  const base: Context = {
    reader,
    scope,
    place: 'columns',
    outputs: [],
    inAggregate: false,
    depth: 0,
  };
  const from = readFrom(node.from, base);
  const columns = readColumns(node.columns, base);
  const context = within(base, { outputs: outputNames(columns) });
  const groupBy = isNode(node.groupby)
    ? nodes(node.groupby.columns).map((item) =>
        readPositional(item, within(context, { place: 'group' })),
      )
    : [];
  const orderBy = nodes(node.orderby).map((item): Ordering => {
    if (!isNode(item.expr)) {
      return refuse('Say what to order by.', 'order');
    }

    if (item.nulls) {
      return refuse('Queries cannot use NULLS FIRST or NULLS LAST.', 'nulls');
    }

    return {
      expression: readPositional(
        item.expr,
        within(context, { place: 'order' }),
      ),
      direction: text(item.type)?.toUpperCase() === 'DESC' ? 'desc' : 'asc',
    };
  });

  return {
    distinct:
      node.distinct === 'DISTINCT' ||
      (isNode(node.distinct) && node.distinct.type === 'DISTINCT'),
    columns,
    from,
    where: isNode(node.where)
      ? readExpression(node.where, within(context, { place: 'where' }))
      : null,
    groupBy,
    having: isNode(node.having)
      ? readExpression(node.having, within(context, { place: 'having' }))
      : null,
    orderBy,
    ...readLimit(node.limit, context),
  };
}

function duplicateColumn(
  query: Query,
  collections: readonly QueryCollection[],
) {
  const outputs = createDisplay(collections, query).outputs(query);
  const seen = new Set<string>();

  for (const output of outputs) {
    if (seen.has(output.key)) {
      return output;
    }

    seen.add(output.key);
  }

  return null;
}

/**
 * Reads a query written in SQL and checks it against the project's
 * collections: one `SELECT` that names only their collections and fields,
 * calls only allowed functions and writes nothing. The result names
 * collections and fields by ID.
 */
export function parseQuery(
  source: string,
  collections: readonly QueryCollection[],
): ParsedQuery {
  if (source.trim().length === 0) {
    return {
      query: null,
      problem: { message: 'Write a query.', from: 0, to: 0 },
    };
  }

  if (source.length > maximumQueryLength) {
    return {
      query: null,
      problem: {
        message: `A query is ${maximumQueryLength} characters or fewer.`,
        from: maximumQueryLength,
        to: source.length,
      },
    };
  }

  let parsed: unknown;

  try {
    parsed = parser.astify(source, parserOptions);
  } catch (cause) {
    return { query: null, problem: parseError(source, cause) };
  }

  const statements = Array.isArray(parsed) ? parsed.filter(isNode) : [parsed];
  const [statement] = statements;

  try {
    if (!isNode(statement) || statements.length !== 1) {
      return refuse('Write one SELECT. A query runs a single statement.');
    }

    const reader: Reader = {
      collections,
      nextKey: 0,
      parts: 0,
      sources: 0,
      parameters: new Set(),
    };
    const query = readSelect(statement, reader, null);
    const duplicate = duplicateColumn(query, collections);

    if (duplicate) {
      return refuse(
        `Two columns are named ${duplicate.name}. Give one another name with AS.`,
        duplicate.name,
      );
    }

    return { query, problem: null };
  } catch (cause) {
    if (cause instanceof Refusal) {
      return {
        query: null,
        problem: { message: cause.message, ...locate(source, cause.at) },
      };
    }

    throw cause;
  }
}
