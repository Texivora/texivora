import { z } from 'zod';
import { releaseNote } from './release-notes';

const versionResponse = z.object({
  version: z.string().min(1),
  notes: z.array(releaseNote).catch([]).default([]),
  earlier: z.number().int().nonnegative().catch(0).default(0),
});

export type DeployedVersion = z.infer<typeof versionResponse>;

export const studioVersion: string = import.meta.env.VITE_STUDIO_VERSION;

/** The deployed version, with what changed since this one. */
export async function fetchDeployedVersion(signal?: AbortSignal) {
  const response = await fetch(
    `/api/version?since=${encodeURIComponent(studioVersion)}`,
    { cache: 'no-store', signal: signal ?? null },
  );

  if (!response.ok) {
    throw new Error('The deployed version is unavailable.');
  }

  return versionResponse.parse(await response.json());
}
