import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  type AssetView,
  assetCollections,
  assetView,
} from '../../-utils/asset-view';
import { assetsQueryOptions } from '../../-utils/assets';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const filters = {
  all: 'All images',
  pages: 'Used on pages',
  nowhere: 'Not used',
};
const sorts = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  name: 'Name',
  size: 'Largest first',
};

/** Which images are listed, and in what order, wherever that is kept. */
export function AssetViewOptions({
  view: { used, sort },
  onChange,
}: {
  view: AssetView;
  onChange: (change: AssetView) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const { data: assets = [] } = useQuery(assetsQueryOptions(projectId));
  const collections = assetCollections(assets);
  // One that has no images now still says that it is what is asked for.
  const isMissing =
    used !== undefined &&
    !(used in filters) &&
    !collections.some(({ id }) => id === used);

  return (
    <>
      <Select
        disabled={assets.length === 0}
        value={used ?? 'all'}
        onValueChange={(value) =>
          onChange({ used: assetView.parse({ used: value }).used })
        }
      >
        <SelectTrigger
          size='sm'
          aria-label='Show images'
          className='max-w-44 min-w-0'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(filters).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
          {(collections.length > 0 || isMissing) && (
            <SelectGroup>
              <SelectLabel>Used in a collection</SelectLabel>
              {collections.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
              {isMissing && (
                <SelectItem value={used}>Another collection</SelectItem>
              )}
            </SelectGroup>
          )}
        </SelectContent>
      </Select>
      <Select
        disabled={assets.length === 0}
        value={sort ?? 'newest'}
        onValueChange={(value) =>
          onChange({ sort: assetView.parse({ sort: value }).sort })
        }
      >
        <SelectTrigger size='sm' aria-label='Sort images'>
          <SelectValue />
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
