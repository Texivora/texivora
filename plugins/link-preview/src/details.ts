import { DomUtils, parseDocument } from 'htmlparser2';
import { z } from 'zod';

/** What a page says about itself, with images of the project. */
export const linkDetails = z.strictObject({
  title: z.string().optional(),
  description: z.string().optional(),
  /** What the site calls itself, or else its address without the rest. */
  site: z.string(),
  icon: z.string().optional(),
  image: z.string().optional(),
});
export type LinkDetails = z.infer<typeof linkDetails>;

/** How much of a text is kept, which is more than any preview shows. */
const maximumText = 500;

function words(text: string | undefined) {
  return text?.replace(/\s+/g, ' ').trim().slice(0, maximumText) || undefined;
}

/** The largest side of an icon, such as 180 for `180x180`. */
function sizeOf(sizes: string | undefined) {
  return Math.max(0, ...(sizes?.match(/\d+/g) ?? []).map(Number));
}

/**
 * What a page says about itself in its head, as other sites read it. The
 * addresses of its images are in the order to try them.
 */
export function readDetails(html: string, from: string) {
  const elements = DomUtils.getElementsByTagName(
    () => true,
    parseDocument(html),
    true,
  );
  const page = new URL(from);
  const base = elements.find(({ name }) => name === 'base')?.attribs['href'];
  const start = base && URL.canParse(base, page) ? new URL(base, page) : page;

  function metaOf(...names: string[]) {
    for (const name of names) {
      const found = elements.find(
        ({ name: tag, attribs }) =>
          tag === 'meta' &&
          (attribs['property'] ?? attribs['name'])?.toLowerCase() === name &&
          attribs['content']?.trim(),
      );

      if (found) {
        return found.attribs['content'];
      }
    }

    return undefined;
  }

  function addressOf(address: string | undefined) {
    return address && URL.canParse(address, start)
      ? [new URL(address, start).href]
      : [];
  }

  const icons = elements
    .filter(
      ({ name, attribs }) =>
        name === 'link' &&
        /(?:^|\s)(?:apple-touch-icon(?:-precomposed)?|icon)(?:\s|$)/i.test(
          attribs['rel'] ?? '',
        ) &&
        // The library takes neither of these.
        !/svg|\.ico(?:$|\?)|x-icon|vnd\.microsoft/i.test(
          `${attribs['type'] ?? ''} ${attribs['href'] ?? ''}`,
        ),
    )
    .map(({ attribs }) => ({
      href: attribs['href'],
      // One for a home screen is large and has no transparent edges.
      size: /apple/i.test(attribs['rel'] ?? '')
        ? 180
        : sizeOf(attribs['sizes']),
    }))
    .sort((one, other) => other.size - one.size);
  const title = elements.find(({ name }) => name === 'title');

  return {
    title: words(
      metaOf('og:title', 'twitter:title') ??
        (title && DomUtils.textContent(title)),
    ),
    description: words(
      metaOf('og:description', 'twitter:description', 'description'),
    ),
    site:
      words(metaOf('og:site_name', 'application-name')) ??
      page.hostname.replace(/^www\./, ''),
    images: addressOf(
      metaOf('og:image:secure_url', 'og:image', 'twitter:image'),
    ),
    icons: icons.flatMap(({ href }) => addressOf(href)),
  };
}
