import { startFlow } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Code, Workflow } from 'lucide-react';
import { useCollections } from '../../-hooks/collections';
import { useQueryView } from '../../-hooks/query-view';
import { useQueryEditor } from './editor';
import { FlowChart } from './flow-chart';
import { StepPanel } from './step-panel';

function OpenSqlButton() {
  const view = useQueryView();

  return (
    <Button
      size='sm'
      variant='outline'
      className='cursor-pointer'
      onClick={() => view.change({ tab: 'sql', step: undefined })}
    >
      <Code className='size-4' />
      Open SQL
    </Button>
  );
}

/** A new query starts with one node: the collection its rows come from. */
function StartFlow() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const view = useQueryView();

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <Workflow />
        </EmptyMedia>
        <EmptyTitle>Start a query</EmptyTitle>
        <EmptyDescription>
          Choose the collection its rows come from. Steps to filter, group and
          sort them follow.
        </EmptyDescription>
      </EmptyHeader>
      <Select
        onValueChange={(collectionId) => {
          editor.editFlow(startFlow(collectionId));
          view.change({ step: undefined });
        }}
      >
        <SelectTrigger aria-label='Collection' className='w-56'>
          <SelectValue placeholder='Choose a collection' />
        </SelectTrigger>
        <SelectContent>
          {collections.map((collection) => (
            <SelectItem key={collection.id} value={collection.id}>
              {collection.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Empty>
  );
}

/**
 * The Visual tab: the query as a flow chart beside the selected step's
 * choices. SQL the flow cannot show stays in code, read-only here.
 */
export function VisualEditor() {
  const editor = useQueryEditor();

  if (editor.flow) {
    return (
      <div className='flex h-full min-h-0'>
        <div className='min-w-0 flex-1'>
          <FlowChart />
        </div>
        <StepPanel />
      </div>
    );
  }

  if (editor.sql.trim() === '') {
    return <StartFlow />;
  }

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <Code />
        </EmptyMedia>
        <EmptyTitle>
          {editor.parsed.problem ? 'The SQL has a problem' : 'Edited in code'}
        </EmptyTitle>
        <EmptyDescription>
          {editor.parsed.problem
            ? `${editor.parsed.problem.message} Fix it to see the query as a flow.`
            : 'This query uses SQL the flow cannot show, so it is edited on the SQL tab. It still runs.'}
        </EmptyDescription>
      </EmptyHeader>
      <OpenSqlButton />
    </Empty>
  );
}
