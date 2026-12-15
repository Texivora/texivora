import { useMutation } from '@tanstack/react-query';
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
import { notify } from '../../../-utils/notify';
import { assetTypes } from '../../-utils/asset-files';
import {
  deleteAssetMutationOptions,
  type ProjectAsset,
  uploadAssetMutationOptions,
} from '../../-utils/assets';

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
 * Picks image files and uploads them one after another, reporting how many
 * were added and why any were not.
 */
export function AssetUploadButton({
  projectId,
  ...props
}: ComponentProps<typeof Button> & { projectId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation(uploadAssetMutationOptions(projectId));

  async function uploadFiles(files: File[]) {
    const failures: string[] = [];

    for (const file of files) {
      try {
        await upload.mutateAsync({ projectId, file });
      } catch (error) {
        failures.push(
          `${file.name}: ${error instanceof Error ? error.message : 'Unable to upload the image.'}`,
        );
      }
    }

    const added = files.length - failures.length;

    if (failures.length === 0) {
      notify.success(added === 1 ? 'Image added' : `${added} images added`);
    } else {
      notify.error(
        added > 0
          ? `${added} of ${files.length} images added`
          : 'Unable to add the image',
        failures.join(' '),
      );
    }
  }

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
            void uploadFiles(files);
          }
        }}
      />
      <Button
        type='button'
        size='sm'
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
        {...props}
      >
        <Upload />
        {upload.isPending ? 'Uploading…' : 'Upload images'}
      </Button>
    </>
  );
}

/** Confirms removing an image from the library. */
export function AssetDeletion({
  projectId,
  asset,
  onOpenChange,
}: {
  projectId: string;
  asset: ProjectAsset | undefined;
  onOpenChange: (open: boolean) => void;
}) {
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
