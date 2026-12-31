import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { useAllowed } from '@texivora/plugin-sdk-react';
import { SettingsItem, SettingsList } from '@texivora/settings-ui-plugin';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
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
import { FileIcon, MoreHorizontal, Upload } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { files, type ProjectFile } from './index';
import { RenameDialog } from './rename-dialog';
import {
  useProjectFiles,
  useRecover,
  useRemove,
  useRemovedFiles,
  useUpload,
} from './use-project-files';
import { addressOf, kindOf, reasonOf, sizeOf } from './utils';

type Failed = { name: string; error: unknown }[];

/** The list with what is above it, also while it loads. */
function FilesArea({
  action,
  onFiles,
  children,
}: {
  action?: ReactNode;
  onFiles?: ((chosen: readonly File[]) => void) | undefined;
  children: ReactNode;
}) {
  return (
    <div
      className='min-h-0 flex-1 overflow-y-auto p-4'
      {...(onFiles && {
        onDragOver: (event) => event.preventDefault(),
        onDrop: (event) => {
          event.preventDefault();
          onFiles([...event.dataTransfer.files]);
        },
      })}
    >
      <div className='mx-auto max-w-3xl space-y-4'>
        <div className='flex items-center justify-between gap-4'>
          <p className='text-sm text-muted-foreground'>
            These are private to the project, apart from those that you put on
            the site.
          </p>
          {action}
        </div>
        {children}
      </div>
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

/** The shape of the list until it is there. */
function RowsLoading() {
  return (
    <SettingsList>
      {['first', 'second', 'third'].map((row) => (
        <SettingsItem key={row}>
          <ActionRow>
            <ActionRowTitle>
              <Skeleton className='my-0.5 h-4 w-40' />
            </ActionRowTitle>
            <ActionRowDescription>
              <Skeleton className='my-0.5 h-3 w-24' />
            </ActionRowDescription>
          </ActionRow>
        </SettingsItem>
      ))}
    </SettingsList>
  );
}

export function FilesLoading() {
  const canUpload = useAllowed(files, 'upload');

  return (
    <FilesArea action={canUpload && <UploadButton />}>
      <RowsLoading />
    </FilesArea>
  );
}

function FileMenu({
  projectId,
  site,
  file,
}: {
  projectId: string;
  site: string | undefined;
  file: ProjectFile;
}) {
  const [isRenaming, setIsRenaming] = useState(false);
  const canRename = useAllowed(files, 'rename');
  const canRemove = useAllowed(files, 'remove');
  const remove = useRemove(projectId);

  if (!canRename && !canRemove && !file.isPublic) {
    return null;
  }

  return (
    <ActionRowAction
      problem={remove.isError ? reasonOf(remove.error) : undefined}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={`More for ${file.name}`}
            disabled={remove.isPending}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          {file.isPublic && (
            <DropdownMenuItem
              onSelect={() =>
                void navigator.clipboard
                  .writeText(addressOf(file, site))
                  // It can also be selected where the file is open.
                  .catch(() => undefined)
              }
            >
              Copy address
            </DropdownMenuItem>
          )}
          {canRename && (
            <DropdownMenuItem onSelect={() => setIsRenaming(true)}>
              Rename
            </DropdownMenuItem>
          )}
          {canRemove && (
            <DropdownMenuItem onSelect={() => remove.mutate(file.id)}>
              Remove
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {isRenaming && (
        <RenameDialog
          projectId={projectId}
          file={file}
          onClose={() => setIsRenaming(false)}
        />
      )}
    </ActionRowAction>
  );
}

function FileRow({
  file,
  onOpen,
  children,
}: {
  file: ProjectFile;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const details = [
    kindOf(file),
    sizeOf(file.size),
    ...(file.isPublic ? ['On the site'] : []),
  ];

  return (
    <SettingsItem>
      <ActionRow>
        <ActionRowTitle>
          {onOpen ? (
            <button
              type='button'
              className='cursor-pointer truncate text-left underline-offset-4 outline-none hover:underline focus-visible:underline'
              onClick={onOpen}
            >
              {file.name}
            </button>
          ) : (
            file.name
          )}
        </ActionRowTitle>
        <ActionRowDescription>{details.join(' · ')}</ActionRowDescription>
        {children}
      </ActionRow>
    </SettingsItem>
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
    <ActionRowAction
      problem={recover.isError ? reasonOf(recover.error) : undefined}
    >
      <Button
        size='sm'
        variant='outline'
        aria-label={`Recover ${file.name}`}
        disabled={recover.isPending}
        onClick={() => recover.mutate(file.id)}
      >
        Recover
      </Button>
    </ActionRowAction>
  );
}

/** What was removed, for people who can bring it back. */
function RemovedFiles({ projectId }: { projectId: string }) {
  const [isShown, setIsShown] = useState(false);
  const removed = useRemovedFiles(projectId, isShown);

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
      {isShown && removed.isPending && <RowsLoading />}
      {isShown && removed.isError && (
        <Alert variant='destructive'>
          <AlertDescription>{reasonOf(removed.error)}</AlertDescription>
        </Alert>
      )}
      {isShown && removed.data?.length === 0 && (
        <p className='px-3 text-sm text-muted-foreground'>
          Nothing was removed.
        </p>
      )}
      {isShown && removed.data && removed.data.length > 0 && (
        <SettingsList>
          {removed.data.map((file) => (
            <FileRow key={file.id} file={file}>
              <RecoverButton projectId={projectId} file={file} />
            </FileRow>
          ))}
        </SettingsList>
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
  onOpen,
}: {
  projectId: string;
  site: string | undefined;
  onOpen: (id: string) => void;
}) {
  const found = useProjectFiles(projectId);
  const upload = useUpload(projectId);
  const canUpload = useAllowed(files, 'upload');
  const canSeeRemoved = useAllowed(files, 'removed');
  const canRecover = useAllowed(files, 'recover');

  if (found.isPending) {
    return <FilesLoading />;
  }

  return (
    <FilesArea
      action={
        canUpload && (
          <UploadButton isPending={upload.isPending} onFiles={upload.mutate} />
        )
      }
      onFiles={canUpload ? upload.mutate : undefined}
    >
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
              <FileIcon />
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
        <SettingsList>
          {found.data.map((file) => (
            <FileRow key={file.id} file={file} onOpen={() => onOpen(file.id)}>
              <FileMenu projectId={projectId} site={site} file={file} />
            </FileRow>
          ))}
        </SettingsList>
      )}
      {canSeeRemoved && canRecover && <RemovedFiles projectId={projectId} />}
    </FilesArea>
  );
}
