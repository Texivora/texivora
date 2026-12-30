import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import {
  anchoredPosition,
  type PageDocument,
  type PageNode,
  type PagePosition,
  type PageSize,
  pagePosition,
  withoutPosition,
} from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { AlignmentBar } from '../../routes/_studio/projects/-components/editor/alignment';
import { useInspector } from '../../routes/_studio/projects/-components/editor/inspector-context';
import {
  InspectorSection,
  InspectorSectionTitle,
} from '../../routes/_studio/projects/-components/editor/inspector-section';
import { InspectorSelectTrigger } from '../../routes/_studio/projects/-components/editor/inspector-select-trigger';
import { NumberInput } from '../../routes/_studio/projects/-components/editor/number-input';
import { OverrideMarker } from '../../routes/_studio/projects/-components/editor/override-marker';
import { SizeInput } from '../../routes/_studio/projects/-components/editor/size';
import { StickyRows } from '../../routes/_studio/projects/-components/editor/sticky-rows';
import {
  displayNumber,
  placeInFree,
  snappedBox,
} from '../../routes/_studio/projects/-utils/layers';
import { inputNumber } from '../../routes/_studio/projects/-utils/number-input';

const horizontalPins: [PagePosition['horizontal'], string][] = [
  ['left', 'Left'],
  ['right', 'Right'],
  ['center', 'Center'],
  ['stretch', 'Left and right'],
];

const verticalPins: [PagePosition['vertical'], string][] = [
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['center', 'Center'],
  ['stretch', 'Top and bottom'],
];

/**
 * The sizing modes that mean something for an element: fill only for
 * children flowing in a stack, and hug only for elements with content to fit.
 */
function sizeModes(node: PageNode, page: PageDocument): PageSize['mode'][] {
  const parent = page.nodes.find((item) => item.id === node.parentId);
  const flowing =
    parent?.type === 'rectangle' &&
    parent.layout.direction !== 'free' &&
    !node.position;

  return [
    'fixed',
    'relative',
    ...(flowing ? (['fill'] as const) : []),
    ...(node.type !== 'circle' && node.type !== 'icon'
      ? (['hug'] as const)
      : []),
  ];
}

/** The rendered size of an element on the canvas, in logical pixels. */
function measured(id: string, axis: 'offsetWidth' | 'offsetHeight') {
  return () =>
    document.querySelector<HTMLElement>(
      `[data-element-id="${CSS.escape(id)}"]`,
    )?.[axis] ?? 100;
}

/** An element's box in the parent it is placed in, in logical pixels. */
function placedBox(id: string) {
  const element = document.querySelector<HTMLElement>(
    `[data-element-id="${CSS.escape(id)}"]`,
  );
  const parent = element?.parentElement?.closest<HTMLElement>(
    '[data-node-children]',
  );

  if (!element || !parent) {
    return undefined;
  }

  const bounds = parent.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const scale = bounds.width / parent.offsetWidth || 1;

  return {
    box: snappedBox({
      x: (box.left - bounds.left) / scale,
      y: (box.top - bounds.top) / scale,
      width: box.width / scale,
      height: box.height / scale,
    }),
    parent: { width: parent.offsetWidth, height: parent.offsetHeight },
  };
}

export function Alignment() {
  const { node, arrangeable = 0, disabled, onAction } = useInspector();

  return (
    node.parentId !== null &&
    onAction && (
      <div className='px-3 py-2'>
        <AlignmentBar
          count={arrangeable}
          disabled={disabled}
          onAction={onAction}
        />
      </div>
    )
  );
}

export function Position() {
  const { node, document: page, disabled, onChange } = useInspector();
  const parent = page.nodes.find((item) => item.id === node.parentId);
  // Children of a stack flow unless they are taken out of it.
  const inStack =
    parent?.type === 'rectangle' && parent.layout.direction !== 'free';

  if (node.parentId === null || (!node.position && !inStack)) {
    return null;
  }

  /** Pins the element to other edges without moving it. */
  function pin(anchors: Pick<PagePosition, 'horizontal' | 'vertical'>) {
    const placed = placedBox(node.id);

    if (placed) {
      onChange({
        ...node,
        position: anchoredPosition(anchors, placed.box, placed.parent),
      });
    }
  }

  return (
    <InspectorSection>
      <div className='flex items-center'>
        <InspectorSectionTitle>Position</InspectorSectionTitle>
        <OverrideMarker group='position' />
      </div>
      {inStack && (
        <ActionRow isSmall>
          <ActionRowTitle>Absolute position</ActionRowTitle>
          <ActionRowAction>
            <Switch
              aria-label='Absolute position'
              checked={!!node.position}
              disabled={disabled}
              onCheckedChange={(checked) => {
                if (!checked) {
                  onChange(withoutPosition(node));

                  return;
                }

                // It stays where it is, pinned top left, and its
                // siblings close the gap it leaves.
                const placed = placedBox(node.id);

                if (placed) {
                  onChange(
                    placeInFree(
                      withoutPosition(node),
                      placed.box,
                      placed.parent,
                    ),
                  );
                }
              }}
            />
          </ActionRowAction>
        </ActionRow>
      )}
      {inStack && !node.position && (
        <StickyRows node={node} document={page} onChange={onChange} />
      )}
      {node.position && (
        <>
          {(['x', 'y'] as const).map((axis) => (
            <ActionRow isSmall key={axis}>
              <ActionRowTitle>{axis.toUpperCase()}</ActionRowTitle>
              <ActionRowAction>
                <NumberInput
                  aria-label={`Position ${axis.toUpperCase()}`}
                  min={-100000}
                  max={100000}
                  value={displayNumber(node.position?.[axis] ?? 0)}
                  onChange={(event) => {
                    const value = inputNumber(event.currentTarget);

                    if (value !== undefined) {
                      onChange({
                        ...node,
                        position: { ...node.position!, [axis]: value },
                      });
                    }
                  }}
                />
              </ActionRowAction>
            </ActionRow>
          ))}
          <ActionRow isSmall>
            <ActionRowTitle>Rotation</ActionRowTitle>
            <ActionRowAction>
              <NumberInput
                aria-label='Rotation'
                min={-360}
                max={360}
                value={displayNumber(node.rotation ?? 0)}
                onChange={(event) => {
                  const value = inputNumber(event.currentTarget);

                  if (value !== undefined) {
                    const { rotation: _rotation, ...rest } = node;
                    onChange(value === 0 ? rest : { ...rest, rotation: value });
                  }
                }}
              />
            </ActionRowAction>
          </ActionRow>
          <ActionRow isSmall>
            <ActionRowTitle>Pin horizontally</ActionRowTitle>
            <ActionRowAction>
              <Select
                value={node.position.horizontal}
                onValueChange={(value) => {
                  const parsed = pagePosition.shape.horizontal.safeParse(value);

                  if (parsed.success) {
                    pin({
                      horizontal: parsed.data,
                      vertical: node.position!.vertical,
                    });
                  }
                }}
              >
                <InspectorSelectTrigger aria-label='Pin horizontally'>
                  <SelectValue />
                </InspectorSelectTrigger>
                <SelectContent>
                  {horizontalPins.map(([value, label]) => (
                    <SelectItem
                      key={value}
                      value={value}
                      className='cursor-pointer'
                    >
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ActionRowAction>
          </ActionRow>
          <ActionRow isSmall>
            <ActionRowTitle>Pin vertically</ActionRowTitle>
            <ActionRowAction>
              <Select
                value={node.position.vertical}
                onValueChange={(value) => {
                  const parsed = pagePosition.shape.vertical.safeParse(value);

                  if (parsed.success) {
                    pin({
                      horizontal: node.position!.horizontal,
                      vertical: parsed.data,
                    });
                  }
                }}
              >
                <InspectorSelectTrigger aria-label='Pin vertically'>
                  <SelectValue />
                </InspectorSelectTrigger>
                <SelectContent>
                  {verticalPins.map(([value, label]) => (
                    <SelectItem
                      key={value}
                      value={value}
                      className='cursor-pointer'
                    >
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ActionRowAction>
          </ActionRow>
        </>
      )}
    </InspectorSection>
  );
}

export function Size() {
  const { node, document: page, onChange } = useInspector();

  if (node.parentId === null) {
    return null;
  }

  return (
    <InspectorSection>
      <div className='flex items-center'>
        <InspectorSectionTitle>Size</InspectorSectionTitle>
        <OverrideMarker group='size' />
      </div>
      <ActionRow isSmall>
        <ActionRowTitle>Width</ActionRowTitle>
        <ActionRowAction>
          <SizeInput
            label='Width'
            value={node.width}
            offered={sizeModes(node, page)}
            measure={measured(node.id, 'offsetWidth')}
            onChange={(width) => onChange({ ...node, width })}
          />
        </ActionRowAction>
      </ActionRow>
      <ActionRow isSmall>
        <ActionRowTitle>Height</ActionRowTitle>
        <ActionRowAction>
          <SizeInput
            label='Height'
            value={node.height}
            offered={sizeModes(node, page)}
            measure={measured(node.id, 'offsetHeight')}
            onChange={(height) => onChange({ ...node, height })}
          />
        </ActionRowAction>
      </ActionRow>
    </InspectorSection>
  );
}
