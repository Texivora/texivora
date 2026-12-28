import { Redo2, Undo2 } from 'lucide-react';
import { StudioHeaderSlot } from '../../../../-components/shell/header-slot';
import { studioKeys } from '../../../../-utils/keybindings';
import { AutosaveStatus } from '../autosave-status';
import { EditorLayers } from '../layers';
import { PageSwitcher } from '../page-switcher';
import { StateSwitcher } from '../states/switcher';
import { EditorVariables } from '../variables/panel';
import { ComponentHeading } from './component-heading';
import { useEditor } from './editor';
import { HistoryButton } from './history-button';
import { NameField } from './name-field';
import { withNode } from './nodes';
import { SaveButton } from './save-button';

/** What the editor puts in Studio's header and the project's sidebar. */
export function EditorHeader({
  onFocusPage,
}: {
  onFocusPage: (id: string) => void;
}) {
  const {
    initialPage,
    kind,
    preview,
    document,
    selection,
    edits,
    actions,
    state,
    history,
    autosaves,
    autosave,
    unsaved,
  } = useEditor();

  return (
    <>
      <StudioHeaderSlot name='heading'>
        <>
          {kind === 'component' ? (
            <ComponentHeading>
              <NameField />
            </ComponentHeading>
          ) : (
            <PageSwitcher
              partId={initialPage.partId}
              pageId={initialPage.id}
              onSelect={(id) => onFocusPage(id)}
            >
              <NameField />
            </PageSwitcher>
          )}
          {/* Beside the page name: which state the canvas shows. */}
          {!preview && <StateSwitcher document={edits.source} />}
        </>
      </StudioHeaderSlot>
      {!preview && (
        <StudioHeaderSlot name='layers'>
          <>
            <EditorLayers
              document={document}
              selectedIds={selection.ids}
              onSelect={selection.select}
              onAction={actions.run}
              onChange={(node) => edits.update(withNode(document, node))}
              onReorder={actions.reorder}
            />
            <EditorVariables />
          </>
        </StudioHeaderSlot>
      )}
      <StudioHeaderSlot name='save'>
        <>
          {!preview && (
            <div className='flex items-center'>
              <HistoryButton
                label='Undo'
                hotkey={studioKeys.undo}
                disabled={state.disabled || !history.canUndo}
                onClick={() => edits.travel('undo')}
              >
                <Undo2 />
              </HistoryButton>
              <HistoryButton
                label='Redo'
                hotkey={studioKeys.redo}
                disabled={state.disabled || !history.canRedo}
                onClick={() => edits.travel('redo')}
              >
                <Redo2 />
              </HistoryButton>
            </div>
          )}
          {autosaves ? (
            <AutosaveStatus
              pending={unsaved || autosave.saving}
              failure={autosave.failure}
              onRetry={() => void autosave.flush()}
            />
          ) : (
            <SaveButton />
          )}
        </>
      </StudioHeaderSlot>
    </>
  );
}
