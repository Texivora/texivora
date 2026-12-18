import { useParams } from '@tanstack/react-router';
import {
  type PageDocument,
  pageVariables,
  type ScopedPage,
} from '@texivora/kernel';
import type { DragEvent } from 'react';
import { insertVariableList, variableDragType } from '../-utils/variable-list';
import { variableColumns, variableSql } from '../-utils/variables';
import { useCollections } from './collections';
import { useVariables } from './variables';

/** Accepts only this project's in-scope list variables; drag payloads grant no access. */
export function useVariableDrop(
  document: PageDocument,
  page: ScopedPage | undefined,
  onChange: ((document: PageDocument, focus: string) => void) | undefined,
) {
  const params = useParams({ strict: false });
  const variables = useVariables();
  const collections = useCollections();

  function accepts(event: DragEvent) {
    return Boolean(
      onChange && event.dataTransfer.types.includes(variableDragType),
    );
  }

  function over(event: DragEvent<HTMLDivElement>) {
    if (accepts(event)) {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'copy';
    }
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!accepts(event)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const variable = pageVariables(
      variables.document,
      page ?? { id: params.pageId ?? '', partId: params.partId ?? '' },
    ).find((item) => item.id === event.dataTransfer.getData(variableDragType));
    const root = event.currentTarget.querySelector<HTMLElement>(
      '[aria-label="Page bounds"]',
    );

    if (!variable || !root) {
      return;
    }

    const bounds = root.getBoundingClientRect();
    const scale = bounds.width / root.offsetWidth || 1;
    const result = insertVariableList(
      document,
      {
        variable,
        ...variableColumns(
          variable,
          variableSql(variable, collections),
          collections,
        ),
      },
      {
        x: Math.max(0, (event.clientX - bounds.left) / scale),
        y: Math.max(0, (event.clientY - bounds.top) / scale),
        width: Math.min(360, root.offsetWidth),
        height: 200,
      },
    );

    if (result) {
      onChange?.(result.document, result.id);
    }
  }

  return { over, drop };
}
