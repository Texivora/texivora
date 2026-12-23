import { z } from 'zod';
import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
} from './pages';

/** A page a site shows instead of the one that was asked for. */
export const pageRole = z.enum(['notFound', 'error']);

export type PageRole = z.infer<typeof pageRole>;

type RolePage = {
  /** The page's name in Studio. */
  name: string;
  /**
   * Its stored slug. Slugs people choose never start with an underscore, and
   * slugs are unique in an app, so each app has at most one page per role.
   */
  slug: string;
  /** The release file that holds it. */
  file: string;
  /** What the default design says, which is also its title. */
  heading: string;
  text: string;
};

export const rolePages: Record<PageRole, RolePage> = {
  notFound: {
    name: 'Not found',
    slug: '_not-found',
    file: '404.html',
    heading: 'Page not found',
    text: 'This page may have moved, or its address may be mistyped.',
  },
  error: {
    name: 'Error',
    slug: '_error',
    file: '500.html',
    heading: 'Something went wrong',
    text: 'This page could not be loaded. Try again in a moment.',
  },
};

/** The role of the page stored at `slug`, if it is not an ordinary page. */
export function pageRoleOf(slug: string | null | undefined) {
  return pageRole.options.find((role) => rolePages[role].slug === slug);
}

/**
 * The design a role's page starts with, which sites also show while an app
 * has not made its own: a short message and a way back to `homeId`.
 */
export function rolePageDocument(role: PageRole, homeId: string): PageDocument {
  const page = createPageDocument();
  const root = page.nodes[0] as Extract<PageNode, { type: 'rectangle' }>;
  const { heading, text } = rolePages[role];
  const hug = { width: { mode: 'hug' }, height: { mode: 'hug' } } as const;

  return {
    ...page,
    role,
    nodes: [
      {
        ...root,
        layout: {
          ...root.layout,
          align: 'center',
          justify: 'center',
          gap: 16,
          padding: { top: 24, right: 24, bottom: 24, left: 24 },
        },
      },
      {
        id: 'heading',
        parentId: root.id,
        type: 'text',
        variant: 'heading',
        text: heading,
        ...hug,
        appearance: { fontSize: 40, fontWeight: '600', textAlign: 'center' },
      },
      {
        id: 'text',
        parentId: root.id,
        type: 'text',
        variant: 'paragraph',
        text,
        ...hug,
        appearance: { textAlign: 'center' },
      },
      {
        id: 'home',
        parentId: root.id,
        type: 'rectangle',
        text: 'Go to the home page',
        ...hug,
        layout: {
          ...emptyLayout,
          padding: { top: 12, right: 20, bottom: 12, left: 20 },
        },
        appearance: { fill: '#0f172a', color: '#ffffff', radius: 8 },
        action: { type: 'navigate', pageId: homeId },
      },
    ],
  };
}
