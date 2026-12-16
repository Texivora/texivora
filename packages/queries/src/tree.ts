/**
 * A checked query: one `SELECT` over a project's collections, with
 * collections and fields named by ID so renaming either never breaks it.
 * Only the shapes below exist, so a query can say nothing else.
 */

/** A value a query writes out, such as `'draft'` or `10`. */
export type QueryValue = string | number | boolean | null;

/** A column of a source: a field's ID or one of an item's own columns. */
export type ColumnReference = {
  type: 'column';
  /** The key of the source it belongs to, in this select or one around it. */
  source: string;
  column: string;
};

/** A column of the select's own result, by its position, as `ORDER BY 2`. */
export type OutputReference = { type: 'output'; index: number };

export type UnaryOperator = 'not' | '-' | '+';

export type BinaryOperator =
  | 'or'
  | 'and'
  | '='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | 'is'
  | 'is not'
  | 'like'
  | 'not like'
  | 'glob'
  | '+'
  | '-'
  | '*'
  | '/'
  | '%'
  | '||';

/** A type `CAST` converts to. */
export type CastType = 'text' | 'integer' | 'real' | 'numeric';

export type Expression =
  | ColumnReference
  | OutputReference
  /**
   * A value written out. `real` marks a whole number written as a real,
   * such as `2.0`, which SQLite keeps real: `5 / 2.0` is 2.5, not 2.
   */
  | { type: 'value'; value: QueryValue; real?: true }
  | { type: 'parameter'; name: string }
  | { type: 'current'; value: 'date' | 'time' | 'timestamp' }
  | { type: 'unary'; operator: UnaryOperator; operand: Expression }
  | {
      type: 'binary';
      operator: BinaryOperator;
      left: Expression;
      right: Expression;
    }
  | { type: 'in'; operand: Expression; negated: boolean; values: Expression[] }
  | { type: 'in-query'; operand: Expression; negated: boolean; query: Select }
  | {
      type: 'between';
      operand: Expression;
      negated: boolean;
      low: Expression;
      high: Expression;
    }
  | { type: 'function'; name: string; distinct: boolean; args: Expression[] }
  | { type: 'count-all' }
  | {
      type: 'case';
      operand: Expression | null;
      branches: { when: Expression; result: Expression }[];
      otherwise: Expression | null;
    }
  | { type: 'cast'; operand: Expression; as: CastType }
  | { type: 'exists'; negated: boolean; query: Select }
  | { type: 'subquery'; query: Select };

/**
 * Where rows come from: a collection, or a query of its own. Its key is
 * unique in the whole query and never shown.
 */
export type Source =
  | {
      type: 'collection';
      key: string;
      alias: string | null;
      collectionId: string;
    }
  | { type: 'query'; key: string; alias: string; query: Select };

export type JoinType = 'inner' | 'left' | 'cross';

export type Join = { type: JoinType; source: Source; on: Expression | null };

/**
 * A column of the result: an expression with an optional name, or every
 * column of a source or of all sources, as `*`. The columns `*` stood for
 * when the query was checked are kept, so it never takes in fields added
 * since.
 */
export type ResultColumn =
  | { type: 'expression'; expression: Expression; alias: string | null }
  | { type: 'all'; source: string | null; columns: ColumnReference[] };

export type Ordering = { expression: Expression; direction: 'asc' | 'desc' };

export type Select = {
  distinct: boolean;
  columns: ResultColumn[];
  from: { source: Source; joins: Join[] } | null;
  where: Expression | null;
  groupBy: Expression[];
  having: Expression | null;
  orderBy: Ordering[];
  limit: Expression | null;
  offset: Expression | null;
};

/** A checked query, as it is stored. */
export type Query = Select;
