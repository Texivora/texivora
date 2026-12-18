import { SQLite, sql } from '@codemirror/lang-sql';
import {
  type StateCondition,
  type StateExpression,
  stateConditionFromTree,
  stateConditionTree,
} from '@texivora/kernel';
import {
  parseStateCondition,
  printStateCondition,
  stateConditionVariables,
} from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@texivora/ui/components/tabs';
import CodeMirror from '@uiw/react-codemirror';
import { useMemo, useState } from 'react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { ValueSelect } from '../links/value-select';

type Comparison = Extract<StateExpression, { type: 'binary' }> & {
  left: Extract<StateExpression, { type: 'column' }>;
  right: Extract<StateExpression, { type: 'value' }>;
};

/**
 * Collects the comparisons joined by `join`, or reports that the expression
 * is more than the visual rows can show.
 */
function collectRows(
  node: StateExpression,
  join: 'and' | 'or',
  rows: Comparison[],
): boolean {
  if (node.type === 'binary' && node.operator === join) {
    return (
      collectRows(node.left, join, rows) && collectRows(node.right, join, rows)
    );
  }

  // A new condition starts as false, with no rows yet.
  if (node.type === 'value' && node.value === false) {
    return true;
  }

  if (
    node.type === 'binary' &&
    node.left.type === 'column' &&
    node.right.type === 'value' &&
    node.operator !== 'and' &&
    node.operator !== 'or'
  ) {
    rows.push({ ...node, left: node.left, right: node.right });

    return true;
  }

  return false;
}

/** A condition as visual rows, or null when only SQL can show it. */
function visualRows(
  expression: StateExpression,
): { join: 'and' | 'or'; rows: Comparison[] } | null {
  const join =
    expression.type === 'binary' && expression.operator === 'or' ? 'or' : 'and';
  const rows: Comparison[] = [];

  return collectRows(expression, join, rows) ? { join, rows } : null;
}

/** The same checked comparisons as filters, with SQL for richer grouping. */
export function StateConditionInput({
  value,
  onChange,
}: {
  value: StateCondition;
  onChange: (value: StateCondition) => void;
}) {
  const variables = useLinkableVariables();
  const schemas = stateConditionVariables(
    variables.map(({ variable, columns }) => ({
      id: variable.id,
      name: variable.name,
      columns,
    })),
  );
  const formatted = printStateCondition(value, schemas);
  const [draft, setDraft] = useState({ base: formatted, text: formatted });
  const [error, setError] = useState('');

  if (draft.base !== formatted) {
    setDraft({ base: formatted, text: formatted });
  }

  const extensions = useMemo(
    () => [
      sql({
        dialect: SQLite,
        schema: Object.fromEntries(
          schemas.map((variable) => [
            variable.slug,
            variable.fields.map((field) => field.name),
          ]),
        ),
      }),
    ],
    [formatted],
  );
  const visual = visualRows(stateConditionTree(value));
  const first = variables.flatMap(({ variable, columns }) =>
    columns.map((column) => ({ variable: variable.id, column: column.key })),
  )[0];

  function change(text: string) {
    const parsed = parseStateCondition(text, schemas);
    setDraft({
      base: parsed.condition
        ? printStateCondition(parsed.condition, schemas)
        : formatted,
      text,
    });
    setError(parsed.problem?.message ?? '');

    if (parsed.condition) {
      onChange(parsed.condition);
    }
  }

  function update(rows: Comparison[], join: 'and' | 'or') {
    const [firstRow, ...others] = rows;
    const tree = firstRow
      ? others.reduce<StateExpression>(
          (left, right) => ({ type: 'binary', operator: join, left, right }),
          firstRow,
        )
      : { type: 'value' as const, value: false };
    const parsed = stateConditionFromTree(tree);

    if (parsed.success) {
      setError('');
      onChange(parsed.data);
    } else {
      setError('Use a shorter condition or group it in SQL.');
    }
  }

  return (
    <div className='grid min-w-0 gap-2'>
      <Tabs defaultValue='visual' className='min-w-0'>
        <TabsList>
          <TabsTrigger value='visual'>Visual</TabsTrigger>
          <TabsTrigger value='sql'>SQL</TabsTrigger>
        </TabsList>
        <TabsContent value='sql' className='min-w-0'>
          <CodeMirror
            value={draft.text}
            onChange={change}
            extensions={extensions}
            aria-label='State condition SQL'
            basicSetup={{ lineNumbers: false }}
            className='max-w-full overflow-hidden rounded border text-xs'
          />
        </TabsContent>
        <TabsContent value='visual' className='grid min-w-0 gap-2'>
          {visual ? (
            <>
              <Select
                value={visual.join}
                onValueChange={(join) =>
                  update(visual.rows, join === 'or' ? 'or' : 'and')
                }
              >
                <SelectTrigger aria-label='Match conditions'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='and'>All conditions</SelectItem>
                  <SelectItem value='or'>Any condition</SelectItem>
                </SelectContent>
              </Select>
              {visual.rows.map((row, index) => (
                <div
                  key={index}
                  className='grid min-w-0 gap-1 rounded border p-2'
                >
                  <ValueSelect
                    label={`Value of state condition ${index + 1}`}
                    value={{
                      variable: row.left.source,
                      column: row.left.column,
                    }}
                    onChange={(link) => {
                      if (link) {
                        update(
                          visual.rows.map((item, at) =>
                            at === index
                              ? {
                                  ...row,
                                  left: {
                                    type: 'column',
                                    source: link.variable,
                                    column: link.column,
                                  },
                                }
                              : item,
                          ),
                          visual.join,
                        );
                      }
                    }}
                  />
                  <Select
                    value={row.operator}
                    onValueChange={(operator) =>
                      update(
                        visual.rows.map((item, at) =>
                          at === index
                            ? {
                                ...row,
                                operator: operator as Comparison['operator'],
                              }
                            : item,
                        ),
                        visual.join,
                      )
                    }
                  >
                    <SelectTrigger
                      aria-label={`Comparison of state condition ${index + 1}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[
                        '=',
                        '!=',
                        '<',
                        '<=',
                        '>',
                        '>=',
                        'like',
                        'not like',
                        'is',
                        'is not',
                      ].map((operator) => (
                        <SelectItem key={operator} value={operator}>
                          {operator}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    aria-label={`Expected value of state condition ${index + 1}`}
                    value={
                      row.right.value === null
                        ? 'NULL'
                        : String(row.right.value)
                    }
                    maxLength={2000}
                    onChange={(event) => {
                      const text = event.target.value;
                      const column = variables
                        .find((item) => item.variable.id === row.left.source)
                        ?.columns.find((item) => item.key === row.left.column);
                      const expected =
                        text === 'NULL'
                          ? null
                          : column?.type === 'number' &&
                              text.trim() &&
                              Number.isFinite(Number(text))
                            ? Number(text)
                            : column?.type === 'boolean' &&
                                ['true', 'false'].includes(text)
                              ? text === 'true'
                              : text;
                      update(
                        visual.rows.map((item, at) =>
                          at === index
                            ? {
                                ...row,
                                right: { type: 'value', value: expected },
                              }
                            : item,
                        ),
                        visual.join,
                      );
                    }}
                  />
                  <Button
                    type='button'
                    size='sm'
                    variant='ghost'
                    onClick={() =>
                      update(
                        visual.rows.filter((_, at) => at !== index),
                        visual.join,
                      )
                    }
                  >
                    Remove condition
                  </Button>
                </div>
              ))}
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={!first}
                onClick={() => {
                  if (first) {
                    update(
                      [
                        ...visual.rows,
                        {
                          type: 'binary',
                          operator: '=',
                          left: {
                            type: 'column',
                            source: first.variable,
                            column: first.column,
                          },
                          right: { type: 'value', value: '' },
                        },
                      ],
                      visual.join,
                    );
                  }
                }}
              >
                Add condition
              </Button>
            </>
          ) : (
            <p className='text-xs text-muted-foreground'>
              This condition uses SQL grouping or functions. Edit it in SQL.
            </p>
          )}
        </TabsContent>
      </Tabs>
      {error && (
        <p role='alert' className='text-xs text-destructive'>
          {error}
        </p>
      )}
    </div>
  );
}
