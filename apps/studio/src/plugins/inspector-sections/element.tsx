import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { type PageNode, pageNode, shapeOperation } from '@texivora/kernel';
import { HostContent } from '@texivora/plugin-sdk-react';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import { ArrowDown, ArrowUp, Eye, EyeOff, Trash2 } from 'lucide-react';
import { AppearanceInspector } from '../../routes/_studio/projects/-components/editor/appearance';
import { ListSection } from '../../routes/_studio/projects/-components/editor/collections/list-section';
import { IconInspector } from '../../routes/_studio/projects/-components/editor/icon-inspector';
import { ImageInspector } from '../../routes/_studio/projects/-components/editor/image-inspector';
import { useInspector } from '../../routes/_studio/projects/-components/editor/inspector-context';
import {
  InspectorSection,
  InspectorSectionTitle,
} from '../../routes/_studio/projects/-components/editor/inspector-section';
import { InspectorSelectTrigger } from '../../routes/_studio/projects/-components/editor/inspector-select-trigger';
import { LayoutInspector } from '../../routes/_studio/projects/-components/editor/layout-inspector';
import { PlacedValueRow } from '../../routes/_studio/projects/-components/editor/links/placed-value';
import { shapeIcons } from '../../routes/_studio/projects/-components/editor/node-icons';
import { PluginElementInspector } from '../../routes/_studio/projects/-components/editor/plugin-element-inspector';
import { TextContent } from '../../routes/_studio/projects/-components/editor/text-content';
import { shapeLabels } from '../../routes/_studio/projects/-utils/shapes';

/** What an element is called until someone names it. */
function defaultName(node: PageNode) {
  if (node.type === 'plugin') {
    return node.plugin.name;
  }

  if (node.type !== 'rectangle') {
    return node.type;
  }

  if (node.operation) {
    return shapeLabels[node.operation];
  }

  return node.isGroup ? 'Group' : node.type;
}

/** Its name, and where it is among the others. */
export function Layer() {
  const { node, visibility, onChange, onMove, onRemove } = useInspector();
  const isRoot = node.parentId === null;

  return (
    <InspectorSection>
      <InspectorSectionTitle>Layer</InspectorSectionTitle>
      <ActionRow isSmall>
        <ActionRowTitle>Name</ActionRowTitle>
        <ActionRowAction>
          <Input
            aria-label='Layer name'
            key={node.id}
            defaultValue={node.name ?? ''}
            placeholder={defaultName(node)}
            maxLength={100}
            className='h-8 text-xs'
            onBlur={(event) => {
              const name = event.target.value.trim();
              onChange({ ...node, name: name || undefined });
            }}
          />
        </ActionRowAction>
      </ActionRow>
      {!isRoot && (
        // What plugins give is there for every plugin that gives something.
        <HostContent>
          <PlacedValueRow place='visible' title='Visible'>
            Always
          </PlacedValueRow>
        </HostContent>
      )}
      {!isRoot && (
        <ActionRow isSmall>
          <ActionRowTitle>Order</ActionRowTitle>
          <ActionRowAction>
            <Button
              type='button'
              size='icon-sm'
              variant='ghost'
              aria-label='Move element up'
              title='Move element up'
              className='cursor-pointer'
              onClick={() => onMove(-1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type='button'
              size='icon-sm'
              variant='ghost'
              aria-label='Move element down'
              title='Move element down'
              className='cursor-pointer'
              onClick={() => onMove(1)}
            >
              <ArrowDown />
            </Button>
            {visibility && (
              <Button
                type='button'
                size='icon-sm'
                variant='ghost'
                aria-label={visibility.label}
                title={visibility.label}
                aria-pressed={visibility.hidden}
                className='cursor-pointer'
                onClick={visibility.onToggle}
              >
                {visibility.hidden ? <EyeOff /> : <Eye />}
              </Button>
            )}
            <Button
              type='button'
              size='icon-sm'
              variant='ghost'
              aria-label='Remove element'
              title='Remove element'
              className='cursor-pointer text-destructive'
              onClick={onRemove}
            >
              <Trash2 />
            </Button>
          </ActionRowAction>
        </ActionRow>
      )}
    </InspectorSection>
  );
}

export function Shape() {
  const { node, onChange } = useInspector();

  if (node.type !== 'rectangle' || !node.operation) {
    return null;
  }

  const { operation } = node;

  return (
    <InspectorSection>
      <InspectorSectionTitle>Shape</InspectorSectionTitle>
      <ActionRow isSmall>
        <ActionRowTitle>Operation</ActionRowTitle>
        <ActionRowAction>
          <Select
            value={operation}
            onValueChange={(value) => {
              const parsed = shapeOperation.safeParse(value);

              if (parsed.success) {
                onChange({ ...node, operation: parsed.data });
              }
            }}
          >
            <InspectorSelectTrigger aria-label='Shape operation'>
              <SelectValue />
            </InspectorSelectTrigger>
            <SelectContent>
              {shapeOperation.options.map((option) => {
                const OptionIcon = shapeIcons[option];

                return (
                  <SelectItem
                    key={option}
                    value={option}
                    className='cursor-pointer'
                  >
                    <OptionIcon />
                    {shapeLabels[option]}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </ActionRowAction>
        <ActionRowDescription>
          The bottom shape is the base. Ungroup to edit the shapes on their own
          again.
        </ActionRowDescription>
      </ActionRow>
    </InspectorSection>
  );
}

export function List() {
  const { node, document, onChange, onPageChange, onListQueryChange } =
    useInspector();

  return (
    node.type === 'rectangle' &&
    node.list && (
      <ListSection
        key={node.id}
        node={node}
        document={document}
        onChange={onChange}
        onPageChange={onPageChange}
        onQueryChange={onListQueryChange}
      />
    )
  );
}

export function Layout() {
  const { node, disabled, onChange, onLayoutDirection, onStretch } =
    useInspector();

  return (
    node.type === 'rectangle' &&
    !node.operation && (
      // Each element starts with its own padding mode.
      <LayoutInspector
        key={node.id}
        node={node}
        disabled={disabled}
        onChange={onChange}
        onLayoutDirection={onLayoutDirection}
        onStretch={onStretch}
      />
    )
  );
}

export function Image() {
  const { node, disabled, onChange } = useInspector();

  return (
    node.type === 'image' && (
      <HostContent>
        <ImageInspector node={node} disabled={disabled} onChange={onChange} />
      </HostContent>
    )
  );
}

export function Icon() {
  const { node, disabled, onChange } = useInspector();

  return (
    node.type === 'icon' && (
      <IconInspector node={node} disabled={disabled} onChange={onChange} />
    )
  );
}

export function Element() {
  const { node, disabled, onChange } = useInspector();

  return (
    node.type === 'plugin' && (
      // The elements are those of every plugin, not only what this one uses.
      <HostContent>
        <PluginElementInspector
          node={node}
          isDisabled={disabled}
          onChange={onChange}
        />
      </HostContent>
    )
  );
}

export function Content() {
  const { node, disabled, onChange } = useInspector();

  if (node.type !== 'text' && (node.type !== 'rectangle' || node.operation)) {
    return null;
  }

  return (
    <InspectorSection>
      <InspectorSectionTitle>Content</InspectorSectionTitle>
      {node.type === 'text' && (
        <ActionRow isSmall>
          <ActionRowTitle>Style</ActionRowTitle>
          <ActionRowAction>
            <RadioGroup
              aria-label='Text style'
              value={node.variant}
              disabled={disabled}
              className='grid w-full grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5'
              onValueChange={(value) => {
                const parsed =
                  pageNode.options[2].shape.variant.safeParse(value);

                if (parsed.success) {
                  onChange({ ...node, variant: parsed.data });
                }
              }}
            >
              <RadioGroupItem
                value='heading'
                aria-label='Heading'
                className='h-7 cursor-pointer rounded text-xs data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
              >
                Heading
              </RadioGroupItem>
              <RadioGroupItem
                value='paragraph'
                aria-label='Paragraph'
                className='h-7 cursor-pointer rounded text-xs data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
              >
                Text
              </RadioGroupItem>
            </RadioGroup>
          </ActionRowAction>
        </ActionRow>
      )}
      <TextContent node={node} onChange={onChange} />
    </InspectorSection>
  );
}

export function Appearance() {
  const { node, document, savedElement, onChange } = useInspector();

  return (
    // The list of fonts asks the plugins that bring them.
    <HostContent>
      <AppearanceInspector
        key={node.id}
        node={node}
        document={document}
        savedElement={savedElement}
        onChange={onChange}
      />
    </HostContent>
  );
}
