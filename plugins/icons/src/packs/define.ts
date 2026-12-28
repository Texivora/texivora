import { iconDrawing, iconName } from '@texivora/kernel';
import {
  type AboutSection,
  definePlugin,
  type Plugin,
} from '@texivora/plugin-sdk';
import { z } from 'zod';
import { maximumWorkspaceIcons } from './read';

/** How many icons the page of a pack shows, at most. */
const maximumSamples = 12;
/** An address that people can open to read more. */
const reference = z.url({ protocol: /^https$/ }).max(500);

/** A pack of icons, before the icons themselves are stored. */
export const newIconPack = z.strictObject({
  name: z.string().trim().min(1).max(80),
  version: z.string().trim().min(1).max(40),
  /** Where it was copied from. One place is added only once. */
  origin: z
    .string()
    .regex(/^iconify:[a-z\d]+(?:-[a-z\d]+)*$/)
    .optional(),
  author: z.strictObject({
    name: z.string().trim().min(1).max(200),
    url: reference.optional(),
  }),
  license: z.strictObject({
    name: z.string().trim().min(1).max(100),
    url: reference,
  }),
  icons: z.number().int().min(1).max(maximumWorkspaceIcons),
  /** The icons its page shows. */
  samples: z
    .record(iconName, iconDrawing)
    .refine((icons) => Object.keys(icons).length <= maximumSamples),
});

/** What the files of a pack hold together, once all of them are stored. */
export const iconPackContents = z.strictObject({
  names: z.array(iconName).min(1).max(maximumWorkspaceIcons),
  aliases: z.record(iconName, iconName),
  /**
   * The text its icons have to come with wherever they are copied. For icons
   * that someone brought, it follows who made them and under which license.
   */
  license: z.string().trim().max(100_000),
});

/** Other icons for a pack, which take the place of all it has. */
export const iconChange = z.strictObject({
  /** The version they were changed from. */
  version: newIconPack.shape.version,
  icons: newIconPack.shape.icons,
  samples: newIconPack.shape.samples,
});

/** What can be changed about a pack without changing its icons. */
export const iconPackDetails = z.strictObject({
  name: newIconPack.shape.name,
  /** Left empty, it says how many icons it has and who made them. */
  description: z.string().trim().max(300),
  /** Who made it, for one that someone brought. An open pack keeps its own. */
  credits: z
    .strictObject({
      author: newIconPack.shape.author.shape.name,
      license: newIconPack.shape.license,
    })
    .optional(),
});

export type NewIconPack = z.infer<typeof newIconPack>;

/** What is known of a pack besides its definition. */
type Counted = { icons: number; author: string | null };

function describeIcons({ icons, author }: Counted) {
  const count = `${icons.toLocaleString('en-US')} ${icons === 1 ? 'icon' : 'icons'}`;

  return author ? `${count} by ${author}.` : `${count}.`;
}

/** What the page of a pack shows, with some of its icons. */
function aboutIcons(samples: readonly string[]): AboutSection[] {
  return [
    {
      type: 'gallery',
      title: 'Some of its icons',
      items: samples.map((icon) => ({ icon })),
    },
    {
      type: 'text',
      text: 'Once installed, find them with the Icon tool in the page editor.',
    },
  ];
}

/** Defines the plugin that brings a pack of icons, whatever they are from. */
export function defineIconPack({
  name,
  author,
  license,
  icons,
  samples,
}: Pick<NewIconPack, 'name' | 'author' | 'license' | 'icons'> & {
  /** The names of the icons its page shows. */
  samples: readonly string[];
}): Plugin<'assets'> {
  return definePlugin({
    type: 'assets',
    name,
    about: {
      description: describeIcons({ icons, author: author.name }),
      category: 'Icons',
      ...(author.url && {
        sources: { website: { label: 'Website', url: author.url } },
      }),
      sections: aboutIcons(samples),
    },
    icons: { file: './icons.json', license },
  });
}

/** What someone wrote about a pack, or nothing if that was left to us. */
export function ownDescription({ about }: Plugin<'assets'>, counted: Counted) {
  const description = about?.description ?? '';

  return description === describeIcons(counted) ? '' : description;
}

/** The plugin of a pack that is called or credited in another way. */
export function editIconPack(
  plugin: Plugin<'assets'>,
  { name, description, credits }: z.infer<typeof iconPackDetails>,
  { icons, author }: Counted,
): Plugin<'assets'> {
  return definePlugin({
    ...plugin,
    name,
    about: {
      ...plugin.about,
      description:
        description ||
        describeIcons({ icons, author: credits?.author ?? author }),
    },
    icons: {
      ...plugin.icons!,
      ...(credits && { license: credits.license }),
    },
  });
}

/** The plugin of a pack that has other icons than `before`. */
export function replaceIcons(
  plugin: Plugin<'assets'>,
  { icons, samples }: { icons: number; samples: readonly string[] },
  before: Counted,
): Plugin<'assets'> {
  return definePlugin({
    ...plugin,
    about: {
      ...plugin.about,
      description:
        ownDescription(plugin, before) ||
        describeIcons({ icons, author: before.author }),
      sections: aboutIcons(samples),
    },
  });
}

/** The version after `version`, for a pack that gets other icons. */
export function nextVersion(version: string) {
  const change = Number(/^1\.(\d+)\./.exec(version)?.[1] ?? 0);

  return `1.${change + 1}.0`;
}

/** Who made a pack that someone brought, to come before its license text. */
export function writeCredits(
  pack: string,
  author: string,
  { name, url }: NewIconPack['license'],
) {
  return `${pack} by ${author}\nLicense: ${name} (${url})`;
}
