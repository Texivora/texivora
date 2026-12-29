import { z } from 'zod';

export const settingsViewSearchSchema = z.object({
  fromWorkspace: z.uuid().optional().catch(undefined),
  workspace: z.uuid().optional().catch(undefined),
  settingsQuery: z.string().max(100).optional().catch(undefined),
  /** The role that is edited, or a new one. */
  role: z
    .union([z.literal('new'), z.uuid()])
    .optional()
    .catch(undefined),
  icon: z.enum(['favicon', 'upload', 'monogram']).optional().catch(undefined),
});

export const settingsSearchSchema = settingsViewSearchSchema.extend({
  settings: z
    .string()
    .max(200)
    .refine(
      (value) =>
        value === 'index' ||
        settingsLocation(`/settings/${value}`).scope !== undefined,
    )
    .optional()
    .catch(undefined),
});

const scopeSchema = z.object({
  section: z.enum([
    'agents',
    'appearance',
    'workspaces',
    'applications',
    'keybindings',
  ]),
  workspaceId: z.uuid().optional(),
  applicationId: z.uuid().optional(),
  isNew: z.boolean(),
  isHub: z.boolean(),
});

export function settingsLocation(pathname: string) {
  const marker = pathname.indexOf('/settings');
  const isOpen =
    marker >= 0 &&
    (pathname[marker + 9] === '/' || pathname.length === marker + 9);
  const base = isOpen ? pathname.slice(0, marker) : pathname.replace(/\/$/, '');
  const path = isOpen
    ? pathname
        .slice(marker + 9)
        .replace(/^\//, '')
        .replace(/\/$/, '')
    : '';
  const [section = 'workspaces', id, extra] = path.split('/').filter(Boolean);
  const scope = scopeSchema.safeParse({
    section,
    workspaceId: section === 'workspaces' ? id : undefined,
    applicationId: section === 'applications' && id !== 'new' ? id : undefined,
    isNew: section === 'applications' && id === 'new',
    isHub: path === '',
  });

  return {
    isOpen,
    base,
    path,
    scope:
      scope.success &&
      !extra &&
      !(['agents', 'appearance', 'keybindings'].includes(section) && id)
        ? scope.data
        : undefined,
  };
}

/**
 * Settings appended to a page's URL, such as `/projects/<id>/settings/...`
 * from older links, read as `/settings/...`, so one route opens the overlay
 * for all of them.
 */
export function rewriteSettingsUrl({ url }: { url: URL }) {
  const location = settingsLocation(url.pathname);

  if (!location.isOpen || location.base === '') {
    return undefined;
  }

  const next = new URL(url);
  next.pathname = location.path ? `/settings/${location.path}` : '/settings';

  return next;
}
