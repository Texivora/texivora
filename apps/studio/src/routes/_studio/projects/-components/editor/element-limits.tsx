import { editor } from '@texivora/editor-plugin';
import type { PageNode } from '@texivora/kernel';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Lock } from 'lucide-react';
import { useOpenProject } from '../../-hooks/project-access';
import {
  describeParts,
  elementParts,
  limitedGroups,
} from '../../-utils/element-limits';
import { useEditor } from './form/editor';
import { viewAction } from './page-controls';

/** How plugins name an element, and what changes and shows it. */
function useElementProps(elementId: string) {
  const { edits, initialPage, kind } = useEditor();
  const isWhole = edits.source.nodes.some(
    ({ id, parentId }) => id === elementId && parentId === null,
  );

  return {
    projectId: initialPage.applicationId,
    target: [initialPage.id, elementId],
    action: kind === 'component' ? 'editor.editComponents' : 'editor.editPages',
    // A page is hidden in its settings, and a component is seen where it is used.
    viewAction: kind === 'component' || isWhole ? null : viewAction,
  };
}

/**
 * What can't be changed of an element. The workspace's owner decides that with
 * the controls of plugins, and everyone else sees what it is.
 */
export function ElementLimits({ node }: { node: PageNode }) {
  const project = useOpenProject();
  const {
    edits: { source },
    limits: { limits },
  } = useEditor();
  const groups = limitedGroups(source, limits, node.id);

  // An element inside a copy belongs to its component, which has its own.
  if (!source.nodes.some(({ id }) => id === node.id)) {
    return null;
  }

  if (project?.isOwner) {
    return <ElementControls elementId={node.id} />;
  }

  if (groups.size === 0) {
    return null;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label='Locked'
        >
          <Lock />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        The owner of this workspace locked {describeParts(groups)}.
      </TooltipContent>
    </Tooltip>
  );
}

function ElementControls({ elementId }: { elementId: string }) {
  const { autosave, state } = useEditor();

  // A rule can only be about an element that is saved.
  async function saveFirst() {
    if (state.dirty && !(await autosave.flush())) {
      throw new Error('Save your changes first.');
    }
  }

  const props = {
    ...useElementProps(elementId),
    parts: elementParts,
    onBeforeChange: saveFirst,
  };

  return useContributions(editor, 'elementControls').map(
    ({ id, plugin, value }) => (
      <PluginView
        // Another element starts with its controls closed.
        key={`${id}.${elementId}`}
        plugin={plugin}
        view={value.view}
        props={props}
      />
    ),
  );
}

/** Marks an element in the layers that others, or you, can't change. */
export function LayerMarks({ elementId }: { elementId: string }) {
  const project = useOpenProject();
  const { limits } = useEditor().limits;
  const props = useElementProps(elementId);
  const contributions = useContributions(editor, 'layerMarks');

  if (project?.isOwner) {
    return contributions.map(({ id, plugin, value }) => (
      <PluginView key={id} plugin={plugin} view={value.view} props={props} />
    ));
  }

  return (
    limits.some((limit) => limit.elementId === elementId) && (
      <Lock aria-label='Locked' className='mr-1 size-3.5 shrink-0' />
    )
  );
}
