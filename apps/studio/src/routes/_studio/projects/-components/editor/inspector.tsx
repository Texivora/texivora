import { editor } from '@texivora/editor-plugin';
import type { PageNode } from '@texivora/kernel';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { SidebarContent, SidebarHeader } from '@texivora/ui/components/sidebar';
import { cn } from '@texivora/ui/lib/utils';
import type { ReactNode } from 'react';
// It is part of the editor's code, so the sections are there from the start.
import '../../../../../plugins/inspector-sections/sections';
import { loadInspectorSections } from '../../../../../plugins/inspector-sections/views';
import { ElementLimits } from './element-limits';
import { useEditor } from './form/editor';
import { type InspectedElement, InspectorContext } from './inspector-context';
import { nodeIcon } from './node-icons';

void loadInspectorSections();

function Sections({
  elementId,
  isDisabled,
}: {
  elementId: string;
  isDisabled: boolean;
}) {
  const {
    initialPage: { id, applicationId: projectId },
  } = useEditor();

  return useContributions(editor, 'inspectorSections').map(
    ({ id: key, plugin, value }) => (
      <PluginView
        key={key}
        plugin={plugin}
        view={value.view}
        props={{ projectId, target: [id, elementId], isDisabled }}
        failed={
          <p role='alert' className='px-4 py-3 text-xs text-muted-foreground'>
            {value.label} can’t be shown right now.
          </p>
        }
      />
    ),
  );
}

function titleOf(node: PageNode) {
  if (node.parentId === null) {
    return 'Page';
  }

  if (node.type === 'plugin') {
    return node.plugin.name;
  }

  return node.type === 'rectangle' && node.operation
    ? 'Combined shape'
    : node.type;
}

/** What plugins show of an element, or of the page itself. */
export function ElementInspector({
  children,
  className,
  ...inspected
}: InspectedElement & {
  children?: ReactNode;
  className?: string;
}) {
  const { node, disabled } = inspected;
  const Icon = nodeIcon(node);

  return (
    <aside
      aria-label='Element inspector'
      className={cn(
        'flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto border-t bg-card text-sm pane-wide:border-t-0 pane-wide:border-l',
        className,
      )}
    >
      <SidebarHeader className='sticky top-0 z-10 h-12 flex-row items-center gap-2 border-b bg-card px-4'>
        <Icon className='size-4 text-muted-foreground' />
        <h2 className='mr-auto text-xs font-semibold capitalize'>
          {titleOf(node)}
        </h2>
        <ElementLimits node={node} />
        {children}
      </SidebarHeader>
      <SidebarContent className='pb-24'>
        <fieldset disabled={disabled} className='min-w-0 divide-y'>
          <InspectorContext value={inspected}>
            <Sections elementId={node.id} isDisabled={disabled} />
          </InspectorContext>
        </fieldset>
      </SidebarContent>
    </aside>
  );
}
