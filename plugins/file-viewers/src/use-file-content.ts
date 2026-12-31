import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { OpenFileProps } from '@texivora/files-plugin';

/** Just what is in it. */
export const asBlob = ['blob', async (content: Blob) => content] as const;

/**
 * What is in a file, in the form that a viewer needs. What it had before stays
 * until something new in it has loaded, such as after someone saved it.
 */
export function useFileContent<Result>(
  { content }: OpenFileProps['file'],
  load: OpenFileProps['load'],
  /** What this form is called, and how to get it. */
  [form, read]: readonly [string, (content: Blob) => Promise<Result>],
) {
  return useQuery({
    queryKey: ['file-viewers', form, content],
    queryFn: async () => read(await load()),
    placeholderData: keepPreviousData,
    // The same content never changes, and Files keeps it.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
}
