import { getRouteApi, Link } from '@tanstack/react-router';
import {
  type ComponentProp,
  type CopyNode,
  componentName,
  freeComponentName,
  makeComponent,
  type PageNode,
  type PropValue,
} from '@texivora/kernel';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { dequal } from 'dequal';
import {
  Component as ComponentIcon,
  PencilRuler,
  SlidersHorizontal,
} from 'lucide-react';
import { notify } from '../../../../-utils/notify';
import { useComponents, useSaveComponents } from '../../../-hooks/components';
import { BarButton } from '../bar-button';
import { useCanvasViewport } from '../canvas/overlay';
import { usePageSource } from '../states/source';
import { useComponentDesign } from './design';
import { CopyFill } from './fill';
import { PropsEditor } from './props-editor';
import { PropInput } from './value-input';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/**
 * The selected element's component actions in its action bar: a copy's
 * props, what fills it and its main design; for anything else, making a
 * component from it on a page, or in a main design, the props it shows.
 */
export function ComponentActions({ node }: { node: PageNode }) {
  const design = useComponentDesign();

  if (node.type === 'component') {
    return (
      <>
        <CopyProps node={node} />
        <CopyFill node={node} />
        <EditComponent node={node} />
      </>
    );
  }

  return design ? <PropsEditor node={node} /> : <MakeComponent node={node} />;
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

/** The values a copy itself gives its component's props. */
function CopyProps({ node }: { node: CopyNode }) {
  const viewport = useCanvasViewport();
  const source = usePageSource();
  const { document: components } = useComponents();
  const component = components.components.find(
    (item) => item.id === node.component,
  );

  // A filled prop's value comes from its column, set under Fill from.
  const own = component?.props.filter((prop) => !node.fill?.props[prop.id]);

  if (!source || !component || !own?.length) {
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
        collisionBoundary={viewport}
        collisionPadding={8}
        sticky='always'
        className='w-64 gap-3 p-3 text-xs'
      >
        <PopoverHeader>
          <PopoverTitle className='text-xs'>{component.name}</PopoverTitle>
        </PopoverHeader>
        {own.map((prop) => (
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
