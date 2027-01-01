import { getRouteApi, Link } from '@tanstack/react-router';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@texivora/ui/components/hover-card';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { cn } from '@texivora/ui/lib/utils';
import {
  Component,
  Database,
  FileText,
  Globe,
  type LucideIcon,
  PencilLine,
  Plug,
  Variable,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useProjectPermission } from '../../-hooks/project-access';
import { useSiteScreens } from '../../-hooks/site-screens';
import {
  type AssetUse,
  type AssetView,
  assetStatus,
  orderedUses,
  placeKey,
  placeName,
  placeNote,
} from '../../-utils/asset-view';
import type { ProjectAsset } from '../../-utils/assets';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const icons = {
  page: FileText,
  component: Component,
  item: Database,
  variable: Variable,
  draft: PencilLine,
  site: Globe,
  release: Globe,
  plugin: Plug,
} satisfies Record<AssetUse['kind'], LucideIcon>;

const linkStyle =
  'rounded-sm hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-none';

/**
 * Leads to where an image is used, for people who can open that. Others see
 * the same without a link.
 */
function UseLink({ use, children }: { use: AssetUse; children: ReactNode }) {
  const { projectId } = projectRoute.useParams();
  const canEditPages = useProjectPermission('editor.editPages');
  // The editor needs a wider screen.
  const isMobile = useIsMobile();
  const canDesign = canEditPages && !isMobile;
  const canEditContent = useProjectPermission('editor.editContent');
  const canPublish = useProjectPermission('workspace.publishSite');
  const siteScreens = useSiteScreens(projectId);
  const className = cn('flex min-w-0 items-center gap-1.5', linkStyle);
  const text = (
    <span className='flex min-w-0 items-center gap-1.5'>{children}</span>
  );

  if ('archived' in use && use.archived) {
    return text;
  }

  switch (use.kind) {
    case 'page': {
      const { partId, pageId } = use;

      if (canDesign) {
        return (
          <Link
            to='/projects/$projectId/apps/$partId/pages/$pageId'
            params={{ projectId, partId, pageId }}
            className={className}
          >
            {children}
          </Link>
        );
      }

      return canEditContent ? (
        <Link
          to='/projects/$projectId/content/$partId/$pageId'
          params={{ projectId, partId, pageId }}
          className={className}
        >
          {children}
        </Link>
      ) : (
        text
      );
    }

    case 'component':
      return canDesign && use.openIn ? (
        <Link
          to='/projects/$projectId/apps/$partId/pages/$pageId'
          params={{ projectId, ...use.openIn }}
          search={{ component: use.componentId }}
          className={className}
        >
          {children}
        </Link>
      ) : (
        text
      );

    case 'item':
      return (
        <Link
          to='/projects/$projectId/data/$collectionId'
          params={{ projectId, collectionId: use.collectionId }}
          search={{
            item: use.itemId,
            ...(use.environment === 'live' && { env: 'live' }),
          }}
          className={className}
        >
          {children}
        </Link>
      );

    case 'draft':
      return (
        <Link
          to='/projects/$projectId/drafts/$draftId'
          params={{ projectId, draftId: use.draftId }}
          className={className}
        >
          {children}
        </Link>
      );

    case 'site': {
      const screen = siteScreens.find(
        ({ plugin }) => plugin.name === use.plugin,
      );

      return screen ? (
        <Link
          to='/projects/$projectId/apps/$partId/site/$screen'
          params={{ projectId, partId: use.partId, screen: screen.key }}
          className={className}
        >
          {children}
        </Link>
      ) : (
        text
      );
    }

    case 'release':
      return canPublish ? (
        <Link
          to='/projects/$projectId/apps/$partId/releases'
          params={{ projectId, partId: use.partId }}
          className={className}
        >
          {children}
        </Link>
      ) : (
        text
      );

    default:
      return text;
  }
}

/** The icon and name of a place, which can open it. */
function UsePlace({ use, app }: { use: AssetUse; app?: string | null }) {
  const Icon = icons[use.kind];

  return (
    <UseLink use={use}>
      <Icon aria-hidden='true' className='size-3.5 shrink-0' />
      <span className='truncate' title={placeName(use)}>
        {app ? `${app} / ` : ''}
        {placeName(use)}
      </span>
    </UseLink>
  );
}

/** Every place that uses an image, and what can't be told about it. */
export function AssetUses({ asset }: { asset: ProjectAsset }) {
  const { uses, hasHiddenUses } = asset;
  const status = assetStatus(asset);
  // Pages of different apps can share a name.
  const apps = new Set(
    uses.flatMap((use) => (use.kind === 'page' ? [use.partId] : [])),
  );

  return (
    <div className='space-y-1.5 text-sm'>
      {uses.length > 0 && (
        <ul aria-label='Where this image is used' className='space-y-1.5'>
          {uses.map((use) => {
            const note = placeNote(use);

            return (
              <li key={placeKey(use)} className='flex items-center gap-2'>
                <UsePlace
                  use={use}
                  {...(use.kind === 'page' &&
                    apps.size > 1 && { app: use.app })}
                />
                {note && (
                  <span className='shrink-0 text-xs text-muted-foreground'>
                    {note}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {hasHiddenUses && (
        <p className='text-muted-foreground'>
          {uses.length > 0 ? 'Also used' : 'Used'} in a place you can’t see.
        </p>
      )}
      {status === 'unknown' && (
        <p className='text-warning'>
          Unable to check everything that can use this image.
        </p>
      )}
      {status === 'unused' && (
        <p className='text-muted-foreground'>
          Nothing saved or published uses it. Earlier versions and unsaved
          changes aren’t checked.
        </p>
      )}
    </div>
  );
}

/** How often an image is used, as a heading. */
export function usesTitle(asset: ProjectAsset) {
  switch (assetStatus(asset)) {
    case 'used':
      return 'Used in';
    case 'unused':
      return 'Not used';
    case 'unknown':
      return 'May be used';
  }
}

/**
 * The first place that uses an image, on one line, with the others on hover.
 * Those that the filter asks for go first.
 */
export function AssetUseSummary({
  asset,
  view,
}: {
  asset: ProjectAsset;
  view: AssetView;
}) {
  const [first, ...others] = orderedUses(asset, view);

  if (!first) {
    return <span className='truncate'>{shortStatus(asset)}</span>;
  }

  if (others.length === 0 && !asset.hasHiddenUses) {
    return <UsePlace use={first} />;
  }

  return (
    <HoverCard openDelay={150} closeDelay={100}>
      <HoverCardTrigger asChild>
        <div className='flex min-w-0 items-center gap-1.5'>
          <UsePlace use={first} />
          <span className='shrink-0'>
            +{others.length + Number(asset.hasHiddenUses)}
          </span>
        </div>
      </HoverCardTrigger>
      <HoverCardContent align='start' className='w-80'>
        <AssetUses asset={asset} />
      </HoverCardContent>
    </HoverCard>
  );
}

function shortStatus(asset: ProjectAsset) {
  switch (assetStatus(asset)) {
    case 'used':
      return 'Used where you can’t see';
    case 'unused':
      return 'Not used';
    case 'unknown':
      return 'May be used';
  }
}
