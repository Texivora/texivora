import {
  useIsMutating,
  useMutation,
  useMutationState,
} from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import { Upload } from 'lucide-react';
import { type ComponentProps, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { notify } from '../../../-utils/notify';
import { assetTypes } from '../../-utils/asset-files';
import {
  uploadAssetKey,
  uploadAssetMutationOptions,
} from '../../-utils/assets';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Images laid out in even tiles that fill the width. */
export function AssetGrid({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn(
        'grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3',
        className,
      )}
      {...props}
    />
  );
}

/** One image's card: its preview, then whatever the caller puts below it. */
export function AssetTile({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn('overflow-hidden rounded-lg border bg-card', className)}
      {...props}
    />
  );
}

/** What an image is called and what can be done with it, below its preview. */
export function AssetTileDetails({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div className={cn('flex items-center gap-1 p-2', className)} {...props} />
  );
}

/** The line below the details that says where an image is used. */
export function AssetTileUse(props: Omit<ComponentProps<'div'>, 'className'>) {
  return (
    <div
      className='mx-2 mb-2 flex h-4 items-center text-xs text-muted-foreground'
      {...props}
    />
  );
}

/** The square, checkered area an image's preview sits on. */
export function AssetTileMedia({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'relative flex aspect-square items-center justify-center bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-size-[16px_16px]',
        className,
      )}
      {...props}
    />
  );
}

/**
 * Uploads image files side by side. Only failures are reported, because the
 * added images appear in the library. Resolves with the images that were
 * added.
 */
export function useAssetUpload() {
  const { projectId } = projectRoute.useParams();
  const upload = useMutation(uploadAssetMutationOptions(projectId));
  const uploading = useIsMutating({ mutationKey: uploadAssetKey(projectId) });

  async function uploadFiles(files: File[]) {
    const results = await Promise.allSettled(
      files.map((file) => upload.mutateAsync({ projectId, file })),
    );
    const added = results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    );
    const failures = results.flatMap((result, index) => {
      if (result.status === 'fulfilled') {
        return [];
      }

      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : 'Unable to upload the image.';

      return [`${files[index]?.name}: ${reason}`];
    });

    if (failures.length > 0) {
      notify.error(
        added.length > 0
          ? `${added.length} of ${files.length} images added`
          : 'Unable to add the image',
        failures.join(' '),
      );
    }

    return added;
  }

  return { uploadFiles, pending: uploading > 0 };
}

/** The files this project is uploading right now, newest first. */
export function usePendingUploads() {
  const { projectId } = projectRoute.useParams();

  return useMutationState({
    filters: { mutationKey: uploadAssetKey(projectId), status: 'pending' },
    select: (mutation) => ({
      id: mutation.mutationId,
      file: (mutation.state.variables as { file: File } | undefined)?.file,
    }),
  })
    .slice()
    .reverse();
}

/** Opens the file picker for image files and hands over the chosen ones. */
export function AssetUploadButton({
  onFiles,
  pending,
  ...props
}: ComponentProps<typeof Button> & {
  onFiles: (files: File[]) => void;
  pending: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <Input
        ref={input}
        type='file'
        multiple
        className='hidden'
        accept={assetTypes.join(',')}
        aria-label='Image files'
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';

          if (files.length > 0) {
            onFiles(files);
          }
        }}
      />
      <Button
        type='button'
        size='sm'
        disabled={pending}
        onClick={() => input.current?.click()}
        {...props}
      >
        <Upload />
        {pending ? 'Uploading…' : 'Upload images'}
      </Button>
    </>
  );
}

/**
 * An area that takes image files dropped from the computer, outlined while
 * files are dragged over it.
 */
export function AssetDropZone({
  onFiles,
  disabled,
  className,
  children,
}: ComponentProps<'div'> & {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const { getRootProps, isDragActive } = useDropzone({
    onDrop: (files) => {
      if (files.length > 0) {
        onFiles(files);
      }
    },
    disabled: disabled ?? false,
    noClick: true,
    noKeyboard: true,
  });

  return (
    <div {...getRootProps({ className: cn('relative', className) })}>
      {children}
      {isDragActive && (
        <div
          data-testid='asset-drop-target'
          className='pointer-events-none absolute inset-2 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-primary/5 text-sm font-medium text-primary'
        >
          Drop images to add them to the library
        </div>
      )}
    </div>
  );
}

/** The whole library, which takes images dropped anywhere on it. */
export function AssetLibraryArea({
  className,
  ...props
}: ComponentProps<typeof AssetDropZone>) {
  return (
    <AssetDropZone
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-auto p-4 [scrollbar-gutter:stable]',
        className,
      )}
      {...props}
    />
  );
}
