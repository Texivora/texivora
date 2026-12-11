import { useForm, useStore } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { type PageNode, pageDocument } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import type { getPage } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import {
  pageHistory,
  recordChange,
  setPageHistory,
} from '../../-utils/history';
import {
  addElement,
  pageFormValues,
  pageQueryOptions,
} from '../../-utils/pages';
import { fitCombinedShapes, resizeCombinedShape } from '../../-utils/shapes';
import { PageCanvas } from './canvas/surface';

export function CompanionBoard({
  projectId,
  partId,
  pageId,
  name,
  onFocus,
  showTitle = true,
  tool = 'select',
  editable = false,
  contextMenu = true,
}: {
  projectId: string;
  partId: string;
  pageId: string;
  name: string;
  showTitle?: boolean;
  onFocus: (node?: string) => void;
  tool?: 'select' | PageNode['type'];
  editable?: boolean;
  contextMenu?: boolean;
}) {
  const query = useQuery(pageQueryOptions(projectId, partId, pageId));

  return (
    <section aria-label={`Page board ${name}`} className='w-max'>
      {showTitle && (
        <Button
          type='button'
          variant='link'
          size='sm'
          className='mb-2 cursor-pointer px-0'
          onClick={() => onFocus()}
        >
          Edit {name}
        </Button>
      )}
      {query.data ? (
        <div
          onDoubleClick={(event) =>
            onFocus(
              event.target instanceof HTMLElement
                ? event.target.closest<HTMLElement>('[data-element-id]')
                    ?.dataset.elementId
                : undefined,
            )
          }
        >
          <CompanionEditor
            key={pageId}
            initialPage={query.data}
            tool={tool}
            editable={editable}
            contextMenu={contextMenu}
            // Clicking a page's background focuses it but keeps its selection.
            onFocus={(node) => onFocus(node === 'root' ? undefined : node)}
            label={`Preview ${name}`}
          />
        </div>
      ) : query.isError ? (
        <div className='p-6 text-sm'>
          This page could not be loaded. {query.error.message}{' '}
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
  );
}

function CompanionEditor({
  initialPage,
  tool,
  editable,
  contextMenu,
  onFocus,
  label,
}: {
  initialPage: Awaited<ReturnType<typeof getPage>>;
  tool: 'select' | PageNode['type'];
  editable: boolean;
  contextMenu: boolean;
  onFocus: (node?: string) => void;
  label: string;
}) {
  const tabs = useStudioTabs();
  const key = `${initialPage.applicationId}/${initialPage.id}`;
  const cached = tabs.getDraft(key);
  const saved = pageFormValues(initialPage);
  // Drafts from before page details existed lack them.
  const baseline = { ...saved, ...cached?.baseline };
  const revision = cached?.revision ?? initialPage.revision;
  const form = useForm({
    defaultValues: { ...baseline, ...cached?.values },
  });
  const document = useStore(form.store, (state) => state.values.document);

  function update(next: typeof document, selected?: string) {
    const parsed = pageDocument.safeParse(fitCombinedShapes(next));

    if (parsed.success) {
      // Edits here can be undone once this page is the one being edited.
      setPageHistory(key, recordChange(pageHistory(key), document));
      form.setFieldValue('document', parsed.data);
      tabs.setDraft(key, {
        values: { ...form.state.values, document: parsed.data },
        baseline,
        revision,
        selection: selected ? [selected] : [],
      });
      onFocus(selected);
    }
  }

  return (
    <PageCanvas
      document={document}
      selectedId=''
      preview={!editable}
      interactive={false}
      tool={tool}
      contextMenu={contextMenu}
      onSelect={(id) => onFocus(id)}
      label={label}
      scope={`page-editor-${initialPage.id}`}
      onCreate={(parentId, type, box) => {
        const result = addElement(document, parentId, type, box);
        update(result.document, result.id);

        return result.id;
      }}
      onChange={(node) => update(resizeCombinedShape(document, node), node.id)}
      onChangeNodes={(nodes) =>
        update(
          {
            ...document,
            nodes: document.nodes.map(
              (node) => nodes.find((item) => item.id === node.id) ?? node,
            ),
          },
          nodes[0]?.id,
        )
      }
    />
  );
}
