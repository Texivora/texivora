import { getRouteApi } from '@tanstack/react-router';
import { describeQuery, parseQuery } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { useStudioTabs } from '../../../-components/tabs/state';
import { notify } from '../../../-utils/notify';
import { readProjectSession } from '../../../-utils/studio-session';
import { useCollections } from '../../-hooks/collections';
import { useProjectPermission } from '../../-hooks/project-access';
import { useVariableDraft } from '../../-hooks/variable-draft';
import { useSaveVariables } from '../../-hooks/variables';
import {
  CollectionActions,
  CollectionAddress,
  CollectionHeader,
  CollectionTitle,
  CollectionView,
} from '../data/layout';
import { QueryDockActions } from './dock-actions';
import { QueryEditorProvider } from './editor';
import {
  ApplyControls,
  ClearQueryButton,
  DesignersOnly,
  QueryEditorBody,
  QueryTabs,
} from './query-view';

const variableRoute = getRouteApi(
  '/_studio/projects/$projectId/data/variables/$variableId',
);

/** Saves the variable's draft query, or lets it go. */
function DraftActions({ onDiscard }: { onDiscard: () => void }) {
  const { projectId, variableId } = variableRoute.useParams();
  const draft = useVariableDraft(variableId);
  const collections = useCollections();
  const save = useSaveVariables();
  const tabs = useStudioTabs();
  const parsed = parseQuery(draft.sql, collections);

  function saveDraft() {
    if (!parsed.query) {
      return;
    }

    const parameters = new Set(
      describeQuery(parsed.query, collections).parameters.map(
        (parameter) => parameter.name,
      ),
    );
    // The stored tree is plain JSON, as the server checks it.
    const query = JSON.parse(JSON.stringify(parsed.query));
    const inputs = Object.fromEntries(
      Object.entries(draft.inputs).filter(([name]) => parameters.has(name)),
    );

    save.mutate(
      (document) => ({
        ...document,
        variables: document.variables.map((item) => {
          if (item.id !== variableId) {
            return item;
          }

          if (draft.baseline !== JSON.stringify(item.source)) {
            throw new Error(
              'This variable changed since this draft started. Discard the draft to load the saved query before editing it again.',
            );
          }

          return { ...item, source: { type: 'query', query, inputs } };
        }),
      }),
      {
        onSuccess: (saved) => {
          const latest = readProjectSession(projectId).variables?.[variableId];

          if (
            latest?.sql === draft.sql &&
            JSON.stringify(latest.inputs ?? draft.inputs) ===
              JSON.stringify(draft.inputs)
          ) {
            onDiscard();
          } else if (latest && latest.baseline === draft.baseline) {
            tabs.setVariableDraft(projectId, variableId, {
              ...latest,
              baseline: JSON.stringify(
                saved.variables.variables.find((item) => item.id === variableId)
                  ?.source,
              ),
            });
          }

          notify.success('Variable saved');
        },
      },
    );
  }

  return (
    <>
      <Button
        size='sm'
        variant='ghost'
        className='cursor-pointer'
        disabled={!draft.dirty || save.isPending}
        onClick={onDiscard}
      >
        Discard
      </Button>
      <Button
        size='sm'
        className='cursor-pointer'
        disabled={!draft.dirty || !parsed.query || save.isPending}
        onClick={saveDraft}
      >
        {save.isPending ? 'Saving…' : 'Save'}
      </Button>
    </>
  );
}

/**
 * A variable's query on the Data screen: edited as a flow or SQL over
 * development data, a draft until saved. Pages beside it follow the
 * query as it is applied.
 */
export function VariableQueryView() {
  const { variableId } = variableRoute.useParams();
  const canDesign = useProjectPermission('design');
  const draft = useVariableDraft(variableId);
  const [editorVersion, setEditorVersion] = useState(0);

  function discard() {
    draft.discard();
    setEditorVersion((version) => version + 1);
  }

  if (!canDesign) {
    return <DesignersOnly />;
  }

  // The editor starts from the saved query, so it waits for it.
  if (!draft.loaded) {
    return (
      <CollectionView className='min-h-0 flex-1'>
        <CollectionHeader>
          <CollectionTitle>Query</CollectionTitle>
          <CollectionActions>
            <QueryDockActions />
          </CollectionActions>
        </CollectionHeader>
        <p role='status' className='p-6 text-sm text-muted-foreground'>
          Loading the query…
        </p>
      </CollectionView>
    );
  }

  if (draft.variable?.source.type !== 'query') {
    return (
      <CollectionView className='min-h-0 flex-1'>
        <CollectionHeader>
          <CollectionTitle>Query</CollectionTitle>
          <CollectionActions>
            <QueryDockActions />
          </CollectionActions>
        </CollectionHeader>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <SearchX />
            </EmptyMedia>
            <EmptyTitle>No query here</EmptyTitle>
            <EmptyDescription>
              {draft.variable
                ? `${draft.variable.name} holds a value, not a query. Change it in a page’s Variables panel.`
                : 'This variable may have been deleted, or the link is wrong.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </CollectionView>
    );
  }

  return (
    // Each variable's editor starts afresh, so none applies another's query.
    <QueryEditorProvider key={`${variableId}/${editorVersion}`}>
      <CollectionView
        className='min-h-0 flex-1'
        aria-label={`${draft.variable?.name ?? 'Variable'} query`}
      >
        <CollectionHeader>
          <CollectionTitle>
            {draft.variable?.name ?? 'Variable'}
          </CollectionTitle>
          <CollectionAddress>
            {draft.dirty ? 'Unsaved query' : 'Variable'}
          </CollectionAddress>
          <CollectionActions>
            <QueryTabs />
            <ApplyControls />
            <ClearQueryButton />
            <DraftActions onDiscard={discard} />
            <QueryDockActions />
          </CollectionActions>
        </CollectionHeader>
        <QueryEditorBody />
      </CollectionView>
    </QueryEditorProvider>
  );
}
