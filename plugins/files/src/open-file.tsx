import {
  PluginView,
  useAllowed,
  useContributions,
} from '@texivora/plugin-sdk-react';
import type { ScreenProps } from '@texivora/tabs-plugin';
import { ScreenActions } from '@texivora/tabs-plugin/react';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { CopyButton } from '@texivora/ui/components/copy-button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import { ArrowLeft, Clock, Download, Replace } from 'lucide-react';
import { type ReactNode, useId, useRef, useState } from 'react';
import { useOpeners } from './get-ready';
import { type FileVersion, files, type ProjectFile } from './index';
import {
  useContent,
  useProjectFiles,
  useReplace,
  useRestore,
  useSetPublic,
  useVersion,
  useVersions,
} from './use-project-files';
import {
  download,
  endingOf,
  kindOf,
  publicAddressOf,
  reasonOf,
  sizeOf,
  takesType,
} from './utils';

const time = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

type FileHeaderProps = {
  title: ReactNode;
  actions?: ReactNode;
  list: string;
};

function FileHeader({ title, actions, list }: FileHeaderProps) {
  return (
    <div className='flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm'>
      <Button variant='ghost' size='icon-sm' asChild>
        <a href={list} aria-label='All files'>
          <ArrowLeft />
        </a>
      </Button>
      <div className='min-w-0 flex-1 truncate font-medium'>{title}</div>
      {actions}
    </div>
  );
}

/** The bar with its name, and the file below. */
function FileArea({
  children,
  ...header
}: FileHeaderProps & {
  children: ReactNode;
}) {
  return (
    <div className='flex min-h-0 flex-1 flex-col text-sm'>
      <ScreenActions>
        <FileHeader {...header} />
      </ScreenActions>
      {children}
    </div>
  );
}

export function FileLoadingHeader({
  list,
  isOlder,
}: {
  list: string;
  isOlder: boolean;
}) {
  const canSetPublic = useAllowed(files, 'setPublic');
  const canSeeVersions = useAllowed(files, 'versions');
  const canReplace = useAllowed(files, 'replace');
  const switchId = useId();

  return (
    <FileHeader
      title={<Skeleton className='h-4 w-40' />}
      list={list}
      actions={
        <>
          {canSetPublic && (
            <>
              <label htmlFor={switchId}>On the site</label>
              <Switch id={switchId} disabled />
            </>
          )}
          {canSeeVersions && (
            <Button size='sm' variant='outline' disabled>
              <Clock /> Versions
            </Button>
          )}
          {canReplace && !isOlder && (
            <Button size='sm' variant='outline' disabled>
              <Replace /> Replace
            </Button>
          )}
          <Button
            size='icon-sm'
            variant='outline'
            aria-label='Download'
            disabled
          >
            <Download />
          </Button>
        </>
      }
    />
  );
}

export function FileLoadingContent({
  newest,
}: {
  newest?: string | undefined;
}) {
  const canRestore = useAllowed(files, 'restore');

  return (
    <>
      {newest && (
        <VersionBar>
          <span className='flex flex-1 items-center gap-1'>
            This is how it was on <Skeleton className='inline-block h-4 w-36' />
            .
          </span>
          <NewestVersionLink href={newest} />
          {canRestore && (
            <Button size='sm' disabled>
              Go back to this one
            </Button>
          )}
        </VersionBar>
      )}
      <Skeleton className='m-4 flex-1' />
    </>
  );
}

/** Whether everybody can open it, and where. */
function OnSite({
  projectId,
  site,
  file,
}: {
  projectId: string;
  site: string | undefined;
  file: ProjectFile;
}) {
  const id = useId();
  const setPublic = useSetPublic(projectId, file.id);
  const canChange = useAllowed(files, 'setPublic');
  const address = publicAddressOf(file, site);

  return (
    <div className='flex min-w-0 flex-wrap items-center gap-2'>
      {address && (
        <>
          <code className='max-w-64 truncate text-xs text-muted-foreground'>
            {address}
          </code>
          <CopyButton value={address} aria-label='Copy address' />
        </>
      )}
      {file.isPublic && !address && (
        <span className='text-muted-foreground'>
          {canChange ? 'There once the site is published' : 'On the site'}
        </span>
      )}
      {canChange && (
        <>
          <label htmlFor={id}>On the site</label>
          <Switch
            id={id}
            checked={setPublic.isPending ? setPublic.variables : file.isPublic}
            disabled={setPublic.isPending}
            onCheckedChange={(isPublic) => setPublic.mutate(isPublic)}
          />
        </>
      )}
      {setPublic.isError && (
        <p role='alert' className='text-destructive'>
          {reasonOf(setPublic.error)}
        </p>
      )}
    </div>
  );
}

function ReplaceButton({
  projectId,
  file,
}: {
  projectId: string;
  file: ProjectFile;
}) {
  const input = useRef<HTMLInputElement>(null);
  const replace = useReplace(projectId, file.id);

  return (
    <>
      {replace.isError && (
        <p role='alert' className='text-destructive'>
          {reasonOf(replace.error)}
        </p>
      )}
      <Button
        size='sm'
        variant='outline'
        title='The address stays the same'
        disabled={replace.isPending}
        onClick={() => input.current?.click()}
      >
        {replace.isPending ? <Spinner /> : <Replace />} Replace
      </Button>
      <input
        ref={input}
        type='file'
        hidden
        aria-label={`Choose a new ${file.name}`}
        // Its type can't change, as its name says what it is.
        accept={endingOf(file.name)}
        onChange={({ target }) => {
          const [chosen] = target.files ?? [];

          if (chosen) {
            replace.mutate(chosen);
          }

          // So that the same file can be chosen again.
          target.value = '';
        }}
      />
    </>
  );
}

function VersionRow({
  version,
  isNewest,
  isShown,
  onShow,
}: {
  version: FileVersion;
  isNewest: boolean;
  isShown: boolean;
  onShow: () => void;
}) {
  return (
    <li>
      <Button
        variant={isShown ? 'secondary' : 'ghost'}
        aria-current={isShown || undefined}
        className='h-auto w-full justify-between px-2 py-1.5 font-normal'
        onClick={onShow}
      >
        <span>{time.format(version.savedAt)}</span>
        <span className='text-xs text-muted-foreground'>
          {isNewest ? 'Newest' : sizeOf(version.size)}
        </span>
      </Button>
    </li>
  );
}

/** Everything that was in the file, to look at one again. */
function Versions({
  projectId,
  file,
  shown,
  onShow,
}: {
  projectId: string;
  file: ProjectFile;
  shown: string | undefined;
  onShow: (version: string | undefined) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const versions = useVersions(projectId, file.id, isOpen);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button size='sm' variant='outline'>
          <Clock /> Versions
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        className='max-h-(--radix-popover-content-available-height) gap-2 overflow-y-auto p-2'
      >
        <PopoverTitle className='px-2 pt-1'>Versions</PopoverTitle>
        {versions.isPending && (
          <div className='space-y-2 px-2 pb-2'>
            <Skeleton className='h-5 w-full' />
            <Skeleton className='h-5 w-full' />
          </div>
        )}
        {versions.isError && (
          <p role='alert' className='px-2 text-destructive'>
            {reasonOf(versions.error)}
          </p>
        )}
        <ul>
          {versions.data?.pages.flat().map((version, index) => (
            <VersionRow
              key={version.id}
              version={version}
              isNewest={index === 0}
              isShown={shown ? shown === version.id : index === 0}
              onShow={() => {
                onShow(index === 0 ? undefined : version.id);
                setIsOpen(false);
              }}
            />
          ))}
        </ul>
        {versions.hasNextPage && (
          <Button
            size='sm'
            variant='ghost'
            disabled={versions.isFetchingNextPage}
            onClick={() => void versions.fetchNextPage()}
          >
            Show older ones
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

function VersionBar({ children }: { children: ReactNode }) {
  return (
    <div
      role='status'
      className='flex flex-wrap items-center gap-2 border-b bg-muted/50 px-3 py-1.5 text-sm'
    >
      {children}
    </div>
  );
}

function NewestVersionLink({ href }: { href: string }) {
  return (
    <Button size='sm' variant='outline' asChild>
      <a href={href}>See the newest</a>
    </Button>
  );
}

/** Says that this is not the newest one, and lets someone go back to it. */
function OlderVersion({
  projectId,
  id,
  version,
  newest,
  onDone,
}: {
  projectId: string;
  id: string;
  version: FileVersion;
  newest: string;
  onDone: () => void;
}) {
  const restore = useRestore(projectId, id);
  const canRestore = useAllowed(files, 'restore');

  return (
    <VersionBar>
      <span className='flex-1'>
        This is how it was on {time.format(version.savedAt)}.
      </span>
      {restore.isError && (
        <span className='text-destructive'>{reasonOf(restore.error)}</span>
      )}
      <NewestVersionLink href={newest} />
      {canRestore && (
        <Button
          size='sm'
          disabled={restore.isPending}
          onClick={() => restore.mutate(version.id, { onSuccess: onDone })}
        >
          Go back to this one
        </Button>
      )}
    </VersionBar>
  );
}

/** One version of a file, drawn by a plugin that can. */
function Opened({
  projectId,
  site,
  file,
  version,
  versions,
  list,
  newest,
  onOpen,
  onLeaveVersion,
}: {
  projectId: string;
  site: string | undefined;
  file: ProjectFile;
  /** The one that is shown, when that is not the newest. */
  version: FileVersion | undefined;
  versions: ReactNode;
  list: string;
  newest: string;
  onOpen: (id: string) => void;
  onLeaveVersion: () => void;
}) {
  const { id, name, contentType } = file;
  const { content, size } = version ?? file;
  const load = useContent(projectId, content);
  const replace = useReplace(projectId, id);
  const canReplace = useAllowed(files, 'replace');
  const [chosen, setChosen] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [isEdited, setIsEdited] = useState(false);
  const openers = useOpeners(contentType);
  const tools = useContributions(files, 'tools').filter(({ value }) =>
    takesType(value.contentTypes, contentType),
  );
  const opener = openers.find((item) => item.id === chosen) ?? openers[0];
  const props = {
    projectId,
    file: { id, name, contentType, content },
    load,
    ...(canReplace &&
      !version && {
        save: async (next: Blob) => {
          await replace.mutateAsync(next);
        },
      }),
  };

  return (
    <FileArea
      title={name}
      list={list}
      actions={
        <>
          <OnSite projectId={projectId} site={site} file={file} />
          {tools.map(({ id, plugin, value }) => (
            <PluginView
              key={id}
              plugin={plugin}
              view={value.view}
              props={{ ...props, isEdited, onOpen }}
            />
          ))}
          {openers.length > 1 && opener && (
            <Select value={opener.id} onValueChange={setChosen}>
              <SelectTrigger size='sm' aria-label='Open with'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {openers.map(({ id, value }) => (
                  <SelectItem key={id} value={id}>
                    {value.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {versions}
          {canReplace && !version && (
            <ReplaceButton projectId={projectId} file={file} />
          )}
          <Button
            size='icon-sm'
            variant='outline'
            aria-label='Download'
            onClick={() =>
              void load().then(
                (blob) => download(blob, name),
                (error: unknown) => setProblem(reasonOf(error)),
              )
            }
          >
            <Download />
          </Button>
        </>
      }
    >
      {version && (
        <OlderVersion
          projectId={projectId}
          id={id}
          version={version}
          newest={newest}
          onDone={onLeaveVersion}
        />
      )}
      {problem && (
        <Alert variant='destructive' className='m-3 w-auto'>
          <AlertDescription>{problem}</AlertDescription>
        </Alert>
      )}
      {opener ? (
        <PluginView
          // What someone typed is not part of an older version, which can have
          // the same content. What was saved shows without starting over.
          key={`${opener.id}/${version?.id ?? 'newest'}`}
          plugin={opener.plugin}
          view={opener.value.view}
          props={{ ...props, onEdited: setIsEdited }}
          loading={<FileLoadingContent />}
          failed={
            <p role='alert' className='p-4'>
              This file can’t be shown right now. You can still download it.
            </p>
          }
        />
      ) : (
        <p className='p-4 text-muted-foreground'>
          {kindOf(file)} · {sizeOf(size)}. No plugin can show this type of file
          here, so download it to open it.
        </p>
      )}
    </FileArea>
  );
}

/** A file with what to do with it. */
export function FileView({
  projectId,
  site,
  id,
  version,
  onOpen,
  addressOf,
}: Pick<ScreenProps, 'projectId' | 'site' | 'onOpen' | 'addressOf'> & {
  id: string;
  /** Without one, the newest shows. */
  version: string | undefined;
}) {
  const found = useProjectFiles(projectId);
  const canSeeVersions = useAllowed(files, 'versions');
  const older = useVersion(projectId, id, version);
  const file = found.data?.find((item) => item.id === id);

  if (found.isPending || (version && older.isPending)) {
    return (
      <>
        <ScreenActions>
          <FileLoadingHeader list={addressOf()} isOlder={Boolean(version)} />
        </ScreenActions>
        <FileLoadingContent newest={version ? addressOf(id) : undefined} />
      </>
    );
  }

  if (!file || (version && !older.data)) {
    return (
      <FileArea title='Files' list={addressOf()}>
        <p role='alert' className='p-4'>
          {found.isError || older.isError
            ? reasonOf(found.error ?? older.error)
            : 'This file is not there any more.'}
        </p>
      </FileArea>
    );
  }

  return (
    <Opened
      projectId={projectId}
      site={site}
      file={file}
      version={older.data ?? undefined}
      versions={
        canSeeVersions && (
          <Versions
            projectId={projectId}
            file={file}
            shown={version}
            onShow={(next) => onOpen(next ? `${id}/${next}` : id)}
          />
        )
      }
      list={addressOf()}
      newest={addressOf(id)}
      onOpen={onOpen}
      onLeaveVersion={() => onOpen(id)}
    />
  );
}
