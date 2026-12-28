import { z } from 'zod';
import type { NewIconPack } from '../packs/define';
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
export async function listOpenPacks() {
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
}

/** A few icons of a pack, to see what it looks like before adding it. */
export async function readSamples({ prefix, samples }: OpenPack) {
  const set = await fetchJson(
    `${registry}/${prefix}.json?icons=${samples.join(',')}`,
  );

  return readUsableIcons(set).pack.icons;
}

/** The text of a pack's license, which has to come with its icons. */
async function readLicense({ name, author, license }: OpenPack) {
  const { licenseText } = z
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
    licenseText.replace(
      /copyright \(c\) <year>.*$/im,
      `Copyright (c) ${author.name}`,
    ),
  ].join('\n\n');
}

/** Reads a whole pack: the plugin it becomes, and what is stored with it. */
export async function readOpenPack(pack: OpenPack) {
  const source = `@iconify-json/${pack.prefix}`;
  const { version } = z
    .object({ version: z.string() })
    .parse(
      await fetchJson(
        `https://data.jsdelivr.com/v1/packages/npm/${source}/resolved`,
      ),
    );
  const [set, license] = await Promise.all([
    fetchJson(`${packages}/${source}@${version}/icons.json`),
    readLicense(pack),
  ]);
  const { pack: content, refused } = readUsableIcons(set);
  const facts: NewIconPack = {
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
