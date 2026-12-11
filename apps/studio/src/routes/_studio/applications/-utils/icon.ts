import { mutationOptions } from '@tanstack/react-query';
import { z } from 'zod';
import {
  setApplicationIconSource,
  setApplicationMonogram,
} from '../../../../server/functions';

export type IconChange =
  | { type: 'useSource'; source: 'favicon' | 'upload' }
  | { type: 'useMonogram'; color: string | null }
  | { type: 'upload'; file: File }
  | { type: 'refresh' }
  | { type: 'remove' };

export const iconSources = ['favicon', 'upload', 'monogram'] as const;
export const iconLabels = {
  favicon: 'Site logo',
  upload: 'Custom',
  monogram: 'Monogram',
} as const;
export const iconFailures = {
  useSource: 'Unable to change the icon. Please try again.',
  useMonogram: 'Unable to change the icon. Please try again.',
  refresh: 'Unable to refresh the site logo. Please try again.',
  upload:
    'Unable to save the icon. Choose a PNG, JPEG or WebP image up to 1 MB and try again.',
  remove: 'Unable to remove the icon. Please try again.',
} as const;

const iconImage = z
  .file()
  .max(1024 * 1024)
  .mime(['image/png', 'image/jpeg', 'image/webp']);

/** Changes an application's icon, through a server function or its icon endpoint. */
export function iconMutationOptions(applicationId: string) {
  return mutationOptions({
    mutationKey: ['application-icon', applicationId],
    mutationFn: async (change: IconChange) => {
      if (change.type === 'useSource') {
        await setApplicationIconSource({
          data: { id: applicationId, source: change.source },
        });

        return;
      }

      if (change.type === 'useMonogram') {
        await setApplicationMonogram({
          data: { id: applicationId, color: change.color },
        });

        return;
      }

      const file =
        change.type === 'upload' ? iconImage.parse(change.file) : null;
      const response = await fetch(
        `/api/applications/${encodeURIComponent(applicationId)}/icon`,
        file
          ? {
              method: 'PUT',
              headers: { 'content-type': file.type },
              body: file,
            }
          : { method: change.type === 'refresh' ? 'POST' : 'DELETE' },
      );

      if (!response.ok) {
        throw new Error(`The icon request failed with ${response.status}.`);
      }
    },
    // Fail while offline instead of waiting for a connection.
    networkMode: 'always',
    onSettled: (_data, _error, _change, _result, { client }) =>
      client.invalidateQueries({ queryKey: ['applications'] }),
  });
}
