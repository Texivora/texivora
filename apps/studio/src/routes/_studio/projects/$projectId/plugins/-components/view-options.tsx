import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useProjectPermission } from '../../../-hooks/project-access';
import type { PluginView } from '../../../-utils/plugins';

const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

const filters = { all: 'All', installed: 'Installed', available: 'Available' };
const sorts = {
  name: 'A to Z',
  'name-desc': 'Z to A',
  installed: 'Installed first',
};

/** Which plugins are listed, and in what order. */
export function PluginViewOptions({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const { show, sort } = pluginsRoute.useSearch();
  const navigate = useNavigate();
  // Others only see plugins that are installed.
  const canDesign = useProjectPermission('design');

  if (!canDesign) {
    return null;
  }

  function change(view: PluginView) {
    void navigate({
      to: '.',
      replace: true,
      resetScroll: false,
      search: (previous) => ({ ...previous, ...view }),
    });
  }

  return (
    <>
      <Select
        disabled={disabled}
        value={show ?? 'all'}
        onValueChange={(value) =>
          change({
            show:
              value === 'installed' || value === 'available'
                ? value
                : undefined,
          })
        }
      >
        <SelectTrigger size='sm' aria-label='Show plugins'>
          <SelectValue>{filters[show ?? 'all']}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {Object.entries(filters).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        disabled={disabled}
        value={sort ?? 'name'}
        onValueChange={(value) =>
          change({
            sort:
              value === 'name-desc' || value === 'installed'
                ? value
                : undefined,
          })
        }
      >
        <SelectTrigger size='sm' aria-label='Sort plugins'>
          <SelectValue>{sorts[sort ?? 'name']}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {Object.entries(sorts).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
