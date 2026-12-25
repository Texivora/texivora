import { Sidebar } from '@texivora/ui/components/sidebar';
import { canCombine } from '../../../-utils/shapes';
import { ElementInspector } from '../inspector';
import { SelectionInspector } from '../selection';
import { CollapseButton } from './collapse-button';
import { inspectorControls } from './controls';
import { useEditor } from './editor';

/** The inspector of what is selected: one element, several, or the page. */
export function InspectorColumn({ onCollapse }: { onCollapse: () => void }) {
  const editor = useEditor();
  const { document, selection } = editor;
  const controls = inspectorControls(editor);
  const { ids } = selection;

  return (
    <Sidebar
      side='right'
      collapsible='none'
      className='min-h-0 w-full bg-card pane-wide:absolute pane-wide:inset-y-0 pane-wide:right-0 pane-wide:h-full pane-wide:w-68'
    >
      {ids.length > 1 ? (
        <SelectionInspector
          count={ids.length}
          arrangeable={controls.arrangeable}
          combinable={canCombine(document, ids)}
          disabled={controls.disabled}
          onAction={controls.onAction}
        >
          <CollapseButton onClick={onCollapse} />
        </SelectionInspector>
      ) : (
        <ElementInspector {...controls} className='h-full'>
          <CollapseButton onClick={onCollapse} />
        </ElementInspector>
      )}
    </Sidebar>
  );
}
