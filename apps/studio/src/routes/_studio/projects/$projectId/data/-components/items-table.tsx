import { useDebouncedCallback } from '@tanstack/react-pacer';
import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  type Column,
  type ColumnOrderState,
  type ColumnVisibilityState,
  type Table as CoreTable,
  columnOrderingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  functionalUpdate,
  type Header,
  type PaginationState,
  type ReactTable,
  type Row,
  type RowSelectionState,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  type Updater,
  useTable,
} from '@tanstack/react-table';
import {
  type CollectionFields,
  type CollectionFieldType,
  type ItemEnvironment,
  maximumItemFilters,
} from '@texivora/kernel';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Spinner } from '@texivora/ui/components/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@texivora/ui/components/table';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  EyeOff,
  ListFilter,
  Maximize2,
  Search,
  SquareCheck,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { useSearchKey } from '../../../../-hooks/search-key';
import { notify } from '../../../../-utils/notify';
import { useBackendPart } from '../../../-hooks/backend-part';
import {
  useCanEditItems,
  useItemEnvironment,
} from '../../../-hooks/item-environment';
import {
  type CollectionItem,
  deleteItemsMutationOptions,
  type ItemsQuery,
  itemStatus,
  itemStatusLabels,
  itemsQueryOptions,
  type ProjectCollection,
} from '../../../-utils/collections';
import { DevelopmentDataEmpty } from './development-data';
import {
  CellContent,
  FieldCell,
  ReferencedTitles,
  shownValues,
} from './item-cells';
import {
  ItemFilterButton,
  ItemFilterChips,
  ItemFiltersProvider,
  newFilter,
  useFilterPanel,
  useItemFilters,
} from './item-filters';
import { ItemsFooter, ItemsToolbar } from './layout';
import { TableSkeleton } from './skeletons';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  columnOrderingFeature,
});
const helper = createColumnHelper<typeof features, CollectionItem>();
const noItems: CollectionItem[] = [];
const noSelection: RowSelectionState = {};

/**
 * The rows selected on one page: the page, search, sort and page size it was
 * made in, as JSON. Another page starts with none, so a selection never
 * holds more items than one deletion takes.
 */
type PageSelection = { view: string; rows: RowSelectionState };

type ItemColumn = Column<typeof features, CollectionItem>;
type ItemHeader = Header<typeof features, CollectionItem>;
type ItemRow = Row<typeof features, CollectionItem>;
type ItemsTableInstance = ReactTable<typeof features, CollectionItem>;

const selectColumn = 'select';
const openColumn = 'open';
// Columns that stay put at the start of every row.
const fixedColumns = new Set([selectColumn, openColumn]);
// Columns the server sorts by besides fields.
const itemColumns = new Set(['slug', 'updatedAt']);
// Fields whose values have no useful order.
const unsortedTypes = new Set<CollectionFieldType>([
  'formatted',
  'image',
  'link',
  'reference',
]);
const pageSizes = [25, 50, 100] as const;
const columnDragType = 'texivora-item-column';

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Try again.';
}

/** The page of items the URL asks for, as the server takes it. */
function useItemsQuery(collection: ProjectCollection): ItemsQuery {
  const { q, page, rows, sort, order } = dataRoute.useSearch();
  const { filters } = useItemFilters(collection.fields);
  // A sort the collection no longer has falls back to the items' order.
  const sortable =
    sort !== undefined &&
    (itemColumns.has(sort) ||
      collection.fields.some((field) => field.id === sort));

  return {
    search: q,
    filters: filters.length > 0 ? filters : undefined,
    sort: sortable ? sort : undefined,
    direction: sortable ? order : undefined,
    page: page ?? 1,
    pageSize: rows ?? 25,
  };
}

/** The header checkbox: every item on the page, some, or none. */
function SelectPage({
  table,
}: {
  table: CoreTable<typeof features, CollectionItem>;
}) {
  let checked: boolean | 'indeterminate' = false;

  if (table.getIsAllPageRowsSelected()) {
    checked = true;
  } else if (table.getIsSomePageRowsSelected()) {
    checked = 'indeterminate';
  }

  return (
    <Checkbox
      aria-label='Select every item on this page'
      checked={checked}
      onCheckedChange={(value) =>
        table.toggleAllPageRowsSelected(value === true)
      }
    />
  );
}

function OpenItem({ itemId }: { itemId: string }) {
  return (
    <Button
      asChild
      size='sm'
      variant='outline'
      // Shown on the row under the pointer, or when reached by keyboard.
      className='h-6 gap-1 px-2 text-xs opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100'
    >
      <Link
        to='.'
        resetScroll={false}
        search={(previous) => ({ ...previous, item: itemId })}
        aria-label='Open item'
      >
        <Maximize2 className='size-3' />
        Open
      </Link>
    </Button>
  );
}

const statusColumn = helper.display({
  id: 'status',
  header: 'Status',
  enableSorting: false,
  cell: ({ row }) => {
    const status = itemStatus(row.original);

    return (
      <CellContent>
        <Badge variant={status === 'published' ? 'default' : 'secondary'}>
          {itemStatusLabels[status]}
        </Badge>
      </CellContent>
    );
  },
});

function buildColumns(
  fields: CollectionFields,
  environment: ItemEnvironment,
  canEdit: boolean,
) {
  const selection = canEdit
    ? [
        helper.display({
          id: selectColumn,
          enableHiding: false,
          enableSorting: false,
          header: ({ table }) => <SelectPage table={table} />,
          cell: ({ row }) => (
            <Checkbox
              aria-label='Select item'
              checked={row.getIsSelected()}
              onClick={row.getToggleSelectedHandler()}
            />
          ),
        }),
      ]
    : [];

  return helper.columns([
    ...selection,
    helper.display({
      id: openColumn,
      enableHiding: false,
      enableSorting: false,
      header: () => <span className='sr-only'>Open</span>,
      cell: ({ row }) => <OpenItem itemId={row.id} />,
    }),
    // Accessors, which TanStack Table requires of a sortable column.
    ...fields.map((field) =>
      helper.accessor((item) => shownValues(item)[field.id], {
        id: field.id,
        header: field.name,
        enableSorting: !unsortedTypes.has(field.type),
        cell: ({ row }) => <FieldCell field={field} item={row.original} />,
      }),
    ),
    helper.accessor('slug', {
      id: 'slug',
      header: 'Address',
      cell: ({ row }) => (
        <CellContent className='font-mono text-xs text-muted-foreground'>
          {row.original.slug}
        </CellContent>
      ),
    }),
    // Development items are never published.
    ...(environment === 'live' ? [statusColumn] : []),
    helper.accessor('updatedAt', {
      id: 'updatedAt',
      header: 'Updated',
      cell: ({ row }) => (
        <CellContent className='text-muted-foreground'>
          {dateFormat.format(row.original.updatedAt)}
        </CellContent>
      ),
    }),
  ]);
}

/** A search through the items, sent to the URL once typing pauses. */
function ItemSearch({ label }: { label: string }) {
  const { q } = dataRoute.useSearch();
  const navigate = useNavigate();
  const input = useSearchKey();
  const [draft, setDraft] = useState({ source: q, value: q ?? '' });
  // The URL wins when it changes from elsewhere, such as going back.
  const value =
    draft.source === q || (q ?? '') === draft.value.trim()
      ? draft.value
      : (q ?? '');
  const search = useDebouncedCallback(
    (next: string) => {
      void navigate({
        to: '.',
        replace: true,
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          q: next.trim() || undefined,
          page: undefined,
        }),
      });
    },
    { wait: 300 },
  );

  return (
    // Narrows before the toolbar wraps, as when an item is open beside it.
    <div className='relative max-w-56 min-w-24 flex-1'>
      <Search
        aria-hidden='true'
        className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground'
      />
      <Input
        ref={input}
        type='search'
        aria-label={label}
        placeholder='Search'
        className='h-8 w-full pl-8'
        value={value}
        onChange={(event) => {
          setDraft({ source: q, value: event.target.value });
          search(event.target.value);
        }}
      />
    </div>
  );
}

/** Which columns show, for every column that can be hidden. */
function ColumnsMenu({ table }: { table: ItemsTableInstance }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size='sm' variant='outline'>
          <Columns3 className='size-4' />
          Columns
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-48'>
        <DropdownMenuLabel>Show columns</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {table
          .getAllLeafColumns()
          .filter((column) => column.getCanHide())
          .map((column) => (
            <DropdownMenuCheckboxItem
              key={column.id}
              className='cursor-pointer'
              checked={column.getIsVisible()}
              onCheckedChange={(visible) => column.toggleVisibility(visible)}
              onSelect={(event) => event.preventDefault()}
            >
              {String(column.columnDef.header)}
            </DropdownMenuCheckboxItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Deletes the selected items, on a second click to confirm. A page left
 * empty moves to the one before it.
 */
function DeleteSelected({
  collection,
  table,
}: {
  collection: ProjectCollection;
  table: ItemsTableInstance;
}) {
  const { projectId } = projectRoute.useParams();
  const { page } = dataRoute.useSearch();
  const environment = useItemEnvironment();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const mutation = useMutation(deleteItemsMutationOptions(projectId));
  const selected = Object.keys(table.state.rowSelection);
  const count = selected.length;

  if (count === 0) {
    return null;
  }

  const label = count === 1 ? '1 item' : `${count} items`;

  function remove() {
    const pageRows = table.getRowModel().rows;
    const emptiesPage = pageRows.every((row) => row.getIsSelected());
    mutation.mutate(
      {
        data: {
          projectId,
          partId: backend?.id ?? '',
          collectionId: collection.id,
          environment,
          itemIds: selected,
        },
      },
      {
        onSuccess: () => {
          table.resetRowSelection(true);
          setConfirming(false);
          notify.success(`Deleted ${label}`);

          if (emptiesPage && page !== undefined && page > 1) {
            void navigate({
              to: '.',
              replace: true,
              resetScroll: false,
              search: (previous) => ({ ...previous, page: page - 1 }),
            });
          }
        },
        onError: (error) => {
          setConfirming(false);
          notify.error(`${label} not deleted`, errorMessage(error));
        },
      },
    );
  }

  return (
    <div className='flex items-center gap-2 text-sm'>
      <span className='text-muted-foreground'>{label} selected</span>
      <Button
        size='sm'
        variant={confirming ? 'destructive' : 'outline'}
        disabled={mutation.isPending}
        onBlur={() => setConfirming(false)}
        onClick={() => {
          if (confirming) {
            remove();
          } else {
            setConfirming(true);
          }
        }}
      >
        {mutation.isPending && <Spinner />}
        {!mutation.isPending && confirming && <Check className='size-4' />}
        {!mutation.isPending && !confirming && <Trash2 className='size-4' />}
        {confirming ? `Delete ${label}` : 'Delete'}
      </Button>
    </div>
  );
}

function SortIcon({ column }: { column: ItemColumn }) {
  const sorted = column.getIsSorted();

  if (sorted === 'asc') {
    return <ArrowUp className='size-3.5' />;
  }

  if (sorted === 'desc') {
    return <ArrowDown className='size-3.5' />;
  }

  return (
    <ArrowUpDown className='size-3.5 opacity-0 group-hover/head:opacity-60' />
  );
}

function ariaSort(column: ItemColumn) {
  const sorted = column.getIsSorted();

  if (sorted === 'asc') {
    return 'ascending';
  }

  if (sorted === 'desc') {
    return 'descending';
  }

  return undefined;
}

/**
 * A column's heading: a click sorts by it, and dragging it onto another
 * heading moves the column there. Its context menu sorts, filters, moves
 * and hides it.
 */
function ColumnHead({
  collection,
  header,
  table,
}: {
  collection: ProjectCollection;
  header: ItemHeader;
  table: ItemsTableInstance;
}) {
  const { column } = header;
  const movable = !fixedColumns.has(column.id);
  const field = collection.fields.find(
    (candidate) => candidate.id === column.id,
  );
  const { filters, change } = useItemFilters(collection.fields);
  const panel = useFilterPanel();
  // The filter panel opens once the menu has closed, so returning focus to
  // the heading does not close it again.
  const opensFilters = useRef(false);
  const neighbors = table
    .getVisibleLeafColumns()
    .filter((leaf) => !fixedColumns.has(leaf.id));
  const place = neighbors.findIndex((leaf) => leaf.id === column.id);

  function moveBy(step: number) {
    const neighbor = neighbors[place + step];

    if (!neighbor) {
      return;
    }

    const order = table.getAllLeafColumns().map((leaf) => leaf.id);
    const from = order.indexOf(column.id);
    const to = order.indexOf(neighbor.id);
    order[from] = neighbor.id;
    order[to] = column.id;
    table.setColumnOrder(order);
  }

  const [{ dragging }, drag] = useDrag(
    () => ({
      type: columnDragType,
      item: { id: column.id },
      canDrag: movable,
      collect: (monitor) => ({ dragging: monitor.isDragging() }),
    }),
    [column.id, movable],
  );
  const [{ over }, drop] = useDrop(
    () => ({
      accept: columnDragType,
      canDrop: (item: { id: string }) => movable && item.id !== column.id,
      drop: (item: { id: string }) => {
        const order = table.getAllLeafColumns().map((leaf) => leaf.id);
        const next = order.filter((id) => id !== item.id);
        next.splice(next.indexOf(column.id), 0, item.id);
        table.setColumnOrder(next);
      },
      collect: (monitor) => ({ over: monitor.isOver() && monitor.canDrop() }),
    }),
    [column.id, movable, table],
  );

  const head = (
    <TableHead
      ref={(element) => {
        drag(drop(element));
      }}
      aria-sort={ariaSort(column)}
      className={cn(
        'group/head sticky top-0 z-20 bg-background shadow-[inset_0_-1px_0_var(--color-border)]',
        column.id === selectColumn && 'w-10 px-2',
        column.id === openColumn && 'w-16 px-1',
        movable && 'cursor-grab',
        dragging && 'opacity-50',
        over &&
          'shadow-[inset_2px_0_0_var(--color-primary),inset_0_-1px_0_var(--color-border)]',
      )}
    >
      {column.getCanSort() ? (
        <Button
          size='sm'
          variant='ghost'
          className='-mx-2 h-7 cursor-pointer gap-1 px-2 font-medium text-muted-foreground hover:text-foreground'
          onClick={column.getToggleSortingHandler()}
        >
          <table.FlexRender header={header} />
          <SortIcon column={column} />
        </Button>
      ) : (
        <table.FlexRender header={header} />
      )}
    </TableHead>
  );

  if (!movable) {
    return head;
  }

  const sorted = column.getIsSorted();

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{head}</ContextMenuTrigger>
      <ContextMenuContent
        onCloseAutoFocus={(event) => {
          if (opensFilters.current) {
            event.preventDefault();
            opensFilters.current = false;
            panel.setOpen(true);
          }
        }}
      >
        {column.getCanSort() && (
          <>
            <ContextMenuItem
              className='cursor-pointer'
              disabled={sorted === 'asc'}
              onSelect={() => column.toggleSorting(false)}
            >
              <ArrowUp />
              Sort ascending
            </ContextMenuItem>
            <ContextMenuItem
              className='cursor-pointer'
              disabled={sorted === 'desc'}
              onSelect={() => column.toggleSorting(true)}
            >
              <ArrowDown />
              Sort descending
            </ContextMenuItem>
            {sorted !== false && (
              <ContextMenuItem
                className='cursor-pointer'
                onSelect={() => column.clearSorting()}
              >
                <ArrowUpDown />
                Clear sort
              </ContextMenuItem>
            )}
            <ContextMenuSeparator />
          </>
        )}
        {field && (
          <>
            <ContextMenuItem
              className='cursor-pointer'
              disabled={filters.length >= maximumItemFilters}
              onSelect={() => {
                opensFilters.current = true;
                change((current) => [...current, newFilter(field)]);
              }}
            >
              <ListFilter />
              Filter by this column
            </ContextMenuItem>
            <ContextMenuSeparator />
          </>
        )}
        <ContextMenuItem
          className='cursor-pointer'
          disabled={place <= 0}
          onSelect={() => moveBy(-1)}
        >
          <ArrowLeft />
          Move left
        </ContextMenuItem>
        <ContextMenuItem
          className='cursor-pointer'
          disabled={place === -1 || place >= neighbors.length - 1}
          onSelect={() => moveBy(1)}
        >
          <ArrowRight />
          Move right
        </ContextMenuItem>
        {column.getCanHide() && (
          <ContextMenuItem
            className='cursor-pointer'
            onSelect={() => column.toggleVisibility(false)}
          >
            <EyeOff />
            Hide column
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/**
 * Opens, selects or deletes an item from its row; Delete asks again in the
 * menu itself.
 */
function ItemRowMenu({
  collection,
  row,
  children,
}: {
  collection: ProjectCollection;
  row: ItemRow;
  children: ReactNode;
}) {
  const itemId = row.id;
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const canEdit = useCanEditItems(row.original.environment);
  const [confirming, setConfirming] = useState(false);
  const deletion = useMutation({
    ...deleteItemsMutationOptions(projectId),
    onSuccess: () =>
      navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          item: previous.item === itemId ? undefined : previous.item,
        }),
      }),
    onError: (error) =>
      notify.error('The item was not deleted', errorMessage(error)),
  });

  return (
    <ContextMenu onOpenChange={() => setConfirming(false)}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem asChild className='cursor-pointer'>
          <Link
            to='.'
            resetScroll={false}
            search={(previous) => ({ ...previous, item: itemId })}
          >
            <Maximize2 />
            Open
          </Link>
        </ContextMenuItem>
        {canEdit && (
          <>
            <ContextMenuItem
              className='cursor-pointer'
              onSelect={() => row.toggleSelected()}
            >
              <SquareCheck />
              {row.getIsSelected() ? 'Deselect' : 'Select'}
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              variant='destructive'
              className='cursor-pointer'
              disabled={deletion.isPending}
              onSelect={(event) => {
                if (!confirming) {
                  // The menu stays open for the second, confirming choice.
                  event.preventDefault();
                  setConfirming(true);

                  return;
                }

                deletion.mutate({
                  data: {
                    projectId,
                    partId: backend?.id ?? '',
                    collectionId: collection.id,
                    environment: row.original.environment,
                    itemIds: [itemId],
                  },
                });
              }}
            >
              {confirming ? <Check /> : <Trash2 />}
              {confirming ? 'Delete item' : 'Delete'}
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** Pages through the items; the page and its size live in the URL. */
function ItemsPagination({
  table,
  total,
}: {
  table: ItemsTableInstance;
  total: number;
}) {
  const navigate = useNavigate();
  const { pageIndex, pageSize } = table.state.pagination;
  const first = total === 0 ? 0 : pageIndex * pageSize + 1;
  const last = Math.min(total, (pageIndex + 1) * pageSize);

  return (
    <ItemsFooter>
      <span aria-live='polite'>
        {first}–{last} of {total}
      </span>
      <div className='ml-auto flex items-center gap-2'>
        <span className='hidden @lg/items-footer:inline'>Rows per page</span>
        <Select
          value={String(pageSize)}
          onValueChange={(value) =>
            void navigate({
              to: '.',
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                rows: pageSizes.find((size) => String(size) === value),
                page: undefined,
              }),
            })
          }
        >
          <SelectTrigger size='sm' aria-label='Rows per page' className='w-20'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizes.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <span>
        Page {pageIndex + 1} of {Math.max(table.getPageCount(), 1)}
      </span>
      <div className='flex items-center gap-1'>
        <Button
          size='icon'
          variant='outline'
          className='size-8'
          aria-label='Previous page'
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          <ChevronLeft className='size-4' />
        </Button>
        <Button
          size='icon'
          variant='outline'
          className='size-8'
          aria-label='Next page'
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          <ChevronRight className='size-4' />
        </Button>
      </div>
    </ItemsFooter>
  );
}

/**
 * A collection's items as a table. The server searches, sorts and pages
 * them, as the URL says; selection, column order and hidden columns stay
 * with the table.
 */
export function ItemsTable({ collection }: { collection: ProjectCollection }) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const environment = useItemEnvironment();
  const canEdit = useCanEditItems(environment);
  const query = useItemsQuery(collection);
  const result = useQuery(
    itemsQueryOptions(
      projectId,
      backend?.id ?? '',
      collection.id,
      environment,
      query,
    ),
  );
  // Built from the fields alone: a refetch gives the collection a new
  // object, and new columns would remount every cell, closing any editor.
  const columns = useMemo(
    () => buildColumns(collection.fields, environment, canEdit),
    [collection.fields, environment, canEdit],
  );
  const view = JSON.stringify(query);
  const [selection, setSelection] = useState<PageSelection>({
    view,
    rows: noSelection,
  });
  const rowSelection = selection.view === view ? selection.rows : noSelection;
  const [columnOrder, setColumnOrder] = useState<ColumnOrderState>([]);
  const [columnVisibility, setColumnVisibility] =
    useState<ColumnVisibilityState>({});
  const sorting: SortingState = query.sort
    ? [{ id: query.sort, desc: query.direction === 'desc' }]
    : [];
  const pagination: PaginationState = {
    pageIndex: query.page - 1,
    pageSize: query.pageSize,
  };

  function changeSorting(updater: Updater<SortingState>) {
    const [next] = functionalUpdate(updater, sorting);
    void navigate({
      to: '.',
      replace: true,
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        sort: next?.id,
        order: next?.desc ? 'desc' : undefined,
        page: undefined,
      }),
    });
  }

  function changePagination(updater: Updater<PaginationState>) {
    const next = functionalUpdate(updater, pagination);
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        page: next.pageIndex > 0 ? next.pageIndex + 1 : undefined,
      }),
    });
  }

  const table = useTable({
    features,
    columns,
    data: result.data?.items ?? noItems,
    rowCount: result.data?.total ?? 0,
    getRowId: (item) => item.id,
    manualSorting: true,
    manualPagination: true,
    enableMultiSort: false,
    enableRowSelection: canEdit,
    state: { sorting, pagination, rowSelection, columnOrder, columnVisibility },
    onSortingChange: changeSorting,
    onPaginationChange: changePagination,
    onRowSelectionChange: (updater) =>
      setSelection({ view, rows: functionalUpdate(updater, rowSelection) }),
    onColumnOrderChange: setColumnOrder,
    onColumnVisibilityChange: setColumnVisibility,
  });
  const rows = table.getRowModel().rows;

  function body() {
    if (rows.length === 0 && query.filters) {
      return <TableState>No items match these filters.</TableState>;
    }

    if (rows.length === 0 && query.search) {
      return <TableState>No items match “{query.search}”.</TableState>;
    }

    if (rows.length === 0 && (result.data?.total ?? 0) > 0) {
      return (
        <TableState>
          <div className='flex flex-col items-center gap-3'>
            <span>This page is empty.</span>
            <Button
              size='sm'
              variant='outline'
              onClick={() => table.firstPage()}
            >
              Go to the first page
            </Button>
          </div>
        </TableState>
      );
    }

    if (rows.length === 0 && environment === 'development') {
      return (
        <TableState>
          <DevelopmentDataEmpty collection={collection} />
        </TableState>
      );
    }

    if (rows.length === 0) {
      return (
        <TableState>
          {canEdit
            ? `No items yet. Add the first item to ${collection.name}.`
            : 'Nothing is published here yet.'}
        </TableState>
      );
    }

    return rows.map((row) => (
      <ItemRowMenu key={row.id} collection={collection} row={row}>
        <TableRow
          className='group/row'
          data-state={row.getIsSelected() ? 'selected' : undefined}
        >
          {row.getVisibleCells().map((cell) => (
            <TableCell
              key={cell.id}
              className={cn(
                'relative p-0',
                cell.column.id === selectColumn && 'w-10 px-2',
                cell.column.id === openColumn && 'w-16 px-1',
              )}
            >
              <table.FlexRender cell={cell} />
            </TableCell>
          ))}
        </TableRow>
      </ItemRowMenu>
    ));
  }

  function content() {
    if (result.isPending) {
      return <TableSkeleton role='status' aria-label='Loading items' />;
    }

    if (result.isError && !result.data) {
      return (
        <TableState>
          <Empty role='alert' className='flex-none'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <TriangleAlert />
              </EmptyMedia>
              <EmptyTitle>The items could not be loaded</EmptyTitle>
              <EmptyDescription>{errorMessage(result.error)}</EmptyDescription>
            </EmptyHeader>
            <Button
              size='sm'
              variant='outline'
              onClick={() => result.refetch()}
            >
              Try again
            </Button>
          </Empty>
        </TableState>
      );
    }

    return (
      <>
        <TableContainer className='flex min-h-0 flex-1 flex-col'>
          <Table
            aria-label={`${collection.name} items`}
            className='shrink-0'
            aria-busy={result.isFetching}
          >
            <TableHeader className='[&_tr]:border-b-0'>
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id} className='hover:bg-transparent'>
                  {group.headers.map((header) => (
                    <ColumnHead
                      key={header.id}
                      collection={collection}
                      header={header}
                      table={table}
                    />
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <ReferencedTitles value={result.data.referenced}>
              <TableBody>{rows.length > 0 && body()}</TableBody>
            </ReferencedTitles>
          </Table>
          {rows.length === 0 && body()}
        </TableContainer>
        <ItemsPagination table={table} total={result.data.total} />
      </>
    );
  }

  return (
    <ItemFiltersProvider>
      <ItemsToolbar>
        <ItemSearch label={`Search ${collection.name}`} />
        <ItemFilterButton collection={collection} />
        <ItemFilterChips collection={collection} />
        {result.isFetching && !result.isPending && (
          <Spinner className='text-muted-foreground' />
        )}
        <div className='ml-auto flex items-center gap-2'>
          {canEdit && <DeleteSelected collection={collection} table={table} />}
          <ColumnsMenu table={table} />
        </div>
      </ItemsToolbar>
      {content()}
    </ItemFiltersProvider>
  );
}
