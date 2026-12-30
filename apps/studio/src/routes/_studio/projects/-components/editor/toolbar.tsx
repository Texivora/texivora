import { useHotkey } from '@tanstack/react-hotkeys';
import { editor } from '@texivora/editor-plugin';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Eye, Pencil } from 'lucide-react';
// It is part of the editor's code, so the tools are there from the start.
import '../../../../../plugins/canvas-tools/tools';
import { loadCanvasTools } from '../../../../../plugins/canvas-tools/views';
import { hasOpenDialog } from '../../../-utils/keybindings';
import { type CanvasTools, CanvasToolsContext } from './canvas-tools-context';
import { useEditor } from './form/editor';
import { Shortcut } from './shortcut';
import { ToolButton } from './tool-button';

void loadCanvasTools();

/** What plugins let people do on the canvas. */
function Tools({ isDisabled }: { isDisabled: boolean }) {
  const {
    initialPage: { applicationId: projectId },
  } = useEditor();

  return useContributions(editor, 'canvasTools').map(
    ({ id, plugin, value }) => (
      <PluginView
        key={id}
        plugin={plugin}
        view={value.view}
        props={{ projectId, isDisabled }}
      />
    ),
  );
}

export function EditorToolbar({
  isDisabled,
  preview,
  onPreview,
  onInspector,
  ...tools
}: CanvasTools & {
  /** Whether nothing can be added to the page now. */
  isDisabled: boolean;
  preview: boolean;
  onPreview: () => void;
  onInspector: () => void;
}) {
  function shortcut(run: () => void) {
    if (!hasOpenDialog()) {
      run();
    }
  }

  useHotkey('Mod+Enter', () => shortcut(onPreview), { ignoreInputs: true });
  useHotkey('Mod+Alt+B', () => shortcut(onInspector), {
    enabled: !preview,
    ignoreInputs: false,
  });

  return (
    <TooltipProvider delayDuration={200}>
      <div
        role='toolbar'
        aria-label='Canvas tools'
        // Tablets keep it upright, centered on the right edge of the canvas.
        className='absolute bottom-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border bg-card/95 p-1.5 shadow-xl backdrop-blur-sm pane-narrow:top-1/2 pane-narrow:right-4 pane-narrow:bottom-auto pane-narrow:left-auto pane-narrow:translate-x-0 pane-narrow:-translate-y-1/2 pane-narrow:flex-col xl:bottom-6'
      >
        {!preview && (
          <>
            <CanvasToolsContext value={tools}>
              <Tools isDisabled={isDisabled} />
            </CanvasToolsContext>
            <hr className='mx-1 h-5 w-px bg-border pane-narrow:mx-0 pane-narrow:my-1 pane-narrow:h-px pane-narrow:w-5' />
          </>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <ToolButton
              size='icon'
              variant={preview ? 'secondary' : 'ghost'}
              aria-label={preview ? 'Edit page' : 'Preview page'}
              aria-pressed={preview}
              className='rounded-xl'
              onClick={onPreview}
            >
              {preview ? (
                <Pencil className='size-4' />
              ) : (
                <Eye className='size-4' />
              )}
            </ToolButton>
          </TooltipTrigger>
          <TooltipContent>
            {preview ? 'Edit page' : 'Preview page'}{' '}
            <Shortcut hotkey='Mod+Enter' />
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
