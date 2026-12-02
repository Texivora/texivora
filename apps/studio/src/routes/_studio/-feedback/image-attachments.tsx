import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import { ImagePlus, X } from 'lucide-react';
import {
  type ClipboardEvent,
  createContext,
  type DragEvent,
  type ReactNode,
  useContext,
  useRef,
  useState,
} from 'react';
import { useFeedback } from './context';
import {
  compressImage,
  getImageFiles,
  MAX_IMAGES_PER_NOTE,
} from './lib/images';
import type { FeedbackImage } from './lib/types';

type ImageAttachmentsContextValue = {
  images: FeedbackImage[];
  full: boolean;
  addFiles: (files: File[]) => Promise<void>;
  removeImage: (id: string) => void;
};

const ImageAttachmentsContext =
  createContext<ImageAttachmentsContextValue | null>(null);

function useImageAttachments() {
  const context = useContext(ImageAttachmentsContext);

  if (!context) {
    throw new Error(
      'ImageAttachments parts must be rendered inside <ImageAttachments>.',
    );
  }

  return context;
}

/**
 * Images attached to one note box. Paste and drop (on the dropzone) and the attach button all add
 * to it; each image is downscaled and re-encoded before it reaches `onImagesChange`. Changes are
 * passed as updaters so they apply to the latest images once compression finishes.
 */
function ImageAttachments({
  images,
  onImagesChange,
  children,
}: {
  images: FeedbackImage[];
  onImagesChange: (
    update: (current: FeedbackImage[]) => FeedbackImage[],
  ) => void;
  children: ReactNode;
}) {
  const { setStatus } = useFeedback();
  const room = MAX_IMAGES_PER_NOTE - images.length;

  async function addFiles(files: File[]) {
    if (files.length === 0) {
      return;
    }

    if (room <= 0) {
      setStatus({
        tone: 'info',
        message: `A note can have up to ${MAX_IMAGES_PER_NOTE} images.`,
      });

      return;
    }

    try {
      const added = await Promise.all(files.slice(0, room).map(compressImage));

      onImagesChange((current) =>
        [...current, ...added].slice(0, MAX_IMAGES_PER_NOTE),
      );

      if (files.length > room) {
        setStatus({
          tone: 'info',
          message: `Attached ${room} of ${files.length} images; a note can have up to ${MAX_IMAGES_PER_NOTE}.`,
        });
      }
    } catch (error) {
      console.error('Attaching an image failed', error);
      setStatus({
        tone: 'error',
        message: "That image couldn't be attached. Try a PNG or JPEG.",
      });
    }
  }

  function removeImage(id: string) {
    onImagesChange((current) => current.filter((image) => image.id !== id));
  }

  return (
    <ImageAttachmentsContext
      value={{ images, full: room <= 0, addFiles, removeImage }}
    >
      {children}
    </ImageAttachmentsContext>
  );
}

/** Wraps the textarea so pasted or dropped images attach; text pastes and drops work as usual. */
function ImageAttachmentsDropzone({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { addFiles } = useImageAttachments();
  const [dragging, setDragging] = useState(false);

  function handlePaste(event: ClipboardEvent<HTMLFieldSetElement>) {
    const files = getImageFiles(event.clipboardData.files);

    if (files.length === 0) {
      return;
    }

    event.preventDefault();
    void addFiles(files);
  }

  function handleDragOver(event: DragEvent<HTMLFieldSetElement>) {
    if (!event.dataTransfer.types.includes('Files')) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLFieldSetElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLFieldSetElement>) {
    if (!event.dataTransfer.types.includes('Files')) {
      return;
    }

    event.preventDefault();
    setDragging(false);
    void addFiles(getImageFiles(event.dataTransfer.files));
  }

  return (
    <fieldset
      data-dragging={dragging || undefined}
      className={cn(
        'relative min-w-0 rounded-md data-dragging:ring-2 data-dragging:ring-orange-400',
        className,
      )}
      onPaste={handlePaste}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {children}
    </fieldset>
  );
}

/** Opens the file picker; the tooltip also points at paste and drop. */
function ImageAttachmentsButton({
  size = 'icon-sm',
  className,
}: {
  size?: 'icon-xs' | 'icon-sm';
  className?: string;
}) {
  const { full, addFiles } = useImageAttachments();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn('inline-flex', className)}>
          <Button
            type='button'
            variant='ghost'
            size={size}
            disabled={full}
            aria-label='Attach images'
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus />
          </Button>
          <Input
            ref={inputRef}
            type='file'
            accept='image/*'
            multiple
            hidden
            onChange={(event) => {
              void addFiles(getImageFiles(event.target.files));
              event.target.value = '';
            }}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent data-feedback-ui className='z-120'>
        {full
          ? `Up to ${MAX_IMAGES_PER_NOTE} images per note`
          : 'Attach images (or paste or drop them in)'}
      </TooltipContent>
    </Tooltip>
  );
}

/** Removable thumbnails of the attached images; renders nothing when there are none. */
function ImageAttachmentsList({ className }: { className?: string }) {
  const { images, removeImage } = useImageAttachments();

  if (images.length === 0) {
    return null;
  }

  return (
    <ul
      aria-label='Attached images'
      className={cn('flex flex-wrap gap-2', className)}
    >
      {images.map((image) => (
        <li key={image.id} className='relative'>
          <img
            src={image.src}
            alt={image.name}
            title={image.name}
            className='size-14 rounded-md border border-border object-cover'
          />
          <Button
            type='button'
            variant='secondary'
            size='icon-xs'
            aria-label={`Remove ${image.name}`}
            className='absolute -top-1.5 -right-1.5 rounded-full'
            onClick={() => removeImage(image.id)}
          >
            <X />
          </Button>
        </li>
      ))}
    </ul>
  );
}

export {
  ImageAttachments,
  ImageAttachmentsButton,
  ImageAttachmentsDropzone,
  ImageAttachmentsList,
};
