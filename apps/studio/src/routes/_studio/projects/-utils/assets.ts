import { mutationOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { deleteAsset, listAssets } from '../../../../server/functions';
import { fileProblem } from './asset-files';

const uploadError = z.object({ message: z.string() });
const uploaded = z.object({
  id: z.string(),
  name: z.string(),
  contentType: z.string(),
  size: z.number(),
  width: z.number(),
  height: z.number(),
  createdAt: z.coerce.date(),
});

export type ProjectAsset = Awaited<ReturnType<typeof listAssets>>[number];

export function assetsQueryOptions(projectId: string) {
  return {
    queryKey: ['assets', projectId],
    queryFn: () => listAssets({ data: { projectId } }),
    // Each image names the pages that show it, which any page edit can
    // change, so the library reads it again each time it opens.
    staleTime: 0,
  };
}

async function uploadAsset({
  projectId,
  file,
}: {
  projectId: string;
  file: File;
}) {
  const problem = fileProblem(file);

  if (problem) {
    throw new Error(problem);
  }

  const response = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/assets?name=${encodeURIComponent(file.name)}`,
    {
      method: 'POST',
      headers: { 'content-type': file.type },
      body: file,
    },
  );

  if (!response.ok) {
    const body = uploadError.safeParse(await response.json().catch(() => null));

    throw new Error(
      body.success ? body.data.message : 'Unable to upload the image.',
    );
  }

  return uploaded.parse(await response.json());
}

/** Identifies a project's uploads, so the library can show them as they run. */
export function uploadAssetKey(projectId: string) {
  return ['assets', projectId, 'upload'];
}

export function uploadAssetMutationOptions(projectId: string) {
  return mutationOptions({
    mutationKey: uploadAssetKey(projectId),
    mutationFn: uploadAsset,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({
        queryKey: assetsQueryOptions(projectId).queryKey,
      }),
  });
}

export function deleteAssetMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: deleteAsset,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({
        queryKey: assetsQueryOptions(projectId).queryKey,
      }),
  });
}
