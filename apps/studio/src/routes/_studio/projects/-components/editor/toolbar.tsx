import { useHotkey } from '@tanstack/react-hotkeys';
import type { Component, IconRef } from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import {
  Circle,
  Component as ComponentIcon,
  Eye,
  ImageIcon,
  MousePointer2,
  Pencil,
  Rows3,
  Smile,
  Square,
  Type,
} from 'lucide-react';
import { useState } from 'react';
import type { DraggedAsset } from '../../-utils/asset-files';
import type { CanvasTool } from '../../-utils/layers';
import { AssetPicker } from '../assets/picker';
import { IconPicker } from '../icons/picker';
import { CollectionPicker } from './collections/picker';
import { ComponentPicker } from './components/picker';
import { Shortcut } from './shortcut';
import { ToolButton } from './tool-button';

export function EditorToolbar({
  disabled,
  full,
  preview,
  tool,
  onTool,
  onImage,
  onIcon,
  onComponent,
  onCollection,
  onPreview,
  onInspector,
}: {
  disabled: boolean;
  full: boolean;
  preview: boolean;
  tool: CanvasTool;
  onTool: (tool: CanvasTool) => void;
  /** Places a library image on the page. */
  onImage: (image: DraggedAsset) => void;
  /** Places an icon of an installed pack on the page. */
  onIcon: (icon: IconRef) => void;
  /** Places a copy of a component on the page. */
  onComponent: (component: Component) => void;
  /** Places a list of a collection's items, or undefined where none can go. */
  onCollection: ((collection: QueryCollection) => void) | undefined;
  onPreview: () => void;
  onInspector: () => void;
}) {
  const drawable = !disabled && !full;
  const [picking, setPicking] = useState(false);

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
    enabled: !preview && drawable,
    ignoreInputs: true,
  });
  useHotkey('O', () => shortcut(() => onTool('circle')), {
    enabled: !preview && drawable,
    ignoreInputs: true,
  });
  useHotkey('T', () => shortcut(() => onTool('text')), {
    enabled: !preview && drawable,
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
            <Tooltip>
              <TooltipTrigger asChild>
                <ToolButton
                  size='icon'
                  variant={tool === 'select' ? 'secondary' : 'ghost'}
                  aria-label='Select'
                  aria-pressed={tool === 'select'}
                  aria-keyshortcuts='V'
                  className='rounded-xl'
                  onClick={() => onTool('select')}
                >
                  <MousePointer2 className='size-4' />
                </ToolButton>
              </TooltipTrigger>
              <TooltipContent>
                Select <Shortcut hotkey={{ key: 'V' }} />
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <ToolButton
                  size='icon'
                  variant={tool === 'rectangle' ? 'secondary' : 'ghost'}
                  aria-label='Rectangle'
                  aria-pressed={tool === 'rectangle'}
                  aria-keyshortcuts='R'
                  disabled={!drawable}
                  className='rounded-xl'
                  onClick={() => onTool('rectangle')}
                >
                  <Square className='size-4' />
                </ToolButton>
              </TooltipTrigger>
              <TooltipContent>
                Rectangle <Shortcut hotkey={{ key: 'R' }} />
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <ToolButton
                  size='icon'
                  variant={tool === 'circle' ? 'secondary' : 'ghost'}
                  aria-label='Circle'
                  aria-pressed={tool === 'circle'}
                  aria-keyshortcuts='O'
                  disabled={!drawable}
                  className='rounded-xl'
                  onClick={() => onTool('circle')}
                >
                  <Circle className='size-4' />
                </ToolButton>
              </TooltipTrigger>
              <TooltipContent>
                Circle <Shortcut hotkey={{ key: 'O' }} />
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <ToolButton
                  size='icon'
                  variant={tool === 'text' ? 'secondary' : 'ghost'}
                  aria-label='Text'
                  aria-pressed={tool === 'text'}
                  aria-keyshortcuts='T'
                  disabled={!drawable}
                  className='rounded-xl'
                  onClick={() => onTool('text')}
                >
                  <Type className='size-4' />
                </ToolButton>
              </TooltipTrigger>
              <TooltipContent>
                Text <Shortcut hotkey={{ key: 'T' }} />
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <AssetPicker
                open={picking}
                onOpenChange={setPicking}
                onPick={(image) => {
                  setPicking(false);
                  onTool('select');
                  onImage(image);
                }}
              >
                <TooltipTrigger asChild>
                  <ToolButton
                    size='icon'
                    variant={picking ? 'secondary' : 'ghost'}
                    aria-label='Image'
                    aria-expanded={picking}
                    disabled={!drawable}
                    className='rounded-xl'
                  >
                    <ImageIcon className='size-4' />
                  </ToolButton>
                </TooltipTrigger>
              </AssetPicker>
              <TooltipContent>Image</TooltipContent>
            </Tooltip>
            <Tooltip>
              <IconPicker
                onPick={(icon) => {
                  onTool('select');
                  onIcon(icon);
                }}
              >
                <TooltipTrigger asChild>
                  <ToolButton
                    size='icon'
                    variant='ghost'
                    aria-label='Icon'
                    disabled={!drawable}
                    className='rounded-xl'
                  >
                    <Smile className='size-4' />
                  </ToolButton>
                </TooltipTrigger>
              </IconPicker>
              <TooltipContent>Icon</TooltipContent>
            </Tooltip>
            <Tooltip>
              <ComponentPicker
                onPick={(component) => {
                  onTool('select');
                  onComponent(component);
                }}
              >
                <TooltipTrigger asChild>
                  <ToolButton
                    size='icon'
                    variant='ghost'
                    aria-label='Components'
                    disabled={!drawable}
                    className='rounded-xl'
                  >
                    <ComponentIcon className='size-4' />
                  </ToolButton>
                </TooltipTrigger>
              </ComponentPicker>
              <TooltipContent>Components</TooltipContent>
            </Tooltip>
            {onCollection && (
              <Tooltip>
                <CollectionPicker
                  onPick={(collection) => {
                    onTool('select');
                    onCollection(collection);
                  }}
                >
                  <TooltipTrigger asChild>
                    <ToolButton
                      size='icon'
                      variant='ghost'
                      aria-label='Collection'
                      disabled={!drawable}
                      className='rounded-xl'
                    >
                      <Rows3 className='size-4' />
                    </ToolButton>
                  </TooltipTrigger>
                </CollectionPicker>
                <TooltipContent>Show a collection</TooltipContent>
              </Tooltip>
            )}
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
