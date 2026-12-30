import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@texivora/ui/components/hover-card';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { cn } from '@texivora/ui/lib/utils';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  FileText,
  ImageIcon,
  Link2,
  Trash2,
  X,
} from 'lucide-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { StudioHeaderSlot } from '../../routes/_studio/-components/shell/header-slot';
import { notify } from '../../routes/_studio/-utils/notify';
import {
  AssetGrid,
  AssetLibraryArea,
  AssetTile,
  AssetTileDetails,
  AssetTileMedia,
  AssetUploadButton,
  useAssetUpload,
  usePendingUploads,
} from '../../routes/_studio/projects/-components/assets/library';
import { ProjectPaneActions } from '../../routes/_studio/projects/-components/pane';
import { StudioScreenBoundary } from '../../routes/_studio/projects/-components/plugin-screen-boundary';
import { useProjectPermission } from '../../routes/_studio/projects/-hooks/project-access';
import {
  assetRule,
  assetUrl,
  formatBytes,
} from '../../routes/_studio/projects/-utils/asset-files';
import {
  assetsQueryOptions,
  deleteAssetMutationOptions,
  type ProjectAsset,
} from '../../routes/_studio/projects/-utils/assets';
import { PaneEmpty } from '../../routes/_studio/projects/$projectId/-layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const screenRoute = getRouteApi('/_studio/projects/$projectId/$screen');

function emptyDescription(canEditImages: boolean) {
  if (canEditImages) {
    return `Upload or drop a ${assetRule}. Every app in this project can use it.`;
  }

  return 'The project’s owners have not uploaded any images.';
}

function assetDetails(asset: ProjectAsset) {
  return `${asset.width} × ${asset.height} · ${formatBytes(asset.size)}`;
}

function usageLabel(count: number) {
  if (count === 1) {
    return 'Used on 1 page';
  }

  return `Used on ${count} pages`;
}

/** The saved pages that show an image, each opening that page. */
function AssetUsage({ asset }: { asset: ProjectAsset }) {
  const { projectId } = projectRoute.useParams();
  // The editor is for owners on wider screens, and closed for archived apps;
  // anyone else sees where the image is used without a link there.
  const canEditImages = useProjectPermission('editor.editImages');
  const isMobile = useIsMobile();
  const canEdit = canEditImages && !isMobile;
  // Pages of different apps can share a name, so name the app when the
  // image is used in more than one.
  const apps = new Set(asset.usedOn.map((usage) => usage.partId));

  if (asset.usedOn.length === 0) {
    return (
      <p className='text-sm text-muted-foreground'>
        No saved page shows this image.
      </p>
    );
  }

  return (
    <ul aria-label='Pages using this image' className='space-y-1'>
      {asset.usedOn.map((usage) => (
        <li key={usage.pageId}>
          {canEdit && !usage.archived ? (
            <Link
              to='/projects/$projectId/apps/$partId/pages/$pageId'
              params={{ projectId, partId: usage.partId, pageId: usage.pageId }}
              className='flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'
            >
              <AssetUsageName usage={usage} withApp={apps.size > 1} />
            </Link>
          ) : (
            <span className='flex items-center gap-2 px-2 py-1.5 text-sm'>
              <AssetUsageName usage={usage} withApp={apps.size > 1} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** A page that shows an image, with its app when that tells pages apart. */
function AssetUsageName({
  usage,
  withApp,
}: {
  usage: ProjectAsset['usedOn'][number];
  withApp: boolean;
}) {
  return (
    <>
      <FileText className='size-4 shrink-0 text-muted-foreground' />
      <span className='truncate'>
        {withApp && usage.app ? `${usage.app} / ` : ''}
        {usage.page}
        {usage.archived ? ' (archived)' : ''}
      </span>
    </>
  );
}

/** A link badge on an image some page shows; hover it to see which. */
function AssetUsageBadge({ asset }: { asset: ProjectAsset }) {
  const label = usageLabel(asset.usedOn.length);

  return (
    <HoverCard openDelay={150} closeDelay={100}>
      <HoverCardTrigger asChild>
        <Button
          type='button'
          variant='secondary'
          size='icon'
          aria-label={label}
          className='absolute top-2 right-2 size-7 cursor-default shadow-sm'
        >
          <Link2 />
        </Button>
      </HoverCardTrigger>
      <HoverCardContent align='end' className='w-64 space-y-2 p-2'>
        <p className='px-2 pt-1 text-xs font-medium text-muted-foreground'>
          {label}
        </p>
        <AssetUsage asset={asset} />
      </HoverCardContent>
    </HoverCard>
  );
}

/** A file on its way to the library: its own preview over a skeleton. */
function PendingAssetTile({ file }: { file: File | undefined }) {
  const [src, setSrc] = useState<string>();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!file) {
      return;
    }

    const url = URL.createObjectURL(file);
    setSrc(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <AssetTile
      aria-busy='true'
      aria-label={`Uploading ${file?.name ?? 'an image'}`}
    >
      <AssetTileMedia>
        {!loaded && <Skeleton className='absolute inset-0 rounded-none' />}
        {src && (
          <img
            src={src}
            alt=''
            className={cn(
              'max-h-full max-w-full object-contain opacity-60 transition-opacity',
              !loaded && 'opacity-0',
            )}
            onLoad={() => setLoaded(true)}
          />
        )}
      </AssetTileMedia>
      <div className='flex items-center gap-2 p-2'>
        <div className='min-w-0 flex-1 space-y-1'>
          <p className='truncate text-sm font-medium'>{file?.name}</p>
          <p className='text-xs text-muted-foreground'>Uploading…</p>
        </div>
        <Spinner className='shrink-0 text-muted-foreground' />
      </div>
    </AssetTile>
  );
}

/**
 * Deletes an image after a second click on the card, so there is no dialog in
 * the way. Only a failure is reported.
 */
function AssetDeleteControl({
  asset,
  confirming,
  onConfirmingChange,
  confirm,
  onDeleted,
}: {
  asset: ProjectAsset;
  confirming: boolean;
  onConfirmingChange: (confirming: boolean) => void;
  /** The confirm button, which the card focuses once its menu closes. */
  confirm: RefObject<HTMLButtonElement | null>;
  /** Runs before the library reloads without the image. */
  onDeleted?: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const deletion = useMutation({
    ...deleteAssetMutationOptions(projectId),
    onSuccess: () => onDeleted?.(),
    onError: (cause) => {
      onConfirmingChange(false);
      notify.error(`Unable to delete ${asset.name}`, cause.message);
    },
  });

  useEffect(() => {
    if (confirming) {
      confirm.current?.focus();
    }
  }, [confirm, confirming]);

  if (deletion.isPending) {
    return <Spinner className='mx-1.5 shrink-0 text-muted-foreground' />;
  }

  if (!confirming) {
    return (
      <Button
        variant='ghost'
        size='icon'
        className='size-7 shrink-0 cursor-pointer'
        aria-label={`Delete ${asset.name}`}
        onClick={() => onConfirmingChange(true)}
      >
        <Trash2 />
      </Button>
    );
  }

  return (
    <div className='flex shrink-0 items-center gap-1'>
      <Button
        variant='ghost'
        size='icon'
        className='size-7 cursor-pointer'
        aria-label='Keep the image'
        onClick={() => onConfirmingChange(false)}
      >
        <X />
      </Button>
      <Button
        ref={confirm}
        variant='destructive'
        size='icon'
        className='size-7 cursor-pointer'
        aria-label={`Confirm deleting ${asset.name}`}
        onClick={() =>
          deletion.mutate({ data: { projectId, assetId: asset.id } })
        }
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onConfirmingChange(false);
          }
        }}
      >
        <Check />
      </Button>
    </div>
  );
}

/** One image: click to preview it, right-click for its actions. */
function AssetCard({ asset }: { asset: ProjectAsset }) {
  const { projectId } = projectRoute.useParams();
  const canEditImages = useProjectPermission('editor.editImages');
  const [confirming, setConfirming] = useState(false);
  const confirm = useRef<HTMLButtonElement>(null);
  // Delete from the menu moves focus to the card's confirm button once the
  // menu closes, instead of back to the card.
  const focusConfirm = useRef(false);
  const src = assetUrl(projectId, asset.id);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <AssetTile>
          <AssetTileMedia>
            <Button
              variant='ghost'
              className='size-full cursor-zoom-in rounded-none p-0 hover:bg-transparent'
              asChild
            >
              <Link
                to='.'
                search={(previous) => ({ ...previous, preview: asset.id })}
                aria-label={`Preview ${asset.name}`}
                data-asset-card={asset.id}
              >
                <img
                  src={src}
                  alt={asset.name}
                  loading='lazy'
                  className='max-h-full max-w-full object-contain'
                />
              </Link>
            </Button>
            {asset.usedOn.length > 0 && <AssetUsageBadge asset={asset} />}
          </AssetTileMedia>
          <AssetTileDetails>
            <div className='min-w-0 flex-1'>
              <p className='truncate text-sm font-medium'>{asset.name}</p>
              <p className='truncate text-xs text-muted-foreground'>
                {assetDetails(asset)}
              </p>
            </div>
            {canEditImages && (
              <AssetDeleteControl
                asset={asset}
                confirming={confirming}
                onConfirmingChange={setConfirming}
                confirm={confirm}
              />
            )}
          </AssetTileDetails>
        </AssetTile>
      </ContextMenuTrigger>
      <ContextMenuContent
        onCloseAutoFocus={(event) => {
          if (focusConfirm.current) {
            focusConfirm.current = false;
            event.preventDefault();
            confirm.current?.focus();
          }
        }}
      >
        <ContextMenuItem asChild className='cursor-pointer'>
          <Link
            to='.'
            search={(previous) => ({ ...previous, preview: asset.id })}
          >
            <Expand />
            Preview
          </Link>
        </ContextMenuItem>
        <ContextMenuItem asChild className='cursor-pointer'>
          <a href={src} download={asset.name}>
            <Download />
            Download
          </a>
        </ContextMenuItem>
        {canEditImages && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem
              variant='destructive'
              className='cursor-pointer'
              onSelect={() => {
                focusConfirm.current = true;
                setConfirming(true);
              }}
            >
              <Trash2 />
              Delete
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** Shows another image, or closes the preview when `preview` is undefined. */
function usePreviewNavigation() {
  const navigate = screenRoute.useNavigate();

  return (preview: string | undefined, replace = true) =>
    navigate({
      search: (previous) => ({ ...previous, preview }),
      replace,
      resetScroll: false,
    });
}

/**
 * The arrow keys step to the previous or next image while the preview is
 * open. They listen on the window, since the step buttons lose focus when
 * they turn off at either end.
 */
function usePreviewKeys(
  previous: string | undefined,
  next: string | undefined,
) {
  const show = usePreviewNavigation();

  useEffect(() => {
    function step(event: KeyboardEvent) {
      const target =
        event.key === 'ArrowLeft'
          ? previous
          : event.key === 'ArrowRight'
            ? next
            : undefined;

      if (
        !target ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }

      event.preventDefault();
      void show(target);
    }

    window.addEventListener('keydown', step);

    return () => window.removeEventListener('keydown', step);
  }, [previous, next, show]);
}

/** The dialog leaves focus to `useReturnFocus`, which knows the image. */
function keepFocus(event: Event) {
  event.preventDefault();
}

/**
 * Returns focus to the card of the image last previewed once the preview
 * closes, whether by its buttons, Escape or browser Back. When that card is
 * gone, such as after deleting the image or opening a link to a missing
 * one, the grid takes focus instead.
 */
function useReturnFocus(preview: string | undefined) {
  const shown = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (preview !== undefined) {
      shown.current = preview;

      return;
    }

    const id = shown.current;
    shown.current = undefined;

    if (id === undefined) {
      return;
    }

    const card = window.document.querySelector<HTMLElement>(
      `[data-asset-card="${CSS.escape(id)}"]`,
    );
    const target =
      card ?? window.document.querySelector<HTMLElement>('[data-asset-grid]');
    target?.focus();
  }, [preview]);
}

/** The preview's Download and Delete for an image. */
function AssetPreviewActions({
  asset,
  onDeleted,
}: {
  asset: ProjectAsset;
  onDeleted: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const canEditImages = useProjectPermission('editor.editImages');
  const [confirming, setConfirming] = useState(false);
  const confirm = useRef<HTMLButtonElement>(null);

  return (
    <div className='flex items-center gap-2'>
      <Button variant='outline' size='sm' asChild>
        <a href={assetUrl(projectId, asset.id)} download={asset.name}>
          <Download />
          Download
        </a>
      </Button>
      {canEditImages && (
        <div className='flex items-center gap-1 rounded-md'>
          <AssetDeleteControl
            key={asset.id}
            asset={asset}
            confirming={confirming}
            onConfirmingChange={setConfirming}
            confirm={confirm}
            onDeleted={onDeleted}
          />
        </div>
      )}
    </div>
  );
}

/**
 * The image named by the `preview` search param at full size, with the
 * pages that show it. Arrow keys and the side buttons step through the
 * library.
 */
function AssetPreview() {
  const { projectId } = projectRoute.useParams();
  const { preview } = screenRoute.useSearch();
  const { data: assets } = useSuspenseQuery(assetsQueryOptions(projectId));
  const show = usePreviewNavigation();
  const index = assets.findIndex((asset) => asset.id === preview);
  const asset = assets[index];
  const previous = index > 0 ? assets[index - 1] : undefined;
  const next = index >= 0 ? assets[index + 1] : undefined;

  usePreviewKeys(previous?.id, next?.id);
  useReturnFocus(preview);

  function close(open: boolean) {
    if (!open) {
      void show(undefined, false);
    }
  }

  if (preview === undefined) {
    return null;
  }

  if (!asset) {
    return (
      <ResponsiveDialog open onOpenChange={close}>
        <ResponsiveDialogContent onCloseAutoFocus={keepFocus}>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>Image not found</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              This image is not in the project&apos;s library. It may have been
              deleted, or the link is wrong.
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogFooter>
            <ResponsiveDialogClose asChild>
              <Button className='cursor-pointer'>Back to the library</Button>
            </ResponsiveDialogClose>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    );
  }

  return (
    <ResponsiveDialog open onOpenChange={close}>
      <ResponsiveDialogContent
        className={{ dialog: 'sm:max-w-4xl', drawer: 'max-h-[95dvh]' }}
        onCloseAutoFocus={keepFocus}
      >
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle className='truncate'>
            {asset.name}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {assetDetails(asset)} · {index + 1} of {assets.length}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody className='space-y-4'>
          <div className='flex items-center gap-2'>
            <Button
              variant='outline'
              size='icon'
              aria-label='Previous image'
              className='shrink-0 cursor-pointer'
              disabled={!previous}
              onClick={() => previous && void show(previous.id)}
            >
              <ChevronLeft />
            </Button>
            <AssetTileMedia className='aspect-auto h-[min(60vh,36rem)] min-w-0 flex-1 rounded-md'>
              <img
                src={assetUrl(projectId, asset.id)}
                alt={asset.name}
                className='max-h-full max-w-full object-contain'
              />
            </AssetTileMedia>
            <Button
              variant='outline'
              size='icon'
              aria-label='Next image'
              className='shrink-0 cursor-pointer'
              disabled={!next}
              onClick={() => next && void show(next.id)}
            >
              <ChevronRight />
            </Button>
          </div>
          <section aria-labelledby='asset-usage-title' className='space-y-1'>
            <h3 id='asset-usage-title' className='text-sm font-medium'>
              {asset.usedOn.length > 0
                ? usageLabel(asset.usedOn.length)
                : 'Not used yet'}
            </h3>
            <AssetUsage asset={asset} />
          </section>
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter className='sm:justify-start'>
          <AssetPreviewActions
            key={asset.id}
            asset={asset}
            // The next image takes its place, or the previous one at the end.
            onDeleted={() => void show((next ?? previous)?.id)}
          />
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** The images, the ones uploading, or what to do while there are none. */
function AssetLibrary() {
  const { projectId } = projectRoute.useParams();
  const { data: assets } = useSuspenseQuery(assetsQueryOptions(projectId));
  const pending = usePendingUploads();
  const canEditImages = useProjectPermission('editor.editImages');

  if (assets.length === 0 && pending.length === 0) {
    return (
      <PaneEmpty
        icon={<ImageIcon />}
        title='No images yet'
        description={emptyDescription(canEditImages)}
      />
    );
  }

  return (
    <AssetGrid aria-label='Images' data-asset-grid tabIndex={-1}>
      {pending.map((upload) => (
        <PendingAssetTile key={upload.id} file={upload.file} />
      ))}
      {assets.map((asset) => (
        <AssetCard key={asset.id} asset={asset} />
      ))}
    </AssetGrid>
  );
}

function Library() {
  const canEditImages = useProjectPermission('editor.editImages');
  const { uploadFiles, pending } = useAssetUpload();

  return (
    <>
      {canEditImages && (
        <StudioHeaderSlot name='page'>
          <ProjectPaneActions>
            <AssetUploadButton
              pending={pending}
              onFiles={(files) => void uploadFiles(files)}
            />
          </ProjectPaneActions>
        </StudioHeaderSlot>
      )}
      <AssetLibraryArea
        disabled={!canEditImages}
        onFiles={(files) => void uploadFiles(files)}
      >
        <AssetLibrary />
      </AssetLibraryArea>
      <AssetPreview />
    </>
  );
}

/** The project's image library, shared by all of its apps. */
export default function AssetsScreen() {
  return (
    <StudioScreenBoundary subject='images'>
      <Library />
    </StudioScreenBoundary>
  );
}
