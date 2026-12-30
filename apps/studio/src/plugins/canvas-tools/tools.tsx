import { useHotkey } from '@tanstack/react-hotkeys';
import type { CanvasToolProps } from '@texivora/editor-plugin';
import { defineViews, HostContent } from '@texivora/plugin-sdk-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import {
  Circle,
  Component,
  ImageIcon,
  type LucideIcon,
  MousePointer2,
  Puzzle,
  Rows3,
  Smile,
  Square,
  Type,
} from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { hasOpenDialog } from '../../routes/_studio/-utils/keybindings';
import { AssetPicker } from '../../routes/_studio/projects/-components/assets/picker';
import { useCanvasTools } from '../../routes/_studio/projects/-components/editor/canvas-tools-context';
import { CollectionPicker } from '../../routes/_studio/projects/-components/editor/collections/picker';
import { ComponentPicker } from '../../routes/_studio/projects/-components/editor/components/picker';
import { PluginElementPicker } from '../../routes/_studio/projects/-components/editor/plugin-element-picker';
import { Shortcut } from '../../routes/_studio/projects/-components/editor/shortcut';
import { ToolButton } from '../../routes/_studio/projects/-components/editor/tool-button';
import { IconPicker } from '../../routes/_studio/projects/-components/icons/picker';
import { usePageElements } from '../../routes/_studio/projects/-hooks/page-elements';
import type { CanvasTool } from '../../routes/_studio/projects/-utils/layers';
import { canvasTools } from './index';

/** A tool that changes what the pointer does, also with a key. */
function PointerTool({
  tool,
  label,
  hotkey,
  icon: Icon,
  isDisabled = false,
}: {
  tool: CanvasTool;
  label: string;
  hotkey: 'V' | 'R' | 'O' | 'T';
  icon: LucideIcon;
  isDisabled?: boolean;
}) {
  const { tool: chosen, onTool } = useCanvasTools();
  const isChosen = chosen === tool;

  useHotkey(
    hotkey,
    () => {
      if (!hasOpenDialog()) {
        onTool(tool);
      }
    },
    { enabled: !isDisabled, ignoreInputs: true },
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <ToolButton
          size='icon'
          variant={isChosen ? 'secondary' : 'ghost'}
          aria-label={label}
          aria-pressed={isChosen}
          aria-keyshortcuts={hotkey}
          disabled={isDisabled}
          className='rounded-xl'
          onClick={() => onTool(tool)}
        >
          <Icon className='size-4' />
        </ToolButton>
      </TooltipTrigger>
      <TooltipContent>
        {label} <Shortcut hotkey={{ key: hotkey }} />
      </TooltipContent>
    </Tooltip>
  );
}

function Select() {
  const { onTool } = useCanvasTools();

  useHotkey('Escape', () => onTool('select'), { ignoreInputs: true });

  return (
    <PointerTool tool='select' label='Select' hotkey='V' icon={MousePointer2} />
  );
}

/** The button of a tool that lets people choose something, for its picker. */
function PickerButton({
  icon: Icon,
  ...props
}: ComponentProps<typeof ToolButton> & { icon: LucideIcon }) {
  return (
    <TooltipTrigger asChild>
      <ToolButton size='icon' {...props} className='rounded-xl'>
        <Icon className='size-4' />
      </ToolButton>
    </TooltipTrigger>
  );
}

function Image({ isDisabled }: CanvasToolProps) {
  const { onTool, onImage } = useCanvasTools();
  const [isPicking, setIsPicking] = useState(false);

  return (
    <Tooltip>
      <AssetPicker
        open={isPicking}
        onOpenChange={setIsPicking}
        onPick={(image) => {
          setIsPicking(false);
          onTool('select');
          onImage(image);
        }}
      >
        <PickerButton
          icon={ImageIcon}
          variant={isPicking ? 'secondary' : 'ghost'}
          aria-label='Image'
          aria-expanded={isPicking}
          disabled={isDisabled}
        />
      </AssetPicker>
      <TooltipContent>Image</TooltipContent>
    </Tooltip>
  );
}

function Icon({ isDisabled }: CanvasToolProps) {
  const { onTool, onIcon } = useCanvasTools();

  return (
    <Tooltip>
      <IconPicker
        onPick={(icon) => {
          onTool('select');
          onIcon(icon);
        }}
      >
        <PickerButton icon={Smile} aria-label='Icon' disabled={isDisabled} />
      </IconPicker>
      <TooltipContent>Icon</TooltipContent>
    </Tooltip>
  );
}

function ElementButton({ isDisabled }: Pick<CanvasToolProps, 'isDisabled'>) {
  const { onTool, onPluginElement } = useCanvasTools();

  if (usePageElements().length === 0) {
    return null;
  }

  return (
    <Tooltip>
      <PluginElementPicker
        onPick={(element) => {
          onTool('select');
          onPluginElement(element);
        }}
      >
        <PickerButton
          icon={Puzzle}
          aria-label='Elements'
          disabled={isDisabled}
        />
      </PluginElementPicker>
      <TooltipContent>Elements</TooltipContent>
    </Tooltip>
  );
}

function Element({ isDisabled }: CanvasToolProps) {
  // The elements are those of every plugin, not only what this one uses.
  return (
    <HostContent>
      <ElementButton isDisabled={isDisabled} />
    </HostContent>
  );
}

function Components({ isDisabled }: CanvasToolProps) {
  const { onTool, onComponent } = useCanvasTools();

  return (
    <Tooltip>
      <ComponentPicker
        onPick={(component) => {
          onTool('select');
          onComponent(component);
        }}
      >
        <PickerButton
          icon={Component}
          aria-label='Components'
          disabled={isDisabled}
        />
      </ComponentPicker>
      <TooltipContent>Components</TooltipContent>
    </Tooltip>
  );
}

function Collection({ isDisabled }: CanvasToolProps) {
  const { onTool, onCollection } = useCanvasTools();

  if (!onCollection) {
    return null;
  }

  return (
    <Tooltip>
      <CollectionPicker
        onPick={(collection) => {
          onTool('select');
          onCollection(collection);
        }}
      >
        <PickerButton
          icon={Rows3}
          aria-label='Collection'
          disabled={isDisabled}
        />
      </CollectionPicker>
      <TooltipContent>Show a collection</TooltipContent>
    </Tooltip>
  );
}

export const views = defineViews(canvasTools, {
  select: Select,
  rectangle: ({ isDisabled }) => (
    <PointerTool
      tool='rectangle'
      label='Rectangle'
      hotkey='R'
      icon={Square}
      isDisabled={isDisabled}
    />
  ),
  circle: ({ isDisabled }) => (
    <PointerTool
      tool='circle'
      label='Circle'
      hotkey='O'
      icon={Circle}
      isDisabled={isDisabled}
    />
  ),
  text: ({ isDisabled }) => (
    <PointerTool
      tool='text'
      label='Text'
      hotkey='T'
      icon={Type}
      isDisabled={isDisabled}
    />
  ),
  image: Image,
  icon: Icon,
  element: Element,
  component: Components,
  collection: Collection,
});
