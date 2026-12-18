import { getRouteApi, Link } from '@tanstack/react-router';
import {
  type Component,
  type ComponentProp,
  type CopyNode,
  componentName,
  freeComponentName,
  type LinkValue,
  makeComponent,
  type PageNode,
  type PropValue,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { dequal } from 'dequal';
import {
  Component as ComponentIcon,
  PencilRuler,
  SlidersHorizontal,
} from 'lucide-react';
import { useId, useState } from 'react';
import { notify } from '../../../../-utils/notify';
import { useComponents, useSaveComponents } from '../../../-hooks/components';
import {
  type BindingSlot,
  bindingSlots,
  newProp,
  slotKinds,
} from '../../../-utils/component-props';
import { AssetPicker } from '../../assets/picker';
import { BarButton } from '../bar-button';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/**
 * The selected element's component actions in its action bar: on a page,
 * making a component from it, or a copy's props and its main design; in a
 * main design, the props it shows.
 */
export function ComponentActions({ node }: { node: PageNode }) {
  const design = useComponentDesign();

  if (design) {
    return node.type === 'component' ? (
      <EditComponent node={node} />
    ) : (
      <PropBindings node={node} />
    );
  }

  if (node.type === 'component') {
    return (
      <>
        <CopyProps node={node} />
        <EditComponent node={node} />
      </>
    );
  }

  return <MakeComponent node={node} />;
}

/** Makes a component of the element; a copy takes its place. */
function MakeComponent({ node }: { node: PageNode }) {
  const source = usePageSource();
  const { partId } = pageRoute.useParams();
  const { document: components, loaded } = useComponents();
  const save = useSaveComponents();
  const parent = source?.document.nodes.find(
    (item) => item.id === node.parentId,
  );

  if (
    !source ||
    node.parentId === null ||
    (parent?.type === 'rectangle' && parent.operation)
  ) {
    return null;
  }

  async function make() {
    if (!source) {
      return;
    }

    const wanted = node.name ?? 'Component';
    const name = freeComponentName(
      components,
      componentName.safeParse(wanted).success ? wanted : 'Component',
    );
    const made = makeComponent(source.document, node.id, {
      id: crypto.randomUUID(),
      name,
      partId,
    });

    if (!made) {
      notify.error('Component not made', 'This element cannot be one.');

      return;
    }

    await save.mutateAsync((document) => ({
      ...document,
      components: [...document.components, made.component],
    }));

    // The page may have changed while the component saved, so the copy
    // replaces the element in the page as it is now, when it is unchanged.
    const now = source.latest();
    const placed = makeComponent(now.document, node.id, {
      id: made.component.id,
      name,
      partId,
    });

    if (!placed || !dequal(placed.component, made.component)) {
      notify.error(
        `${name} made`,
        'The element changed while it was saved, so it was left in place.',
      );

      return;
    }

    if (now.commit(placed.page)) {
      notify.success(
        `${name} made`,
        'Save the page to keep the copy in its place.',
      );
    }
  }

  return (
    <BarButton
      label='Make component'
      disabled={!loaded || save.isPending}
      onClick={() => void make().catch(() => undefined)}
    >
      <ComponentIcon />
    </BarButton>
  );
}

/** Opens the copy's main design in the editor. */
function EditComponent({ node }: { node: CopyNode }) {
  return (
    <BarButton label='Edit component' asChild>
      <Link
        to='.'
        search={(previous) => ({
          ...previous,
          component: node.component,
          state: undefined,
          stateOwner: undefined,
        })}
      >
        <PencilRuler />
      </Link>
    </BarButton>
  );
}

/** The values a copy gives its component's props. */
function CopyProps({ node }: { node: CopyNode }) {
  const source = usePageSource();
  const { document: components } = useComponents();
  const component = components.components.find(
    (item) => item.id === node.component,
  );

  if (!source || !component || component.props.length === 0) {
    return null;
  }

  const { commit, document } = source;

  function change(prop: ComponentProp, value: PropValue | null) {
    const { [prop.id]: _, ...others } = node.props ?? {};
    const same = JSON.stringify(value) === JSON.stringify(prop.default);
    const props =
      same || value === null ? others : { ...others, [prop.id]: value };

    commit({
      ...document,
      nodes: document.nodes.map((item) =>
        item.id === node.id && item.type === 'component'
          ? { ...item, props }
          : item,
      ),
    });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton label='Props'>
          <SlidersHorizontal />
        </BarButton>
      </PopoverTrigger>
      <PopoverContent
        side='right'
        align='start'
        className='w-64 gap-3 p-3 text-xs'
      >
        <PopoverHeader>
          <PopoverTitle className='text-xs'>{component.name}</PopoverTitle>
        </PopoverHeader>
        {component.props.map((prop) => (
          <PropInput
            key={prop.id}
            component={component}
            prop={prop}
            value={node.props?.[prop.id] ?? prop.default}
            onChange={(value) => change(prop, value)}
          />
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** One prop's value for a copy, as its kind takes it. */
function PropInput({
  component,
  prop,
  value,
  onChange,
}: {
  component: Component;
  prop: ComponentProp;
  value: PropValue | null;
  onChange: (value: PropValue | null) => void;
}) {
  const id = useId();

  if (prop.kind === 'visibility') {
    return (
      <div className='flex items-center justify-between gap-2'>
        <Label htmlFor={id} className='text-xs'>
          {prop.name}
        </Label>
        <Switch
          id={id}
          checked={value !== false}
          onCheckedChange={(checked) => onChange(checked)}
        />
      </div>
    );
  }

  if (prop.kind === 'text') {
    return (
      <div className='flex flex-col gap-1'>
        <Label htmlFor={id} className='text-xs'>
          {prop.name}
        </Label>
        <Input
          id={id}
          value={typeof value === 'string' ? value : ''}
          maxLength={2000}
          className='h-7 text-xs'
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    );
  }

  return (
    <LinkInput
      id={id}
      label={prop.name}
      image={imageBound(component, prop)}
      value={typeof value === 'object' ? value : null}
      onChange={onChange}
    />
  );
}

/** Whether a link prop draws an image in its component's main design. */
function imageBound(component: Component, prop: ComponentProp) {
  return component.design.nodes.some(
    (node) => node.type === 'image' && node.bind?.link === prop.id,
  );
}

/** A link prop's value: a library image, or an address. */
function LinkInput({
  id,
  label,
  image,
  value,
  onChange,
}: {
  id: string;
  label: string;
  image: boolean;
  value: LinkValue | null;
  onChange: (value: LinkValue | null) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [url, setUrl] = useState(value?.type === 'url' ? value.url : '');

  if (image) {
    return (
      <div className='flex items-center justify-between gap-2'>
        <span className='text-xs font-medium'>{label}</span>
        <AssetPicker
          open={picking}
          onOpenChange={setPicking}
          onPick={(asset) => {
            setPicking(false);
            onChange({ type: 'asset', assetId: asset.assetId });
          }}
        >
          <Button type='button' size='sm' variant='outline' className='h-7'>
            Choose image
          </Button>
        </AssetPicker>
      </div>
    );
  }

  return (
    <div className='flex flex-col gap-1'>
      <Label htmlFor={id} className='text-xs'>
        {label}
      </Label>
      <Input
        id={id}
        type='url'
        value={url}
        placeholder='https://'
        className='h-7 text-xs'
        onChange={(event) => setUrl(event.target.value)}
        onBlur={() => {
          const trimmed = url.trim();

          if (!trimmed) {
            onChange(null);
          } else if (URL.canParse(trimmed)) {
            onChange({ type: 'url', url: trimmed });
          }
        }}
      />
    </div>
  );
}

/** What each binding is called where it is chosen. */
const slotLabels: Record<BindingSlot, string> = {
  text: 'Text',
  link: 'Image or link',
  visible: 'Shown',
};

/**
 * In a main design, the props an element takes its text, image or link,
 * and visibility from: none, a prop of the right kind, or a new one.
 */
function PropBindings({ node }: { node: PageNode }) {
  const source = usePageSource();
  const design = useComponentDesign();
  const slots = bindingSlots(node);

  if (!source || !design || slots.length === 0) {
    return null;
  }

  const { commit, document } = source;
  const { props, setProps } = design;
  const bound = Object.values(node.bind ?? {}).some(Boolean);

  function bind(slot: BindingSlot, choice: string) {
    let next = props;
    let propId: string | undefined = choice === 'none' ? undefined : choice;

    if (choice === 'new') {
      const created = newProp(props, node, slot);
      next = [...props, created];
      propId = created.id;
    }

    const bindings = { ...node.bind, [slot]: propId };
    const kept = Object.fromEntries(
      Object.entries(bindings).filter(([, id]) => id !== undefined),
    );

    // A prop outlives its last binding until the save, so undo can bring the
    // binding back; saving drops the props no element uses.
    setProps(next);
    commit({
      ...document,
      nodes: document.nodes.map((item) => {
        if (item.id !== node.id) {
          return item;
        }

        const { bind: _, ...rest } = item;

        return (
          Object.keys(kept).length > 0 ? { ...rest, bind: kept } : rest
        ) as PageNode;
      }),
    });
  }

  function rename(prop: ComponentProp, name: string) {
    setProps(
      props.map((item) => (item.id === prop.id ? { ...item, name } : item)),
    );
  }

  const own = props.filter((prop) =>
    Object.values(node.bind ?? {}).includes(prop.id),
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton label='Props' active={bound}>
          <SlidersHorizontal />
        </BarButton>
      </PopoverTrigger>
      <PopoverContent
        side='right'
        align='start'
        aria-label='Props'
        className='w-64 gap-3 p-3 text-xs'
      >
        <PopoverHeader>
          <PopoverTitle className='text-xs'>Props</PopoverTitle>
        </PopoverHeader>
        {slots.map((slot) => (
          <SlotSelect
            key={slot}
            slot={slot}
            props={props.filter((prop) => prop.kind === slotKinds[slot])}
            value={node.bind?.[slot]}
            onChange={(choice) => bind(slot, choice)}
          />
        ))}
        {own.map((prop) => (
          <PropName key={prop.id} prop={prop} onRename={rename} />
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** Which prop one binding takes its value from. */
function SlotSelect({
  slot,
  props,
  value,
  onChange,
}: {
  slot: BindingSlot;
  props: ComponentProp[];
  value: string | undefined;
  onChange: (choice: string) => void;
}) {
  const id = useId();

  return (
    <div className='flex flex-col gap-1'>
      <Label htmlFor={id} className='text-xs'>
        {slotLabels[slot]}
      </Label>
      <Select value={value ?? 'none'} onValueChange={onChange}>
        <SelectTrigger id={id} size='sm' className='h-7 w-full text-xs'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='none'>Its own</SelectItem>
          {props.map((prop) => (
            <SelectItem key={prop.id} value={prop.id}>
              {prop.name}
            </SelectItem>
          ))}
          <SelectItem value='new'>New prop</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

/** A prop's name, changed as it is typed and kept when it is valid. */
function PropName({
  prop,
  onRename,
}: {
  prop: ComponentProp;
  onRename: (prop: ComponentProp, name: string) => void;
}) {
  const id = useId();
  const [name, setName] = useState(prop.name);
  const valid = componentName.safeParse(name).success;

  return (
    <div className='flex flex-col gap-1'>
      <Label htmlFor={id} className='text-xs'>
        Prop name
      </Label>
      <Input
        id={id}
        value={name}
        maxLength={40}
        aria-invalid={!valid}
        className='h-7 text-xs'
        onChange={(event) => {
          setName(event.target.value);

          if (componentName.safeParse(event.target.value).success) {
            onRename(prop, event.target.value.trim());
          }
        }}
      />
    </div>
  );
}
