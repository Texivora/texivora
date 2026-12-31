import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useFiles, usePlugin } from '@texivora/plugin-sdk-react';
import { useCallback } from 'react';
import {
  type FileVersion,
  files,
  type RemovedFile,
  removedAtOnce,
  versionsAtOnce,
} from './index';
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

  return useInfiniteQuery({
    queryKey: [...filesKey(projectId), 'removed'],
    queryFn: ({ pageParam }) =>
      query('removed', { ...(pageParam && { after: pageParam }) }),
    initialPageParam: undefined as
      | Pick<RemovedFile, 'id' | 'removedAt'>
      | undefined,
    getNextPageParam: (page) => {
      const last = page.at(-1);

      return last && page.length === removedAtOnce
        ? { id: last.id, removedAt: last.removedAt }
        : undefined;
    },
    enabled: isShown,
  });
}

export function useVersions(projectId: string, id: string, isShown: boolean) {
  const { query } = usePlugin(files);

  return useInfiniteQuery({
    queryKey: [...filesKey(projectId), 'versions', id],
    queryFn: ({ pageParam }) =>
      query('versions', { id, ...(pageParam && { after: pageParam }) }),
    initialPageParam: undefined as
      | Pick<FileVersion, 'id' | 'savedAt'>
      | undefined,
    getNextPageParam: (page) => {
      const last = page.at(-1);

      return last && page.length === versionsAtOnce
        ? { id: last.id, savedAt: last.savedAt }
        : undefined;
    },
    enabled: isShown,
  });
}

/** One version of a file, however old. */
export function useVersion(
  projectId: string,
  id: string,
  version: string | undefined,
) {
  const { query } = usePlugin(files);

  return useQuery({
    queryKey: [...filesKey(projectId), 'version', id, version],
    queryFn: async () =>
      (await query('versions', { id, version: version! })).at(0) ?? null,
    enabled: version !== undefined,
  });
}

/** Whatever the server said, so that nothing can run by its address. */
function withoutType(content: Blob) {
  return new Blob([content], { type: 'application/octet-stream' });
}

/**
 * How long what was read opens again without asking. It is long enough for a
 * file that got ready to open at once. After it, the browser still has the
 * file, and the server only says whether this person can read it.
 */
const staysReady = 60_000;

/** What is in a file, which never changes for the same `content`. */
function contentQuery(
  projectId: string,
  content: string,
  read: ReturnType<typeof useFiles>['read'],
) {
  return queryOptions({
    queryKey: ['file-content', projectId, content],
    queryFn: async () => withoutType(await read(content)),
    staleTime: staysReady,
  });
}

/** Reads what is in a file, once for everything that shows it. */
export function useContent(projectId: string, content: string) {
  const { read } = useFiles();
  const queryClient = useQueryClient();

  return useCallback(
    () => queryClient.fetchQuery(contentQuery(projectId, content, read)),
    [queryClient, projectId, content, read],
  );
}

/** The ID that the server gives this content, which is its SHA-256. */
async function idOf(content: Blob) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await content.arrayBuffer(),
  );

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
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
  const { read } = useFiles();
  const queryClient = useQueryClient();

  return useFileChange(projectId, async (content: Blob) => {
    const problem = content instanceof File ? problemOf(content) : undefined;

    if (problem) {
      throw new files.errors.replace(problem);
    }

    // It shows again right after this, and does not have to come back for that.
    queryClient.setQueryData(
      contentQuery(projectId, await idOf(content), read).queryKey,
      withoutType(content),
    );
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
