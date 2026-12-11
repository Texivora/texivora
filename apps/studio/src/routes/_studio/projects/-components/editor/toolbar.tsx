import { useHotkey } from '@tanstack/react-hotkeys';
import type { PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Circle, Eye, MousePointer2, Pencil, Square, Type } from 'lucide-react';
import { Shortcut } from './shortcut';

export function EditorToolbar({
  disabled,
  full,
  preview,
  tool,
  onTool,
  onPreview,
  onInspector,
}: {
  disabled: boolean;
  full: boolean;
  preview: boolean;
  inspector: boolean;
  tool: 'select' | PageNode['type'];
  onTool: (tool: 'select' | PageNode['type']) => void;
  onPreview: () => void;
  onInspector: () => void;
}) {
  function shortcut(run: () => void) {
    if (
      ![
        ...document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
      ].some(
        (dialog) =>
          dialog.getAttribute('data-state') !== 'closed' &&
          dialog.getClientRects().length > 0,
      )
    ) {
      run();
    }
  }

  useHotkey('V', () => shortcut(() => onTool('select')), {
    enabled: !preview,
    ignoreInputs: true,
  });
  useHotkey('R', () => shortcut(() => onTool('rectangle')), {
    enabled: !preview && !disabled && !full,
    ignoreInputs: true,
  });
  useHotkey('O', () => shortcut(() => onTool('circle')), {
    enabled: !preview && !disabled && !full,
    ignoreInputs: true,
  });
  useHotkey('T', () => shortcut(() => onTool('text')), {
    enabled: !preview && !disabled && !full,
    ignoreInputs: true,
  });
  useHotkey('Escape', () => onTool('select'), {
    enabled: !preview,
    ignoreInputs: true,
  });
  useHotkey('Mod+Enter', () => shortcut(onPreview), { ignoreInputs: true });
  useHotkey('Mod+Alt+B', () => shortcut(onInspector), {
    enabled: !preview,
    ignoreInputs: false,
  });
  const tools = [
    {
      value: 'select' as const,
      label: 'Select',
      icon: MousePointer2,
      key: 'V',
    },
    { value: 'rectangle' as const, label: 'Rectangle', icon: Square, key: 'R' },
    { value: 'circle' as const, label: 'Circle', icon: Circle, key: 'O' },
    { value: 'text' as const, label: 'Text', icon: Type, key: 'T' },
  ];

  return (
    <TooltipProvider delayDuration={200}>
      <div
        role='toolbar'
        aria-label='Canvas tools'
        // Tablets keep it upright, centered on the right edge of the canvas.
        className='absolute bottom-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border bg-card/95 p-1.5 shadow-xl backdrop-blur-sm max-lg:top-1/2 max-lg:right-4 max-lg:bottom-auto max-lg:left-auto max-lg:translate-x-0 max-lg:-translate-y-1/2 max-lg:flex-col xl:bottom-6'
      >
        {!preview && (
          <>
            {tools.map(({ value, label, icon: Icon, key }) => (
              <Tooltip key={value}>
                <TooltipTrigger asChild>
                  <Button
                    type='button'
                    size='icon'
                    variant={tool === value ? 'secondary' : 'ghost'}
                    aria-label={label}
                    aria-pressed={tool === value}
                    aria-keyshortcuts={key}
                    disabled={value !== 'select' && (disabled || full)}
                    className='cursor-pointer rounded-xl'
                    onClick={() => onTool(value)}
                  >
                    <Icon className='size-4' />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {label} <Shortcut hotkey={{ key }} />
                </TooltipContent>
              </Tooltip>
            ))}
            <hr className='mx-1 h-5 w-px bg-border max-lg:mx-0 max-lg:my-1 max-lg:h-px max-lg:w-5' />
          </>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type='button'
              size='icon'
              variant={preview ? 'secondary' : 'ghost'}
              aria-label={preview ? 'Edit page' : 'Preview page'}
              aria-pressed={preview}
              className='cursor-pointer rounded-xl'
              onClick={onPreview}
            >
              {preview ? (
                <Pencil className='size-4' />
              ) : (
                <Eye className='size-4' />
              )}
            </Button>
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
