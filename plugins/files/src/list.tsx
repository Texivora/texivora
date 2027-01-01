import { Icon } from '@texivora/base-ui-plugin';
import { useAllowed } from '@texivora/plugin-sdk-react';
import type { ScreenProps } from '@texivora/tabs-plugin';
import { ScreenActions } from '@texivora/tabs-plugin/react';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { MoreHorizontal, Upload } from 'lucide-react';
import {
  type ReactElement,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react';
import { GetReady, useOpeners } from './get-ready';
import { files, type ProjectFile } from './index';
import { RenameDialog } from './rename-dialog';
import {
  useProjectFiles,
  useRecover,
  useRemove,
  useRemovedFiles,
  useUpload,
} from './use-project-files';
import { kindOf, publicAddressOf, reasonOf, sizeOf } from './utils';

type Failed = { name: string; error: unknown }[];

/** The drop area for the file cards, also while they load. */
function FilesArea({
  onFiles,
  children,
}: {
  onFiles?: ((chosen: readonly File[]) => void) | undefined;
  children: ReactNode;
}) {
  return (
    <div
      className='min-h-0 flex-1 space-y-4 overflow-y-auto p-4'
      {...(onFiles && {
        onDragOver: (event) => event.preventDefault(),
        onDrop: (event) => {
          event.preventDefault();
          onFiles([...event.dataTransfer.files]);
        },
      })}
    >
      <p className='text-sm text-muted-foreground'>
        These are private to the project, apart from those that you put on the
        site.
      </p>
      {children}
    </div>
  );
}

function UploadButton({
  isPending = false,
  onFiles,
}: {
  isPending?: boolean;
  onFiles?: (chosen: readonly File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <Button
        size='sm'
        disabled={!onFiles || isPending}
        onClick={() => input.current?.click()}
      >
        {isPending ? <Spinner /> : <Upload />} Upload
      </Button>
      <input
        ref={input}
        type='file'
        multiple
        hidden
        aria-label='Choose files'
        onChange={({ target }) => {
          onFiles?.([...(target.files ?? [])]);
          // So that the same file can be chosen again.
          target.value = '';
        }}
      />
    </>
  );
}

const fileCardClass =
  'relative flex min-w-0 flex-col rounded-xl border bg-card text-card-foreground';

function FileGrid({ children }: { children: ReactNode }) {
  return (
    <ul className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-3'>
      {children}
    </ul>
  );
}

function FileCardContent({
  icon,
  status,
  children,
}: {
  icon: ReactNode;
  status?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className='space-y-3 p-3.5'>
      <div className='flex h-10 items-center gap-2 pr-8'>
        {icon}
        {status}
      </div>
      <div className='min-w-0 space-y-0.5'>{children}</div>
    </div>
  );
}

function CardsLoading({ removed = false }: { removed?: boolean }) {
  return (
    <FileGrid>
      {['first', 'second', 'third'].map((card) => (
        <li key={card} className={fileCardClass} aria-hidden='true'>
          <FileCardContent icon={<Skeleton className='size-10 rounded-lg' />}>
            <div className='flex h-5 items-center'>
              <Skeleton className='h-4 w-3/4' />
            </div>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-20' />
            </div>
          </FileCardContent>
          {removed && <Skeleton className='mx-3.5 mb-3.5 h-8 w-20' />}
        </li>
      ))}
    </FileGrid>
  );
}

export function FilesLoadingActions() {
  const canUpload = useAllowed(files, 'upload');

  return canUpload ? <UploadButton /> : null;
}

export function FilesLoading() {
  return (
    <FilesArea>
      <CardsLoading />
    </FilesArea>
  );
}

function FileMenu({
  projectId,
  site,
  file,
  children,
}: {
  projectId: string;
  site: string | undefined;
  file: ProjectFile;
  children: ReactElement;
}) {
  const [isRenaming, setIsRenaming] = useState(false);
  const canRename = useAllowed(files, 'rename');
  const canRemove = useAllowed(files, 'remove');
  const remove = useRemove(projectId);
  const address = publicAddressOf(file, site);
  const actions = [
    ...(address
      ? [
          {
            label: 'Copy address',
            run: () =>
              void navigator.clipboard
                .writeText(address)
                // It can also be selected where the file is open.
                .catch(() => undefined),
          },
        ]
      : []),
    ...(canRename ? [{ label: 'Rename', run: () => setIsRenaming(true) }] : []),
    ...(canRemove
      ? [{ label: 'Remove', run: () => remove.mutate(file.id) }]
      : []),
  ];

  if (actions.length === 0) {
    return children;
  }

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild disabled={remove.isPending}>
          {children}
        </ContextMenuTrigger>
        <ContextMenuContent>
          {actions.map(({ label, run }) => (
            <ContextMenuItem key={label} onSelect={run}>
              {label}
            </ContextMenuItem>
          ))}
        </ContextMenuContent>
      </ContextMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={`More for ${file.name}`}
            className='absolute top-2 right-2'
            disabled={remove.isPending}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          {actions.map(({ label, run }) => (
            <DropdownMenuItem key={label} onSelect={run}>
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {remove.isError && (
        <Alert variant='destructive' className='mx-3.5 mb-3.5 w-auto'>
          <AlertDescription>{reasonOf(remove.error)}</AlertDescription>
        </Alert>
      )}
      {isRenaming && (
        <RenameDialog
          projectId={projectId}
          file={file}
          onClose={() => setIsRenaming(false)}
        />
      )}
    </>
  );
}

function FileCard({
  projectId,
  file,
  site,
  href,
  onNear,
}: {
  projectId: string;
  file: ProjectFile;
  site?: string | undefined;
  /** Where it opens. A removed one opens nowhere. */
  href?: string;
  /** Hears that someone is about to open it. */
  onNear?: () => void;
}) {
  const nameId = useId();
  const detailsId = useId();
  const statusId = useId();
  const [opener] = useOpeners(file.contentType);
  const content = (
    <FileCardContent
      icon={
        <div className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground'>
          <Icon
            name={opener?.value.icon ?? 'file'}
            css={{ root: 'width: 1.5rem; height: 1.5rem;' }}
          />
        </div>
      }
      status={
        file.isPublic && (
          <Badge id={statusId} variant='info'>
            On the site
          </Badge>
        )
      }
    >
      <p id={nameId} className='truncate text-sm font-medium' title={file.name}>
        {file.name}
      </p>
      <p id={detailsId} className='text-xs text-muted-foreground'>
        {kindOf(file)} · {sizeOf(file.size)}
      </p>
    </FileCardContent>
  );

  return (
    <li className={fileCardClass}>
      {href ? (
        <FileMenu projectId={projectId} site={site} file={file}>
          <a
            href={href}
            aria-labelledby={nameId}
            aria-describedby={
              file.isPublic ? `${detailsId} ${statusId}` : detailsId
            }
            className='flex-1 rounded-[inherit] outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring'
            onPointerEnter={onNear}
            onPointerDown={onNear}
            onFocus={onNear}
          >
            {content}
          </a>
        </FileMenu>
      ) : (
        <>
          {content}
          <RecoverButton projectId={projectId} file={file} />
        </>
      )}
    </li>
  );
}

function RecoverButton({
  projectId,
  file,
}: {
  projectId: string;
  file: ProjectFile;
}) {
  const recover = useRecover(projectId);

  return (
    <div className='space-y-2 px-3.5 pb-3.5'>
      <Button
        size='sm'
        variant='outline'
        aria-label={`Recover ${file.name}`}
        disabled={recover.isPending}
        onClick={() => recover.mutate(file.id)}
      >
        Recover
      </Button>
      {recover.isError && (
        <Alert variant='destructive'>
          <AlertDescription>{reasonOf(recover.error)}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/** What was removed, for people who can bring it back. */
function RemovedFiles({ projectId }: { projectId: string }) {
  const [isShown, setIsShown] = useState(false);
  const removed = useRemovedFiles(projectId, isShown);
  const found = removed.data?.pages.flat();

  return (
    <section aria-label='Removed files' className='space-y-2'>
      <Button
        size='sm'
        variant='ghost'
        className='text-muted-foreground'
        aria-expanded={isShown}
        onClick={() => setIsShown(!isShown)}
      >
        {isShown ? 'Hide removed files' : 'Show removed files'}
      </Button>
      {isShown && removed.isPending && <CardsLoading removed />}
      {isShown && removed.isError && (
        <Alert variant='destructive'>
          <AlertDescription>{reasonOf(removed.error)}</AlertDescription>
        </Alert>
      )}
      {isShown && found?.length === 0 && (
        <p className='px-3 text-sm text-muted-foreground'>
          Nothing was removed.
        </p>
      )}
      {isShown && found && found.length > 0 && (
        <FileGrid>
          {found.map((file) => (
            <FileCard key={file.id} projectId={projectId} file={file} />
          ))}
        </FileGrid>
      )}
      {isShown && removed.hasNextPage && (
        <Button
          size='sm'
          variant='ghost'
          disabled={removed.isFetchingNextPage}
          onClick={() => void removed.fetchNextPage()}
        >
          Show older ones
        </Button>
      )}
    </section>
  );
}

function UploadProblems({ failed }: { failed: Failed }) {
  return (
    <Alert variant='destructive'>
      <AlertDescription>
        <ul>
          {failed.map(({ name, error }) => (
            <li key={name}>
              {name}: {reasonOf(error)}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

/** Every file of a project, to open, add to and tidy up. */
export function FileList({
  projectId,
  site,
  addressOf,
}: Pick<ScreenProps, 'projectId' | 'site' | 'addressOf'>) {
  const found = useProjectFiles(projectId);
  const [nearId, setNearId] = useState<string>();
  const near = found.data?.find(({ id }) => id === nearId);
  const upload = useUpload(projectId);
  const canUpload = useAllowed(files, 'upload');
  const canSeeRemoved = useAllowed(files, 'removed');
  const canRecover = useAllowed(files, 'recover');

  if (found.isPending) {
    return (
      <>
        <ScreenActions>
          <FilesLoadingActions />
        </ScreenActions>
        <FilesLoading />
      </>
    );
  }

  return (
    <FilesArea onFiles={canUpload ? upload.mutate : undefined}>
      {canUpload && (
        <ScreenActions>
          <UploadButton isPending={upload.isPending} onFiles={upload.mutate} />
        </ScreenActions>
      )}
      {found.isError && (
        <Alert variant='destructive'>
          <AlertDescription>{reasonOf(found.error)}</AlertDescription>
        </Alert>
      )}
      {upload.data && upload.data.length > 0 && (
        <UploadProblems failed={upload.data} />
      )}
      {found.data?.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Icon name='file' />
            </EmptyMedia>
            <EmptyTitle>No files yet</EmptyTitle>
            <EmptyDescription>
              {canUpload
                ? 'Upload or drop a file of any type, up to 25 MB.'
                : 'Nobody uploaded a file yet.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {found.data && found.data.length > 0 && (
        <FileGrid>
          {found.data.map((file) => (
            <FileCard
              key={file.id}
              projectId={projectId}
              site={site}
              file={file}
              href={addressOf(file.id)}
              onNear={() => setNearId(file.id)}
            />
          ))}
        </FileGrid>
      )}
      {near && <GetReady key={near.id} projectId={projectId} file={near} />}
      {canSeeRemoved && canRecover && <RemovedFiles projectId={projectId} />}
    </FilesArea>
  );
}
