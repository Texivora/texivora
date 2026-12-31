import { useMemo } from 'react';
import { propTypesFrom } from '../-utils/prop-types';
import { usePageElements } from './page-elements';
import { useValueSources } from './value-sources';

/** Finds what elements of plugins show the props of a component as. */
export function usePropTypes() {
  const elements = usePageElements();
  const sources = useValueSources();

  return useMemo(() => propTypesFrom(elements, sources), [elements, sources]);
}
