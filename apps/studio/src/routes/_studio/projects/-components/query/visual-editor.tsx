import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Code } from 'lucide-react';
import { useQueryView } from '../../-hooks/query-view';
import { useQueryEditor } from './editor';
import { FlowChart } from './flow-chart';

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

/**
 * The Visual tab: the query as a flow chart beside the selected step's
 * choices. SQL the flow cannot show stays in code, read-only here.
 */
export function VisualEditor() {
  const editor = useQueryEditor();

  if (editor.flow || editor.sql.trim() === '') {
    return <FlowChart />;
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
