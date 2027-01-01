import { getRouteApi, Link } from '@tanstack/react-router';
import { cn } from '@texivora/ui/lib/utils';
import {
  AppWindow,
  ArrowRight,
  Files,
  Images,
  LayoutGrid,
  Shapes,
  Wrench,
} from 'lucide-react';
import type { PluginCategory } from '../../../-utils/plugins';
import { useCatalogView } from '../-hooks/catalog-view';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const categories = {
  icons: { name: 'Icon packs', icon: Shapes },
  files: { name: 'File plugins', icon: Files },
  utilities: { name: 'Utilities', icon: Wrench },
  interface: { name: 'Interface', icon: AppWindow },
  assets: { name: 'Assets', icon: Images },
} satisfies Record<PluginCategory, { name: string; icon: typeof Files }>;

/** The catalog home is a set of links, available while the plugins load. */
export function PluginCategories() {
  const { projectId } = projectRoute.useParams();
  const { category: selected, search } = useCatalogView();
  const filters = { ...search, browse: undefined };
  const className =
    'flex min-h-20 items-center gap-3 rounded-xl border bg-card p-4 font-medium text-card-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring';

  return (
    <nav aria-label='Plugin categories'>
      <ul className='grid gap-3 @lg/plugins:grid-cols-2 @3xl/plugins:grid-cols-3'>
        {Object.entries(categories).map(([category, { name, icon: Icon }]) => (
          <li key={category}>
            <Link
              to='/projects/$projectId/plugins/categories/$category'
              params={{ projectId, category }}
              search={filters}
              aria-current={category === selected ? 'true' : undefined}
              className={cn(
                className,
                category === selected && 'border-primary bg-accent',
              )}
            >
              <Icon aria-hidden='true' className='size-5 text-primary' />
              {name}
              <ArrowRight
                aria-hidden='true'
                className='ml-auto size-4 text-muted-foreground'
              />
            </Link>
          </li>
        ))}
        <li>
          <Link
            to='/projects/$projectId/plugins'
            params={{ projectId }}
            search={filters}
            activeOptions={{ exact: true, includeSearch: false }}
            aria-current={selected === undefined ? 'true' : undefined}
            className={cn(
              className,
              selected === undefined && 'border-primary bg-accent',
            )}
          >
            <LayoutGrid aria-hidden='true' className='size-5 text-primary' />
            All plugins
            <ArrowRight
              aria-hidden='true'
              className='ml-auto size-4 text-muted-foreground'
            />
          </Link>
        </li>
      </ul>
    </nav>
  );
}
