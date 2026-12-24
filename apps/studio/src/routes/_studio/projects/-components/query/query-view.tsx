import { Button } from '@texivora/ui/components/button';
import { Label } from '@texivora/ui/components/label';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@texivora/ui/components/resizable';
import { Switch } from '@texivora/ui/components/switch';
import { Tabs, TabsList, TabsTrigger } from '@texivora/ui/components/tabs';
import { Eraser } from 'lucide-react';
import { useItemEnvironment } from '../../-hooks/item-environment';
import { useQueryView } from '../../-hooks/query-view';
import {
  CollectionActions,
  CollectionAddress,
  CollectionHeader,
  CollectionTitle,
  CollectionView,
} from '../collection-frame';
import { QueryDockActions } from './dock-actions';
import { QueryEditorProvider, useQueryEditor } from './editor';
import { QueryResults } from './query-results';
import { SqlEditor } from './sql-editor';
import { VisualEditor } from './visual-editor';

/** The Visual and SQL tabs, over one query. */
export function QueryTabs() {
  const view = useQueryView();

  return (
    <Tabs
      value={view.tab ?? 'visual'}
      onValueChange={(next) =>
        // SQL shows the whole query, so a selected step is let go.
        view.change(
          next === 'sql' ? { tab: 'sql', step: undefined } : { tab: undefined },
        )
      }
    >
      <TabsList>
        <TabsTrigger value='visual' className='cursor-pointer'>
          Visual
        </TabsTrigger>
        <TabsTrigger value='sql' className='cursor-pointer'>
          SQL
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

/**
 * Apply live edits: on, results follow the query after a pause; off, they
 * change only when Apply is pressed.
 */
export function ApplyControls() {
  const editor = useQueryEditor();
  const view = useQueryView();

  return (
    <>
      <div className='flex items-center gap-2'>
        <Switch
          id='query-live-edits'
          checked={editor.live}
          onCheckedChange={(live) =>
            view.change({ apply: live ? undefined : 'manual' })
          }
        />
        <Label htmlFor='query-live-edits'>Apply live edits</Label>
      </div>
      {!editor.live && (
        <Button
          size='sm'
          className='cursor-pointer'
          disabled={!editor.unapplied}
          onClick={editor.apply}
        >
          Apply
        </Button>
      )}
    </>
  );
}

/** Empties the query, so the editor starts again from a collection. */
export function ClearQueryButton() {
  const editor = useQueryEditor();
  const view = useQueryView();

  return (
    <Button
      size='sm'
      variant='outline'
      className='cursor-pointer'
      disabled={editor.sql.trim() === ''}
      onClick={() => {
        editor.editSql('');
        view.change({ step: undefined });
      }}
    >
      <Eraser />
      Clear query
    </Button>
  );
}

/** The query as a flow or SQL beside the rows it returns. */
export function QueryEditorBody() {
  const { tab } = useQueryView();

  return (
    <ResizablePanelGroup orientation='horizontal' className='min-h-0 flex-1'>
      <ResizablePanel id='query-editor' defaultSize='60' minSize='20'>
        {tab === 'sql' ? <SqlEditor /> : <VisualEditor />}
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel id='query-results' defaultSize='40' minSize='15'>
        <QueryResults />
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

/**
 * The query editor on the Data screen: a query over the project's
 * collections, built as a flow or written as SQL, with rows from the
 * selected environment. The workbench shows it to designers only.
 */
export function QueryView() {
  const environment = useItemEnvironment();

  return (
    <QueryEditorProvider>
      <CollectionView aria-label='Query' className='min-h-0 flex-1'>
        <CollectionHeader>
          <CollectionTitle>Query</CollectionTitle>
          <CollectionAddress>
            {environment === 'development' ? 'Development data' : 'Live data'}
          </CollectionAddress>
          <CollectionActions>
            <QueryTabs />
            <ApplyControls />
            <ClearQueryButton />
            <QueryDockActions />
          </CollectionActions>
        </CollectionHeader>
        <QueryEditorBody />
      </CollectionView>
    </QueryEditorProvider>
  );
}
