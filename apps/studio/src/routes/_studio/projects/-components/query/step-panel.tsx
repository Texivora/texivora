import {
  type FlowStep,
  flowStepId,
  flowSteps,
  removeStep,
  resultWords,
  stepTitle,
} from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import { Minimize2, Trash2 } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useCollections } from '../../-hooks/collections';
import { useQueryView } from '../../-hooks/query-view';
import { ColumnsEditor } from './columns-editor';
import { useQueryEditor } from './editor';
import { FilterEditor } from './filter-editor';
import { GroupEditor } from './group-editor';
import { LimitEditor } from './limit-editor';
import { SortEditor } from './sort-editor';
import { JoinEditor, SourceEditor } from './source-editor';

/** The panel beside the chart that edits the selected step. */
export function StepPanelFrame({
  className,
  ...props
}: ComponentProps<'aside'>) {
  return (
    <aside
      className={cn(
        'nodrag nopan nowheel flex w-full min-w-0 flex-col gap-4 bg-card p-4 text-foreground',
        className,
      )}
      {...props}
    />
  );
}

function StepFields({ step }: { step: FlowStep }) {
  switch (step.kind) {
    case 'source':
      return <SourceEditor />;
    case 'join':
      return <JoinEditor index={step.index} />;
    case 'filter':
    case 'groupFilter':
      return <FilterEditor kind={step.kind} />;
    case 'group':
      return <GroupEditor />;
    case 'sort':
      return <SortEditor />;
    case 'columns':
      return <ColumnsEditor />;
    case 'limit':
      return <LimitEditor />;
  }
}

/**
 * The selected step's choices, which narrow to what fits after the steps
 * before it, and why it no longer fits if it turned red. Without one
 * selected, it says what the result is.
 */
export function StepPanel() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const view = useQueryView();
  const selected = view.step;
  const flow = editor.flow;
  const step = flow
    ? flowSteps(flow).find((candidate) => flowStepId(candidate) === selected)
    : undefined;

  if (!flow) {
    return null;
  }

  if (!step) {
    return (
      <StepPanelFrame aria-label='Result'>
        <header className='flex items-center gap-2'>
          <h3 className='text-sm font-semibold'>Result</h3>
          <Button
            type='button'
            size='icon-xs'
            variant='ghost'
            aria-label='Collapse query node'
            className='ml-auto'
            onClick={() => view.change({ step: undefined })}
          >
            <Minimize2 />
          </Button>
        </header>
        <p className='text-sm'>{resultWords(flow, collections)}</p>
        <p className='text-sm text-muted-foreground'>
          Select a step to change it. Its rows show beside the query.
        </p>
      </StepPanelFrame>
    );
  }

  const problem = editor.problems.find(
    (candidate) => flowStepId(candidate.step) === selected,
  );

  return (
    <StepPanelFrame aria-label={stepTitle(step)}>
      <header className='sticky top-0 z-10 flex items-center gap-2 bg-card'>
        <h3 className='text-sm font-semibold'>{stepTitle(step)}</h3>
        <div
          className='ml-auto flex items-center gap-1'
          aria-label='Query node actions'
        >
          <Button
            type='button'
            size='icon-xs'
            variant='ghost'
            aria-label='Collapse query node'
            onClick={() => view.change({ step: undefined })}
          >
            <Minimize2 />
          </Button>
          {step.kind !== 'source' && (
            <Button
              size='sm'
              variant='ghost'
              className='cursor-pointer text-muted-foreground'
              onClick={() => {
                editor.editFlow(removeStep(flow, step));
                view.change({ step: undefined });
              }}
            >
              <Trash2 className='size-4' />
              Remove
            </Button>
          )}
        </div>
      </header>
      {problem && (
        <p role='alert' className='text-sm text-destructive'>
          {problem.message}
        </p>
      )}
      <StepFields step={step} />
    </StepPanelFrame>
  );
}
