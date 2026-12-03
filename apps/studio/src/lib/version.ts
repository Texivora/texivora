import { z } from 'zod';

const versionResponse = z.object({ version: z.string().min(1) });

export const studioVersion: string = import.meta.env.VITE_STUDIO_VERSION;

export async function fetchDeployedVersion(signal?: AbortSignal) {
  const response = await fetch('/api/version', {
    cache: 'no-store',
    signal: signal ?? null,
  });

  if (!response.ok) {
    throw new Error('The deployed version is unavailable.');
  }

  return versionResponse.parse(await response.json()).version;
}
