import { useParams } from '@tanstack/react-router';
import { pluginCategory } from '../../../-utils/plugins';
import { usePluginSearch } from './plugin-search';

/** The page's category, or the category behind an open detail panel. */
export function useCatalogView() {
  const { category } = useParams({ strict: false });
  const search = usePluginSearch();
  const selected = pluginCategory.safeParse(category).data ?? search.browse;

  return { category: selected, search };
}
