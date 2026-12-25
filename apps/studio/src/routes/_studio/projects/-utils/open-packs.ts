import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';
import { z } from 'zod';
import {
  finishIconPack,
  startIconPack,
  storeIcons,
} from '../../../../server/functions';
import { refreshPlugins } from './plugins';

/** Iconify collects open icon packs, and publishes each as an npm package. */
const registry = 'https://api.iconify.design';
const packages = 'https://cdn.jsdelivr.net/npm';
/** How many files of icons are sent at the same time. */
const parallel = 4;
const maximumTries = 3;

const webAddress = z.url({ protocol: /^https$/ }).optional();
const listedPack = z.object({
  name: z.string(),
  total: z.number(),
  hidden: z.boolean().optional(),
  author: z.object({ name: z.string(), url: webAddress.catch(undefined) }),
  license: z.object({
    title: z.string(),
    spdx: z.string(),
    url: webAddress.catch(undefined),
  }),
  samples: z.array(z.string()),
});

export type OpenPack = z.infer<typeof listedPack> & {
  prefix: string;
  /** What a workspace that has it calls the place it came from. */
  origin: string;
};

async function fetchJson(address: string) {
  const response = await fetch(address);

  if (!response.ok) {
    throw new Error('The icon packs could not be reached. Try again.');
  }

  return response.json() as Promise<unknown>;
}

/** The open icon packs there are, by name. */
export function openPacksQueryOptions() {
  return queryOptions({
    queryKey: ['open-packs'],
    queryFn: async () => {
      const listed = z
        .record(z.string(), z.unknown())
        .parse(await fetchJson(`${registry}/collections`));

      return Object.entries(listed)
        .flatMap(([prefix, value]): OpenPack[] => {
          const { data } = listedPack.safeParse(value);

          // One that is described in another way can't be added safely.
          return data && !data.hidden
            ? [{ ...data, prefix, origin: `iconify:${prefix}` }]
            : [];
        })
        .sort((first, second) => first.name.localeCompare(second.name));
    },
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** A few icons of a pack, to see what it looks like before adding it. */
export function packSamplesQueryOptions({ prefix, samples }: OpenPack) {
  return queryOptions({
    queryKey: ['open-pack-samples', prefix],
    queryFn: async () => {
      const [set, { readUsableIcons }] = await Promise.all([
        fetchJson(`${registry}/${prefix}.json?icons=${samples.join(',')}`),
        import('@texivora/icons'),
      ]);

      return readUsableIcons(set).pack.icons;
    },
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

/** The packs that match a search in their name, author or license. */
export function findOpenPacks(packs: readonly OpenPack[], search: string) {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);

  return packs.filter(({ name, prefix, author, license }) => {
    const text =
      `${name} ${prefix} ${author.name} ${license.title}`.toLocaleLowerCase();

    return words.every((word) => text.includes(word));
  });
}

/** The text of a pack's license, which has to come with its icons. */
async function licenseText({ name, author, license }: OpenPack) {
  const { licenseText: text } = z
    .object({ licenseText: z.string() })
    .parse(
      await fetchJson(
        `${packages}/spdx-license-list@6.10.0/licenses/${license.spdx}.json`,
      ),
    );

  return [
    [`${name} by ${author.name}`, author.url].filter(Boolean).join('\n'),
    ['License: ', license.title, license.url && ` (${license.url})`]
      .filter(Boolean)
      .join(''),
    text.replace(/copyright \(c\) <year>.*$/im, `Copyright (c) ${author.name}`),
  ].join('\n\n');
}

async function retried<Result>(send: () => Promise<Result>) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await send();
    } catch (cause) {
      if (attempt === maximumTries) {
        throw cause;
      }
    }
  }
}

/**
 * Copies an open pack to the project's workspace and installs it here. The
 * browser reads the pack and sends its icons in parts, which the server checks
 * again, because one request could not check a large pack.
 */
async function addOpenPack(
  projectId: string,
  pack: OpenPack,
  onProgress: (percent: number) => void,
) {
  const source = `@iconify-json/${pack.prefix}`;
  const { version } = z
    .object({ version: z.string() })
    .parse(
      await fetchJson(
        `https://data.jsdelivr.com/v1/packages/npm/${source}/resolved`,
      ),
    );
  const [set, license, { readUsableIcons }] = await Promise.all([
    fetchJson(`${packages}/${source}@${version}/icons.json`),
    licenseText(pack),
    import('@texivora/icons'),
  ]);
  const { pack: usable, refused } = readUsableIcons(set);
  const icons = Object.entries(usable.icons);
  const { pluginId, iconsPerFile } = await startIconPack({
    data: {
      projectId,
      pack: {
        name: pack.name,
        version,
        origin: pack.origin,
        author: pack.author,
        license: {
          name: pack.license.title,
          url:
            pack.license.url ??
            `https://spdx.org/licenses/${pack.license.spdx}.html`,
        },
        icons: icons.length,
        samples: Object.fromEntries(
          icons.filter(([name]) => pack.samples.includes(name)),
        ),
      },
    },
  });
  const count = Math.ceil(icons.length / iconsPerFile);
  const files = Array.from({ length: count }, (_, file) => file).values();
  let stored = 0;

  async function sendFiles() {
    for (const file of files) {
      const start = file * iconsPerFile;
      const part = icons.slice(start, start + iconsPerFile);

      await retried(() =>
        storeIcons({
          data: { projectId, pluginId, file, icons: Object.fromEntries(part) },
        }),
      );
      stored += 1;
      onProgress(Math.round((stored / count) * 100));
    }
  }

  await Promise.all(Array.from({ length: parallel }, sendFiles));
  await finishIconPack({
    data: {
      projectId,
      pluginId,
      contents: {
        names: icons.map(([name]) => name),
        aliases: usable.aliases,
        license,
      },
    },
  });

  return { pluginId, leftOut: refused.length };
}

export function addOpenPackMutationOptions(
  projectId: string,
  onProgress: (percent: number) => void,
) {
  return mutationOptions({
    mutationFn: (pack: OpenPack) => addOpenPack(projectId, pack, onProgress),
    onSuccess: (_added, _pack, _result, { client }: { client: QueryClient }) =>
      refreshPlugins(client, projectId),
  });
}
