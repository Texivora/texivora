import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { isPluginError } from '@texivora/plugin-sdk';
import { useAllowed, usePlugin } from '@texivora/plugin-sdk-react';
import { fonts, type UploadedFile } from './index';

function addedKey(projectId: string) {
  return ['fonts', 'added', projectId];
}

/** The fonts that a project added. */
export function useAddedFonts(projectId: string) {
  const { query } = usePlugin(fonts);

  return useQuery({
    queryKey: addedKey(projectId),
    queryFn: () => query('added'),
  });
}

/** Whether someone can use the catalog, which shows what is added already. */
export function useCanSearch() {
  const canAdd = useAllowed(fonts, 'add');
  const canFind = useAllowed(fonts, 'find');
  const canSee = useAllowed(fonts, 'added');

  return canAdd && canFind && canSee;
}

/** Fonts of the catalog, and some good ones without a search. */
export function useCatalog(search: string) {
  const { query } = usePlugin(fonts);

  return useQuery({
    queryKey: ['fonts', 'catalog', search],
    queryFn: () => query('find', { search }),
    staleTime: Number.POSITIVE_INFINITY,
    placeholderData: keepPreviousData,
  });
}

/** Changes the fonts of a project, and reads them again. */
function useFontChange<Input>(
  projectId: string,
  mutationFn: (input: Input) => Promise<unknown>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    // Also after a failure, as some files of an upload can be there.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: addedKey(projectId) }),
  });
}

export function useAddFont(projectId: string) {
  const { action } = usePlugin(fonts);

  return useFontChange(projectId, (id: string) => action('add', { id }));
}

export function useRemoveFont(projectId: string) {
  const { action } = usePlugin(fonts);

  return useFontChange(projectId, (id: string) => action('remove', { id }));
}

export function useUploadFont(projectId: string) {
  const { action } = usePlugin(fonts);

  return useFontChange(projectId, async (files: readonly UploadedFile[]) => {
    // One after the other, as each adds to the same font.
    for (const file of files) {
      await action('upload', file);
    }
  });
}

/** Why something failed, in words for the person who asked for it. */
export function reasonOf(error: unknown) {
  return (
    (isPluginError(error) ? error.reason : undefined) ??
    'That did not work. Please try again.'
  );
}
