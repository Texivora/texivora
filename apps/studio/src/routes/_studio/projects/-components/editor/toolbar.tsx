import { useFormatForDisplay, useHotkey } from '@tanstack/react-hotkeys';
import type { PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import {
  Circle,
  Eye,
  MousePointer2,
  PanelRight,
  Pencil,
  Square,
  Type,
} from 'lucide-react';

export function EditorToolbar({
  disabled,
  full,
  preview,
  inspector,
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
  const formatForDisplay = useFormatForDisplay();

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
        className='absolute bottom-20 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border bg-card/95 p-1.5 shadow-xl backdrop-blur-sm xl:bottom-6'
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
                  {label} <kbd className='ml-2 opacity-60'>{key}</kbd>
                </TooltipContent>
              </Tooltip>
            ))}
            <hr className='mx-1 h-5 w-px bg-border' />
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
            <kbd className='ml-2 opacity-60'>
              {formatForDisplay('Mod+Enter')}
            </kbd>
          </TooltipContent>
        </Tooltip>
        {!preview && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type='button'
                size='icon'
                variant={inspector ? 'secondary' : 'ghost'}
                aria-label='Toggle inspector'
                aria-pressed={inspector}
                className='cursor-pointer rounded-xl'
                onClick={onInspector}
              >
                <PanelRight className='size-4' />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Inspector{' '}
              <kbd className='ml-2 opacity-60'>
                {formatForDisplay('Mod+Alt+B')}
              </kbd>
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </TooltipProvider>
  );
}
