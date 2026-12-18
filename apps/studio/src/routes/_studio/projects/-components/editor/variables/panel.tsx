import { getRouteApi, Link } from '@tanstack/react-router';
import {
  addPageToScope,
  duplicateForPage,
  pageVariables,
  type Variable,
  type VariableSource,
  variableReaches,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  ChevronRight,
  Copy,
  Database,
  Link2,
  Plus,
  Type,
  Variable as VariableIcon,
  Workflow,
} from 'lucide-react';
import { useState } from 'react';
import { useProjectSession } from '../../../../-utils/studio-session';
import { useEditedPage } from '../../../-hooks/edited-page';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { useSaveVariables, useVariables } from '../../../-hooks/variables';
import { variableDragType } from '../../../-utils/variable-list';
import { scopeSummary } from '../../../-utils/variables';
import { SplitLink } from '../../split/split-link';
import { VariableDialog } from './variable-dialog';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const sourceIcons = {
  query: Database,
  value: Type,
  parameter: Link2,
} satisfies Record<VariableSource['type'], typeof Database>;

/** A variable this page can use: its settings, and its query beside it. */
function VariableRow({
  variable,
  list,
}: {
  variable: Variable;
  list: boolean;
}) {
  const { projectId } = projectRoute.useParams();
  const page = useEditedPage();
  const unsaved =
    useProjectSession(projectId).variables?.[variable.id] !== undefined;
  const Icon = sourceIcons[variable.source.type];

  return (
    <li
      data-variable-id={variable.id}
      draggable={list}
      onDragStart={(event) => {
        event.stopPropagation();
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(variableDragType, variable.id);
      }}
      className={cn(
        'flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-xs hover:bg-muted/60',
        list && 'cursor-grab',
      )}
      title={list ? 'Drag onto the page to create a linked list' : undefined}
    >
      <Icon className='size-3.5 shrink-0 text-muted-foreground' />
      <Link
        to='.'
        resetScroll={false}
        search={(previous) => ({ ...previous, variable: variable.id })}
        aria-label={`${variable.name} settings`}
        className='min-w-0 flex-1 truncate font-mono'
      >
        {variable.name}
      </Link>
      {unsaved && (
        <span
          role='img'
          aria-label='Unsaved query'
          className='size-1.5 shrink-0 rounded-full bg-primary'
        />
      )}
      <span className='shrink-0 text-muted-foreground'>
        {scopeSummary(variable.scope, page)}
      </span>
      {variable.source.type === 'query' && (
        <Tooltip>
          <TooltipTrigger asChild>
            <SplitLink
              projectId={projectId}
              pane={{ kind: 'variable', variable: variable.id }}
              aria-label={`Edit the query of ${variable.name}`}
              className='rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground'
            >
              <Workflow className='size-3.5' />
            </SplitLink>
          </TooltipTrigger>
          <TooltipContent>Edit query beside the page</TooltipContent>
        </Tooltip>
      )}
    </li>
  );
}

/**
 * The project's variables this page cannot use yet, each offering to reach
 * this page or to be copied for it alone.
 */
function OtherVariables({ variables }: { variables: Variable[] }) {
  const [open, setOpen] = useState(false);
  const page = useEditedPage();
  const save = useSaveVariables();

  return (
    <div className='mt-1'>
      <Button
        type='button'
        variant='ghost'
        size='sm'
        aria-expanded={open}
        className='h-7 w-full cursor-pointer justify-start gap-1 px-1.5 text-xs font-normal text-muted-foreground'
        onClick={() => setOpen(!open)}
      >
        <ChevronRight className={cn('size-3.5', open && 'rotate-90')} />
        Other variables ({variables.length})
      </Button>
      {open && (
        <ul aria-label='Other variables'>
          {variables.map((item) => (
            <li
              key={item.id}
              className='flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground'
            >
              <span className='min-w-0 flex-1 truncate font-mono'>
                {item.name}
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-xs'
                    aria-label={`Add this page to the scope of ${item.name}`}
                    disabled={save.isPending}
                    className='cursor-pointer'
                    onClick={() =>
                      save.mutate((document) =>
                        addPageToScope(document, item.id, page.id),
                      )
                    }
                  >
                    <Plus />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Add this page to its scope</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-xs'
                    aria-label={`Duplicate ${item.name} for this page`}
                    disabled={save.isPending}
                    className='cursor-pointer'
                    onClick={() =>
                      save.mutate(
                        (document) =>
                          duplicateForPage(document, item.id, page.id).document,
                      )
                    }
                  >
                    <Copy />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Duplicate for this page</TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The page's Variables, beside its layers: the variables it can use, its
 * own first, and the project's others.
 */
export function EditorVariables() {
  const page = useEditedPage();
  const { document, loaded } = useVariables();
  const shown = pageVariables(document, page);
  const lists = new Set(
    useLinkableVariables()
      .filter((item) => item.shape === 'list')
      .map((item) => item.variable.id),
  );
  const others = document.variables.filter(
    (item) => !variableReaches(item, page),
  );

  return (
    <section aria-label='Variables' className='my-4 min-w-0 border-t pt-4'>
      <h2 className='mb-2 flex items-center gap-2 text-xs font-semibold'>
        <VariableIcon className='size-3.5' />
        Variables
        <Button
          asChild
          variant='ghost'
          size='icon-xs'
          className='ml-auto cursor-pointer'
        >
          <Link
            to='.'
            resetScroll={false}
            search={(previous) => ({ ...previous, variable: 'new' })}
            aria-label='New variable'
          >
            <Plus />
          </Link>
        </Button>
      </h2>
      <ul aria-label='Page variables'>
        {shown.map((item) => (
          <VariableRow
            key={item.id}
            variable={item}
            list={lists.has(item.id)}
          />
        ))}
      </ul>
      {loaded && shown.length === 0 && (
        <p className='py-2 text-xs text-muted-foreground'>
          Add a variable to show data on this page.
        </p>
      )}
      {others.length > 0 && <OtherVariables variables={others} />}
      <VariableDialog />
    </section>
  );
}
