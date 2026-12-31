import type { FeaturePlugin } from '@texivora/plugin-sdk';
import type { HostFiles } from '@texivora/plugin-sdk-react';
import { z } from 'zod';
import { builtInId } from '../../../lib/plugins';

const uploaded = z.object({ id: z.string() });
const refused = z.object({ message: z.string() });

/** Asks for the files of a plugin, or fails with why that is not possible. */
async function ask(address: string, init?: RequestInit) {
  const response = await fetch(address, init);

  if (!response.ok) {
    const { data } = refused.safeParse(
      await response.json().catch(() => undefined),
    );
    const reason = data?.message ?? 'That did not work. Please try again.';

    throw Object.assign(new Error(reason), { step: 'running', reason });
  }

  return response;
}

/** The files that plugins keep in a project, on Studio's server. */
export function pluginFiles(projectId: string): HostFiles {
  function addressOf(plugin: FeaturePlugin) {
    return `/api/projects/${projectId}/plugin-files/${builtInId(plugin)}`;
  }

  return {
    upload: async (file, { plugin, name }) => {
      const response = await ask(`${addressOf(plugin)}?for=${name}`, {
        method: 'POST',
        body: file,
      });

      return uploaded.parse(await response.json()).id;
    },
    read: async (id, plugin) =>
      (await ask(`${addressOf(plugin)}/${id}`)).blob(),
  };
}
