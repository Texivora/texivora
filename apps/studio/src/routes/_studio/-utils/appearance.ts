import { queryOptions } from '@tanstack/react-query';
import { getAppearance } from '../../../server/functions';

export const appearanceQueryOptions = queryOptions({
  queryKey: ['appearance'],
  queryFn: () => getAppearance(),
  staleTime: 30_000,
  refetchOnWindowFocus: 'always',
});

export const iconShapeClasses = {
  circle: 'rounded-full',
  rounded: 'rounded-[25%]',
  square: 'rounded-none',
} as const;
