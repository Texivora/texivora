import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Label } from '@texivora/ui/components/label';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@texivora/ui/components/resizable';
import { Switch } from '@texivora/ui/components/switch';
import { Tabs, TabsList, TabsTrigger } from '@texivora/ui/components/tabs';
import { Lock } from 'lucide-react';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  CollectionActions,
  CollectionAddress,
  CollectionHeader,
  CollectionTitle,
  CollectionView,
} from '../data/layout';
import { QueryEditorProvider, useQueryEditor } from './editor';
import { QueryResults } from './query-results';
import { SqlEditor } from './sql-editor';
import { VisualEditor } from './visual-editor';

const queryRoute = getRouteApi('/_studio/projects/$projectId/data/query');

/** The Visual and SQL tabs, over one query. */
function QueryTabs() {
  const { tab } = queryRoute.useSearch();
  const navigate = queryRoute.useNavigate();

  return (
    <Tabs
      value={tab ?? 'visual'}
      onValueChange={(next) =>
        void navigate({
          // SQL shows the whole query, so a selected step is let go.
          search: (previous) =>
            next === 'sql'
              ? { ...previous, tab: 'sql', step: undefined }
              : { ...previous, tab: undefined },
        })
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
function ApplyControls() {
  const editor = useQueryEditor();
  const navigate = queryRoute.useNavigate();

  return (
    <>
      <div className='flex items-center gap-2'>
        <Switch
          id='query-live-edits'
          checked={editor.live}
          onCheckedChange={(live) =>
            void navigate({
              search: (previous) => ({
                ...previous,
                apply: live ? undefined : 'manual',
              }),
            })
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

function QueryEditorBody() {
  const { tab } = queryRoute.useSearch();

  return (
    <ResizablePanelGroup orientation='vertical' className='min-h-0 flex-1'>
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
 * collections, built as a flow or written as SQL, with its rows from
 * development data. Only owners and designers read development data.
 */
export function QueryView() {
  const canDesign = useProjectPermission('design');

  if (!canDesign) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant='icon'>
            <Lock />
          </EmptyMedia>
          <EmptyTitle>Queries are for designers</EmptyTitle>
          <EmptyDescription>
            Queries run on development data, which the project’s owners and
            designers work with.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <QueryEditorProvider>
      <CollectionView aria-label='Query'>
        <CollectionHeader>
          <CollectionTitle>Query</CollectionTitle>
          <CollectionAddress>Development data</CollectionAddress>
          <CollectionActions>
            <QueryTabs />
            <ApplyControls />
          </CollectionActions>
        </CollectionHeader>
        <QueryEditorBody />
      </CollectionView>
    </QueryEditorProvider>
  );
}
