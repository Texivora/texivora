import { useDebouncedValue } from '@tanstack/react-pacer';
import { useAllowed } from '@texivora/plugin-sdk-react';
import { Button } from '@texivora/ui/components/button';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from '@texivora/ui/components/responsive-dialog';
import { SearchInput } from '@texivora/ui/components/search-input';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type CatalogFont, fonts } from './index';
import { UploadForm } from './upload-form';
import {
  reasonOf,
  useAddedFonts,
  useAddFont,
  useCanSearch,
  useCatalog,
} from './use-fonts';

const rows = 'divide-y rounded-md border';
const row = 'flex h-15 items-center gap-3 px-3';

/** The name of a font, drawn with it once that is loaded and on the screen. */
function FontName({
  font: { id, name, preview, fallback },
}: {
  font: CatalogFont;
}) {
  const shown = useRef<HTMLSpanElement>(null);
  const family = `catalog-${id}`;

  useEffect(() => {
    const element = shown.current;

    if (!element) {
      return;
    }

    const watcher = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        watcher.disconnect();
        // Without it, the name is in the font behind it.
        new FontFace(family, `url("${preview}")`).load().then(
          (face) => document.fonts.add(face),
          () => undefined,
        );
      }
    });
    watcher.observe(element);

    return () => watcher.disconnect();
  }, [family, preview]);

  return (
    <span
      ref={shown}
      className='truncate text-lg leading-snug'
      style={{ fontFamily: `"${family}", ${fallback}` }}
    >
      {name}
    </span>
  );
}

function CatalogRow({
  projectId,
  font,
  isAdded,
}: {
  projectId: string;
  font: CatalogFont;
  isAdded: boolean;
}) {
  const add = useAddFont(projectId);

  return (
    <li className={row}>
      <div className='flex min-w-0 flex-1 flex-col'>
        <FontName font={font} />
        {add.isError ? (
          <span role='alert' className='truncate text-xs text-destructive'>
            {reasonOf(add.error)}
          </span>
        ) : (
          <span className='text-xs text-muted-foreground'>{font.license}</span>
        )}
      </div>
      <Button
        type='button'
        variant='outline'
        size='sm'
        aria-label={isAdded ? `${font.name} is added` : `Add ${font.name}`}
        disabled={isAdded || add.isPending}
        onClick={() => add.mutate(font.id)}
      >
        {add.isPending && <Spinner />}
        {isAdded ? 'Added' : 'Add'}
      </Button>
    </li>
  );
}

function CatalogSkeleton() {
  return (
    <ul className={rows} role='status' aria-label='Loading fonts'>
      {['w-24', 'w-36', 'w-28', 'w-32', 'w-24', 'w-40'].map((width, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the rows never change.
        <li key={index} className={row}>
          <div className='flex flex-1 flex-col gap-1.5'>
            <Skeleton className={`h-5 ${width}`} />
            <Skeleton className='h-3 w-24' />
          </div>
          <Button type='button' variant='outline' size='sm' disabled>
            Add
          </Button>
        </li>
      ))}
    </ul>
  );
}

function CatalogList({
  projectId,
  search,
}: {
  projectId: string;
  search: string;
}) {
  const catalog = useCatalog(search);
  const added = useAddedFonts(projectId);
  const failed = [catalog, added].find(({ isError }) => isError);

  if (failed) {
    return (
      <p role='alert'>
        {catalog.isError
          ? 'The catalog can’t be read right now.'
          : 'Unable to load the project’s fonts.'}
        <Button
          type='button'
          variant='link'
          onClick={() => void failed.refetch()}
        >
          Retry
        </Button>
      </p>
    );
  }

  if (!catalog.data || !added.data) {
    return <CatalogSkeleton />;
  }

  if (catalog.data.length === 0) {
    return (
      <p className='py-8 text-center text-muted-foreground'>
        No open font is called “{search}”.
      </p>
    );
  }

  return (
    <ul className={rows}>
      {catalog.data.map((font) => (
        <CatalogRow
          key={font.id}
          projectId={projectId}
          font={font}
          isAdded={added.data.some(({ catalogId }) => catalogId === font.id)}
        />
      ))}
    </ul>
  );
}

function Catalog({
  projectId,
  onUpload,
}: {
  projectId: string;
  onUpload: () => void;
}) {
  const canUpload = useAllowed(fonts, 'upload');
  const [search, setSearch] = useState('');
  const [wanted] = useDebouncedValue(search.trim(), { wait: 200 });

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Add a font</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          Open fonts, free for any site.
          {canUpload && (
            <>
              {' '}
              Or{' '}
              <button
                type='button'
                className='cursor-pointer underline underline-offset-4 hover:text-foreground'
                onClick={onUpload}
              >
                upload your own
              </button>
              .
            </>
          )}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <div className='max-sm:px-4'>
        <SearchInput
          aria-label='Search fonts'
          placeholder='Search 3,000 fonts'
          maxLength={100}
          value={search}
          onValueChange={setSearch}
        />
      </div>
      <ResponsiveDialogBody className='h-96'>
        <CatalogList projectId={projectId} search={wanted} />
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter>
        <ResponsiveDialogClose asChild>
          <Button type='button' variant='outline'>
            Done
          </Button>
        </ResponsiveDialogClose>
      </ResponsiveDialogFooter>
    </>
  );
}

/** Adds fonts to a project, from the catalog or from files. */
export function FontDialog({
  projectId,
  children,
}: {
  projectId: string;
  /** The button that opens it. */
  children: ReactNode;
}) {
  // Someone who can only upload has no use for the catalog.
  const canAdd = useCanSearch();
  const [isOpen, setIsOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(!canAdd);

  /** Back to the catalog, or closed for someone who can't use it. */
  function leaveUpload() {
    setIsUploading(!canAdd);
    setIsOpen(canAdd);
  }

  return (
    <ResponsiveDialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        setIsUploading(!canAdd);
      }}
    >
      <ResponsiveDialogTrigger asChild>{children}</ResponsiveDialogTrigger>
      <ResponsiveDialogContent>
        {isUploading ? (
          <UploadForm projectId={projectId} onDone={leaveUpload} />
        ) : (
          <Catalog
            projectId={projectId}
            onUpload={() => setIsUploading(true)}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
