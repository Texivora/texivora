import { z } from 'zod';

export type StateValue = string | number | boolean | null;
type ConditionLeaf =
  | { type: 'value'; value: StateValue }
  | { type: 'column'; source: string; column: string }
  | { type: 'current'; value: 'date' | 'time' | 'timestamp' };
/** Transient tree used by the SQL parser and printer, outside form documents. */
export type StateExpression =
  | ConditionLeaf
  | { type: 'unary'; operator: 'not' | '-' | '+'; operand: StateExpression }
  | {
      type: 'binary';
      operator:
        | 'and'
        | 'or'
        | '='
        | '!='
        | '<'
        | '<='
        | '>'
        | '>='
        | 'is'
        | 'is not'
        | 'like'
        | 'not like';
      left: StateExpression;
      right: StateExpression;
    }
  | {
      type: 'call';
      name: 'lower' | 'upper' | 'length' | 'date';
      arguments: StateExpression[];
    };

function conditionSchema(
  depth: number,
): z.ZodType<StateExpression, StateExpression> {
  const leaf = z.union([
    z
      .object({
        type: z.literal('value'),
        value: z.union([
          z.string().max(2000),
          z.number().finite(),
          z.boolean(),
          z.null(),
        ]),
      })
      .strict(),
    z
      .object({
        type: z.literal('column'),
        source: z.uuid(),
        column: z.string().min(1).max(500),
      })
      .strict(),
    z
      .object({
        type: z.literal('current'),
        value: z.enum(['date', 'time', 'timestamp']),
      })
      .strict(),
  ]);

  if (depth === 12) {
    return leaf;
  }

  const child = conditionSchema(depth + 1);

  // The depth guard bounds this recursive schema to the finite public type.
  return z.union([
    leaf,
    z
      .object({
        type: z.literal('unary'),
        operator: z.enum(['not', '-', '+']),
        operand: child,
      })
      .strict(),
    z
      .object({
        type: z.literal('binary'),
        operator: z.enum([
          'and',
          'or',
          '=',
          '!=',
          '<',
          '<=',
          '>',
          '>=',
          'is',
          'is not',
          'like',
          'not like',
        ]),
        left: child,
        right: child,
      })
      .strict(),
    z
      .object({
        type: z.literal('call'),
        name: z.enum(['lower', 'upper', 'length', 'date']),
        arguments: z.array(child).length(1),
      })
      .strict(),
  ]) as z.ZodType<StateExpression, StateExpression>;
}

/** Bounded, serializable expressions over stable variable and column IDs. */
const conditionExpression = conditionSchema(0);

const reference = z.number().int().min(0).max(127);
const instruction = z.union([
  z
    .object({
      type: z.literal('value'),
      value: z.union([
        z.string().max(2000),
        z.number().finite(),
        z.boolean(),
        z.null(),
      ]),
    })
    .strict(),
  z
    .object({
      type: z.literal('column'),
      source: z.uuid(),
      column: z.string().min(1).max(500),
    })
    .strict(),
  z
    .object({
      type: z.literal('current'),
      value: z.enum(['date', 'time', 'timestamp']),
    })
    .strict(),
  z
    .object({
      type: z.literal('unary'),
      operator: z.enum(['not', '-', '+']),
      operand: reference,
    })
    .strict(),
  z
    .object({
      type: z.literal('binary'),
      operator: z.enum([
        'and',
        'or',
        '=',
        '!=',
        '<',
        '<=',
        '>',
        '>=',
        'is',
        'is not',
        'like',
        'not like',
      ]),
      left: reference,
      right: reference,
    })
    .strict(),
  z
    .object({
      type: z.literal('call'),
      name: z.enum(['lower', 'upper', 'length', 'date']),
      arguments: z.array(reference).length(1),
    })
    .strict(),
]);

/** A bounded postorder expression tree, with finite document/form paths. */
export const stateCondition = z
  .object({ nodes: z.array(instruction).min(1).max(128), root: reference })
  .strict()
  .superRefine((condition, context) => {
    const depths: number[] = [];
    const uses = condition.nodes.map(() => 0);
    let valid = condition.root === condition.nodes.length - 1;

    condition.nodes.forEach((node, index) => {
      const children =
        node.type === 'binary'
          ? [node.left, node.right]
          : node.type === 'unary'
            ? [node.operand]
            : node.type === 'call'
              ? node.arguments
              : [];
      valid &&= children.every((child) => child < index);
      depths[index] =
        1 + Math.max(0, ...children.map((child) => depths[child] ?? 128));
      children.forEach((child) => {
        uses[child] = (uses[child] ?? 0) + 1;
      });
      valid &&= depths[index]! <= 13;
    });

    if (
      !valid ||
      uses.some((count, index) => count !== (index === condition.root ? 0 : 1))
    ) {
      context.addIssue({
        code: 'custom',
        message:
          'Use one bounded expression tree without cycles or unused expressions.',
      });
    }
  });
export type StateCondition = z.infer<typeof stateCondition>;

export function stateConditionFromTree(value: unknown) {
  const parsed = conditionExpression.safeParse(value);

  if (!parsed.success) {
    return parsed;
  }

  const nodes: z.infer<typeof instruction>[] = [];

  const visit = (node: StateExpression): number => {
    const next =
      node.type === 'binary'
        ? { ...node, left: visit(node.left), right: visit(node.right) }
        : node.type === 'unary'
          ? { ...node, operand: visit(node.operand) }
          : node.type === 'call'
            ? { ...node, arguments: node.arguments.map(visit) }
            : node;
    nodes.push(next);

    return nodes.length - 1;
  };

  const root = visit(parsed.data);

  return stateCondition.safeParse({ nodes, root });
}

export function stateConditionTree(condition: StateCondition): StateExpression {
  const visit = (index: number): StateExpression => {
    const node = condition.nodes[index]!;

    return node.type === 'binary'
      ? { ...node, left: visit(node.left), right: visit(node.right) }
      : node.type === 'unary'
        ? { ...node, operand: visit(node.operand) }
        : node.type === 'call'
          ? { ...node, arguments: node.arguments.map(visit) }
          : node;
  };

  return visit(condition.root);
}

export function conditionReferences(condition: StateCondition) {
  return condition.nodes.flatMap((node) =>
    node.type === 'column'
      ? [{ variable: node.source, column: node.column }]
      : [],
  );
}

/** SQL three-valued truth, without executing text or customer code. */
export function conditionTruth(value: StateValue): boolean | null {
  if (value === null) {
    return null;
  }

  return typeof value === 'string'
    ? Number.parseFloat(value) !== 0 && !Number.isNaN(Number.parseFloat(value))
    : Boolean(value);
}

/** SQLite's default case folding affects ASCII letters only. */
function asciiLower(value: string) {
  return value.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

/** LIKE uses bounded wildcard backtracking, without compiling a regular expression. */
function matchesLike(value: string, pattern: string) {
  const text = [...asciiLower(value)];
  const tokens = [...asciiLower(pattern)];
  let input = 0;
  let token = 0;
  let wildcard = -1;
  let consumed = 0;

  while (input < text.length) {
    if (
      tokens[token] === '_' ||
      (tokens[token] !== '%' && tokens[token] === text[input])
    ) {
      input += 1;
      token += 1;
    } else if (tokens[token] === '%') {
      wildcard = token;
      token += 1;
      consumed = input;
    } else if (wildcard !== -1) {
      consumed += 1;
      input = consumed;
      token = wildcard + 1;
    } else {
      return false;
    }
  }

  while (tokens[token] === '%') {
    token += 1;
  }

  return token === tokens.length;
}

/** Whether a condition reads the time, so it can change by itself. */
export function conditionReadsClock(
  input: StateCondition | StateExpression,
): boolean {
  const condition = 'nodes' in input ? stateConditionTree(input) : input;

  switch (condition.type) {
    case 'current':
      return true;

    case 'call': {
      const [value] = condition.arguments;

      return (
        value !== undefined &&
        ((condition.name === 'date' &&
          value.type === 'value' &&
          value.value === 'now') ||
          conditionReadsClock(value))
      );
    }

    case 'unary':
      return conditionReadsClock(condition.operand);
    case 'binary':
      return (
        conditionReadsClock(condition.left) ||
        conditionReadsClock(condition.right)
      );
    default:
      return false;
  }
}

/** Evaluates only the expression types the state schema permits. */
export function evaluateCondition(
  input: StateCondition | StateExpression,
  read: (variable: string, column: string) => StateValue,
  now = new Date(),
): StateValue {
  const condition = 'nodes' in input ? stateConditionTree(input) : input;

  switch (condition.type) {
    case 'value':
      return condition.value;
    case 'column':
      return read(condition.source, condition.column);

    case 'current': {
      const timestamp = now.toISOString();

      return condition.value === 'date'
        ? timestamp.slice(0, 10)
        : condition.value === 'time'
          ? timestamp.slice(11, 19)
          : timestamp.slice(0, 19).replace('T', ' ');
    }

    case 'call': {
      const value = evaluateCondition(condition.arguments[0]!, read, now);

      if (value === null) {
        return null;
      }

      const text = String(value);

      if (condition.name === 'date') {
        const date = text === 'now' ? now : new Date(text);

        return Number.isNaN(date.getTime())
          ? null
          : date.toISOString().slice(0, 10);
      }

      return condition.name === 'length'
        ? [...text.split('\0')[0]!].length
        : condition.name === 'lower'
          ? asciiLower(text)
          : text.replace(/[a-z]/g, (letter) => letter.toUpperCase());
    }

    case 'unary': {
      const value = evaluateCondition(condition.operand, read, now);

      return value === null
        ? null
        : condition.operator === 'not'
          ? !conditionTruth(value)
          : condition.operator === '-'
            ? -(Number.parseFloat(String(value)) || 0)
            : Number.parseFloat(String(value)) || 0;
    }

    case 'binary': {
      const left = evaluateCondition(condition.left, read, now);
      const right = evaluateCondition(condition.right, read, now);
      const first = conditionTruth(left);
      const second = conditionTruth(right);

      if (condition.operator === 'and') {
        return first === false || second === false
          ? false
          : first === null || second === null
            ? null
            : true;
      }

      if (condition.operator === 'or') {
        return first === true || second === true
          ? true
          : first === null || second === null
            ? null
            : false;
      }

      if (condition.operator === 'is' || condition.operator === 'is not') {
        const same =
          condition.right.type === 'value' && typeof right === 'boolean'
            ? conditionTruth(left) === right
            : left === right ||
              (left !== null &&
                right !== null &&
                typeof left !== 'string' &&
                typeof right !== 'string' &&
                Number(left) === Number(right));

        return condition.operator === 'is' ? same : !same;
      }

      if (left === null || right === null) {
        return null;
      }

      if (condition.operator === 'like' || condition.operator === 'not like') {
        const matches = matchesLike(String(left), String(right));

        return condition.operator === 'like' ? matches : !matches;
      }

      const a = typeof left === 'boolean' ? Number(left) : left;
      const b = typeof right === 'boolean' ? Number(right) : right;
      // Match SQLite storage-class ordering for unlike text and numeric values.
      const order =
        typeof a === typeof b
          ? a < b
            ? -1
            : a > b
              ? 1
              : 0
          : typeof a === 'string'
            ? 1
            : -1;

      switch (condition.operator) {
        case '=':
          return order === 0;
        case '!=':
          return order !== 0;
        case '<':
          return order < 0;
        case '<=':
          return order <= 0;
        case '>':
          return order > 0;
        case '>=':
          return order >= 0;
      }
    }
  }
}
