import { useNavigate } from '@tanstack/react-router';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import type { PluginView } from '../../../-utils/plugins';
import { usePluginSearch } from '../-hooks/plugin-search';
import { useProjectPlugins } from '../-hooks/project-plugins';

/** Filters apply to the visible catalog without changing what can be installed. */
export function CatalogFilters() {
  const { author, source } = usePluginSearch();
  const navigate = useNavigate();
  const authors = [
    ...new Set(
      useProjectPlugins().flatMap((plugin) =>
        plugin.authors.map(({ name }) => name),
      ),
    ),
  ].sort((first, second) => first.localeCompare(second));

  function change(filters: Pick<PluginView, 'author' | 'source'>) {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({ ...previous, ...filters }),
    });
  }

  return (
    <div className='flex flex-wrap gap-2'>
      <Select
        value={author ? `author:${author}` : 'all'}
        onValueChange={(value) =>
          change({ author: value === 'all' ? undefined : value.slice(7) })
        }
      >
        <SelectTrigger size='sm' aria-label='Filter by author'>
          <SelectValue>{author ?? 'All authors'}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='all'>All authors</SelectItem>
          {authors.map((name) => (
            <SelectItem key={name} value={`author:${name}`}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={source ?? 'all'}
        onValueChange={(value) =>
          change({
            source:
              value === 'built-in' || value === 'other' ? value : undefined,
          })
        }
      >
        <SelectTrigger size='sm' aria-label='Filter by plugin source'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='all'>All sources</SelectItem>
          <SelectItem value='built-in'>Built-in</SelectItem>
          <SelectItem value='other'>Other plugins</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
