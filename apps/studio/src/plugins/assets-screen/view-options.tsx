import { useNavigate, useSearch } from '@tanstack/react-router';
import { AssetViewOptions } from '../../routes/_studio/projects/-components/assets/view-options';

/**
 * Which images the screen lists. The bar has its controls as soon as Assets is
 * asked for, which can be before it opens.
 */
export function useAssetView() {
  const { used, sort } =
    useSearch({
      from: '/_studio/projects/$projectId/$screen',
      shouldThrow: false,
    }) ?? {};

  return { used, sort };
}

/** The filter and order of the images, kept in the address. */
export function AssetsViewOptions() {
  const view = useAssetView();
  const navigate = useNavigate();

  return (
    <AssetViewOptions
      view={view}
      onChange={(change) =>
        void navigate({
          to: '.',
          replace: true,
          resetScroll: false,
          search: (previous) => ({ ...previous, ...change }),
        })
      }
    />
  );
}
