import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { cn } from '@texivora/ui/lib/utils';
import { Columns2, File, Grid2X2, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { pageQueryOptions, pagesQueryOptions } from '../../-utils/pages';
import { PageCanvas } from './canvas/surface';

export function EditorViews({
  projectId,
  pageId,
  mode,
  openPages,
  zoom,
  onMode,
  onPages,
  onZoom,
  children,
}: {
  projectId: string;
  pageId: string;
  mode: 'page' | 'overview' | 'split';
  openPages: string[];
  zoom: number;
  onMode: (mode: 'page' | 'overview' | 'split') => void;
  onPages: (pages: string[]) => void;
  onZoom: (zoom: number) => void;
  children: ReactNode;
}) {
  const pages = useQuery(pagesQueryOptions(projectId));
  const companions = (pages.data ?? []).filter(
    (page) =>
      page.id !== pageId &&
      (mode === 'overview' ||
        (mode === 'split' && openPages.includes(page.id))),
  );
  const documents = useQueries({
    queries: companions.map((page) => pageQueryOptions(projectId, page.id)),
  });
  const options = [
    { value: 'page' as const, label: 'Page', icon: File },
    { value: 'overview' as const, label: 'Overview', icon: Grid2X2 },
    { value: 'split' as const, label: 'Split view', icon: Columns2 },
  ];

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='flex shrink-0 items-center gap-2 border-b bg-card/80 px-3 py-2'>
        <RadioGroup
          aria-label='Canvas view'
          value={mode}
          className='flex-nowrap gap-1'
          onValueChange={(value) => {
            const option = options.find((option) => option.value === value);

            if (option) {
              onMode(option.value);
            }
          }}
        >
          {options.map(({ value, label, icon: Icon }) => (
            <RadioGroupItem
              key={value}
              value={value}
              aria-label={label}
              title={label}
              className='flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs data-[state=checked]:bg-muted'
            >
              <Icon className='size-3.5' />
              <span className='hidden 2xl:inline'>{label}</span>
            </RadioGroupItem>
          ))}
        </RadioGroup>
        {mode === 'split' && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                size='icon-xs'
                variant='ghost'
                aria-label='Choose visible pages'
                className='cursor-pointer'
              >
                <Plus />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='start'>
              {(pages.data ?? [])
                .filter((page) => page.id !== pageId)
                .map((page) => (
                  <DropdownMenuCheckboxItem
                    checked={openPages.includes(page.id)}
                    key={page.id}
                    className='cursor-pointer'
                    onSelect={(event) => {
                      event.preventDefault();
                      onPages(
                        openPages.includes(page.id)
                          ? openPages.filter((id) => id !== page.id)
                          : [...openPages, page.id].slice(-8),
                      );
                    }}
                  >
                    {page.name}
                  </DropdownMenuCheckboxItem>
                ))}
              {pages.data?.length === 1 && (
                <span className='p-2 text-xs text-muted-foreground'>
                  Create another page to open it here.
                </span>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Select
          value={String(zoom)}
          onValueChange={(value) => onZoom(Number(value))}
        >
          <SelectTrigger
            aria-label='Canvas zoom'
            className='ml-auto h-7 w-20 cursor-pointer border-0 text-xs shadow-none'
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[0.25, 0.5, 0.75, 1, 1.5, 2].map((value) => (
              <SelectItem key={value} value={String(value)}>
                {value * 100}%
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className='min-h-0 flex-1 overflow-auto bg-muted/40'>
        <div
          className={cn(
            'flex min-h-full w-max gap-6 p-6 pb-40',
            mode === 'overview' && 'grid grid-cols-2 items-start',
          )}
          style={{ zoom }}
        >
          <section aria-label='Active page canvas' className='w-max'>
            <div className='px-6 text-xs font-medium text-muted-foreground'>
              {pages.data?.find((page) => page.id === pageId)?.name ??
                'Current page'}
            </div>
            {children}
          </section>
          {documents.map((query, index) => (
            <section
              key={companions[index]!.id}
              aria-label={`Page board ${companions[index]!.name}`}
              className='w-max'
            >
              <Link
                to='/projects/$projectId/pages/$pageId'
                params={{ projectId, pageId: companions[index]!.id }}
                search={(previous) => ({
                  canvas: mode,
                  zoom: previous.zoom,
                  view: previous.view,
                  inspector: previous.inspector,
                  pages: [
                    pageId,
                    ...openPages.filter((id) => id !== companions[index]!.id),
                  ].slice(0, 8),
                })}
                className='inline-flex cursor-pointer items-center gap-2 px-6 text-xs font-medium text-primary'
              >
                Open {companions[index]!.name}
              </Link>
              {query.data ? (
                <PageCanvas
                  document={query.data.document}
                  selectedId=''
                  preview
                  onSelect={() => undefined}
                  label={`Preview ${companions[index]!.name}`}
                />
              ) : query.isError ? (
                <div className='p-6 text-sm'>
                  Page unavailable.{' '}
                  <Button
                    type='button'
                    variant='link'
                    className='cursor-pointer'
                    onClick={() => void query.refetch()}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                <p role='status' className='p-6 text-sm'>
                  Loading page…
                </p>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
