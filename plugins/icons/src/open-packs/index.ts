import { iconName } from '@texivora/kernel';
import { z } from 'zod';
import { defineIconPack, type NewIconPack } from '../packs/define';
import { iconsPerFile } from '../packs/files';
import { readUsableIcons } from '../packs/read';
import { pickSamples } from '../packs/samples';

/** Iconify collects open icon packs, and publishes each as an npm package. */
const registry = 'https://api.iconify.design';
const packages = 'https://cdn.jsdelivr.net/npm';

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

type ListedPack = z.infer<typeof listedPack> & { prefix: string };

export type OpenPack = ListedPack & {
  /** What a workspace that has it calls the place it came from. */
  origin: string;
  /** The plugin it becomes, to show before anything of it is read. */
  plugin: ReturnType<typeof defineIconPack>;
};

function unreachable() {
  return new Error('The icon packs could not be reached. Try again.');
}

async function fetchJson(address: string, signal?: AbortSignal) {
  const response = await fetch(address, { signal: signal ?? null });

  if (!response.ok) {
    throw unreachable();
  }

  return response.json() as Promise<unknown>;
}

/** What is known of a pack without its icons. */
function readFacts({
  name,
  author,
  license,
}: Pick<ListedPack, 'name' | 'author' | 'license'>) {
  return {
    name,
    author,
    license: {
      name: license.spdx.includes('-NC')
        ? `${license.title}, not for commercial use`
        : license.title,
      url: license.url ?? `https://spdx.org/licenses/${license.spdx}.html`,
    },
  };
}

/** The names in a pack, some of them under a category. */
const packNames = z.object({
  uncategorized: z.array(z.string()).optional(),
  categories: z.record(z.string(), z.array(z.string())).optional(),
  aliases: z.record(z.string(), z.string()).optional(),
});

/** What a workspace calls the place that a pack comes from. */
function originOf(prefix: string) {
  return `iconify:${prefix}`;
}

/** The packs in what the registry answers, in its order. */
function readListed(input: unknown) {
  return Object.entries(z.record(z.string(), z.unknown()).parse(input)).flatMap(
    ([prefix, value]): ListedPack[] => {
      const { data } = listedPack.safeParse(value);

      // One that is described in another way can't be added safely.
      return data && !data.hidden ? [{ ...data, prefix }] : [];
    },
  );
}

/** The open icon packs there are, by name. */
export async function listOpenPacks() {
  return readListed(await fetchJson(`${registry}/collections`))
    .map((pack): OpenPack => {
      const origin = originOf(pack.prefix);
      const plugin = defineIconPack({
        ...readFacts(pack),
        origin,
        madeBy: 'Texivora',
        icons: pack.total,
        samples: pack.samples,
      });

      return { ...pack, origin, plugin };
    })
    .sort((first, second) => first.name.localeCompare(second.name));
}

/** What someone looks for in a pack: words about it, or an icon it has. */
export type PackSearch = {
  search?: string | undefined;
  icon?: string | undefined;
};

const foundIcons = z.object({
  icons: z.array(z.string()),
  collections: z.unknown(),
});

/** The packs that have an icon with this name or one like it, and which. */
async function findIcon(icon: string) {
  const query = new URLSearchParams({ query: icon, limit: '999' });
  const { icons, collections } = foundIcons.parse(
    await fetchJson(`${registry}/search?${query}`),
  );

  return readListed(collections).map((pack) => ({
    ...pack,
    matches: icons
      .filter((name) => name.startsWith(`${pack.prefix}:`))
      .map((name) => name.slice(pack.prefix.length + 1)),
  }));
}

/** The open packs that fit, each with the icons that were looked for. */
export async function findOpenPacks({ search = '', icon }: PackSearch) {
  const packs = icon
    ? await findIcon(icon)
    : readListed(await fetchJson(`${registry}/collections`)).map((pack) => ({
        ...pack,
        matches: [] as string[],
      }));
  const words = search.toLowerCase().split(/\s+/);

  return packs
    .filter(({ prefix, name, author, license }) => {
      const text = `${prefix} ${name} ${author.name} ${license.title}`;

      return words.every((word) => text.toLowerCase().includes(word));
    })
    .map(({ prefix, total, matches, ...pack }) => ({
      ...readFacts(pack),
      origin: originOf(prefix),
      icons: total,
      matches,
    }));
}

/** A few icons of a pack, to see what it looks like before adding it. */
export function readSamples({ prefix, samples }: ListedPack) {
  return readSomeIcons(prefix, samples);
}

/** These icons of a pack, without those that do more than draw. */
async function readSomeIcons(prefix: string, names: readonly string[]) {
  const set = await fetchJson(
    `${registry}/${prefix}.json?icons=${names.join(',')}`,
  );

  return readUsableIcons(set).pack.icons;
}

/**
 * The license as the makers of a pack wrote it, with everyone it names. Most
 * packs link to that file on GitHub.
 */
async function readOwnLicense(address = '', signal?: AbortSignal) {
  const [, repository, file] =
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\/([^?#]+)/.exec(
      address,
    ) ?? [];

  // One pack links to its package.json, which only names the license.
  if (!file || file.endsWith('.json')) {
    return undefined;
  }

  const response = await fetch(
    `https://raw.githubusercontent.com/${repository}/${file}`,
    { signal: signal ?? null },
  );

  // Some of these files were moved since the pack was listed.
  if (response.status === 404) {
    return undefined;
  }

  if (!response.ok) {
    throw unreachable();
  }

  return (await response.text()).trim();
}

/** The common text of a license, in the name of the pack's author. */
async function readCommonLicense(
  { author, license }: ListedPack,
  signal?: AbortSignal,
) {
  const { licenseText } = z
    .object({ licenseText: z.string() })
    .parse(
      await fetchJson(
        `${packages}/spdx-license-list@6.10.0/licenses/${license.spdx}.json`,
        signal,
      ),
    );

  // The common text of ISC names those who wrote the license.
  return licenseText.replace(
    /^(?:copyright \(c\) .*(?:<year>|internet s\w+ consortium).*\n?)+/im,
    `Copyright (c) ${author.name}\n`,
  );
}

/** The text of a pack's license, which has to come with its icons. */
async function readLicense(pack: ListedPack, signal?: AbortSignal) {
  const { name, author, license } = pack;
  const text =
    (await readOwnLicense(license.url, signal)) ??
    (await readCommonLicense(pack, signal));

  return [
    [`${name} by ${author.name}`, author.url].filter(Boolean).join('\n'),
    ['License: ', license.title, license.url && ` (${license.url})`]
      .filter(Boolean)
      .join(''),
    text,
  ].join('\n\n');
}

/** The npm package of a pack, and its newest version. */
async function readPackage(prefix: string, signal?: AbortSignal) {
  const source = `@iconify-json/${prefix}`;
  const { version } = z
    .object({ version: z.string() })
    .parse(
      await fetchJson(
        `https://data.jsdelivr.com/v1/packages/npm/${source}/resolved`,
        signal,
      ),
    );

  return { source, version };
}

/** Reads a whole pack: the plugin it becomes, and what is stored with it. */
export async function readOpenPack(pack: OpenPack, signal?: AbortSignal) {
  const { source, version } = await readPackage(pack.prefix, signal);
  const [set, license] = await Promise.all([
    fetchJson(`${packages}/${source}@${version}/icons.json`, signal),
    readLicense(pack, signal),
  ]);
  const { pack: content, refused } = readUsableIcons(set);
  const facts: NewIconPack = {
    ...readFacts(pack),
    version,
    origin: pack.origin,
    icons: Object.keys(content.icons).length,
    samples: pickSamples(content.icons, pack.samples),
  };

  return {
    pack: facts,
    content: { ...content, license },
    /** How many of its icons do more than draw, so they are not in it. */
    leftOut: refused.length,
  };
}

/**
 * How many icons are read at once, which a server can compute in the 10
 * milliseconds that it has for it.
 */
export const iconsPerRequest = iconsPerFile * 2;

/**
 * An open pack that is read in parts, for a server that may not do all of it
 * at once. Which pack it is comes from its `origin`.
 */
export function openPackParts(origin: string) {
  const prefix = origin.replace(/^iconify:/, '');

  async function find() {
    const [pack] = readListed(
      await fetchJson(`${registry}/collections?prefix=${prefix}`),
    ).filter((listed) => listed.prefix === prefix);

    if (!pack) {
      throw new Error('There is no such icon pack.');
    }

    return pack;
  }

  return {
    /** The plugin it becomes. Some of its icons can turn out to be unusable. */
    readFacts: async (): Promise<NewIconPack> => {
      const pack = await find();
      const [{ version }, samples] = await Promise.all([
        readPackage(prefix),
        readSamples(pack),
      ]);

      return {
        ...readFacts(pack),
        version,
        origin,
        icons: pack.total,
        samples,
      };
    },
    /** The names of its icons, and the other names those are known by. */
    readNames: async () => {
      const {
        uncategorized = [],
        categories = {},
        aliases = {},
      } = packNames.parse(
        await fetchJson(`${registry}/collection?prefix=${prefix}`),
      );
      const names = new Set([
        ...uncategorized,
        ...Object.values(categories).flat(),
      ]);

      return {
        names: [...names].filter((name) => iconName.safeParse(name).success),
        aliases,
      };
    },
    /** The newest version of it. */
    readVersion: async () => (await readPackage(prefix)).version,
    /** These icons of it, at most `iconsPerRequest` at a time. */
    readIcons: (names: readonly string[]) => readSomeIcons(prefix, names),
    /** The text of its license, which has to come with its icons. */
    readLicense: async () => readLicense(await find()),
  };
}
