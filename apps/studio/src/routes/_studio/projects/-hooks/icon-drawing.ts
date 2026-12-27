import { skipToken, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { findFile } from '@texivora/icons-plugin';
import type { IconRef } from '@texivora/kernel';
import { iconFileQueryOptions, iconsQueryOptions } from '../-utils/icons';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * What an icon draws, once loaded. It is missing when its pack is not
 * installed or does not have it, in which case publishing refuses it.
 */
export function useIconDrawing({ pack: id, name }: IconRef) {
  const { projectId } = projectRoute.useParams();
  const packs = useQuery(iconsQueryOptions(projectId));
  const pack = packs.data?.find((item) => item.id === id);
  const file = pack && findFile(pack, name);
  const options = iconFileQueryOptions(
    projectId,
    pack ?? { id, digest: '' },
    file ?? 0,
  );
  const drawings = useQuery({
    ...options,
    queryFn: file === undefined ? skipToken : options.queryFn!,
  });

  return {
    drawing: file === undefined ? undefined : drawings.data?.[name],
    missing: packs.isSuccess && file === undefined,
  };
}
