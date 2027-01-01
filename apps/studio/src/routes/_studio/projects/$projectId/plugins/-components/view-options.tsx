import { useNavigate } from '@tanstack/react-router';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useProjectPermission } from '../../../-hooks/project-access';
import type { PluginView } from '../../../-utils/plugins';
import { usePluginSearch } from '../-hooks/plugin-search';

const filters = {
  all: 'All',
  installed: 'Installed',
  available: 'Available',
  updates: 'Update available',
};
const sorts = {
  installed: 'Installed first',
  name: 'A to Z',
  'name-desc': 'Z to A',
};

/** Which plugins are listed, and in what order. */
export function PluginViewOptions({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const { show, sort } = usePluginSearch();
  const navigate = useNavigate();
  // Others only see plugins that are installed.
  const canDesign = useProjectPermission('workspace.installPlugins');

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
              value === 'installed' ||
              value === 'available' ||
              value === 'updates'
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
        value={sort ?? 'installed'}
        onValueChange={(value) =>
          change({
            sort: value === 'name' || value === 'name-desc' ? value : undefined,
          })
        }
      >
        <SelectTrigger size='sm' aria-label='Sort plugins'>
          <SelectValue>{sorts[sort ?? 'installed']}</SelectValue>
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
