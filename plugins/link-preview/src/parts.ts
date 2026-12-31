import type { SourceCell, ValueSourceProps } from '@texivora/editor-plugin';
import { z } from 'zod';
import type { LinkDetails } from './details';

export const linkPart = z.enum([
  'title',
  'description',
  'site',
  'image',
  'icon',
]);
export type LinkPart = z.infer<typeof linkPart>;

export const linkSettings = z.strictObject({
  part: linkPart.meta({
    description: 'What to show of the page that the input `link` leads to.',
  }),
});

export const partNames: Record<LinkPart, string> = {
  title: 'Title',
  description: 'Description',
  site: 'Site name',
  image: 'Image',
  icon: 'Icon',
};

const imageParts: readonly LinkPart[] = ['image', 'icon'];

/** What of a preview can show in a place. */
export function partsFor(shows: ValueSourceProps['shows']) {
  return linkPart.options.filter(
    (part) =>
      shows === undefined || imageParts.includes(part) === (shows === 'image'),
  );
}

/** One part as a value, or nothing if the page doesn't have it. */
export function cellOf(
  details: LinkDetails,
  part: LinkPart,
): SourceCell | undefined {
  const value = details[part];

  return value === undefined
    ? undefined
    : { value, type: imageParts.includes(part) ? 'image' : 'text' };
}

/** The address of a page that a link leads to, or nothing if it is none. */
export function pageAt(link: unknown) {
  if (typeof link !== 'string' || !URL.canParse(link)) {
    return undefined;
  }

  const address = new URL(link);
  address.hash = '';

  return /^https?:$/.test(address.protocol) && address.href.length <= 2000
    ? address.href
    : undefined;
}
