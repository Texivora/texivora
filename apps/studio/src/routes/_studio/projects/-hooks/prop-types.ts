import { useMemo } from 'react';
import { propTypesFrom } from '../-utils/prop-types';
import { usePageElements } from './page-elements';
import { useValueSources } from './value-sources';

/** Finds what the elements of a component show its props as. */
export function usePropTypes() {
  const elements = usePageElements();
  const sources = useValueSources();

  return useMemo(() => propTypesFrom(elements, sources), [elements, sources]);
}
