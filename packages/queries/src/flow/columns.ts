import type { CollectionField } from '@texivora/kernel';
import {
  type ColumnType,
  collectionColumns,
  type QueryCollection,
} from '../collections';
import type { ColumnReference } from '../tree';
import { flowSources, flowStepOrder } from './steps';
import {
  type Flow,
  type FlowReference,
  type FlowStep,
  type FlowSummary,
  flowStepKinds,
} from './types';

/** A column a step can pick, with what it holds. */
export type FlowColumnChoice = {
  reference: FlowReference;
  /** Its name, after its source's when the flow has several. */
  name: string;
  type: ColumnType;
  /** The field it reads, for a choice field's options. */
  field: CollectionField | null;
};

/** An item's own columns as the builder names them. */
const itemColumnNames: Record<string, string> = {
  id: 'ID',
  slug: 'Slug',
  created_at: 'Created',
  updated_at: 'Updated',
};

const dateTypes = new Set<ColumnType>(['date', 'datetime']);

export function isDateType(type: ColumnType) {
  return dateTypes.has(type);
}

/**
 * A source's name: its collection's, or its alias when another source
 * reads the same collection.
 */
export function sourceLabel(
  flow: Flow,
  collections: readonly QueryCollection[],
  key: string,
) {
  const sources = flowSources(flow);
  const source = sources.find((candidate) => candidate.key === key);

  if (!source) {
    return 'A removed step';
  }

  const shared = sources.some(
    (other) =>
      other.key !== source.key && other.collectionId === source.collectionId,
  );
  const name = collections.find(
    (collection) => collection.id === source.collectionId,
  )?.name;

  if (shared && source.alias) {
    return source.alias;
  }

  return name ?? source.alias ?? 'A deleted collection';
}

/** A source's column, or `null` when its source or field is gone. */
export function sourceColumn(
  flow: Flow,
  collections: readonly QueryCollection[],
  reference: ColumnReference,
): FlowColumnChoice | null {
  const sources = flowSources(flow);
  const source = sources.find(
    (candidate) => candidate.key === reference.source,
  );
  const collection = collections.find(
    (candidate) => candidate.id === source?.collectionId,
  );
  const column = collection
    ? collectionColumns(collection).find(
        (candidate) => candidate.id === reference.column,
      )
    : undefined;

  if (!column) {
    return null;
  }

  const name = itemColumnNames[column.id] ?? column.name;

  return {
    reference: {
      type: 'column',
      source: reference.source,
      column: reference.column,
    },
    name:
      sources.length > 1
        ? `${sourceLabel(flow, collections, reference.source)} › ${name}`
        : name,
    type: column.type,
    field: column.field,
  };
}

/** A summary's name: the one it was given, or what it does. */
export function summaryName(
  flow: Flow,
  collections: readonly QueryCollection[],
  summary: Omit<FlowSummary, 'name'> & { name?: string | null },
) {
  if (summary.name) {
    return summary.name;
  }

  if (summary.column === null) {
    return 'Count';
  }

  const column = sourceColumn(flow, collections, summary.column);
  const name = column?.name ?? 'a removed column';
  const dates = column !== null && isDateType(column.type);

  switch (summary.function) {
    case 'count':
      return `Count of ${name}`;
    case 'sum':
      return `Total ${name}`;
    case 'avg':
      return `Average ${name}`;
    case 'min':
      return `${dates ? 'Earliest' : 'Lowest'} ${name}`;
    case 'max':
      return `${dates ? 'Latest' : 'Highest'} ${name}`;
  }
}

/** What a summary holds: a count or total is a number. */
export function summaryType(
  flow: Flow,
  collections: readonly QueryCollection[],
  summary: Omit<FlowSummary, 'name'>,
): ColumnType {
  if (summary.function === 'min' || summary.function === 'max') {
    return summary.column
      ? (sourceColumn(flow, collections, summary.column)?.type ?? 'unknown')
      : 'unknown';
  }

  return 'number';
}

/** A column or summary of the flow, or `null` when it is gone. */
export function flowColumn(
  flow: Flow,
  collections: readonly QueryCollection[],
  reference: FlowReference,
): FlowColumnChoice | null {
  if (reference.type === 'column') {
    return sourceColumn(flow, collections, reference);
  }

  const summary = flow.group?.summaries[reference.index];

  if (!summary) {
    return null;
  }

  return {
    reference: { type: 'summary', index: reference.index },
    name: summaryName(flow, collections, summary),
    type: summaryType(flow, collections, summary),
    field: null,
  };
}

/** Every column of the sources a step can read, in order. */
function sourceColumns(
  flow: Flow,
  collections: readonly QueryCollection[],
  before: number,
) {
  return flowSources(flow)
    .slice(0, before)
    .flatMap((source) => {
      const collection = collections.find(
        (candidate) => candidate.id === source.collectionId,
      );

      return collection
        ? collectionColumns(collection).flatMap((column) => {
            const choice = sourceColumn(flow, collections, {
              type: 'column',
              source: source.key,
              column: column.id,
            });

            return choice ? [choice] : [];
          })
        : [];
    });
}

/** Whether a step runs after the group, so it sees only what it keeps. */
export function isAfterGroup(flow: Flow, step: FlowStep) {
  return (
    flow.group !== null && flowStepOrder(step) > flowStepKinds.indexOf('group')
  );
}

/**
 * The columns that reach a step: every source's before it, or after a
 * group only its columns and summaries.
 */
export function columnsAt(
  flow: Flow,
  collections: readonly QueryCollection[],
  step: FlowStep,
): FlowColumnChoice[] {
  if (step.kind === 'source') {
    return sourceColumns(flow, collections, 1);
  }

  if (step.kind === 'join') {
    return sourceColumns(flow, collections, step.index + 1);
  }

  if (flow.group && isAfterGroup(flow, step)) {
    return [
      ...flow.group.by.flatMap((column) => {
        const choice = sourceColumn(flow, collections, column);

        return choice ? [choice] : [];
      }),
      ...flow.group.summaries.flatMap((_summary, index) => {
        const choice = flowColumn(flow, collections, {
          type: 'summary',
          index,
        });

        return choice ? [choice] : [];
      }),
    ];
  }

  return sourceColumns(flow, collections, flowSources(flow).length);
}
