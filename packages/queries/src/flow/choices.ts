import type { ColumnType, QueryCollection } from '../collections';
import { type FlowColumnChoice, isDateType, sourceLabel } from './columns';
import { flowSources, flowStepOrder, flowSteps } from './steps';
import {
  type Flow,
  type FlowJoin,
  type FlowOperator,
  type FlowStep,
  type FlowStepKind,
  type FlowSummary,
  flowStepKinds,
} from './types';

/** A collection a join can add, along one reference field. */
export type FlowJoinChoice = Pick<
  FlowJoin,
  'to' | 'field' | 'direction' | 'collectionId'
> & {
  /** Named by the link, such as "Authors, by Author". */
  name: string;
};

/** A summary a group can add, named by what it does. */
export type FlowSummaryChoice = Omit<FlowSummary, 'name'>;

const textTypes = new Set<ColumnType>(['text', 'long-text']);
const orderedTypes = new Set<ColumnType>([
  'number',
  'date',
  'datetime',
  'unknown',
]);

/**
 * The collections a join can add: along a reference field of a source
 * before it, or one that points at such a source, each link once.
 */
export function joinChoices(
  flow: Flow,
  collections: readonly QueryCollection[],
  index = flow.joins.length,
): FlowJoinChoice[] {
  const sources = flowSources(flow).slice(0, index + 1);

  function find(id: string) {
    return collections.find((collection) => collection.id === id);
  }

  return sources
    .flatMap((source) => {
      const collection = find(source.collectionId);

      if (!collection) {
        return [];
      }

      const after =
        sources.length > 1
          ? ` (${sourceLabel(flow, collections, source.key)})`
          : '';
      const outward = collection.fields.flatMap((field) => {
        const target =
          field.type === 'reference' ? find(field.collectionId) : undefined;

        return target
          ? [
              {
                to: source.key,
                field: field.id,
                direction: 'out' as const,
                collectionId: target.id,
                name: `${target.name}, by ${field.name}${after}`,
              },
            ]
          : [];
      });
      const inward = collections.flatMap((other) =>
        other.fields.flatMap((field) =>
          field.type === 'reference' && field.collectionId === collection.id
            ? [
                {
                  to: source.key,
                  field: field.id,
                  direction: 'in' as const,
                  collectionId: other.id,
                  name: `${other.name}, by ${field.name}${after}`,
                },
              ]
            : [],
        ),
      );

      return [...outward, ...inward];
    })
    .filter(
      (choice) =>
        !flow.joins.some(
          (join) =>
            join.to === choice.to &&
            join.field === choice.field &&
            join.direction === choice.direction,
        ),
    );
}

/**
 * The kinds of step that fit right after a step: those that run between
 * it and the next step there is, and fit what comes before.
 */
export function nextSteps(
  flow: Flow,
  collections: readonly QueryCollection[],
  after: FlowStep,
): FlowStepKind[] {
  const order = flowStepOrder(after);
  const next = flowSteps(flow).find((step) => flowStepOrder(step) > order);
  const end = next ? flowStepOrder(next) : Number.POSITIVE_INFINITY;

  return flowStepKinds.filter((kind) => {
    const place = flowStepKinds.indexOf(kind);

    if (kind === 'source') {
      return false;
    }

    if (kind === 'join') {
      return (
        (after.kind === 'source' || after.kind === 'join') &&
        joinChoices(
          flow,
          collections,
          after.kind === 'join' ? after.index + 1 : 0,
        ).length > 0
      );
    }

    if (kind === 'groupFilter' && !flow.group) {
      return false;
    }

    return flow[kind] === null && order < place && place < end;
  });
}

/** How a column can be compared, as its type allows. */
export function operatorsFor(type: ColumnType): FlowOperator[] {
  if (textTypes.has(type)) {
    return ['=', '!=', 'contains', 'starts', 'ends', 'empty', 'filled'];
  }

  if (orderedTypes.has(type)) {
    return ['=', '!=', '>', '>=', '<', '<=', 'empty', 'filled'];
  }

  if (type === 'image' || type === 'link') {
    return ['empty', 'filled'];
  }

  return ['=', '!=', 'empty', 'filled'];
}

/**
 * The summaries a group can add: a count of rows, a count of any column,
 * and for numbers and dates what their types allow.
 */
export function summaryChoices(
  columns: FlowColumnChoice[],
): FlowSummaryChoice[] {
  return [
    { function: 'count', column: null },
    ...columns.flatMap((choice): FlowSummaryChoice[] => {
      if (choice.reference.type !== 'column') {
        return [];
      }

      const column = choice.reference;

      if (choice.type === 'number') {
        return (['count', 'sum', 'avg', 'min', 'max'] as const).map((name) => ({
          function: name,
          column,
        }));
      }

      if (isDateType(choice.type)) {
        return (['count', 'min', 'max'] as const).map((name) => ({
          function: name,
          column,
        }));
      }

      return [{ function: 'count', column }];
    }),
  ];
}
