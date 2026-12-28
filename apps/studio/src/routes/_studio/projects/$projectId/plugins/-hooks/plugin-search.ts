import { useSearch } from '@tanstack/react-router';

/**
 * What the plugins are searched for, and which are shown. The bar has its
 * controls as soon as Plugins is asked for, which can be before it opens.
 */
export function usePluginSearch() {
  return (
    useSearch({
      from: '/_studio/projects/$projectId/plugins',
      shouldThrow: false,
    }) ?? {}
  );
}
