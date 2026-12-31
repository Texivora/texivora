import type { SourceValue, ValueSourceProps } from '@texivora/editor-plugin';
import {
  type ElementField,
  findElement,
} from '@texivora/editor-plugin/elements';
import { findSource } from '@texivora/editor-plugin/sources';
import {
  type ElementData,
  isValueSource,
  type PageNode,
  type PluginNode,
  type SourceInput,
  type ValueSource,
  valueSource,
} from '@texivora/kernel';
import { PluginView } from '@texivora/plugin-sdk-react';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { usePageElements } from '../../../-hooks/page-elements';
import { useQueryDock } from '../../../-hooks/query-dock';
import { useValueSources } from '../../../-hooks/value-sources';
import {
  isWorded,
  placedValue,
  placeFields,
  textSources,
  withPlacedValue,
  withTextSource,
} from '../../../-utils/element-places';
import { layerLabel } from '../../../-utils/layer-label';
import { resizeCombinedShape } from '../../../-utils/shapes';
import {
  CollectionActions,
  CollectionAddress,
  CollectionHeader,
  CollectionTitle,
  CollectionView,
} from '../../collection-frame';
import { QueryDockActions } from '../../query/dock-actions';
import { useEditor } from '../form/editor';
import { fitting, useValueName, withLinkedField } from './element-fields';
import { FieldControl } from './field-control';
import { VariableList } from './variable-list';

type Value = NonNullable<PluginNode['props']>[string];
type ListProps = ComponentProps<typeof VariableList<true>>;

/** What fits where a value shows. Rules can look at any value. */
type FittingValues = Pick<ListProps, 'types' | 'propKinds'>;

const anyValue: FittingValues = { propKinds: ['text', 'link', 'visibility'] };

/** Chooses a field or a prop from a button that a plugin draws. */
function ValuePicker({
  fitting,
  children,
  onPick,
}: {
  fitting: FittingValues;
  children: ReactNode;
  onPick: (value: SourceValue) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align='start' className='w-56 gap-0 p-0 text-xs'>
        <PopoverTitle className='sr-only'>Choose a value</PopoverTitle>
        <VariableList
          props
          {...fitting}
          onClose={() => setIsOpen(false)}
          onPick={(picked) => {
            setIsOpen(false);

            if (picked) {
              onPick(picked);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function SettingsSkeleton() {
  return (
    <div aria-hidden='true' className='max-w-3xl space-y-2'>
      <Skeleton className='h-32 w-full' />
      <Skeleton className='h-9 w-24' />
      <Skeleton className='h-14 w-full' />
    </div>
  );
}

/** What a plugin has to set up the value of one field, which it draws. */
function SourceSettings({
  field,
  link,
  offer,
  onChange,
}: {
  field: ElementField;
  /** What gives the value now, which can be something else. */
  link: ElementData | undefined;
  offer: ReturnType<typeof useValueSources>[number];
  onChange: (value: ValueSource) => void;
}) {
  const valueName = useValueName();
  const isOwn =
    link && isValueSource(link) && findSource([offer], link) !== undefined;
  const value = isOwn ? link : undefined;
  const { types, props: propKinds } = fitting[field.type];
  const shown = JSON.stringify(value ?? null);
  const [view, setView] = useState({ shown, version: 0 });
  const [isTooLong, setIsTooLong] = useState(false);

  // Undoing changes it from outside, so the plugin starts again with that.
  if (view.shown !== shown) {
    setView({ shown, version: view.version + 1 });
    setIsTooLong(false);
  }

  return (
    <>
      <PluginView
        key={view.version}
        plugin={offer.plugin}
        view={offer.view}
        props={
          {
            inputs: value?.inputs ?? {},
            settings: value?.settings,
            // Whatever a plugin was given comes back as it was.
            valueName: (from) => valueName(from as SourceInput),
            valuePicker: ({ children, isResult = false, onPick }) => (
              <ValuePicker
                fitting={isResult ? { types, propKinds } : anyValue}
                onPick={onPick}
              >
                {children}
              </ValuePicker>
            ),
            ownValue: ({ value: from, onChange: change }) => (
              <FieldControl
                field={field}
                value={from && (from['value'] as Value)}
                isDisabled={false}
                onChange={(next) =>
                  change(next === undefined ? undefined : { value: next })
                }
              />
            ),
            onChange: (chosen) => {
              // A plugin wrote it, so it is checked like anything it sends.
              const next = valueSource.safeParse({
                source: offer.source,
                ...chosen,
              });
              setIsTooLong(!next.success);

              if (next.success) {
                setView({ ...view, shown: JSON.stringify(next.data) });
                onChange(next.data);
              }
            },
          } satisfies ValueSourceProps
        }
        loading={<SettingsSkeleton />}
        failed={
          <p role='alert' className='text-sm text-muted-foreground'>
            This can’t be shown right now.
          </p>
        }
      />
      {isTooLong && (
        <p role='alert' className='text-xs text-destructive'>
          This is more than a page can keep, so the page still has what it had.
          Make it shorter.
        </p>
      )}
    </>
  );
}

/** The value that the dock is about: what gives it, and how that changes. */
function useDockedField() {
  const { value } = useQueryDock();
  const { document } = useEditor();
  const elements = usePageElements();
  const node = document.nodes.find(({ id }) => id === value?.element);

  if (!node || !value) {
    return undefined;
  }

  const { place } = value;

  if (place === 'text') {
    const sources = textSources(node);
    const index = Number(value.field);

    // The one after the last is new, and the page has it once it is set up.
    return isWorded(node) && index <= sources.length
      ? {
          field: placeFields.text,
          link: sources[index],
          owner: node.name ?? layerLabel(node),
          withValue: (next: ValueSource) => withTextSource(node, index, next),
        }
      : undefined;
  }

  if (place) {
    return place === 'visible' || node.type === 'image'
      ? {
          field: placeFields[place],
          link: placedValue(node, place),
          owner: node.name ?? layerLabel(node),
          withValue: (next: ValueSource) => withPlacedValue(node, place, next),
        }
      : undefined;
  }

  const plugin = node.type === 'plugin' ? node : undefined;
  const element = plugin && findElement(elements, plugin);
  const field = element?.fields.find(({ name }) => name === value.field);

  return plugin && element && field
    ? {
        field,
        link: plugin.data?.[field.name],
        owner: element.label,
        withValue: (next: ValueSource): PageNode =>
          withLinkedField(plugin, element, field, next),
      }
    : undefined;
}

/**
 * The dock below the page with the value of an element that a plugin gives.
 * The page follows each change, so there is nothing to save here.
 */
export function ValueDock() {
  const { value } = useQueryDock();
  const { document, edits, state } = useEditor();
  const sources = useValueSources();
  const docked = useDockedField();
  const offer = sources.find(({ id }) => id === value?.source);
  const isThere = docked && offer && !state.disabled;

  return (
    <CollectionView
      className='min-h-0 flex-1'
      aria-label={
        isThere ? `${offer.label} for ${docked.field.label}` : 'Value'
      }
    >
      <CollectionHeader>
        <CollectionTitle>{offer?.label ?? 'Value'}</CollectionTitle>
        {isThere && (
          <CollectionAddress className='font-sans'>
            {docked.field.label} of {docked.owner}
          </CollectionAddress>
        )}
        <CollectionActions>
          <QueryDockActions />
        </CollectionActions>
      </CollectionHeader>
      {isThere ? (
        <div className='min-h-0 flex-1 space-y-3 overflow-y-auto p-4 pb-24'>
          <p className='text-xs text-muted-foreground'>{offer.description}</p>
          <SourceSettings
            key={`${value?.element}/${value?.place}/${value?.field}/${offer.id}`}
            field={docked.field}
            link={docked.link}
            offer={offer}
            onChange={(next) =>
              edits.updateStep(
                resizeCombinedShape(document, docked.withValue(next)),
              )
            }
          />
        </div>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nothing to set up</EmptyTitle>
            <EmptyDescription>
              This value is not on the page any more, or not for you to change.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </CollectionView>
  );
}
