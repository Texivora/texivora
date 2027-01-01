import { useParams } from '@tanstack/react-router';
import { pluginCategory } from '../../../-utils/plugins';
import { usePluginSearch } from './plugin-search';

/** The page's category, or the category behind an open detail panel. */
export function useCatalogView() {
  const { category, pluginId } = useParams({ strict: false });
  const search = usePluginSearch();
  const selected = pluginCategory.safeParse(category).data ?? search.browse;
  const filters =
    search.q || search.show || search.author || search.source || search.sort;

  return {
    category: search.q ? undefined : selected,
    selected,
    search,
    isListing: Boolean(selected || pluginId || filters || search.listing),
  };
}
