import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import type { ProjectImages } from '@texivora/workspace-plugin';
import { ImageIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

/** The image that was chosen, or its empty place. */
export function ChosenImage({
  src,
  className,
  ...props
}: ComponentProps<'div'> & { src: string | undefined }) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-background',
        className,
      )}
      {...props}
    >
      {src ? (
        <img src={src} alt='' className='size-full object-cover' />
      ) : (
        <ImageIcon className='size-4 text-muted-foreground' />
      )}
    </div>
  );
}

/** Chooses an image of the project's library, or takes it away again. */
export function ImageButtons({
  name,
  value,
  isRemovable = true,
  onChange,
  imagePicker,
}: Pick<ProjectImages, 'imagePicker'> & {
  /** What it is, such as `share image`. */
  name: string;
  value: string | null;
  /** Not where something else takes it away. */
  isRemovable?: boolean;
  onChange: (assetId: string | null) => void;
}) {
  return (
    <div className='flex items-center gap-1'>
      {imagePicker({
        onPick: onChange,
        children: (
          <Button
            type='button'
            variant='outline'
            size='sm'
            aria-label={value ? `Change ${name}` : `Choose ${name}`}
          >
            {value ? 'Change' : 'Choose'}
          </Button>
        ),
      })}
      {value && isRemovable && (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          aria-label={`Remove ${name}`}
          onClick={() => onChange(null)}
        >
          Remove
        </Button>
      )}
    </div>
  );
}
