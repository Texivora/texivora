import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFiles, usePlugin } from '@texivora/plugin-sdk-react';
import { useCallback } from 'react';
import { files } from './index';
import { nameOf, problemOf } from './utils';

function filesKey(projectId: string) {
  return ['files', projectId];
}

export function useProjectFiles(projectId: string) {
  const { query } = usePlugin(files);

  return useQuery({
    queryKey: [...filesKey(projectId), 'list'],
    queryFn: () => query('list'),
  });
}

export function useRemovedFiles(projectId: string, isShown: boolean) {
  const { query } = usePlugin(files);

  return useQuery({
    queryKey: [...filesKey(projectId), 'removed'],
    queryFn: () => query('removed'),
    enabled: isShown,
  });
}

export function useVersions(projectId: string, id: string, isShown: boolean) {
  const { query } = usePlugin(files);

  return useQuery({
    queryKey: [...filesKey(projectId), 'versions', id],
    queryFn: () => query('versions', { id }),
    enabled: isShown,
  });
}

/** Reads what is in a file, which never changes for the same content. */
export function useContent(content: string) {
  const { read } = useFiles();

  return useCallback(async () => {
    const found = await read(content);

    // Whatever the server said, so that nothing can run by its address.
    return new Blob([found], { type: 'application/octet-stream' });
  }, [read, content]);
}

/** Changes the files of a project, and reads them again. */
function useFileChange<Input, Result>(
  projectId: string,
  mutationFn: (input: Input) => Promise<Result>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    // Also after a failure, as someone else may have changed them.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: filesKey(projectId) }),
  });
}

export function useUpload(projectId: string) {
  const { action } = usePlugin(files);

  return useFileChange(projectId, async (chosen: readonly File[]) => {
    const failed: { name: string; error: unknown }[] = [];

    // One after the other, so that one that fails holds back no other.
    for (const file of chosen) {
      const problem = problemOf(file);

      if (problem) {
        failed.push({
          name: file.name,
          error: new files.errors.upload(problem),
        });
        continue;
      }

      await action('upload', { name: nameOf(file), content: file }).catch(
        (error: unknown) => failed.push({ name: file.name, error }),
      );
    }

    return failed;
  });
}

export function useReplace(projectId: string, id: string) {
  const { action } = usePlugin(files);

  return useFileChange(projectId, async (content: Blob) => {
    const problem = content instanceof File ? problemOf(content) : undefined;

    if (problem) {
      throw new files.errors.replace(problem);
    }

    await action('replace', { id, content });
  });
}

export function useRename(projectId: string, id: string) {
  const { action } = usePlugin(files);

  return useFileChange(projectId, (name: string) =>
    action('rename', { id, name }),
  );
}

export function useSetPublic(projectId: string, id: string) {
  const { action } = usePlugin(files);

  return useFileChange(projectId, (isPublic: boolean) =>
    action('setPublic', { id, isPublic }),
  );
}

export function useRestore(projectId: string, id: string) {
  const { action } = usePlugin(files);

  return useFileChange(projectId, (version: string) =>
    action('restore', { id, version }),
  );
}

export function useRemove(projectId: string) {
  const { action } = usePlugin(files);

  return useFileChange(projectId, (id: string) => action('remove', { id }));
}

export function useRecover(projectId: string) {
  const { action } = usePlugin(files);

  return useFileChange(projectId, (id: string) => action('recover', { id }));
}
