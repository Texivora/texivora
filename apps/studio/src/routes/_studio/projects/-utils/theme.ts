import { useQuery } from '@tanstack/react-query';
import type { ColorScheme, ThemeScheme } from '@texivora/kernel';
import { getTheme } from '../../../../server/functions';
import { useProjectSession } from '../../-utils/studio-session';

/** The project's saved theme. */
export function themeQueryOptions(projectId: string) {
  return {
    queryKey: ['theme', projectId],
    queryFn: () => getTheme({ data: { projectId } }),
    staleTime: 30_000,
  };
}

/**
 * The project's theme as Studio shows it: the unsaved draft while there is
 * one, otherwise the saved theme once it has loaded.
 */
export function useProjectTheme(projectId: string) {
  const saved = useQuery(themeQueryOptions(projectId));
  const draft = useProjectSession(projectId).theme;

  return { saved, draft, theme: draft?.values ?? saved.data?.theme };
}

/** The scheme canvases show before one is chosen: the site's own. */
export function defaultScheme(
  colorScheme: ColorScheme | undefined,
): ThemeScheme {
  return colorScheme === 'dark' ? 'dark' : 'light';
}

/** A new token ID, unique enough that two editors never collide. */
export function newTokenId(prefix: 'color' | 'space' | 'radius' | 'text') {
  return `tok_${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
}

/** `base`, or `base 2`, `base 3`… when a token already has that name. */
export function uniqueTokenName(base: string, tokens: { name: string }[]) {
  const names = new Set(tokens.map((token) => token.name.toLowerCase()));
  let name = base;

  for (let suffix = 2; names.has(name.toLowerCase()); suffix += 1) {
    name = `${base} ${suffix}`;
  }

  return name;
}

/** The token with a role, or the first one, for previews. */
export function tokenFor<Token extends { role?: string | undefined }>(
  tokens: Token[],
  role: string,
) {
  return tokens.find((token) => token.role === role) ?? tokens[0];
}
