import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import { Upload } from 'lucide-react';
import { type ComponentProps, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { notify } from '../../../-utils/notify';
import { assetTypes } from '../../-utils/asset-files';
import {
  deleteAssetMutationOptions,
  type ProjectAsset,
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

/** One image: its preview, then whatever the caller puts below it. */
export function AssetTile({
  src,
  name,
  className,
  children,
  ...props
}: ComponentProps<'li'> & { src: string; name: string }) {
  return (
    <li
      className={cn('overflow-hidden rounded-lg border bg-card', className)}
      {...props}
    >
      <div className='flex aspect-square items-center justify-center bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-size-[16px_16px]'>
        <img
          src={src}
          alt={name}
          loading='lazy'
          className='max-h-full max-w-full object-contain'
        />
      </div>
      {children}
    </li>
  );
}

/**
 * Uploads image files one after another, then reports how many were added and
 * why any were not. Resolves with the images that were added.
 */
export function useAssetUpload() {
  const { projectId } = projectRoute.useParams();
  const upload = useMutation(uploadAssetMutationOptions(projectId));

  async function uploadFiles(files: File[]) {
    const failures: string[] = [];
    const added: ProjectAsset[] = [];

    for (const file of files) {
      try {
        added.push(await upload.mutateAsync({ projectId, file }));
      } catch (error) {
        failures.push(
          `${file.name}: ${error instanceof Error ? error.message : 'Unable to upload the image.'}`,
        );
      }
    }

    if (failures.length === 0) {
      notify.success(
        added.length === 1 ? 'Image added' : `${added.length} images added`,
      );
    } else {
      notify.error(
        added.length > 0
          ? `${added.length} of ${files.length} images added`
          : 'Unable to add the image',
        failures.join(' '),
      );
    }

    return added;
  }

  return { uploadFiles, pending: upload.isPending };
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

/** Confirms removing an image from the library. */
export function AssetDeletion({
  asset,
  onOpenChange,
}: {
  asset: ProjectAsset | undefined;
  onOpenChange: (open: boolean) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const mutation = useMutation({
    ...deleteAssetMutationOptions(projectId),
    onSuccess: () => {
      onOpenChange(false);
      notify.success('Image deleted');
    },
  });

  return (
    <AlertDialog
      open={Boolean(asset)}
      onOpenChange={(next) => {
        if (!mutation.isPending) {
          mutation.reset();
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {asset?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes the image from the project&apos;s library. Sites
            already published with it keep showing it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && (
          <p role='alert' className='text-sm text-destructive'>
            {mutation.error.message}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={mutation.isPending || !asset}
            onClick={(event) => {
              event.preventDefault();

              if (asset) {
                mutation.mutate({ data: { projectId, assetId: asset.id } });
              }
            }}
          >
            Delete image
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
