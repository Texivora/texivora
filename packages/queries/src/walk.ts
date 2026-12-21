import type { Expression, Query, ResultColumn, Select, Source } from './tree';

/** The expressions a result column holds. */
function columnExpressions(column: ResultColumn): Expression[] {
  return column.type === 'expression' ? [column.expression] : column.columns;
}

/** The expressions written directly in a select, not in selects inside it. */
export function selectExpressions(select: Select) {
  return [
    ...select.columns.flatMap(columnExpressions),
    ...(select.from?.joins.flatMap((join) => (join.on ? [join.on] : [])) ?? []),
    ...(select.where ? [select.where] : []),
    ...select.groupBy,
    ...(select.having ? [select.having] : []),
    ...select.orderBy.map((ordering) => ordering.expression),
    ...(select.limit ? [select.limit] : []),
    ...(select.offset ? [select.offset] : []),
  ];
}

/** The parts directly inside an expression. */
export function expressionChildren(expression: Expression): Expression[] {
  switch (expression.type) {
    case 'unary':
    case 'cast':
      return [expression.operand];
    case 'binary':
      return [expression.left, expression.right];
    case 'in':
      return [expression.operand, ...expression.values];
    case 'in-query':
      return [expression.operand];
    case 'between':
      return [expression.operand, expression.low, expression.high];
    case 'function':
      return expression.args;
    case 'case':
      return [
        ...(expression.operand ? [expression.operand] : []),
        ...expression.branches.flatMap((branch) => [
          branch.when,
          branch.result,
        ]),
        ...(expression.otherwise ? [expression.otherwise] : []),
      ];
    default:
      return [];
  }
}

/** The select an expression holds directly, as `IN (SELECT …)` does. */
function nestedSelect(expression: Expression) {
  return expression.type === 'in-query' ||
    expression.type === 'exists' ||
    expression.type === 'subquery'
    ? expression.query
    : null;
}

/** Every expression in `expression`, itself first, not entering selects. */
export function expressionParts(expression: Expression): Expression[] {
  return [
    expression,
    ...expressionChildren(expression).flatMap(expressionParts),
  ];
}

/** A select's sources: the first and each joined one. */
export function selectSources(select: Select): Source[] {
  return select.from
    ? [select.from.source, ...select.from.joins.map((join) => join.source)]
    : [];
}

/** Every select in a query, itself first, with the selects inside each. */
export function allSelects(select: Select): Select[] {
  const inside = [
    ...selectSources(select).flatMap((source) =>
      source.type === 'query' ? [source.query] : [],
    ),
    ...selectExpressions(select)
      .flatMap(expressionParts)
      .flatMap((expression) => {
        const query = nestedSelect(expression);

        return query ? [query] : [];
      }),
  ];

  return [select, ...inside.flatMap(allSelects)];
}

/** The collections a query reads, by ID, each once. */
export function queryCollections(query: Query) {
  return [
    ...new Set(
      allSelects(query)
        .flatMap(selectSources)
        .flatMap((source) =>
          source.type === 'collection' ? [source.collectionId] : [],
        ),
    ),
  ];
}
