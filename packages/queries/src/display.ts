import {
  type CollectionColumn,
  collectionColumns,
  type QueryCollection,
} from './collections';
import { quoteName } from './names';
import { createPrinter, type Frame, type Naming } from './print';
import type {
  ColumnReference,
  Expression,
  Query,
  ResultColumn,
  Select,
  Source,
} from './tree';
import { allSelects, selectSources } from './walk';

/** A column of a select's result, as people see it. */
export type OutputColumn = {
  /**
   * What links name it by: a field's ID or an item's own column, the name
   * it was given with AS, or how it is written.
   */
  key: string;
  name: string;
  expression: Expression;
  /** Whether it was given a name with AS. */
  named: boolean;
};

/** A column a source offers to the select that reads it. */
export type SourceColumn = { id: string; name: string };

/**
 * How a query reads to people: collections and fields by their names now,
 * and the columns each select returns.
 */
export function createDisplay(
  collections: readonly QueryCollection[],
  query: Query,
) {
  const sources = new Map(
    allSelects(query)
      .flatMap(selectSources)
      .map((source) => [source.key, source]),
  );
  const outputsBySelect = new Map<Select, OutputColumn[]>();

  function collectionOf(source: Source) {
    return source.type === 'collection'
      ? collections.find((collection) => collection.id === source.collectionId)
      : undefined;
  }

  function columnsOf(source: Source): SourceColumn[] {
    if (source.type === 'query') {
      return outputs(source.query).map((output) => ({
        id: output.key,
        name: output.name,
      }));
    }

    const collection = collectionOf(source);

    return collection ? collectionColumns(collection) : [];
  }

  /** The name a source is known by in SQL: its alias or its collection's. */
  function sourceName(key: string) {
    const source = sources.get(key);

    if (!source) {
      return key;
    }

    if (source.type === 'query') {
      return source.alias;
    }

    return source.alias ?? collectionOf(source)?.slug ?? source.collectionId;
  }

  function columnName(reference: ColumnReference) {
    const source = sources.get(reference.source);
    const column = source
      ? columnsOf(source).find((candidate) => candidate.id === reference.column)
      : undefined;

    // A field removed since keeps its ID, so the query reads as broken.
    return column?.name ?? reference.column;
  }

  function referenceOutput(reference: ColumnReference) {
    return {
      key: reference.column,
      name: columnName(reference),
      expression: reference,
      named: false,
    };
  }

  function columnOutputs(column: ResultColumn, select: Select): OutputColumn[] {
    if (column.type === 'all') {
      return column.columns.map(referenceOutput);
    }

    if (column.alias !== null) {
      return [
        {
          key: column.alias,
          name: column.alias,
          expression: column.expression,
          named: true,
        },
      ];
    }

    if (column.expression.type === 'column') {
      return [referenceOutput(column.expression)];
    }

    const text = printer.printExpression(column.expression, {
      select,
      parent: null,
    });

    return [
      { key: text, name: text, expression: column.expression, named: false },
    ];
  }

  /**
   * The columns a select returns. A column named like an earlier one is
   * told apart by its source's name, as `authors.id`.
   */
  function outputs(select: Select): OutputColumn[] {
    const known = outputsBySelect.get(select);

    if (known) {
      return known;
    }

    const taken = new Set<string>();
    const result = select.columns
      .flatMap((column) => columnOutputs(column, select))
      .map((output) => {
        const qualified =
          taken.has(output.key) &&
          !output.named &&
          output.expression.type === 'column'
            ? {
                ...output,
                key: `${sourceName(output.expression.source)}.${output.key}`,
                name: `${sourceName(output.expression.source)}.${output.name}`,
              }
            : output;

        taken.add(qualified.key);

        return qualified;
      });

    outputsBySelect.set(select, result);

    return result;
  }

  /** The columns `*` stands for now, of one source or of all of a select's. */
  function expandAll(select: Select, sourceKey: string | null) {
    return selectSources(select)
      .filter((source) => sourceKey === null || source.key === sourceKey)
      .flatMap((source) =>
        columnsOf(source).map(
          (column): ColumnReference => ({
            type: 'column',
            source: source.key,
            column: column.id,
          }),
        ),
      );
  }

  function isCurrent(
    column: Extract<ResultColumn, { type: 'all' }>,
    select: Select,
  ) {
    const current = expandAll(select, column.source);

    return (
      current.length === column.columns.length &&
      current.every(
        (reference, index) =>
          reference.source === column.columns[index]?.source &&
          reference.column === column.columns[index]?.column,
      )
    );
  }

  const naming: Naming = {
    source: (source, frame) => {
      if (source.type === 'query') {
        return `(${printer.printSelect(source.query, frame)}) AS ${quoteName(source.alias)}`;
      }

      const name = quoteName(collectionOf(source)?.slug ?? source.collectionId);

      return source.alias ? `${name} AS ${quoteName(source.alias)}` : name;
    },
    column: (reference, frame) => {
      const own = selectSources(frame.select);
      const qualify =
        own.length > 1 ||
        !own.some((source) => source.key === reference.source);
      const name = quoteName(columnName(reference));

      return qualify
        ? `${quoteName(sourceName(reference.source))}.${name}`
        : name;
    },
    columns: (frame) =>
      frame.select.columns
        .map((column) => {
          if (column.type === 'all') {
            if (isCurrent(column, frame.select)) {
              return column.source
                ? `${quoteName(sourceName(column.source))}.*`
                : '*';
            }

            return column.columns
              .map((reference) => naming.column(reference, frame))
              .join(', ');
          }

          const text = printer.printExpression(column.expression, frame);

          return column.alias ? `${text} AS ${quoteName(column.alias)}` : text;
        })
        .join(', '),
    output: (index, place, frame) => {
      const output = outputs(frame.select)[index];

      if (!output) {
        return String(index + 1);
      }

      if (output.named) {
        return quoteName(output.name);
      }

      return place === 'having'
        ? printer.printExpression(output.expression, frame)
        : String(index + 1);
    },
    parameter: (name) => `:${name}`,
    limit: (frame) => {
      const { limit, offset } = frame.select;

      if (!limit) {
        return '';
      }

      const offsetText = offset
        ? ` OFFSET ${printer.printExpression(offset, frame)}`
        : '';

      return `LIMIT ${printer.printExpression(limit, frame)}${offsetText}`;
    },
  };
  const printer = createPrinter(naming);

  return {
    /** The query as SQL, naming collections and fields as they are now. */
    print: () => printer.printSelect(query),
    printExpression: (expression: Expression, frame: Frame) =>
      printer.printExpression(expression, frame),
    outputs,
    expandAll,
    columnsOf,
    sourceName,
    collectionOf,
    source: (key: string) => sources.get(key),
    collectionColumn: (
      reference: ColumnReference,
    ): CollectionColumn | undefined => {
      const source = sources.get(reference.source);
      const collection = source ? collectionOf(source) : undefined;

      return collection
        ? collectionColumns(collection).find(
            (column) => column.id === reference.column,
          )
        : undefined;
    },
  };
}

/** A query as SQL, naming collections and fields as they are now. */
export function printQuery(
  query: Query,
  collections: readonly QueryCollection[],
) {
  return createDisplay(collections, query).print();
}
