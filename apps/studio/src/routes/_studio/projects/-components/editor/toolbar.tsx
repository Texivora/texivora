import type { PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import {
  Eye,
  LayoutTemplate,
  MousePointer2,
  PanelRight,
  Pencil,
  Type,
} from 'lucide-react';

export function EditorToolbar({
  disabled,
  full,
  preview,
  inspector,
  onAdd,
  onPreview,
  onInspector,
}: {
  disabled: boolean;
  full: boolean;
  preview: boolean;
  inspector: boolean;
  onAdd: (type: PageNode['type']) => void;
  onPreview: () => void;
  onInspector: () => void;
}) {
  const elements = [
    { label: 'Container', icon: LayoutTemplate, run: () => onAdd('container') },
    { label: 'Text', icon: Type, run: () => onAdd('text') },
    { label: 'Button', icon: MousePointer2, run: () => onAdd('button') },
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
            {elements.map(({ label, icon: Icon, run }) => (
              <Tooltip key={label}>
                <TooltipTrigger asChild>
                  <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    aria-label={label}
                    disabled={disabled || full}
                    className='cursor-pointer rounded-xl'
                    onClick={run}
                  >
                    <Icon className='size-4' />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side='top' sideOffset={10}>
                  Add {label.toLowerCase()}
                </TooltipContent>
              </Tooltip>
            ))}
            <div
              role='separator'
              aria-orientation='vertical'
              className='mx-1 h-5 w-px bg-border'
            />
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
          <TooltipContent side='top' sideOffset={10}>
            {preview ? 'Edit page' : 'Preview page'}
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
            <TooltipContent side='top' sideOffset={10}>
              {inspector ? 'Collapse inspector' : 'Expand inspector'}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
    </TooltipProvider>
  );
}
