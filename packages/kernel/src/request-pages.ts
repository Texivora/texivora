import { z } from 'zod';
import { pageAddressSlug } from './sites';

/**
 * The pages of a release that can depend on the visit: on parameters in the
 * address, or on the time. The sites Worker reads the list to know which
 * pages to render when they are visited; all others are files.
 */
export const requestPages = z
  .object({
    version: z.literal(1),
    /** Changes whenever the release's data may have, so nothing older is reused. */
    data: z.string(),
    pages: z.array(
      z
        .object({
          id: z.string(),
          /** Its address, as in `events` or `posts/:slug`. Home's is empty. */
          slug: z.string(),
          /** Whether it is made for each item of a collection. */
          items: z.boolean(),
          /** Items without a page here: another page has their address. */
          taken: z.array(z.string()).optional(),
          /** The search parameters it reads. */
          parameters: z.array(z.string()),
          /** Whether it reads the time, so every visit may differ. */
          clock: z.boolean(),
        })
        .strict(),
    ),
  })
  .strict();

export type RequestPages = z.infer<typeof requestPages>;

/** The file beside a release's source that holds its `requestPages`. */
export const requestPagesFile = 'requests.json';

/**
 * Where a release serves the images only a visit shows, each set under the
 * name of its data. Once the data has another name, the old ones are gone.
 */
export const visitImagesDirectory = '_site/visits/';

/** The most of a parameter's value a page reads. */
export const maximumParameterLength = 1000;

/** One visit to a page that depends on it. */
export type PageVisit = {
  pageId: string;
  /** The item's address, on a page made for items. */
  item?: string | undefined;
  /** The search parameters the page reads that the visit gives a value. */
  search: ReadonlyMap<string, string>;
};

/**
 * The page to render for a visit to a release file, or undefined when the
 * file says the same: it was rendered with every parameter empty.
 */
export function pageVisit(
  { pages }: RequestPages,
  file: string,
  search: URLSearchParams,
): PageVisit | undefined {
  if (file !== 'index.html' && !file.endsWith('/index.html')) {
    return undefined;
  }

  const address = file.slice(0, -'index.html'.length).replace(/\/$/, '');
  const slash = address.lastIndexOf('/');
  const item = address.slice(slash + 1);
  const page = pages.find((candidate) =>
    candidate.items
      ? slash > 0 &&
        pageAddressSlug(candidate.slug) === address.slice(0, slash) &&
        !candidate.taken?.includes(item)
      : candidate.slug === address,
  );

  if (!page) {
    return undefined;
  }

  const given = new Map(
    page.parameters.toSorted().flatMap((name) => {
      const value = search.get(name)?.slice(0, maximumParameterLength);

      return value?.trim() ? [[name, value] as const] : [];
    }),
  );

  return page.clock || given.size > 0
    ? {
        pageId: page.id,
        ...(page.items && { item }),
        search: given,
      }
    : undefined;
}
